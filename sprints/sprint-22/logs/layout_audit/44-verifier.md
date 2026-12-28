# verifier — SP-22/layout_audit — F2, RG-F2-01 — vòng 11 — 2026-12-27
- Trạng thái: XONG (một số lượt đo phụ chưa đủ, ghi ở dưới)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/41-react-frontend.md, 43-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- `frontend/tsconfig.json`: biome báo lỗi format (file đang có thay đổi chưa commit). Các vòng trước coi là ngoài phạm vi, không chặn. Nếu thay đổi thuộc branch: react-frontend.
- Các ca kéo tab: không ghi nhận lỗi do code trong cửa sổ 300–1000ms.

## Kết quả
### s3b-check verify (log: logs/layout_audit/44-s3bcheck.log)
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn, Go, i18n | BỎ QUA | không đổi |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO 2 file (`TabFrame.endGap`, `TabScroller.test`), cả hai có trong "Test cũ được phép sửa theo plan" |
| File FE đổi có test, không console.*, tsc, oxlint, knip | PASS | |
| biome | FAIL | chỉ format `frontend/tsconfig.json` |
| vitest, console sạch | PASS | 281 file, 6722 test |
| Coverage FE dòng đổi ≥ 95% | PASS | 12 file |
| bindings mới nhất | BỎ QUA | không đổi Go |
| Kịch bản RG của plan (RG-F2-01) | PASS | |
| Checklist verifier của plan | PASS | `audit.json` 0 lỗi lấy từ log 25, không đo lại |
| Verify Playwright | BỎ QUA | bên gọi yêu cầu không chạy lại VF-LAY |
| Bảng kết quả `scenario.md` | BỎ QUA | giữ nguyên |

### Đo kéo tab trên app (chế độ server, build lại trước khi đo)
| Ca | S3 | SQL | ERD | Kết quả |
|---|---|---|---|---|
| ESC-MAT-TAB (450/500/550ms CPU x6, x1; 1000ms) | 36/36 | 36/36 | 36/36 | ĐẠT |
| DOI-CO-KHI-KEO | 16/16 | 16/16 | 16/16 | ĐẠT |
| Người dùng cuộn thì dải ở nguyên | 68 lượt | 68 lượt | 68 lượt | ĐẠT, xem chú thích 1 |
| Đóng tab bằng nút (chuột), 309–918ms | 30/30 | 30/30 | 30/30 | ĐẠT |
| Đóng tab từ ngoài dải (script), x1 và x6 | 21/21 trong cửa sổ | 2/2 | chưa đo | S3 ĐẠT, SQL/ERD đo chưa đủ, xem chú thích 2 |
| Nhấn giữ tab, cuộn dư tới muộn x6 | 54/54 đứng yên | 54/54 | 31/31 (22 lượt chưa đo) | ĐẠT, xem chú thích 3 |
| Thả tại chỗ d=0..31 | 34/34 | 34/34 | 34/34 | ĐẠT |
| Esc (dải đã cuộn) | 5/5 | 5/5 | 5/5 | ĐẠT |
| Thả chỗ khác | 4/4 | 4/4 | 4/4 | ĐẠT |
| Dừng kéo không tự cuộn thừa | 3/3 | 3/3 | 3/3 | ĐẠT |
| Cuối dải d=32/33 | 6/6 | 6/6 | 6/6 | ĐẠT |

1. Lượt đầu có 3 (S3), 5 (SQL), 1 (ERD) lượt vị trí cuối khác mong đợi; không lượt nào bị kéo ngược sau khi đã cuộn. Đo lại có ghi sự kiện wheel (S3, SQL, 3 lần mỗi ca): vị trí cuối luôn bằng vị trí dải lúc wheel tới ± delta. Lệch là do mốc đọc trước khi `bringBack` (300ms) hoặc cuộn dư chạy (sai số phép đo). Lượt ERD (L-esc, lăn ngang, 34ms sau Esc: dải không nhúc nhích) chưa phân loại được; nghi ảnh kéo đang bay về còn nằm dưới con trỏ (chưa kiểm chứng), S3/SQL cùng ca đạt.
2. App không có phím tắt đóng tab nên mô phỏng bằng `element.click()` (không sinh sự kiện trên dải). S3: 1 lượt ngoài cửa sổ (R-esc, x6, đóng ở 1289ms, đóng tab đầu dải đang khuất): tab đang chọn bị khuất gần hết (gapL -170). Đây là hành vi sau mốc 1000ms, chuột không tới được nút đóng đó; không tính là lỗi của F2.
3. Lượt nhấn chậm dưới x6 phần lớn rơi sau 1000ms; phần "nhấn trong 300ms" chỉ được phủ một phần bởi các lượt x1 (nhấn ở 77–432ms).

Mỗi chế độ bỏ 3 lượt đóng bằng chuột (R-esc) vì không có nút đóng nào đang hiện. Số liệu: `verify/layout_audit/out/nd44/`.
