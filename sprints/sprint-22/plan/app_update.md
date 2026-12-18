# Plan SP-22/app_update (R14, R15)

> **Đã chuyển sang sprint-23 (2026-12-17). Không làm trong sprint-22.** Kiểm lại với code lúc đó trước khi dùng: vị trí, symbol, kiểu giao diện, số file trong hợp đồng. Bổ sung tài liệu, rà soát tràn chữ cho modal Detail và nút tiến độ.

- Câu trả lời liên quan: Q3=A, Q14=A, Q15=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (kiểu nút, header modal)

## Thứ tự chạy
- Tuần tự: B1 → sinh bindings → go-tester → F1 → F2 → F3 → react-tester

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §13.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `UpdateStateOutput`, `runCheck` | `models/update/update_state_output.go`, `internal/modules/update/submodule_update_mng.go:199-266` | thêm field | low | RG-B1-01 | §13 |
| `updateStore` | `updateStore.ts` | thêm field | low | RG-F1-01 | §13 |
| `UpdateSection` | `UpdateSection.tsx` | thay nút | medium | RG-F2-01 | §13 |
| `useAppUpdate` | `useAppUpdate.tsx` | bỏ toast tiến độ | medium | RG-F3-01 | §13 |
| `MainLayout` | `MainLayout.tsx` (nhóm nút phải) | thêm một component | low | RG-F3-02 | §13 |

## Quyết định kỹ thuật
- `Notes` gửi trong mọi event trạng thái: ghi chú chỉ vài KB, đơn giản hơn việc bỏ ở backend rồi giữ lại ở FE.
- Ghi chú hiện tiếng Anh, chỉ của bản mới nhất: `Notes` chỉ có nội dung đó và yêu cầu cấm gọi mạng thêm.
- Tự hiển thị phần Markdown mà CHANGELOG dùng bằng phần tử React, không thêm thư viện. HTML trong ghi chú hiện thành chữ; link không phải `http:`/`https:` hiện thành chữ.
- Không có nút huỷ tải: backend chưa có và yêu cầu không nêu.
- Chỉ bỏ toast ở trạng thái đang tải; toast có bản mới, sẵn sàng cài và lỗi giữ nguyên.

## Hợp đồng giữa các lớp
### Go ↔ Frontend (binding, model, event)
`UpdateStateOutput` thêm ``Notes string `json:"notes,omitempty"` ``. Event `update:state-changed` giữ tên, payload có thêm `notes`.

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

Xoá `settingModal` key `update.viewRelease` ở 7 ngôn ngữ; bản dịch của nó chuyển sang `detail.viewRelease`.

## Task backend (go-backend)
### B1: Trả ghi chú phát hành (R14)
- Mục tiêu: FE có ghi chú mà không gọi mạng thêm.
- File (sửa): `models/update/update_state_output.go`, `internal/modules/update/submodule_update_mng.go`
- Bước thực hiện:
  1. Thêm field `Notes`. `runCheck`: gán `m.st.Notes = rel.Notes` cạnh dòng gán `ReleaseUrl`.
  2. Chỗ nào đặt lại `Version`/`ReleaseUrl` về rỗng thì đặt lại `Notes` cùng lúc; chỗ giữ `Version` (đang tải, sẵn sàng, lỗi tải) thì giữ `Notes`.
- Tiêu chí xong: `available`, `downloading`, `ready` có `notes`; `upToDate` không có.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Store và hiển thị Markdown (R14)
- Mục tiêu: có dữ liệu và bộ hiển thị an toàn.
- File: `frontend/src/common/stores/updateStore.ts` (sửa), `frontend/src/components/display/markdown/MarkdownText.tsx`, `parseMarkdown.ts`, `MarkdownText.module.css` cùng thư mục (tạo)
- Bước thực hiện:
  1. `updateStore`: `setState` nhận thêm `notes`; `reset` xoá `notes`.
  2. `parseMarkdown(text)`: hàm thuần trả danh sách khối. Khối: tiêu đề `#`–`####`, danh sách `-`, `*`, `1.` lồng tối đa 3 tầng, khối code ba dấu huyền, đoạn văn, đường kẻ `---`. Trong dòng: `**đậm**`, `*nghiêng*`, code một dấu huyền, `[chữ](url)`, URL trần. Cú pháp khác giữ thành chữ. Xử lý tuyến tính theo độ dài.
  3. `MarkdownText({ text })`: dựng phần tử React từ khối, không dùng `dangerouslySetInnerHTML`. Link gọi `Browser.OpenURL(url)`.
