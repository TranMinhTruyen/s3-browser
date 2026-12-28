# react-tester — SP-22/mongo_documents — F10, RG-F10-01 — vòng đỏ — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Chế độ: đỏ. Chỉ thêm case, không sửa assert cũ. Không sửa code production.
- vitest (`MongoTree.test.tsx`, `MongoTree.virtual.test.tsx`, `MongoDocumentView.expansion.test.tsx`): trước khi thêm 91/91 PASS; sau khi thêm 18 FAIL (đều là case mới của F10), 97 PASS.
- Console: sạch. Biome: sạch. `tsc`: không báo lỗi ở hai file test đã sửa.
- Không chạy coverage và `s3b-check verify` (chế độ đỏ).
- Case mới đã kiểm với bản nháp tạm làm theo plan: 106/106 PASS; bản nháp đã xoá.

### Test đỏ
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| virtual / mở hết 10.000 document, render và cuộn không mount `ActionIcon`, `Tooltip` khi chưa hover | PERF-F10-02 | FAIL mới |
| MongoTree / hai nút của hàng là `button` thường, nhìn như nút filled; nằm thẳng trong hàng; giữ data attribute và class chỉ-hiện-khi-hover; chỉ hai nút này đổi | F10 | FAIL mới |
| MongoTree / tooltip: hiện sau 300 ms, mất khi rời chuột, hover ngắn thì chờ lại từ đầu, focus bàn phím không hiện | F10 | FAIL mới |
| MongoTree / tooltip đang chờ bị huỷ khi đóng cây hoặc hàng cuộn khỏi cửa sổ; nút thêm biến thành form không để lại tooltip | F10 | FAIL mới |

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F10-01 | MongoTree: nhấn chuột, double click, click giữ nguyên document đang chọn; Enter và Space kích hoạt nút mà không chọn; phím mũi tên và PageUp/PageDown vẫn để trình duyệt cuộn | PASS |
| RG-F10-01 | virtual: sau khi cuộn, nút xoá của hàng mới mount tác động đúng document của nó | PASS |
| RG-F10-01 | Test cũ: node đang sửa vẫn giữ khi cuộn ra ngoài, màu nút và `aria-label`, xoá field không chọn/không vào sửa | PASS |

### File test sửa
- `frontend/src/test/components/display/mongoView/MongoTree.test.tsx`
- `frontend/src/test/components/display/mongoView/MongoTree.virtual.test.tsx`

### Lưu ý cho react-frontend
- Test cần class `rowButton` khai báo trong `MongoTree.module.css`.
- CSS của `.rowButton` (bước 3) không có unit test, plan giao `VF-MGD-08`; đo hiệu năng (bước 5) do react-frontend làm.
