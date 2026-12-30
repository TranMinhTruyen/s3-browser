# 89 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: M3, vẽ node bằng quad, dữ kiện ở `investigation/bs-13.md`, `bs-8.md` ý 2

## Cần xử lý
| Mã | Agent nhận | Chi tiết |
|---|---|---|
| U23 test | rust-tester | Sau khi code U22 xong: thêm vào `gt/tests/ram.rs` case U23 b2, PERF-U23-01, RG-U23-01 |
| U23 | rust-ui | Sau lượt trên. Lấy ảnh, RAM, bench mốc trước khi sửa code |
| U23 kiểm chuột | orchestrator → người dùng | Sau khi code U23 xong: thử (a) chọn, (b) kéo, (d) rê bằng chuột thật, ở fit và ngay dưới ngưỡng cột |

## Quyết định
- Thứ tự U19 → U20 → U21 → U22 → U23. U23 đứng cuối vì cần ngưỡng cột của U20, dùng `SharedString` của U22, chung `screen.rs`, `REPORT.md`, và không làm lệch phép so của U21, U22. U19–U22 không đổi.
- Cách vẽ: một `canvas` trong `node_renderer`, chỉ ở nhánh thu gọn. Loại cách node rỗng kèm layer painter: card đứng yên khi kéo, đè lên cạnh (`bs-13`).
- Số 10–13 MB của `bs-13` là so với bản còn tên bảng. So với bản chỉ bỏ tên (việc của U20), quad thêm khoảng 3–5 MB. Vì vậy tiêu chí là `u23` so với `u22`: `fit` giảm ≥ 2 MB, ca khác không cao hơn. Mức 2 MB do planner đặt, dưới số đo vì `bs-13` chỉ chạy hai lần.
- Tên dài: shape trước, chỉ gọi `truncate_line` khi rộng hơn chỗ, như `div` đang làm, để `…` cắt cùng ký tự.
- Chọn, rê, kéo: kiểm bằng `PostMessage` và luôn giao thêm cho người dùng thử bằng chuột thật.

## Chưa xác minh
1. Chọn, rê, kéo, thứ tự chồng bằng chuột thật: `bs-13` chưa kiểm. U23 có điều kiện dừng.
2. Mức giảm ngay dưới ngưỡng cột mới (0,4–0,6): chưa đo; ở zoom 0,29 `bs-13` chỉ thấy khoảng 1 MB.
3. `PaintQuad`, `quad`, `ContentMask` lấy qua `gpui_kit`: suy từ `pub use ::gpui::*`, chưa biên dịch.

## File đã sửa
- `plan.md` (Q31, §5, §6), `plan/erd_gpui_trial.md`, `plan/history.md`
