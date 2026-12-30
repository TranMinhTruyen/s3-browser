# 49-planner: kéo nền canvas ERD Rust phải di chuyển canvas (pan), không quét chọn

- Trạng thái: CẦN ĐIỀU TRA (chưa sửa plan)
- Yêu cầu: người dùng muốn bấm giữ và kéo nền canvas là pan, kéo bảng vẫn di chuyển bảng, giống frontend; làm trước 8b.

## Căn cứ đã có
- Không phải phạm vi mới: U3 bước 7 của `plan/erd_gpui_trial.md` đã ghi "kéo nền để di chuyển". Code hiện tại lệch plan.
- `src/erd/screen.rs:157-197` tạo `FlowCanvas` không đặt tool mode hay input preset.
- docs.rs 0.21.0, chưa thấy cài đặt nào cho pan nền bằng chuột trái:
  - `InputBindings.pan_button: PanButtons` chỉ có `None`, `Middle`, `Right`, `MiddleOrRight`; `InputPreset` chỉ chọn trong các giá trị này. `space_left_pan` là Space+kéo trái.
  - `InteractionSettings`, `GestureSettings` không có trường pan nền.
  - `ToolMode::Hand` pan bằng chuột trái nhưng tài liệu ghi "nodes are not accidentally dragged": đặt cố định thì mất kéo bảng.
  - `ToolMode::Select` gồm cả kéo bảng và marquee; `ToolMode::Custom` giao nét chuột cho host. `set_tool_mode` khi đổi mode gọi `reset_input_streams()` (`shared/canvas/mod.rs:1055-1061`).
- Luật chọn marquee hay pan nằm trong engine crate `jellyflow`; chưa đọc được, không báo cáo nào có.
- Frontend không hẳn "không đặt prop nào": `ErdCanvas.tsx:180` đặt `elementsSelectable={false}`. Shift+kéo trong app có thể không quét chọn gì (chưa xác minh).

## Hướng đang cân (chưa chốt)
- A: đổi `ToolMode` sang `Hand` ngay lúc nhấn trên nền trống, về `Select` khi nhấn trên bảng.
- B: `ToolMode::Custom` kèm `pan_by` khi nhấn trên nền.
- C: cài đặt có sẵn của engine, nếu báo cáo tìm ra.

## Ảnh hưởng phép đo (chưa xác minh hết)
- `measure.rs:256,263` pan và zoom bằng API (`pan_by`, `set_zoom`), không qua chuột, nên có vẻ không ảnh hưởng. Kịch bản kéo (dòng 266 trở đi) và phía React chưa xác nhận.
- 8b phải chờ việc này và build lại bản release (8b điểm 1 đã yêu cầu).

## Cần xử lý
Cần `investigator` trả lời 5 câu:
1. Engine `jellyflow-0.21.0`: chỗ nhấn trái trên nền trống chọn marquee hay pan; có cài đặt nào đổi thành pan mà vẫn kéo được bảng; Shift+kéo làm gì; `ToolMode` mặc định.
2. Đổi `ToolMode` ngay trước khi `PointerDown` tới engine có được không, `reset_input_streams()` có làm hỏng cử chỉ không; chữ ký `pick_detail`/`HitDetail`, `hovered_part`/`CanvasPart`. Ở `Hand` và `Custom`: click nền không kéo còn bỏ chọn không, click đường nối, kéo minimap, con trỏ chuột ra sao.
3. Test tự động được không: engine không cửa sổ với `CanvasInput::PointerDown`, hay test support của gpui trong `Cargo.toml` của bản thử.
4. `@xyflow/react` đang cài: Shift+kéo nền làm gì khi `elementsSelectable={false}`.
5. `measure.rs` (từ dòng 250) và `measure-react.mjs`: kịch bản pan, kéo, zoom có phụ thuộc chế độ chuột của canvas không.

## Ghi chú quy trình
Planner đã lỡ chạy một `grep` trên `measure.rs` và một `ls` thư mục cargo registry (ngoài quyền của planner); chỉ đọc, không đổi gì.
