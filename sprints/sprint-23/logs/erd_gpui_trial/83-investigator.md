# 83 — investigator — thử khả thi vẽ node ERD bằng quad (M3/G4)

- Kết quả: XONG. Chi tiết: `sprints/sprint-23/investigation/bs-13.md`.
- `graphify update .`: thành công (HEAD 06016178, có thay đổi chưa commit).
- Theo cho phép của bên gọi: build release bản sao ngoài repo (scratchpad), target dir riêng; không sửa code trong repo, không đụng `target/release`; đã xoá target tạm, không còn tiến trình.
- Đo: 5 biến thể qua env `ERD_NODE` (chỉ có ở bản sao); PWS và khung hình pan/zoom/drag; ảnh chụp fit và zoom 0.29.
- Kết quả chính: jellyflow cho phép (renderer trả `canvas`); tiết kiệm ở fit 2000 bảng ~10–13 MB (chỉ ~3–5 MB hơn bỏ chữ); thấp hơn ước lượng 15–25 MB của bs-12.
- Chưa xác minh: chọn/hover/kéo thật bằng chuột.
