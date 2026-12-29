# planner — SP-23/erd_gpui_trial — U4 (bước 3b) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `12-rust-ui.md`
- Tiếp tục từ: không có

## Cần xử lý
Không có câu hỏi cho người dùng.

### Việc cho rust-ui
Làm `plan/erd_gpui_trial.md` §Làm nốt U4 theo đúng thứ tự 1–6. Không cần đo lại bản thử vì cỡ cửa sổ, trừ khi code vẽ thay đổi.

### Báo cho orchestrator
1. Cổng 1 có dấu hiệu `KHÔNG ĐẠT`: 2000 bảng, zoom 1, bản thử zoom trung bình 31,5 ms, chậm nhất 54,1 ms; số đo sprint-21 của ERD hiện tại là 16,7–17,1 ms và 33 ms (chỉ có kéo nền, kéo bảng). Chỉ chấm sau khi đo ERD hiện tại trên cùng máy.
2. Cổng 5 theo Quyết định 7 sẽ là `KHÔNG ĐẠT`: D5 (không có blur) và D7 (chữ không co khi nhấn) không sửa được và không thuộc Quyết định 4, 6. `requirement.md` cho phép trừ điểm người dùng đã xem và chấp nhận, nên đưa hai điểm này vào câu hỏi ở cổng dừng Q13.
3. Ở cổng dừng, nói rõ với người dùng: cổng 4 chấm theo tài liệu và source, các phần chưa vẽ chưa được dựng thử.
4. Chưa có unit test: `erd/screen/measure.rs`, `FieldInput::cleanable`, id layout ổn định (theo `12-rust-ui.md`).

## Kết quả
| Câu | Kết luận | Căn cứ |
|---|---|---|
| (a) đếm khung | Code đúng, plan sai, đã sửa U4 bước 1. Có khung mới thì journal ghi `Boundary(Presented)`; `ForegroundEvent::Present` chỉ là hiện lại khung cũ | `gpui-0.3.0/src/profiler/journal.rs:706-723`, `gt/src/erd/screen/measure.rs:103-107` |
| (b) cửa sổ | Giữ mở phóng to, vì ERD hiện tại cũng vậy; khôi phục 1280x800, tối thiểu 1024x640. Số đo đã có còn dùng được; ảnh và số đo hai bên đều ở cửa sổ phóng to, cùng màn hình, cùng DPI. Bản thử còn thiếu `window_min_size` | `internal/modules/db/submodule_erd_mng.go:43-55`, `investigation/R1.md:6`, `gt/src/main.rs:45-49` |
| (c) cổng 4 | Chấm theo tài liệu và source là đúng cách plan đã định, không cần hỏi. Giá trị ghi là `ĐẠT` kèm câu nêu cách chấm, chỉ khi mọi dòng ma trận có dẫn chứng. Hiện còn 5 dòng thiếu, và thiếu câu trả lời "giống hoàn toàn được không" cho từng phần chưa vẽ | `requirement.md:36-37`, cổng 4; U3 "Không được làm" |
| (d) phần còn lại | Thêm §Làm nốt U4: thứ tự, cách ngắn nhất, dòng code mẫu để chép. Minimap: crate có hỗ trợ kéo, plan ghi sai, đã sửa; lăn chuột chưa xác minh | `jellyflow-gpui-kit-0.21.0/src/shared/canvas/viewport.rs:409`, test `canvas/tests/wave23.rs:52-91` |

- File sửa: `plan/erd_gpui_trial.md` (§Dòng lệnh; U3 bước 7; U4 File, bước 1, 3, 4, 6, 7; mục mới §Làm nốt U4), `plan/history.md` (một dòng).
- Không đổi yêu cầu, mã task, U5–U10, cổng dừng Q13, `plan.md`.
- Chỉ đọc source và tài liệu; không build, không chạy test, không chạy bản thử.
