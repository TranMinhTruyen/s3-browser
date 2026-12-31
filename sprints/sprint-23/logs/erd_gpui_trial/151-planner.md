# 151 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: người dùng chốt qua poll, gallery bỏ qua "Animation effects" của Windows, chỉ theo công tắc "Giảm chuyển động"

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | rust-tester | Sau khi U24 bước 10 xong: viết case U25 b0, b1, RG-U25-01, RG-U25-02; `gallery_defaults()` thêm `still: false` |
| 2 | rust-ui | U25, bước 0 trước rồi 1–7 |
| 3 | orchestrator | `checkpoint.md` §Việc mở ghi người dùng muốn không mở gallery tới khi xong U25–U28, đo và chụp dồn một đợt sau U28. Plan chưa theo điều đó: U25–U27 vẫn thử tay, đo RAM và so ảnh ở từng task, và U27 bước 9 quyết bỏ kính dựa vào số đo. Lần giao này không nêu nên planner không đổi. Cần giao planner sửa trước khi giao U25 cho rust-ui |

## Quyết định
- Tách được ERD nên không cần hỏi: `set_look` chỉ gallery gọi, `erd-gpui-trial` là exe riêng. ERD vẫn theo Windows; `main.rs`, `erd/`, `Cargo.toml` không đổi.
- Đặt `Reduce` hoặc `Allow` theo công tắc ở đầu `set_look`, trước `return` sớm của kính `off`; `erd-gpui-gallery.rs` gọi `set_look` cả khi kính `off`, vì hiện chỉ gọi khi kính bật.
- Cờ `--still` của gallery, `gallery.ps1` tự truyền: số RAM, CPU và ảnh đã có đều lấy lúc spinner đứng yên. Không có cờ này thì phép so với `before` lẫn phần do spinner quay.
- `before.exe` không biết cờ mới và vẫn theo Windows: chỉ đo lại khi Windows đang tắt "Animation effects", không thì dùng số ở log 145.

## Ảnh hưởng tới phép đo và ảnh
| Phép đo | Kết luận |
|---|---|
| RAM, CPU chấm ngưỡng | giữ ngưỡng, từ U25 đo với `--still` |
| RAM, CPU khi có chuyển động | số mới ở U28 (`-Ram -Motion`), không ngưỡng |
| `-TabDrag`, `-MongoRow`, ảnh cặp, 22 ảnh kính, so ảnh ở U28 bước 4 | giữ tiêu chí, script chạy `--still` |
| So ảnh ERD | không đổi |

## Chưa kiểm
- `set_look` không unit test được (không có `test-support`, không đổi `Cargo.toml`), chứng minh bằng thử tay U25 bước 6 (i)–(iv).
- Chưa chạy code nào; API đọc từ source `gpui-base` 1.2.0.
