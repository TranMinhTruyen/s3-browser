# rust-ui — SP-23/erd_gpui_trial — U8 bước 8g — vòng 1 — 2026-12-31
- Trạng thái: XONG
- Phản hồi log: 142-planner.md
- Tiếp tục từ: 141-rust-ui.md

## Cần xử lý
- Không có.

## Thiết kế
- U8 8g: `rows.rs` đổi `NULL_BIT` và `ends` sang `u32`, `get` đổi sang `usize` khi cắt `text`, `new` thêm một assert (dưới 2 GiB chữ) sau vòng lặp; chữ ký công khai giữ nguyên.
  Vì sao: đúng bước 8g của plan, không thêm kiểu hay helper. Ước lượng: +5 dòng.

## Kết quả

### RAM: Private Working Set MB, trung vị 3 lần (`measure.ps1`)
| Trạng thái | Trước | `usize` (log 141) | `u32` (3 lần) | Trần | Kết quả |
|---|---|---|---|---|---|
| Đứng yên | 101,3 | 70,9 | 67,6 (67,7 / 67,6 / 67,6) | 70 | đạt |
| Sau cuộn 5 s | 104,3 | 73,7 | 69,1 (68,8 / 69,2 / 69,1) | 75 | đạt |
| Sau cuộn 30 s | 104,3 | 73,7 | 69,1 (68,8 / 69,2 / 69,1) | 75 | đạt |
| Đỉnh khi cuộn | 110,8 | 77,4 | 72,7 (75,3 / 72,6 / 72,7) | 82 | đạt |
| 30 s sau "Tự vừa mọi cột" | 102,3 | 71,5 | 67,9 (67,9 / 66,9 / 68,1) | 73 | đạt |

Cột "Trước" và "`usize`" lấy từ log 141, không đo lại (script còn nguyên).

### Đo cuộn (CPU ms, 5 lượt xen kẽ, `cpu.ps1`, trước = `out/u8-b8-before.exe`)
| Exe | 5 lượt | Trung vị |
|---|---|---|
| trước | 2422 / 2484 / 2734 / 2406 / 2250 | 2422 |
| `u32` | 2563 / 2406 / 2344 / 2328 / 2328 | 2344 |

Tỉ số 0,968, trần 1,10: đạt.

### 8f kiểm lại (cửa sổ thật, sáng, cỡ vừa; ảnh `g-top/g-bottom/g-back.png` trong scratchpad)
| Dòng kiểm | Kết quả |
|---|---|
| Ô NULL hiện NULL, ô rỗng để trống | đạt |
| Cuộn tới hàng 100000 rồi về | đạt |

Theme tối, cỡ nhỏ và lớn: chưa xem tay (8g không đổi phần vẽ). Các dòng 8f khác giữ kết quả log 141.

### Khác
- File đổi: `tools/erd-gpui-trial/src/gc/display/data_grid/rows.rs`, `tools/erd-gpui-trial/REPORT.md` (70,9 thành 67,6), log.
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test). `gallery_u8.rs` 50 test, không sửa test. Cảnh báo "Test cũ không bị sửa" (`gallery_u5.rs`, `gallery_u9.rs`) có từ trước.
- Build release đầu tiên báo `Access is denied` khi ghi đè `erd-gpui-trial.exe` (không thấy tiến trình nào mang tên này, không tắt gì); build riêng bin gallery để đo, build lại cả hai bin sau đó thì được.
- Đã rà lại: 2/2 file đổi, không thấy lỗi.
- Hàm đã sửa: `GridRows::new` (panic khi chữ từ 2 GiB trở lên), `GridRows::get` (hành vi không đổi), `rows.rs`.
- Không còn tiến trình gallery nào do lượt này mở.
