# code-reviewer — SP-20/sql_file_io — B12–B14, F10–F15 — vòng 1 — 2026-12-02
- Trạng thái: XONG (CHƯA ĐẠT: C1, C2)
- Phản hồi log: 001-go-backend.md, 002-go-tester.md, 003-react-frontend.md, 004-react-tester.md, 005-verifier.md

## Cần xử lý

### 1. Danh sách phát hiện

Không có phát hiện `critical`/`high`. Đã đọc toàn bộ file Go/FE đổi và nơi gọi (`submodule_native_mng.go`, `bucket/submodule_uploader_drop.go`, `modalUtils.ts`, nice-modal `show/hide/remove`, Mantine `use-transition`, `ActionIcon`/`Button` wrapper, `SqlEditor`, `useSqlTabPersistence`, runtime Wails `window.js`, `messageprocessor_call.go`). Đã kiểm và **không** thấy lỗi ở các điểm bên gọi yêu cầu:
- Đóng tab: thứ tự `canClose` → `isTableDirty` (C000012 nguyên văn) → `isTabUnsaved` → `confirmClose`; tab nháp rỗng/khoảng trắng đóng đồng bộ; `closeProfileTables`, `clearProfile`, `reset` không hỏi; tab đang chạy query không bị chặn (chọn "Không lưu" → `removeTab` → `CloseDbTab` như cũ).
- Kéo thả S3: listener `main.go` gọi bucket trước, db sau; ở S3 gốc `AppShell` không có thuộc tính; `handleDrop` của bucket bỏ qua vùng không có `data-tab-id` (`dropFiles` tabID rỗng); db chỉ phát khi `data-drop-kind="sql"`. Runtime Wails lấy `closest('[data-file-drop-target]')` và gửi toàn bộ attribute, nên vùng S3 (`TabDetail`, `UploadPickerModal`) vẫn là đích gần nhất khi ở S3.
- Race/stale: `openFiles` kiểm lại trùng/giới hạn sau `await`; `runSave` chỉ `set` khi tab còn; `reopenTab` kiểm `file.path` sau `await` và đặt `query` trước khi `SqlTabDetail` `dispatch` (editor uncontrolled, `initialDoc` chỉ lúc mount, nội dung Rust đã chuẩn hoá `\n` nên `setQuery` bỏ qua, `dirty` giữ `false`); `busyTabs` xoá trong `finally`. Hiện lại `SqlFileChoiceModal` ngay sau khi modal cũ `hide()` (đóng tab → Lưu → conflict) an toàn: Mantine `clearAllTimeouts` khi `opened` bật lại nên `onExitTransitionEnd`/`remove` cũ không chạy, nice-modal tạo promise mới.
- Không rò nội dung file: Go chỉ log `err` (mã + message Rust), không log request; args/result của Wails đã bị che `[redacted]` (R4, PR #55).
- Phím tắt: CodeMirror không bind `Mod-o`/`Mod-s`; `Ctrl+Alt` (AltGr) bị loại; lặp phím bị chặn bởi `busyTabs`/`dialogOpen`.
- Hiệu năng 10 MB: `setQuery` chỉ ghi `file.dirty` ở lần gõ đầu (sau đó `tabList` giữ tham chiếu); `ReadSqlFile` chuyển raw; nhãn tab dùng selector boolean. Chi phí `doc.toString()`/`serializeTabs` mỗi phím là D22 (chấp nhận, đo tay).

### C1 [medium] `SqlTabDetail` select nguyên object `file`
- Vị trí: [SqlTabDetail.tsx:40](frontend/src/pages/sql/components/SqlTabDetail.tsx#L40), dùng ở dòng 227-228.
- Vấn đề: `useSqlTabStore(s => s.tabList[tabId]?.file)` select cả object, trái quy ước "Selector hẹp... không bao giờ select nguyên object" (`docs/conventions/frontend.md` mục Store). Component chỉ dùng `encoding` và `bom`, nhưng object `file` đổi tham chiếu mỗi lần `dirty` bật (lần gõ đầu sau mở/lưu), mỗi lần lưu (`stamp`) nên `SqlTabDetail` (component lớn nhất của tab) render lại vô ích. Plan F13 bước 4 chỉ định selector này; plan lệch quy ước nên vẫn ghi.
- Kịch bản: mở file, gõ 1 ký tự → `SqlTabDetail` render lại 1 lần chỉ vì `dirty`; `Ctrl+S` → render lại thêm 1 lần vì `stamp`/`dirty`. Sau sửa: 0 lần cho cả hai (encoding/BOM không đổi).
- Phương án sửa:
  1. Thay dòng 40 bằng hai selector primitive:
  ```ts
  // trước
  const file = useSqlTabStore(s => s.tabList[tabId]?.file);
  // sau
  const fileEncoding = useSqlTabStore(s => s.tabList[tabId]?.file?.encoding ?? null);
  const fileBom = useSqlTabStore(s => !!s.tabList[tabId]?.file?.bom);
  ```
  2. Truyền `fileEncoding={fileEncoding}`, `fileBom={fileBom}` cho `SqlTabActionBar` (bỏ `file?.encoding ?? null`, `!!file?.bom`).
- Test cần thêm/sửa: `SqlTabDetail.file.test.tsx` giữ nguyên các case encoding (nhãn `Shift_JIS`, `UTF-8 with BOM`, nút tắt ở tab nháp) phải pass; không cần case mới.
- Tiêu chí xong: grep `tabList\[tabId\]\?\.file\)` trong `SqlTabDetail.tsx` không còn; vitest `SqlTabDetail*.test.tsx` pass, coverage file ≥ 95%.
- Agent sửa: `react-frontend` (+ `react-tester` chạy lại test liên quan)

### C2 [medium] chưa xác minh: chưa kiểm 3 cỡ/7 ngôn ngữ; footer `SqlFileChoiceModal` size `md` có thể cắt chữ ở ru/de
- Vị trí: [SqlFileChoiceModal.tsx:22](frontend/src/pages/sql/modals/fileChoice/SqlFileChoiceModal.tsx#L22) (`size = 'md'`), footer dòng 71-81; [SqlTabActionBar.tsx:81-170](frontend/src/pages/sql/components/SqlTabActionBar.tsx#L81); [SqlTabLabel.module.css](frontend/src/pages/sql/components/SqlTabLabel.module.css).
- Vấn đề: log 003 ghi "Cỡ giao diện: chưa xem tay" (quy ước rem/3 cỡ yêu cầu kiểm và ghi). Ước lượng footer modal xung đột "deleted" (3 nút `sm`, padding ngang 2×1.125rem, `wrap="nowrap"`): ru `Отмена` + `Сохранить как` + `Сохранить по тому же пути` ≈ 473px ở root 16px, de `Abbrechen` + `Speichern unter` + `Am selben Pfad speichern` ≈ 478px, trong khi modal `md` = 440px trừ padding 16px ≈ 424px. Vì mọi kích thước đều theo rem nên tỉ lệ giống nhau ở cả 3 cỡ: nút bị wrapper `Button` cắt ellipsis (không tràn, nhưng nhãn hành động chính không đọc được). Plan F12 chỉ tính nhãn `en` (`Save to same path`). Toolbar ở 1024 px cỡ large và chấm chưa lưu cũng chưa ai xem.
- Kịch bản: ngôn ngữ ru, mở file, xoá file bằng Explorer, `Ctrl+S` → modal "Сохранить по тому…" bị cắt (dự kiến, cần đo).
- Phương án sửa:
  1. Đo bằng Playwright (hoặc xem app dev) ở root 14/16/18px với ngôn ngữ `ru`, `de` cho cả 2 biến thể modal (`closeMessage`, `deletedMessage`): so `scrollWidth > clientWidth` của `.label` từng nút.
  2. Nếu bị cắt: đổi mặc định `size = 'md'` thành `size = 'lg'` (620px, token rem của Mantine) ở `SqlFileChoiceModal.tsx` dòng 22. Không đổi `ConfirmModal`.
  3. Đồng thời xem toolbar ở cửa sổ 1024px cỡ large (nút encoding xuống dòng sát phải, không cắt chữ) và chấm cam tròn đều ở 3 cỡ; ghi kết quả vào log của agent.
- Phương án khác: cho footer `wrap="wrap"` — lệch quy ước footer modal (`wrap="nowrap"`), không chọn.
- Test cần thêm/sửa: không cần test mới (jsdom không đo được chữ); `SqlFileChoiceModal.test.tsx` vẫn pass.
- Tiêu chí xong: log agent ghi số đo 3 cỡ × (en, ru, de) cho modal và toolbar, không nút nào bị cắt ở modal; nếu đổi size thì test modal pass.
- Agent sửa: `react-frontend`

- B1 [low] [sqlTabStore.ts:150](frontend/src/pages/sql/stores/sqlTabStore.ts#L150): đóng tab trong lúc tab đó đang lưu (`busyTabs`) rồi chọn "Lưu" → `saveTab` trả `false` im lặng, tab không đóng, không phản hồi → chấp nhận được (hiếm); nếu muốn thì bỏ qua. Agent: `react-frontend`
- T1 [low] (ngoài diff branch này, có từ #59) [text.rs:247](rust/crates/s3b_file/tests/unit/text.rs#L247): doc `iso_2022_jp_lines` ghi "encoding_rs không mã hoá được" là sai (`encoding_rs-0.8.44/src/iso_2022_jp.rs:462` có `Iso2022JpEncoder`, `output_encoding()` của ISO-2022-JP là chính nó); literal chứa byte ESC (0x1B) và xuống dòng thô trong chuỗi (dòng 250, 254-255, cả `ASCII_LINE` dòng 239-240) khó đọc → sửa comment thành "ISO-2022-JP dựng tay từ EUC-JP bỏ bit cao (tương đương `ISO_2022_JP.encode`)" hoặc dùng thẳng `ISO_2022_JP.encode(...)`, và viết `b"\x1b$B"`, `b"\x1b(B\n"`, `"SELECT 1;\n"`. Không chặn. Agent: `rust-tester`

### 2. Kế hoạch sửa
1. react-frontend: C1, C2 (đo 3 cỡ × en/ru/de; đổi `size` modal nếu bị cắt)
2. react-tester: chạy lại `SqlTabDetail*.test.tsx`, `SqlFileChoiceModal.test.tsx` (+ coverage 2 file) sau C1/C2
Cần người dùng quyết trước: không có
Bỏ qua được (low, không chặn): B1, T1 (T1 thuộc crate `s3b_file`, nếu sửa thì `rust-tester` ở branch/PR riêng hoặc sprint sau)

## Kết quả

### Đối chiếu plan
- B12–B14, F10–F15: đủ, khớp "Bước thực hiện" và §11.4 (tên method/model/json tag, `DBE018`–`DBE022`, `C000016`–`C000017`, 20 key `sqlTab`, event `db:sql-files-dropped`, `SqlTabItem.file` omitempty). Lệch nhỏ chấp nhận: `SqlFileChoice` không export (knip); `ChevronDown` dùng size mặc định `lg` của wrapper (đúng plan).
- Checklist review: các bất biến Go (`context.Background()` + `fileFail`, `Loaded()` chỉ `s3b_db`, `statFiles` rỗng không nạp DLL, raw không unmarshal, `MarshalJSON` chỉ trong file `!wailsgen`, bucket không đổi, listener bucket → db) đúng; bất biến FE đúng; file "không được đổi" không bị đổi (`git status`).
- RG đã đọc lại: RG-B13-01, RG-F11-01..11, RG-F13-01..02, RG-F14-01, RG-F15-01..03 đúng trong code; test của tester assert đúng mong đợi cũ (ví dụ RG-F11-01 kiểm đóng đồng bộ, không modal, `CloseDbTab` 1 lần).

### Vấn đề có sẵn
- `internal/modules/db`: build ngoài Windows đã hỏng trước branch (`nativeCaller` chỉ khai báo ở `native_windows.go`); branch thêm một tham chiếu nữa (`fileDllName` ở `module.go:115`). Tiêu chí B12 `GOOS=linux go vet` không đạt được vì lý do này (log 001).
- Wails `messageprocessor_call.go:126-131` vẫn `json.Marshal` args/result mỗi binding call (Rủi ro 27): `ReadSqlFile`/`SaveSqlFile` 10 MB thêm một lần marshal ~10 MB mỗi lời gọi.
- `useSqlTabPersistence.ts` gọi `serializeTabs()` mỗi lần store đổi (mỗi phím) và `JSON.stringify` mỗi 500 ms (D22, Rủi ro 54).

### Cần cập nhật CLAUDE.md / docs/conventions
- Theo D24: `docs/conventions/go.md` (mục "Chọn Go hay Rust": thao tác file nặng thêm method ở `s3b_file.dll`; mục Cấu trúc: `modules/db` nạp 2 DLL, `loadDll`, `fileFail`), `docs/conventions/rust.md` (workspace 3 crate). Agent không tự sửa.

Kết luận: CHƯA ĐẠT (chặn bởi C1, C2)
<!-- end -->