- Tiêu chí xong: mục `1.1.0-beta.21` của `CHANGELOG.md` hiện đúng tiêu đề, danh sách, đậm, code, link.

### F2: Modal Detail (R14, Q14)
- Mục tiêu: xem thay đổi từ Settings.
- File: `frontend/src/components/modals/updateDetail/UpdateDetailModal.tsx` (tạo); `lazyModals.ts`, `UpdateSection.tsx` (đường dẫn đầy đủ ở `investigation.md` §13), `appUpdate.json`, `settingModal.json` của 7 ngôn ngữ trong `frontend/src/locales/` (sửa)
- Bước thực hiện:
  1. `UpdateDetailModal` (`createMantineModal`, thêm hàm mở `showUpdateDetailModal` vào `lazyModals.ts`): đọc `version`, `notes`, `releaseUrl` từ store. `ModalHeader` với `detail.title`; thân cao tối đa 60vh, cuộn dọc, chữ dài tự xuống dòng, khối code cuộn ngang riêng. Không có ghi chú → `EmptyState` `detail.empty`. Footer: Close (`ds-pill outline`) bên trái, `detail.viewRelease` (`ds-pill filled`) bên phải, chỉ khi có `releaseUrl`.
  2. `UpdateSection`: bỏ nút viewRelease; thêm nút `update.detail` (`ds-pill outline`) khi có `version` và `state` là `available`, `downloading`, `ready` hoặc `error`.
  3. Modal mở chồng lên Settings; đóng thì Settings còn nguyên bản nháp.
- Hành vi cũ phải giữ: RG-F2-01.
- 3 cỡ giao diện: modal rộng 40rem, tối đa 90vw; thân không cuộn ngang.
- Tiêu chí xong: đổi theme chưa Apply, mở rồi đóng Detail → bản nháp còn.

### F3: Nút tiến độ trên thanh tiêu đề (R15, Q15)
- Mục tiêu: thấy tiến độ ở cả S3 và SQL mà không render lại `MainLayout`.
- File: `frontend/src/components/layouts/UpdateButton.tsx`, `UpdateButton.module.css` cùng thư mục (tạo); `MainLayout.tsx`, `useAppUpdate.tsx` (sửa; đường dẫn ở `investigation.md` §13)
- Bước thực hiện:
  1. `UpdateButton` (`memo`) đặt ngay trước nút Settings. Selector chỉ lấy `supported`, `state`, `version`; không phải `downloading` hay `ready` thì trả `null`.
  2. Nút `ActionIcon` class `ds-quiet`: đang tải → icon `LoaderCircle` quay bằng CSS (đứng yên khi `prefers-reduced-motion`), tooltip `titleBar.downloading`; sẵn sàng → `CircleArrowUp`, tooltip `titleBar.ready`.
  3. `Popover` rộng 20rem, đóng khi bấm ngoài hoặc Esc: dòng phiên bản; đang tải → component con là nơi duy nhất đọc `written`, `total` và hiện `UpdateProgress`; sẵn sàng → nút Install (`ds-pill filled`) gọi `updateStore.install` và đóng khung. Nút `button.detail` (`ds-pill outline`) mở modal ở F2 và đóng khung.
  4. Nút nằm trong nhóm `data-no-maximise`, `no-drag` sẵn có; khung popover cũng `no-drag`.
  5. `useAppUpdate`: trạng thái `downloading` đóng toast `app-update` và không hiện toast tiến độ; bỏ `written`, `total` khỏi selector. Nhánh khác giữ nguyên.
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02.
- 3 cỡ giao diện: nút cùng cỡ nút Settings; chữ trong khung tự xuống dòng.
- Tiêu chí xong: tải → nút quay; lỗi → nút mất và có toast lỗi; xong → Install chạy luồng C000009/C000010.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B1 | go-tester | `runCheck` qua module, provider giả | có bản mới có/không `Notes`; bản mới nhất; lỗi mạng; đang tải |
| F1 | react-tester | `parseMarkdown`, `MarkdownText` | từng cú pháp; `<script>`, `<img onerror>` → chữ; link `javascript:` → chữ; dấu chưa đóng; chuỗi 1 MB ≤ 200 ms; nội dung CHANGELOG thật |
| F2 | react-tester | `UpdateDetailModal`, `UpdateSection` | có/không ghi chú, có/không `releaseUrl`; nút Detail theo từng `state` |
| F3 | react-tester | `UpdateButton` | từng `state`; `supported=false`; 100 event tiến độ không render lại `MainLayout`; Esc đóng; Install |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B1-01 | go-tester | kiểm tra cập nhật, đổi kênh beta khi đang kiểm | provider giả | gọi | state và event như cũ |
| RG-F1-01 | react-tester | `updateStore` | test sẵn có | load, check, download, install, reset | như cũ |
| RG-F2-01 | react-tester | `UpdateSection` | mỗi `state` | check, download, install | nút và chữ như cũ |
| RG-F3-01 | react-tester | `useAppUpdate` | `available`, `ready`, lỗi sau khi tải | phát event | toast như cũ |
| RG-F3-02 | react-tester | `MainLayout` | không có cập nhật | render | nhóm nút như cũ, không khoảng trống |

