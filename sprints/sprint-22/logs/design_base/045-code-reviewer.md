# code-reviewer — SP-22/design_base — F1–F6, RG-F* — vòng 1 — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

Phạm vi: `git diff 555d1aef HEAD -- frontend .agents .codex` (HEAD `2f843cfb`), snapshot `review-1.diff`. Chỉ đọc code; reviewer không chạy vitest, lint, build.

## Cần xử lý

### Q1 [medium] Ba file harness tạm bị commit vào repo
- Vị trí: [harness-tmp.html](../../../../frontend/harness-tmp.html), [harness-tmp.tsx](../../../../frontend/harness-tmp.tsx), [vite.harness-tmp.config.ts](../../../../frontend/vite.harness-tmp.config.ts) (vào từ commit `82bfda19`).
- Vấn đề: log `001-react-frontend.md` dòng 24 ghi đây là "File TẠM trong repo phải xoá khi xong", nhưng chưa xoá. Ngoài `sprints/`, chỉ `harness-tmp.html` trỏ tới `harness-tmp.tsx`; không script, config, test nào dùng. Không có secret (chỉ cổng localhost).
- Kịch bản: merge vào `staging` thì code dựng thử nằm trong repo, không ai dùng, không test, không nằm trong `include` của `tsconfig.json`.
- Phương án sửa: xoá cả ba file. Không sửa file nào khác.
- Phương án khác: không có.
- Test cần thêm/sửa: không cần.
- Tiêu chí xong: `git ls-files frontend | grep harness-tmp` rỗng; `git grep -n harness-tmp -- . ':!sprints'` rỗng; tsc, biome, oxlint, knip đạt.
- Agent sửa: `react-frontend`.

