# Điều tra bổ sung #9 — erd_gpui_trial: kéo nền để pan (log 49-planner, 5 câu) — 2026-12-30

Viết tắt: `jf/` = `~/.cargo/registry/src/*/jellyflow-0.21.0/src/`; `kit/` = `.../jellyflow-gpui-kit-0.21.0/src/shared/canvas/`; `trial/` = `tools/erd-gpui-trial/`. `investigation.md` không nhắc marquee/pan/kéo nền, không có dòng sai.

## 1. Nhấn trái trên nền: marquee hay pan?
| Dữ kiện | Căn cứ |
|---|---|
| `ToolMode` mặc định `Select`; các biến thể: Select, Hand, Connect, Lasso, Cut, Custom, Passthrough (`#[non_exhaustive]`) | `jf/interaction/types.rs:18-35`, `jf/interaction/mod.rs:327` |
| Trial không đặt tool mode, profile hay input preset | `trial/src/erd/screen.rs:178-186` |
| Select: nền → `SelectOrMarquee` → `PendingMarquee`; kéo quá `canvas_drag_threshold_px` (5.0) → marquee; thả không kéo (Replace) → xoá selection | `jf/engine/pointer.rs:633-640`, `jf/profile.rs:44`, `jf/interaction/pointer_move.rs:404-406,453`, `jf/interaction/pointer_up.rs:257` |
| Chuột trái pan chỉ khi: giữ Space, `Hand`, hoặc `pan_button.contains(Left)`; `PanButtons` (None, Middle, Right, MiddleOrRight) không bao giờ chứa Left | `jf/engine/pointer.rs:205-214`, `jf/input.rs:773-795` |
| Không có setting nào cho pan bằng chuột trái mà vẫn ở Select (`InputBindings`, `InteractionSettings` đều không có) | `jf/input.rs:842-855`, `jf/profile.rs:780-792` |
| Shift+kéo nền (Select) = marquee cộng thêm; Ctrl/secondary = Toggle | `jf/input.rs:900` |
| `CanvasProfile::default` = `spatial_hypertext`, preset Auto (pan_button Middle, `space_left_pan` true) | `jf/profile.rs:888-920`, `jf/input.rs:875` |

## 2. Đổi `ToolMode` ngay trước `PointerDown`
| Dữ kiện | Căn cứ |
|---|---|
| Engine `set_tool_mode`: cùng mode thì không làm gì; khác thì `cancel_gesture`, `invalidate_frame`, redraw | `jf/engine.rs:1368-1382` |
| `invalidate_frame` bỏ hit plan và tăng `frame_rev`; `PointerDown` kế tiếp dựng lại (`input_hit` → `ensure_hit_plan`) nên hit test của cùng cú nhấn không hỏng | `jf/engine.rs:2187-2226`, `jf/engine/frame.rs:790-815,845-852` |
| Kit `set_tool_mode(mode, cx)` gọi engine rồi `reset_input_streams` (chỉ xoá scroll/pinch/external drag, không ảnh hưởng cử chỉ chuột sắp tới) | `kit/mod.rs:1055`, `kit/input.rs:715-725` |
| `pub fn pick_detail(&self, pos: Point<Pixels>) -> Option<HitDetail>` (toạ độ window); trả `None` khi `frame_rev` cũ, tức ngay sau đổi mode tới lần vẽ sau: phải pick **trước** khi đổi | `kit/picking.rs:19-29` |
| `pub fn hovered_part(&self) -> Option<CanvasPart>` | `kit/picking.rs:13` |
| `HitDetail { target: HitTarget, part: CanvasPart, bounds: Option<ViewRect>, frame_rev: u64 }`; `CanvasPart` có Canvas, MiniMap, Node, Edge, EdgeLabel, ... (`#[non_exhaustive]`); Canvas → `HitTarget::Background` | `jf/scene/hit.rs:27-75,117-123,150` |
| Engine nhận `PointerDown` ở bubble phase (`on_any_mouse_down`); capture của kit chỉ đặt lại cờ. Suy luận (chưa chạy): `capture_any_mouse_down` ở div cha chạy trước nên đổi mode kịp | `kit/element.rs:239-240`, `kit/input.rs:287-362` |
| Đổi mode **ngược lại** khi engine chưa nhận `PointerUp` sẽ huỷ cử chỉ (`cancel_gesture`); capture mouse up ở cha chạy trước handler của kit (suy luận). Thả chuột ngoài div cha: chưa xác minh (thử tay) | `jf/engine.rs:1368-1382` |

