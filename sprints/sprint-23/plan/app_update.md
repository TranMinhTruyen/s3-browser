# Plan SP-23/app_update (R14, R15)

- Câu trả lời liên quan: sprint-22 Q3 = A, Q14 = A, Q15 = A.
- Hợp đồng dùng chung cần đọc thêm: không có. Viết tắt: `fe/` = `frontend/src/`.

## Thứ tự chạy
Tuần tự: B1 → sinh bindings → F1 → F2 → F3. Mỗi task: tester viết test trước (fail), agent code làm cho pass.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §5, §6.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `UpdateStateOutput`, `runCheck` | `models/update/update_state_output.go`, `internal/modules/update/submodule_update_mng.go:199-266` | thêm field | thấp | RG-B1-01 | investigation §5.3 |
| `useUpdateStore` | `fe/common/stores/updateStore.ts:36-80` | thêm field | thấp | RG-F1-01 | investigation §5.3 |
| `UpdateSection` | `fe/components/modals/setting/UpdateSection.tsx:12-75` | thay nút | vừa | RG-F2-01 | investigation §5.3 |
| `useAppUpdate` | `fe/common/hooks/useAppUpdate.tsx:21-89` | bỏ toast tiến độ | vừa | RG-F3-01 | investigation §6.3 |
| `MainLayout` | `fe/components/layouts/MainLayout.tsx:152-155` | thêm một component | thấp | RG-F3-02 | investigation §6.3 |

File bị ảnh hưởng không sửa: `SettingModal.tsx` phủ bởi RG-F2-01; `AppUpdateToast.tsx`, `App.tsx` bởi RG-F3-01; `UpdateProgress.tsx` bởi test sẵn có. Cửa sổ ERD không dùng `MainLayout` nên không có nút.

## Quyết định kỹ thuật
1. `notes` gửi trong mọi event trạng thái, kể cả tiến độ (~200 ms một lần): ghi chú chỉ vài KB, đơn giản hơn bỏ ở backend rồi giữ lại ở FE.
2. Ghi chú hiện nguyên văn tiếng Anh, chỉ của bản mới nhất, giữ dòng "Full changelog": không gọi mạng thêm.
3. Tự hiển thị phần Markdown mà CHANGELOG dùng bằng phần tử React, không thêm thư viện. HTML hiện thành chữ; link không phải `http:`/`https:` hiện thành chữ.
4. Không có nút huỷ tải (backend chưa có, yêu cầu không nêu).
5. Nút thanh tiêu đề chỉ hiện khi `downloading` hoặc `ready`. Chỉ bỏ toast đang tải; toast có bản mới, sẵn sàng cài và lỗi giữ nguyên.
6. Sự kiện React nổi qua portal, nên khung Popover tự chặn `dblclick` để không phóng to cửa sổ (`MainLayout.tsx:110-112,132`).

## Hợp đồng giữa các lớp
### Go ↔ Frontend (binding, model, event)
`UpdateStateOutput` thêm ``Notes string `json:"notes,omitempty"` ``. Event `update:state-changed` giữ tên, payload thêm `notes`.

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `settingModal` | `update.detail` | Detail | |
| `appUpdate` | `button.detail` | Detail | |
| `appUpdate` | `detail.title` | What's new in {{version}} | `version` |
| `appUpdate` | `detail.empty` | This version has no release notes. | |
| `appUpdate` | `detail.viewRelease` | View on GitHub | |
| `appUpdate` | `titleBar.downloading` | Downloading version {{version}} | `version` |
| `appUpdate` | `titleBar.ready` | Version {{version}} is ready to install | `version` |

Xoá `settingModal` key `update.viewRelease` ở 7 ngôn ngữ; bản dịch của nó chuyển sang `appUpdate` `detail.viewRelease`. Xoá `appUpdate` key `downloading` cũ (chỉ toast đang tải dùng). `progress`, `progressUnknown` giữ.

