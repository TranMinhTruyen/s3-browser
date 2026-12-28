# 027 verifier — design_workspaces (chạy lại VF-DSW-04, 05 bằng -g)

Code FE không đổi (fe=4028f7aae1de). Spec đã sửa theo log 026. Docker test-env healthy (db, minio, mongo).

## VF-DSW-04 — KHÔNG ĐẠT (spec)
- Hết ReferenceError: chụp được `out/VF-DSW-04-03.png` và ghi được annotation Q2.
- Số đo Q2 (annotation, reporter json):
  - Dải dọc giữa sidebar và vùng tab: x=335, y=45, rộng 2px, cao 1035px, nền rgb(255,255,255) (đặc, không trong suốt), thumb 12x60px nền rgb(255,255,255). `aria-orientation="horizontal"` (đúng như plan ghi).
  - "Dải ngang" mà spec tìm theo hình học: x=5, y=92, rộng 325.34 x cao 1, nền rgba(0,0,0,0), không thumb. Vị trí nằm trong sidebar nên đây là một Divider của sidebar, không phải dải editor/kết quả của SqlTabDetail (tab `orders` không có editor). Không có số đo thật của dải SqlTabDetail.
- Nhìn ảnh 04-03: dải dọc là đường rất mảnh, trắng trên nền gần trắng, chỉ thấy rõ chấm kéo nhỏ (6 chấm) quanh x=336, y~563 ở các ảnh khác (vd test-failed-1.png). Kết luận Q2: có hiện nhưng mờ (chấm nhỏ), không phải một dải nổi bật.
- So với ef5dfa70: `SqlWorkspace.tsx` không đổi, không có thay đổi nào liên quan Splitter trong `design.css` (grep). Vậy dải dọc không phải hồi quy của branch. Chỉ `SqlTabDetail.module.css` (.handle: inset box-shadow thành border-block 1px) đổi, ảnh hưởng dải editor/kết quả, chưa đo được. Không chạy bản cũ (tốn).
- B1: theme sáng, hàng mới đã chọn đổi nền (đạt, qua dòng 481). Dòng 483 FAIL: ô đã sửa sau khi click vẫn `color(srgb 0.98 0.69 0.02 / 0.3)` (cellEdited thuần). Nguyên nhân: `useGridSelection` chỉ cho `range` khác null khi anchor khác cursor, click một ô chỉ đặt `.focused`, không có `.selected` (`DataGrid.tsx` dòng 390-402). Code selector `.cellEdited.selected` có trong CSS. Spec cần chọn vùng ≥ 2 ô (hoặc cột) chứa ô đã sửa. Theme tối chưa chạy tới, B1 hai theme chưa xác nhận đủ.
- Sửa: e2e-writer.

## VF-DSW-05 — KHÔNG ĐẠT (spec)
- Dòng 529: tập màu Grid/Tree/JSON có 2 giá trị. Mẫu Grid là ô dữ liệu; Tree/JSON dùng `body.getByText(/\d|[a-z]/i).first()` trong `main`, khả năng trúng chữ ngoài vùng dữ liệu. Nhìn ảnh 05-02, 05-03 chữ dữ liệu đều tối như lưới. Chưa lấy được số từng dạng.
- Sửa: e2e-writer (chọn chữ trong vùng dữ liệu của Tree/JSON).

## Dọn
Đã xoá 10 bucket `zz-vf-dsw-*` trên MinIO (aws s3 rb --force, chỉ prefix đó); kiểm lại còn 0. Profile `VF DSW *` nằm trong sqlite e2e của app (frontend/e2e/.run/data), không có công cụ sqlite an toàn nên để nguyên.

## Ghi chú
Bảng `scenario.md` đã sửa bằng script Python, không phải `Edit` như quy định (chỉ đổi dòng VF-DSW-04, 05 và dòng ngày).