| Hành vi | `Hand` | `Custom` |
|---|---|---|
| Nhấn trên bảng/edge | Pan (nhánh `is_pan` đứng trước node/edge) | Chỉ phát `CanvasEvent::CustomPointer`; không chọn, không kéo (`jf/engine/pointer.rs:354-376`) |
| Click nền không kéo | **Không** bỏ chọn (`Panning` thả ra không đụng selection: `jf/interaction/pointer_up.rs:385-392`) | Không bỏ chọn |
| Click edge | Không chọn edge | Không chọn edge |
| Minimap kéo | Chạy (nhánh MiniMap đứng trước, `jf/engine/pointer.rs` trước :338) | Chạy (cùng lý do) |
| Con trỏ lúc rảnh | `Grab` khắp nơi (đang pan: `Grabbing`) | `Default` |

Con trỏ: `jf/interaction/mod.rs:470-512`. Trial chỉ cập nhật panel theo `SelectionChanged` (`trial/src/erd/screen.rs:391-422`), nên bỏ chọn khi click nền hiện dựa vào engine xoá selection.

## 3. Test tự động được không?
Được, cả hai cách; trial hiện chưa có cách nào.

| Cách | Căn cứ |
|---|---|
| Engine không cần cửa sổ: `CanvasEngine::default()`, `sync`, `CanvasInput::PointerDown` | `jf/engine/dispatch.rs:275`, `jf/engine/frame.rs:906-913` |
| Cửa sổ giả: `TestAppContext`, `#[gpui_kit::test]`, `simulate_mouse_down` trên `FlowCanvas` | `jellyflow-gpui-kit-0.21.0/tests/adapter_smoke.rs:1-25,79,177-187`; feature `gpui-kit-1.1.0/Cargo.toml:106-113` |
| `trial/Cargo.toml` không có `[dev-dependencies]` hay `test-support`; không có dependency `jellyflow` trực tiếp (dùng qua `jellyflow_gpui_kit::jellyflow`); `trial/tests/` chưa có test tương tác canvas | `trial/Cargo.toml`, grep `trial/tests/` |
| `erd::screen` là `pub` | `trial/src/erd/mod.rs:7`, `trial/src/lib.rs:3` |

Chưa xác minh: dựng `Screen` trong cửa sổ test (cần viết thử).

## 4. `@xyflow/react`: Shift+kéo nền khi `elementsSelectable={false}`
| Dữ kiện | Căn cứ |
|---|---|
| Frontend đặt `elementsSelectable={false}`, không đặt `panOnDrag`, `selectionOnDrag`, `selectionKeyCode` | `frontend/src/pages/erd/components/ErdCanvas.tsx:164-192` |
| Mặc định `selectionKeyCode` = Shift; Pane chỉ gắn handler vẽ khung chọn khi `elementsSelectable` → không có marquee | `frontend/node_modules/@xyflow/react/dist/index.js:2` (`Lr`, `er`; file nén) |
| `panOnDrag` truyền xuống zoom-pan là `!selectionKeyPressed && panOnDrag` → giữ Shift thì pan cũng tắt; Shift+kéo có lẽ không làm gì | cùng chỗ; chưa chạy, kiểm tay hoặc Playwright |

## 5. Kịch bản đo có phụ thuộc chế độ chuột canvas?
| Script | Cách lái | Phụ thuộc |
|---|---|---|
| `trial/src/erd/screen/measure.rs:247-281` | Gọi API: `pan_by` (:256), `set_zoom` (:263), `store.move_nodes` (:265-276) | Không |
| `trial/scripts/measure-react.mjs` (`drive`, ~:145-228) | MouseEvent giả: kéo `.react-flow__pane` để pan, kéo node để drag, `WheelEvent` để zoom; lỗi nếu transform không đổi | Có, nhưng vào frontend React (không đổi), không vào canvas Rust |
| `trial/scripts/measure*.ps1` | Chỉ lặp tên kịch bản | Không |