## Task backend (go-backend)
### B1 — Trả ghi chú phát hành (R14)
- **Mục tiêu**: FE có ghi chú mà không gọi mạng thêm.
- **File (sửa)**: `models/update/update_state_output.go`, `internal/modules/update/submodule_update_mng.go`.
- **Bước thực hiện**:
  1. Thêm field `Notes`; `runCheck` (:250-256) gán `Notes` từ `rel.Notes` cạnh dòng gán `ReleaseUrl`.
  2. Chỗ nào đặt `Version`/`ReleaseUrl` về rỗng thì đặt `Notes` rỗng cùng lúc; chỗ giữ `Version` (đang tải, sẵn sàng, lỗi tải) thì giữ `Notes`.
- **Hành vi cũ phải giữ**: RG-B1-01.
- **Không được làm**: gọi mạng thêm; cắt hay sửa ghi chú.
- **Test**: go-tester, bước 1–2.
- **Tiêu chí xong**: `available`, `downloading`, `ready` có `notes`; `upToDate` không có. Cần sinh lại bindings: có | sqlc: không.

## Task frontend (react-frontend)
### F1 — Store và hiển thị Markdown (R14)
- **File**: `fe/common/stores/updateStore.ts` (sửa); `fe/components/display/markdown/MarkdownText.tsx`, `fe/components/display/markdown/parseMarkdown.ts`, `fe/components/display/markdown/MarkdownText.module.css` (tạo).
- **Bước thực hiện**:
  1. `updateStore.ts:39-41,77-80`: `setState` nhận thêm `notes` (thiếu → chuỗi rỗng); `reset` xoá `notes`.
  2. `parseMarkdown(text)`: hàm thuần trả danh sách khối. Khối: tiêu đề `#`–`####`; danh sách `-`, `*`, `1.` lồng tối đa 3 tầng; khối code ba dấu huyền; đoạn văn; đường kẻ `---`. Trong dòng: `**đậm**`, `*nghiêng*`, code một dấu huyền, `[chữ](url)`, URL trần. Cú pháp khác và dấu chưa đóng giữ thành chữ. Xử lý tuyến tính theo độ dài.
  3. `MarkdownText({ text })` (memo): dựng phần tử React, không `dangerouslySetInnerHTML`. Link `http:`/`https:` gọi `Browser.OpenURL(url)`; giao thức khác hiện thành chữ.
- **Hiệu năng**: PERF-F1-01: chuỗi 1 MB ≤ 200 ms.
- **Phụ thuộc**: B1. **Hành vi cũ phải giữ**: RG-F1-01.
- **Không được làm**: thêm dependency.
- **Test**: react-tester, bước 1–3.
- **Tiêu chí xong**: export `parseMarkdown`, `MarkdownText`; field `notes`.

### F2 — Modal Detail (R14)
- **File**: `fe/components/modals/updateDetail/UpdateDetailModal.tsx` (tạo); `fe/components/modals/lazyModals.ts`, `fe/components/modals/setting/UpdateSection.tsx`, `fe/locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/components/layouts/appUpdate.json`, `fe/locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/components/modals/settingModal.json` (sửa; thêm toàn bộ key của branch).
- **Dùng lại**: `createMantineModal` (`modalUtils.ts:110`), `loadModal`, `ModalHeader`, `EmptyState`, `MarkdownText`.
- **Bước thực hiện**:
  1. `UpdateDetailModal`: đọc `version`, `notes`, `releaseUrl` từ store. Tiêu đề `detail.title`; thân cao tối đa 60vh, cuộn dọc, chữ dài xuống dòng, khối code cuộn ngang riêng. Không có ghi chú → `EmptyState` `detail.empty`.
  2. Chân modal: Close (`ds-pill outline`) bên trái; `detail.viewRelease` (`ds-pill filled`) bên phải, chỉ khi có `releaseUrl`, gọi `Browser.OpenURL`.
  3. `lazyModals.ts`: `showUpdateDetailModal()`; nơi gọi không `await` kết quả đóng.
  4. `UpdateSection`: bỏ nút view release; thêm nút `update.detail` (`ds-pill outline`) khi có `version` và `state` là `available`, `downloading`, `ready` hoặc `error`.
  5. Modal mở chồng lên Settings; đóng thì bản nháp của Settings còn nguyên.
- **Phụ thuộc**: F1. **Hành vi cũ phải giữ**: RG-F2-01.
- **3 cỡ UI**: rộng 40rem, tối đa 90vw; thân không cuộn ngang; nhãn dài (de, ru) không tràn nút.
- **Không được làm**: hiện ghi chú của các bản đã bỏ qua.
- **Test**: react-tester, bước 1–5.
- **Tiêu chí xong**: `showUpdateDetailModal`.

