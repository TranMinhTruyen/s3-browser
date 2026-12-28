# Kịch bản verify SP-22/user_bugs

Spec: `verify.spec.mts` (cùng thư mục). Chạy từ `frontend/`:
`E2E_DIR=../sprints/sprint-22/verify/user_bugs node_modules/.bin/playwright test`

## Chuẩn bị
- Docker profile `db` (PostgreSQL, cổng trong `test-env/db/db.env`) cho VF-UBG-03, 04, 06.
- VF-UBG-02 cần MongoDB **không xác thực** (`test-env` bắt buộc mật khẩu). Verifier dựng container tạm, chạy xong thì dừng:
  `docker run -d --rm --name s3b-vf-mongo-open -p 127.0.0.1:10099:27017 mongo:8.0.38`, dừng bằng `docker stop s3b-vf-mongo-open`. Đổi cổng qua `E2E_NOAUTH_MONGO_PORT`. Không có thì case ghi BLOCKED.
- VF-UBG-01 và 05 không cần Docker.

## Case
| Case | Cách chạy | Các bước | Kết quả phải thấy | Ảnh chụp |
|---|---|---|---|---|
| VF-UBG-01 | auto-ui | Chế độ S3, bấm "Add tab" tới đủ 100 tab, bấm thêm lần nữa | Đúng một toast `toast.tabLimit` (max 100), vẫn 100 tab | `out/VF-UBG-01.png` |
| VF-UBG-02 | auto-ui | Tạo profile MongoDB không mật khẩu, double-click → modal Connect, để ô trống, Connect; ngắt; double-click lại | Lần hai nối thẳng (toast Connected), không có dialog | `out/VF-UBG-02.png` |
| VF-UBG-03 | auto-ui | Tạo profile PostgreSQL không lưu mật khẩu, kết nối qua modal, ngắt, double-click lại | Modal Connect mở lại, có ô mật khẩu | `out/VF-UBG-03.png` |
| VF-UBG-04 | auto-ui | Kết nối PostgreSQL, View ERD schema public rồi View ERD schema s3b_a (cửa sổ ERD có 2 tab), ngắt kết nối ở cửa sổ chính, chuyển sang tab 1 rồi quay lại tab 2 | Cửa sổ ERD có không quá một toast lỗi; nếu 0 toast thì phải thấy dòng "The connection is closed. Open this database again in the main window to refresh or edit." (`erd.disconnected`) | `out/VF-UBG-04.png` |
| VF-UBG-05 | auto-ui | Form S3 MinIO, phương thức OIDC, nhập issuer `https://idp.example.com\evil` rồi bấm Create profile, lặp với `http://localhost\evil` | Ô issuer `aria-invalid`, modal không đóng | `out/VF-UBG-05.png` |
| VF-UBG-06 | auto-ui | PostgreSQL: tab SQL, chạy `select pg_sleep(60)`, Cancel, chạy ngay `select 1`; lặp 5 lần | Mỗi lần ô kết quả hiện `1` trong 10 giây, không toast lỗi | `out/VF-UBG-06.png` |

## Cần xử lý
- VF-UBG-04: tab ERD trống chọn hồ sơ + database tự rơi vào schema `public` đã mở nên bị gộp (chỉ còn 1 tab); spec mở thêm schema `s3b_a` từ cửa sổ chính. Ngắt kết nối làm cả hai tab nhận sự kiện mất kết nối nên thường 0 toast kèm dòng "The connection is closed..."; planner (021) chốt đạt khi ≤ 1 toast lỗi, 0 toast thì phải thấy dòng đó. Spec kiểm theo kỳ vọng này.
- VF-UBG-01: 20 lỗi console `<rect>/<line>/<polygon>` Infinity/NaN không do code app mà do spec: đếm tab ngay lúc trang chưa dựng tab mặc định (ra 0) nên bấm dư một lần, hai toast chồng nhau và `annotatedShot` tính hộp viền rỗng (hộp rỗng -> Infinity/NaN, lớp phủ `drawAnnotations` của `frontend/e2e/annotate.ts` vẽ `<rect>/<line>/<polygon>`). Đã sửa spec: chờ tab đầu hiện rồi mới đếm; chạy thử 1 lần, 0 lỗi console. Không lọc lỗi và không sửa `fixtures.ts`. Ngưỡng tab không liên quan (100 tab chạy sạch khi không chụp ảnh lệch).
- VF-UBG-05: selector `aria-invalid` của ô issuer và nút `form.button.createProfile` đã chạy thử, ĐẠT. Form chỉ kiểm tra khi gửi (không khi blur), khớp plan.

## Cách chạy
Từ `frontend/` (Docker profile `db` cho 03, 04, 06):
`E2E_DIR=../sprints/sprint-22/verify/user_bugs node_modules/.bin/playwright test` (thêm `-g VF-UBG-01` để chạy một case).

## Kết quả
| ID | Kết quả | Bằng chứng | Ghi chú |
|---|---|---|---|
| VF-UBG-01 | ĐẠT | out/VF-UBG-01.png | |
| VF-UBG-02 | ĐẠT | out/VF-UBG-02.png | |
| VF-UBG-03 | ĐẠT | out/VF-UBG-03.png | |
| VF-UBG-04 | ĐẠT | out/VF-UBG-04.png | |
| VF-UBG-05 | ĐẠT | out/VF-UBG-05.png | |
| VF-UBG-06 | ĐẠT | out/VF-UBG-06.png | |

Chạy ngày 2026-12-21, log: logs/user_bugs/023-verifier.md
