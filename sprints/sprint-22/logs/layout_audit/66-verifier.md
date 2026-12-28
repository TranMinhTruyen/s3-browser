# verifier — SP-22/layout_audit — V4 (tái hiện, chẩn đoán gutter lệch khi đổi cỡ chữ editor) — vòng 1 — 2026-12-28
- Trạng thái: XONG (đã tái hiện; không chạy lại verify, không sửa code/test/scenario)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- **V4-1 (Cao), agent nhận: react-tester (test tái hiện) rồi react-frontend (sửa).** Gutter số dòng giữ chiều cao dòng cũ sau khi đổi cỡ chữ editor, khi tài liệu ngắn hơn khung editor.
  - Vị trí: `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx:67-72` (`useEditorFontSize` chỉ gọi `viewRef.current?.requestMeasure()`). Cùng cơ chế ở `:187-190` (đổi cỡ giao diện).
  - Sửa (đề xuất, chưa chạy thử): buộc CodeMirror đo lại bằng API công khai. `@codemirror/view` đặt `setMustMeasure()` khi facet `EditorView.theme` đổi (`dist/index.js:8304-8305`), nên có thể để một `Compartment` chứa theme phụ thuộc cỡ chữ và `reconfigure` sau khi đã đặt biến CSS. Không dùng field private `viewState.mustMeasureContent`. `requestMeasure()` đơn thuần không đủ.

### Hành vi cần đạt (cho react-tester)
1. Tài liệu `select\n  *\n\nfrom\n  events`, editor cao hơn nội dung. Đổi cỡ chữ 14 -> 32: không gõ, không cuộn, không đổi kích thước cửa sổ, mỗi `.cm-lineNumbers .cm-gutterElement` (bỏ phần tử ẩn) có `top` và `height` bằng `.cm-line` tương ứng (sai số <= 1.5px; ở 32px là 44.8px).
2. Chiều ngược 32 -> 14 cũng khớp (19.6px).
3. Đúng cho mọi lối đổi cỡ: ô trên toolbar (Enter, chọn trong danh sách), Ctrl+lăn chuột, Ctrl+= / Ctrl+- / Ctrl+0, và đổi từ tab khác rồi quay lại.
4. Không tạo lại view: giữ nội dung, vùng chọn, undo.
- jsdom không có layout nên không đo được chiều cao. Unit test nên kiểm cơ chế: sau khi `sqlEditorFontSize` đổi, view nhận một transaction làm facet `EditorView.theme` đổi (`update.startState.facet(EditorView.theme) !== update.state.facet(EditorView.theme)`), đúng điều kiện CodeMirror dùng để đo lại. Nếu react-frontend chọn cơ chế khác thì test phải theo cơ chế đó. Hành vi 1 đo thật được bằng e2e (đọc DOM trước mọi lần chụp ảnh).

## Kết quả

### Tái hiện (chế độ server, Chromium, 1920x1080, không cần hồ sơ DB)
Build lại bằng `bun run --cwd frontend e2e:build` trước khi đo (exe cũ 13:12 cũ hơn commit HEAD). Số đo lấy 0.7 giây sau thao tác, trước khi chụp ảnh.

| Bước | Lỗi | Gutter / dòng chữ |
|---|---|---|
| Đang mở tab, đổi 14 -> 32 (ô toolbar Enter) | CÓ | 19.6 / 44.8 |
| Chọn 32 trong danh sách | CÓ | 19.6 / 44.8 |
| Ctrl+lăn chuột tới 32 | CÓ | 19.6 / 44.8 |
| Đổi 32 -> 14 (sau khi gutter đã đúng ở 32) | CÓ | 44.8 / 19.6 |
| Cỡ giao diện small hoặc large (nạp lại trang), rồi đặt 32 | CÓ | 16.8 hoặc 23.8 / 44.8 |
| Đang mở 2 tab, đổi cỡ ở tab 2 | CÓ ở tab 2 | 19.6 / 44.8 |
| Chuyển sang tab 1 (ẩn lúc đổi cỡ) | không | khớp |
| Nạp lại trang với cỡ 32 đã lưu; mở tab mới với cỡ 32 | không | khớp |
| Tài liệu 80 dòng (dài hơn khung), đổi 14 -> 32 | không | khớp |
| Đổi cỡ giao diện medium -> large khi đang mở, cỡ editor mặc định | không | khớp (23.8) |

Phím Ctrl+= / Ctrl+- chưa đo riêng (đi cùng `changeSqlEditorFontSize` với Ctrl+lăn).

### Có tự hết không
- Không hết khi: chờ 5 giây, di chuột, click, lăn chuột trên tài liệu ngắn (không có gì để cuộn), gọi `requestMeasure()` lại.
- Hết khi: gõ ký tự, Enter, đổi kích thước cửa sổ, chuyển sang tab khác rồi quay lại (suy từ cơ chế và ca tab ẩn), đôi khi khi di chuyển con trỏ (ArrowUp).
- Lưu ý khi viết e2e: `locator.screenshot()` và `page.screenshot()` làm CodeMirror đo lại, ảnh chụp ra đã khớp. Ảnh giữ được lỗi chụp bằng CDP `Page.captureScreenshot`: `frontend/e2e/.run/v66/out/H-bug-32.png` (giống báo cáo của người dùng).

### Nguyên nhân
- CSS không sai: `.cm-gutters` và `.cm-content` cùng computed `32px / 44.8px` (`sqlEditorTheme.ts:10-32`). Sai là chiều cao inline của gutter và height map (`heightOracle.lineHeight` vẫn 19.59).
- `ViewState.measure()` chỉ đo lại dòng khi `refresh || mustMeasureContent || contentDOMHeight != domRect.height` (`dist/index.js:6541`). `.cm-content` cao tối thiểu bằng khung cuộn, nên với tài liệu ngắn chiều cao không đổi khi đổi font. `requestMeasure()` không đặt `mustMeasureContent`. Log hook `measure`: sau khi đổi chỉ có `flags=16` (đổi bề rộng gutter), không có `flags=2` (Height).
- Đây là **thiếu đo lại sau khi đổi font trong code app**, không phải do `@codemirror/view` 6.44.5: dòng điều kiện trên có nguyên ở 6.43.15 và 6.44.3; changelog 6.44.4/6.44.5 không đụng phần này. Chỉ so mã nguồn, không chạy app với bản cũ. `^6.44.3 -> ^6.44.5` nằm trong commit `325b3f34`; diff chưa commit không đổi codemirror.

### Editor khác
- Chỉ có một nơi tạo `EditorView`: `SqlEditor.tsx:120`. Mongo và Redis dùng chung component (chỉ khác ngôn ngữ) nên bị cùng lỗi (kết luận từ code, chưa đo riêng). Không có viewer CodeMirror nào khác cho DDL.
- Hồ sơ Postgres không liên quan: tái hiện được khi chưa có hồ sơ nào.

### File tạm và ảnh
`frontend/e2e/.run/v66/`: `probe.spec.mts`, `probe2.spec.mts`, `probe3.spec.mts`, `diag.spec.mts`, `out/*.json`, `out/*.png`, cùng `frontend/e2e/.run/v66-build.txt`. App e2e đã tắt.