### F3 — Nút tiến độ trên thanh tiêu đề (R15)
- **File**: `fe/components/layouts/UpdateButton.tsx`, `fe/components/layouts/UpdateButton.module.css` (tạo); `fe/components/layouts/MainLayout.tsx`, `fe/common/hooks/useAppUpdate.tsx`, `fe/locales/{de,en,ja,ru,vi,zh-CN,zh-TW}/components/layouts/appUpdate.json` (sửa; chỉ xoá key `downloading`).
- **Dùng lại**: `components/buttons/ActionIcon`, `UpdateProgress`, `updateStore.install` (luồng C000009/C000010), `showUpdateDetailModal`.
- **Bước thực hiện**:
  1. `UpdateButton` (memo) đặt ngay trước nút Settings trong `MainLayout`. Selector chỉ lấy `supported`, `state`, `version`; `supported` false hoặc `state` không phải `downloading`/`ready` → `null`.
  2. `ActionIcon` class `ds-quiet`: đang tải → icon `LoaderCircle` quay bằng CSS (đứng yên khi `prefers-reduced-motion`), tooltip `titleBar.downloading`; sẵn sàng → `CircleArrowUp`, tooltip `titleBar.ready`.
  3. `Popover` rộng 20rem, đóng khi bấm ngoài hoặc Esc: dòng phiên bản; đang tải → component con là nơi duy nhất đọc `written`, `total` và hiện `UpdateProgress`; sẵn sàng → nút `button.install` (`ds-pill filled`) gọi `install` và đóng khung. Nút `button.detail` (`ds-pill outline`) mở modal của F2 và đóng khung.
  4. Khung Popover: `no-drag`, `onDoubleClick` gọi `stopPropagation`.
  5. `useAppUpdate`: nhánh `downloading` đóng toast `app-update` và không hiện toast; bỏ `written`, `total` khỏi selector. Nhánh khác giữ nguyên, kể cả toast lỗi tải.
- **Hiệu năng**: PERF-F3-01: 100 event tiến độ → `MainLayout` render lại 0 lần.
- **Phụ thuộc**: F2. **Hành vi cũ phải giữ**: RG-F3-01, RG-F3-02.
- **3 cỡ UI**: nút cùng cỡ nút Settings; chữ trong khung xuống dòng, hai nút không tràn ở 7 ngôn ngữ.
- **Không được làm**: đăng ký state cập nhật trong `MainLayout`; hiện nút ở `available`.
- **Test**: react-tester, bước 1–5.
- **Tiêu chí xong**: đang tải → nút quay; lỗi → nút mất, có toast lỗi; xong → Install chạy hộp xác nhận.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B1 b1–2 | go-tester | `runCheck` qua module, provider giả | bản mới có ghi chú → `notes` nguyên văn; không ghi chú → rỗng; đang là bản mới nhất → rỗng; đang tải và lỗi tải → `notes` còn |
| F1 b1 | react-tester | `updateStore` | event có `notes` → lưu; event thiếu → rỗng; `reset` → rỗng |
| F1 b2 | react-tester | `parseMarkdown` | từng cú pháp; dấu chưa đóng → chữ; mục `1.1.0-beta.21` của CHANGELOG → tiêu đề, danh sách, đậm, code, link; PERF-F1-01 |
| F1 b3 | react-tester | `MarkdownText` | `<script>`, `<img onerror>` → chữ; link `javascript:` → chữ; link `https:` → `Browser.OpenURL` đúng url |
| F2 b1–3 | react-tester | `UpdateDetailModal`, `showUpdateDetailModal` | có/không ghi chú; có/không `releaseUrl`; Close đóng modal |
| F2 b4–5 | react-tester | `UpdateSection`, `SettingModal` | nút Detail hiện đúng 4 `state`, ẩn ở `upToDate`; đổi theme chưa Apply, mở rồi đóng Detail → bản nháp còn |
| F3 b1–2 | react-tester | `UpdateButton` | từng `state`; `supported` false → không có nút; đúng icon và tooltip; PERF-F3-01 |
| F3 b3–4 | react-tester | Popover (tắt `hideDetached` trong helper test) | tiến độ đổi theo event; Esc đóng; Install gọi `install` một lần; Detail mở modal; double click trong khung → không phóng to |
| F3 b5 | react-tester | `useAppUpdate` | `available` → `downloading`: toast cũ đóng, không toast mới; lỗi sau khi tải → toast lỗi |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B1-01 | go-tester | kiểm tra cập nhật | provider giả | kiểm, đổi kênh beta khi đang kiểm | state và event như cũ; kết quả kênh cũ bị bỏ |
| RG-F1-01 | react-tester | `updateStore` | store mới | load, check, download, install, reset | như cũ |
| RG-F2-01 | react-tester | `UpdateSection` trong `SettingModal` | mỗi `state` | check, download, install | nút và chữ như cũ, bản nháp Settings còn |
| RG-F3-01 | react-tester | `useAppUpdate` qua `AppUpdateToast` | `available`, `ready`, lỗi sau khi tải | phát event | toast như cũ |
| RG-F3-02 | react-tester | `MainLayout` | không có cập nhật | render S3 và SQL, double click thanh tiêu đề | nhóm nút như cũ, không khoảng trống, vẫn phóng to |

