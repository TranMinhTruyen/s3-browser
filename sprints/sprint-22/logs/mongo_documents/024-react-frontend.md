# react-frontend — SP-22/mongo_documents — F6 — vòng 1 — 2026-12-22
- Trạng thái: XONG (còn 7 test đỏ ở `kindTokens.test.ts`, chờ react-tester sửa test)
- Phản hồi log: `sprints/sprint-22/logs/mongo_documents/023-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
### Test cần tester xem — react-tester
- `frontend/src/test/common/theme/kindTokens.test.ts:6-28` (7/7 FAIL). Test đòi giá trị khai báo ở luật `:root*` là nguyên văn `light-dark(...)`. Không thể đạt: `postcss-preset-mantine` (vitest `css: true` và bản build) luôn viết lại `light-dark()` thành hai luật. Lỗi nhận được: `expected 'var(--mantine-color-red-8)' to be 'light-dark(var(--mantine-color-red-8)…'`.
- Token phải nằm trên `body`, không ở `:root`: với `:root`, luật tối biên dịch thành `[data-mantine-color-scheme='dark'] :root`, không khớp phần tử nào (đã chạy postcss để xác nhận), nên theme tối nhận màu sáng.
- Cách sửa test: sáng = luật có selector `body`; tối = luật có selector `[data-mantine-color-scheme='dark'] body` (nên khớp được cả nháy đơn lẫn nháy kép). Mong đợi sáng `var(--mantine-color-<c>-8)` (group `-9`), tối `var(--mantine-color-<c>-4)`; `--ds-kind-table` = `var(--ds-accent)` ở `body`.
- Tiêu chí xong: 7 case PASS trên code hiện tại, và FAIL nếu token tối không được khai báo cho phần tử khớp được.

### Lưu ý cho orchestrator (quy ước lệch plan)
- `docs/conventions/frontend-ui.md:26` ghi "không có màu trang trí nào ngoài màu nhấn"; F6 (UI-4, UI-8) thêm màu icon theo loại theo plan. Cần người dùng đồng ý trước khi cập nhật doc.

## Thiết kế
- F6: token `--ds-kind-<NodeKind>` trong `design.css` (thêm); `DbTreeRow`, `BucketItem`, `ObjectItem` truyền `color` cho icon (sửa) — vào: `meta.kind`; ra: `stroke` của svg; lỗi: không có.
  Vì sao: tên token trùng `NodeKind` nên không cần map mới; collection MongoDB và database Redis đã có kind `table`/`database`. Token khai báo trên `body` để `light-dark()` của plan biên dịch ra selector khớp được. Ước lượng: +15 dòng, 0 hàm mới.

## Kết quả
- Task đã làm: F6 (bước 1, 2, 3). Không có task không làm được.
- File đã sửa: `frontend/src/common/theme/design.css`, `frontend/src/pages/sql/navbar/DbTreeRow.tsx`, `frontend/src/pages/sql/navbar/DbTreeRow.module.css` (chỉ sửa comment lỗi thời, ngoài danh sách file của plan), `frontend/src/pages/s3/bucket/BucketItem.tsx`, `frontend/src/pages/s3/object/ObjectItem.tsx`. Không đổi locale.
- Test đỏ → xanh: 4 file test F6 127/134 PASS (7 FAIL là `kindTokens.test.ts`, xem trên). `vitest related`: 545/552 PASS, cùng 7 case đó. RG-F6-01 PASS.
- Coverage (`DbTreeRow.tsx`, `BucketItem.tsx`, `ObjectItem.tsx`): statements, branches, functions, lines 100%.
- Đã rà lại: 5/5 file; sửa 2 comment lỗi thời (`DbTreeRow.tsx`, `DbTreeRow.module.css`).
- Dòng chưa có test: không có.
- Function đã sửa: `DbTreeRow`, `BucketItem`, `ObjectRow` (trong `ObjectItem.tsx`).
- Test cũ cần cập nhật theo plan: không có thêm (`DbTreeRow.test.tsx` tester đã sửa).
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (tsc, oxlint, biome, knip, i18n, console PASS; CẢNH BÁO "Test cũ không bị sửa" là các file test của N/F1–F6, F6 chỉ `DbTreeRow.test.tsx`).
- Cỡ giao diện: chỉ đổi màu, không đổi kích thước; chưa xem tay. Giá trị màu thật ở hai theme chờ VF-MGD-11.