### T1 [medium] RG-F3-01 ghi PASS nhưng không test nào kiểm tên của dialog
- Vị trí: [ModalHeader.test.tsx:29](../../../../frontend/src/test/components/modals/header/ModalHeader.test.tsx#L29) và suite của 19 modal; kết quả PASS ghi ở `006-react-tester.md:23`, `008-react-tester.md:18`.
- Vấn đề: plan yêu cầu "mọi modal, render, tìm `role="dialog"` theo tên, tên dialog đúng bằng tiêu đề cũ". Grep `ByRole('dialog'` trong `src/test` chỉ ra 11 chỗ (3 file), chỗ nào cũng không có `name`. Production hiện đúng (`Modal.Title` nối `aria-labelledby`), chỉ thiếu test giữ.
- Kịch bản: ai đó thay `Modal.Title` bằng `Title` trong `ModalHeader`, dialog mất tên với trình đọc màn hình, mọi test vẫn xanh vì heading vẫn còn.
- Phương án sửa:
  1. `ModalHeader.test.tsx`, case đầu, thêm: `expect(screen.getByRole('dialog', { name: 'Profile details' })).toBeInTheDocument();`. Case có icon thêm cùng assert, để chắc icon không lẫn vào tên.
  2. Trong suite sẵn có của mỗi modal, ở một case đã mở modal, thêm `expect(await screen.findByRole('dialog', { name: '<tiêu đề>' })).toBeInTheDocument();`. Tiêu đề tiếng Anh:
     - `BucketPolicyModal` "Bucket permission"; `CreateBucketModal` "Create bucket"; `DeleteBucketModal` "Delete bucket"
     - `ConnectModal` "Connection Profile"; `MfaCodeModal` "Renew credentials"
     - `DeleteConfirmModal` "Delete files"; `DeleteResultModal` "Delete result"; `HistoryModal` "Download history"
     - `ExportProfileModal` "Export profile"; `ImportPasswordModal` "Import profile"
     - `UploadLimitModal` "Choose files to upload"; `UploadPickerModal` "Upload files"
     - `SettingModal` "Settings"; `UnsavedSettingModal` "Unsaved settings"; `CreateForeignKeyModal` "New Foreign Key"
     - `ConfirmModal`: `title` mà case truyền vào; `SqlFileChoiceModal`: `title.warning` của `confirmModal.json` ("Warning")
     - `DbProfileModal`: `title.create`/`title.edit`/`title.connect` của `dbProfileModal.json`; `DateTimePickerModal`: `picker.date`/`picker.time`/`picker.dateTime` của `tableStructure.json`
  3. Không đổi assertion cũ, không sửa production.
- Phương án khác: chỉ làm bước 1. Rẻ hơn nhưng không giữ được việc từng modal truyền đúng tiêu đề, và không đúng chữ "mọi modal" của plan.
- Tiêu chí xong: mỗi modal trong 19 modal có ít nhất một assert `role="dialog"` kèm `name`; các suite đó pass.
- Agent sửa: `react-tester`.

### T2 [medium] RG-F2-02 thiếu phần "cửa sổ tiến độ còn" khi đổi chế độ
- Vị trí: [MainLayout.test.tsx:152](../../../../frontend/src/test/components/layouts/MainLayout.test.tsx#L152), [MainLayoutSql.test.tsx:7](../../../../frontend/src/test/components/layouts/MainLayoutSql.test.tsx#L7).
- Vấn đề: plan yêu cầu đổi S3 → SQL → S3 thì hai workspace vẫn mount và cửa sổ tiến độ còn. `MainLayoutSql.test.tsx` kiểm hai workspace nhưng mock `DownloaderWindow`/`UploaderWindow` thành `<div />` rỗng. `MainLayout.test.tsx` chỉ kiểm hai cửa sổ này lúc mới render ở S3. Production đúng ([MainLayout.tsx:188](../../../../frontend/src/components/layouts/MainLayout.tsx#L188) render cả hai không điều kiện).
- Kịch bản: F2 vừa thêm điều kiện `mode === 'S3'` cho nút lịch sử; nếu sau này điều kiện đó bọc nhầm cả cửa sổ tiến độ, tiến độ upload biến mất khi sang SQL mà test vẫn xanh.
- Phương án sửa: trong `MainLayout.test.tsx` (đã mock ra chữ "downloader window"/"uploader window") thêm case:
  ```tsx
  it('keeps both workspaces and the transfer windows mounted across S3 -> SQL -> S3', async () => {
    renderLayout();
    const s3 = await screen.findByText('s3 workspace');
    const uploader = screen.getByText('uploader window');
    const downloader = screen.getByText('downloader window');
    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));
    const sqlWorkspace = await screen.findByText('sql workspace');
    expect(screen.getByText('uploader window')).toBe(uploader);
    expect(uploader).toBeVisible();
    expect(downloader).toBeVisible();
    await userEvent.click(screen.getByRole('radio', { name: 'S3' }));
    expect(screen.getByText('s3 workspace')).toBe(s3);
    expect(screen.getByText('sql workspace')).toBe(sqlWorkspace);
    expect(screen.getByText('uploader window')).toBe(uploader);
    expect(screen.getByText('downloader window')).toBe(downloader);
  });
  ```
- Phương án khác: dựng `UploaderWindow` thật với item đang chạy như chữ plan. Nặng hơn; điều kiện hiển thị theo item thuộc suite của `UploaderWindow`.
- Tiêu chí xong: case mới pass; bọc thử `<UploaderWindow />` bằng `mode === 'S3'` thì case đỏ (thử rồi hoàn lại).
- Agent sửa: `react-tester`.

### Mức low
- Q2 [low] [WindowControls.module.css:1](../../../../frontend/src/components/layouts/window/WindowControls.module.css#L1): comment nói rule ưu tiên cao hơn hover của `.ds-nav .ds-quiet`, thực tế hai selector bằng nhau (0,5,0); nền đỏ thắng nhờ CSS này nạp sau `design.css` (suy từ cách chia chunk; VF-DSB-01 đã đạt ở vòng 042) → đổi `.close.close:global(.ds-quiet)` thành `.close.close.close:global(.ds-quiet)`, giữ phần còn lại và comment. Agent: `react-frontend`.
- Q3 [low] [modalLayout.ts:1](../../../../frontend/src/components/modals/modalLayout.ts#L1): comment còn ghi header "padding 8px*2 + nút đóng 28px" → sửa thành "Header (cao tối thiểu 2.75rem = 44px)"; tổng vẫn 98px, giữ hằng `6.5rem`. Agent: `react-frontend`.

### Kế hoạch sửa
1. `react-tester`: T1, T2 (chỉ test, độc lập với code).
2. `react-frontend`: Q1, Q2, Q3 (có thể chạy song song, không trùng file với bước 1).
3. `verifier`: chạy lại vitest cho suite đã sửa, tsc, biome, oxlint, knip; kiểm lại VF-DSB-01 sau Q2 (nút đóng đỏ khi rê chuột).

### Báo cho planner
1. `UpdateSection`, F5.5: plan chỉ nêu dòng 61 (`viewRelease`). Nay `viewRelease` là `ds-pill outline`, còn `check`, `download`, `install` cạnh nó ([UpdateSection.tsx:55](../../../../frontend/src/components/modals/setting/UpdateSection.tsx#L55)) vẫn là nút Mantine mặc định không `ds-pill`, trong khi `plan.md` §4 nói nút phụ trong Settings là `ds-pill outline`. Lựa chọn: (a) đề xuất: `check` `ds-pill outline`, `download`/`install` `ds-pill filled`; (b) giữ nguyên, ghi ngoại lệ vào plan.
2. `UnsavedSettingModal`: agent đổi `size` mặc định `'sm'` → `'lg'` ([UnsavedSettingModal.tsx:15](../../../../frontend/src/components/modals/setting/UnsavedSettingModal.tsx#L15)); plan không nêu và log không giải thích. Có thể để ba nút không wrap đủ chỗ với bản dịch dài (chưa xác minh). Lựa chọn: (a) đề xuất: chấp nhận và ghi vào plan; (b) trả về `'sm'`, khi đó phải kiểm nhãn nút ở 7 ngôn ngữ.
3. Hai file ngoài danh sách của task: `AuthOidcFields.tsx` (nút huỷ đăng nhập thành outline), `DeleteKeyList.tsx` (viền, chữ lỗi dùng token). Hợp `plan.md` §4 và F6, log 001 có giải thích. Đề xuất: bổ sung vào danh sách file của plan, không sửa code.
4. `frontend/package.json`: script `e2e` đổi từ `playwright test` sang `node ./node_modules/@playwright/test/cli.js test` (commit `82bfda19`), plan không nêu. Lệnh tương đương, không ảnh hưởng app. Đề xuất: chấp nhận và ghi lý do vào plan; phương án khác: trả về lệnh cũ.

### Cần người dùng quyết
- Không có.

## Kết quả

### Đối chiếu plan
| Mục | Kết quả |
|---|---|
| F1 token, import `design.css` | khớp |
| F2 `MainLayout`, `WindowControls`, `CloseButton`, `ErdApp` | khớp |
| F3 `ModalHeader` (chữ ký, bố cục) | khớp |
| F4 19 modal | khớp; không thấy đổi luồng, validate, IPC, store |
| F5 | khớp chữ plan; điểm hở ở "Báo cho planner" 1 |
| F6 | code khớp; phần ảnh thuộc verifier |
| RG-F2-02, RG-F3-01 | hành vi còn giữ trong code, test yếu hơn plan (T2, T1) |
| RG-F4-05, RG-F5-02, RG-F5-03, case mới F2/F3/F4 | test assert đúng yêu cầu |

- Test bị sửa trong `82bfda19` đều nằm trong danh sách plan cho phép và không giảm assertion.
- `WarningIcon`, `ConnectModal.auth`, `ExportProfileModal`, `sqlFormat` (test), `knip.json`, xoá `App.css` là của `c9e17b99` (PR #78), không phải của branch; đọc qua, assertion giữ nguyên.
- `.agents/**`, `.codex/**`: quét theo mẫu, không thấy secret hay đường dẫn máy cá nhân.
- Kết quả vitest/lint/coverage lấy từ `042-verifier.md`, không phải reviewer chạy.

### Vấn đề có sẵn
- Không có mục nào cần xử lý trong branch này.

### Cần cập nhật CLAUDE.md
- Không có.

**Kết luận: CHƯA ĐẠT** — 3 `medium` (Q1, T1, T2), 2 `low` (Q2, Q3), 4 mục "Báo cho planner". Không có `critical`/`high`; không tìm thấy bug hành vi trong code production.
<!-- end -->
