# react-tester — SP-22/mongo_documents — F6, RG-F6-01 (đỏ) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có
## Cần xử lý
không có
## Kết quả
Chạy hẹp 4 file test: 134 test, 110 PASS, 24 FAIL (đều là case mới F6 hoặc assert cũ được plan cho sửa, fail do assert). Console sạch, biome đã `--write`, tsc không báo lỗi ở 4 file.

### Test đỏ
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `test/common/theme/kindTokens.test.ts`: `declares --ds-kind-<loại>` (7 case) | F6 bước 1 | FAIL mới (chưa có token) |
| `test/pages/sql/navbar/DbTreeRow.test.tsx`: `strokes the <kind> icon with the token of its kind...` (7 case, gồm chữ không tô màu) | F6 bước 2, tiêu chí xong | FAIL mới |
| cùng file: `colours a MongoDB collection like a table`, `colours a Redis database like a database` | F6 bước 2 | FAIL mới |
| cùng file: `keeps the closed/loading database dimmed to 0.5 with the database colour` | F6 bước 2 | FAIL mới |
| cùng file: 3 test cũ `shows a closed/open database...`, `shows a loader...` (đổi `--ds-muted` sang `--ds-kind-database`, giữ assert opacity; đổi tên test "muted icon" thành "database-coloured icon") | F6, "Test cũ được phép sửa" | FAIL mới |
| `test/pages/s3/bucket/BucketItem.test.tsx`: `strokes the icon of an accessible/inaccessible bucket...` | F6 bước 3 | FAIL mới |
| `test/pages/s3/object/ObjectItem.test.tsx`: `strokes the folder icon with the group colour...` | F6 bước 3 | FAIL mới |
| cùng file: `adds no icon to a file row...` | F6 "Không được làm" | PASS (giữ hành vi) |

### Kịch bản hồi quy
| Mã | File / tên test | Kết quả |
|---|---|---|
| RG-F6-01 | `DbTreeRow.test.tsx`: `keeps the classes of a <kind> row, whose selected state forces the icon to the text colour` (7 case) | PASS trên code hiện tại |

Không có case PERF cho F6. Giá trị màu thật kiểm ở VF-MGD-11.