- Test cũ phải pass nguyên trạng: `updateStore.test.ts`, `UpdateProgress.test.tsx`, `MainLayout*.test.tsx`, test của Settings.
- Test cũ được phép sửa theo plan: `useAppUpdate.test.tsx`, `AppUpdateToast.test.tsx`: case toast tiến độ → không còn toast (Q15); `UpdateSection.test.tsx`: case View on GitHub → nút Detail (Q14).

## Checklist verifier
- [ ] package Go `internal/modules/update`; binding `UpdateStateOutput.notes`.
- [ ] coverage include: các file FE ở F1–F3.
- [ ] `frontend/package.json` không thêm dependency.

## Verify Playwright
Giả lập trạng thái bằng `window._wails.dispatchWailsEvent({ name: 'update:state-changed', data })` với `supported: true` trong `data` (hàm có sẵn trong `@wailsio/runtime`).

| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-APU-01 | R15 | Phát `downloading` 10% → 60% → nút quay bên trái Settings ở S3 và SQL, tooltip có phiên bản, không có toast; bấm → tiến độ chạy; Esc đóng | auto-ui | không cần |
| VF-APU-02 | R15 | Phát `ready` → icon đổi, khung có Install; bấm → hộp xác nhận, chọn Cancel. Phát `error` sau `downloading` → nút mất, có toast lỗi | auto-ui | không cần |
| VF-APU-03 | R14 | Phát `available` với ghi chú dài có HTML → Settings có Detail; modal hiện đúng nhóm mục, HTML là chữ, cuộn được; đóng → thay đổi chưa Apply còn | auto-ui | không cần |
| VF-APU-04 | R14 | Phát `available` không ghi chú → báo chưa có nội dung, View on GitHub còn; phát `upToDate` → không có Detail | auto-ui | không cần |
| VF-APU-05 | R14, R15 | Bản cài thật: kiểm tra, tải, cài từ nút thanh tiêu đề | manual | không cần |

## Checklist review
- [ ] bất biến: không HTML thô, không mở link ngoài `http:`/`https:`; `MainLayout` không đăng ký state cập nhật.
- [ ] nút chỉ quay ở `downloading`.
- [ ] không được đổi: luồng tải, cài, đổi kênh beta.

## Tiêu chí xong của branch
- [ ] Xem được thay đổi ngay trong app; thấy và cài được bản mới từ thanh tiêu đề.
