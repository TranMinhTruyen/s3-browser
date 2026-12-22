# 020-e2e-writer (sửa spec theo 017/019)
- VF-UBG-01: lỗi SVG Infinity/NaN do spec, không do app: đếm tab sớm (0) -> bấm dư -> 2 toast -> annotatedShot hộp rỗng. Chạy thử riêng (đã xoá probe): 101 lần bấm không chụp ảnh = 0 lỗi; sau sửa (chờ tab đầu, chụp ngay sau toast) = 0 lỗi. Không lọc, không sửa fixtures.ts.
- VF-UBG-04: tab trống chọn profile+db bị gộp vào public (pickTarget) -> chỉ 1 tab. Đổi sang View ERD thêm schema s3b_a. Giờ qua được tới bước toast; thấy 0 toast + dòng "connection is closed" (sự kiện ngắt làm tab connected=false nên không tải lại). Plan đòi 1 toast -> Báo cho planner. Spec giữ kỳ vọng plan.
- VF-UBG-05: bỏ blur, fill -> bấm createProfile -> kiểm dialog còn mở + aria-invalid. Chạy thử: ĐẠT.
- scenario.md: thêm "Cách chạy", bảng kết quả (ID, Kết quả, Bằng chứng, Ghi chú), cập nhật bước 04/05, Cần xử lý.
- biome, oxlint: sạch. Chạy thử -g "VF-UBG-0[145]": 01, 05 đạt; 04 không đạt (0 toast).