- Test cũ phải pass nguyên trạng: `updateStore.test.ts`, `UpdateProgress.test.tsx`, `MainLayout*.test.tsx`, `SettingModal*.test.tsx`, `App.test.tsx`, `AppBroadcast.test.tsx`.
- Test cũ được phép sửa theo plan: `useAppUpdate.test.tsx`, `AppUpdateToast.test.tsx`: case toast tiến độ → không còn toast (sprint-22 Q15); `UpdateSection.test.tsx`: case View on GitHub → nút Detail (sprint-22 Q14).

## Checklist verifier
- [ ] `go test ./internal/modules/update/...`; binding `UpdateStateOutput` có `notes`.
- [ ] `frontend/package.json` không thêm dependency so với staging.
- [ ] Coverage include: `fe/common/stores/updateStore.ts`, `fe/common/hooks/useAppUpdate.tsx`, `fe/components/display/markdown/*`, `fe/components/modals/updateDetail/UpdateDetailModal.tsx`, `fe/components/modals/setting/UpdateSection.tsx`, `fe/components/layouts/{UpdateButton,MainLayout}.tsx`.

## Verify Playwright
Giả lập trạng thái bằng `window._wails.dispatchWailsEvent({ name: 'update:state-changed', data })` với `supported: true` trong `data`; mẫu `frontend/e2e/settings.spec.ts`.

| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-APU-01 | R15 | Phát `downloading` 10% → 60% → nút quay bên trái Settings ở S3 và SQL, tooltip có phiên bản, không có toast; bấm → tiến độ chạy; Esc đóng | auto-ui | không |
| VF-APU-02 | R15 | Phát `ready` → icon đổi, khung có Install; bấm → hộp xác nhận, chọn Cancel. Phát `error` sau `downloading` → nút mất, có toast lỗi | auto-ui | không |
| VF-APU-03 | R14 | Phát `available` với ghi chú dài có HTML → Settings có Detail; modal hiện đúng nhóm mục, HTML là chữ, cuộn được; đóng → thay đổi chưa Apply còn | auto-ui | không |
| VF-APU-04 | R14 | Phát `available` không ghi chú → báo chưa có nội dung, View on GitHub còn; phát `upToDate` → không có Detail | auto-ui | không |
| VF-APU-05 | R14, R15 | Bản cài thật: kiểm tra, tải, xem Detail, cài từ nút thanh tiêu đề | manual | không |

## Checklist review
- Không HTML thô, không mở link ngoài `http:`/`https:`.
- `MainLayout` không đăng ký state cập nhật; nút chỉ quay ở `downloading`.
- Không được đổi: luồng tải, cài, đổi kênh beta, toast có bản mới và toast sẵn sàng.

## Tiêu chí xong của branch
- Xem được thay đổi ngay trong app; thấy tiến độ và cài được bản mới từ thanh tiêu đề.
- Mọi case mới, RG và VF-APU-01..04 đạt; VF-APU-05 giao người dùng; `s3b-check verify` ĐẠT.
