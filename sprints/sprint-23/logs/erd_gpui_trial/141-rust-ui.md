# rust-ui — SP-23/erd_gpui_trial — U8 bước 8 (8e, 8f) — vòng 1 — 2026-12-31
- Trạng thái: DỪNG: RAM đứng yên 70,9 MB vượt trần 70 sau một lần sửa; phần còn lại của 8e, 8f đã xong
- Phản hồi log: không có
- Tiếp tục từ: 140-rust-ui.md

## Cần xử lý
- Báo cho planner: U8 bước 8, trạng thái đứng yên đo 70,9 MB, trần 70 (checklist review cũng ghi "không quá 70 MB"). Đã sửa một lần, đo lại vẫn 70,9. Planner quyết: nâng trần hay mở thêm việc giảm RAM. Bảng ở dưới.

## Kết quả

### 8e: PWS MB, trung vị 3 lần (cùng `measure.ps1`)

| Trạng thái | Trước | Sau (8b) | Sau lần sửa thử | Trần | Kết quả (bản 8b) |
|---|---|---|---|---|---|
| Đứng yên | 101,3 | 70,9 (71,2 / 70,8 / 70,9) | 70,9 (70,2 / 70,9 / 71,1) | 70 | vượt 0,9 |
| Sau cuộn 5 s | 104,3 | 73,7 (73,8 / 73,7 / 73,7) | 73,7 (74 / 73,5 / 73,7) | 75 | đạt |
| Sau cuộn 30 s | 104,3 | 73,7 (73,7 / 73,7 / 73,7) | 73,6 (73,9 / 73,5 / 73,6) | 75 | đạt |
| Đỉnh khi cuộn | 110,8 | 77,4 (77,3 / 80 / 77,4) | 77,3 (80 / 77,3 / 77,2) | 82 | đạt |
| 30 s sau "Tự vừa mọi cột" | 102,3 | 71,5 (71,5 / 71,5 / 71,5) | 71,7 (71,7 / 71,5 / 71,7) | 73 | đạt |

- Lần sửa thử: `rows.rs` giữ chỗ trước cho `text`, `ends` để khỏi nhân đôi dần. Không có tác dụng nên **đã gỡ**; code cuối là bản 8b.
- Phần dữ liệu lưới còn giữ: chữ 16,37 MB (tính từ `gallery-data.json`) cộng `ends` 9,6 MB = khoảng 26 MB, đúng cấu trúc hợp đồng. Muốn giảm thêm phải đổi hợp đồng (ví dụ `ends` 4 byte mỗi ô, bớt khoảng 4,8 MB theo tính toán, chưa đo).

### Đo cuộn (CPU ms, 5 lượt xen kẽ, `cpu.ps1`, bản 8b build lại sau khi gỡ)
| Exe | 5 lượt | Trung vị |
|---|---|---|
| trước | 2469 / 2484 / 2453 / 2281 / 2484 | 2469 |
| sau | 2328 / 2297 / 2344 / 2422 / 2313 | 2328 |

Tỉ số 0,943, trần 1,10: đạt.

### 8f (cửa sổ thật, sáng, cỡ vừa; đã tự xem ảnh)
| Dòng kiểm | Kết quả |
|---|---|
| Ô NULL hiện NULL, ô rỗng để trống | đạt |
| Cuộn tới hàng 100000 rồi về | đạt |
| Sửa ô giữa lưới (hàng 55259), sửa lại, Ctrl+0 ra NULL | đạt |
| "Thêm dòng mới", xoá và khôi phục dòng | đạt |
| Copy vùng có NULL, tiếng Việt, tiếng Nhật | đạt: đọc clipboard, đúng TSV, NULL thành rỗng (không thử dán vào chương trình khác) |
| "Tự vừa mọi cột" | đạt |
| Lưới rộng cuộn ngang | đạt |

- Theme tối, cỡ nhỏ và lớn: chưa xem tay (bước 8 không đổi phần vẽ).
- Phép copy ghi đè clipboard; đã trả lại phần chữ, nội dung không phải chữ (nếu có) không được giữ.

### Khác
- `REPORT.md` §Component đã chuyển: thêm câu RAM đứng yên 101,3 → 70,9 MB, ngay dưới bảng.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test). Cảnh báo "Test cũ không bị sửa" (`gallery_u5.rs`, `gallery_u9.rs`) có từ trước; task này không sửa test.
- File đổi trong lượt này: `REPORT.md`, log. `rows.rs` sửa rồi trả về như cũ.
- Đã rà lại: 1/1 file đổi, không thấy lỗi.
- Không còn tiến trình gallery nào do lượt này mở.
