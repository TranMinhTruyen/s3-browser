# Điều tra bổ sung #1 — R1 (toolchain, crate, đo ERD), R12 parse_shell, R10 double click — 2026-12-28

Viết tắt: `JF`=jellyflow-0.21.0, `JFK`=jellyflow-gpui-kit-0.21.0, `JFL`=jellyflow-layout-0.21.0, `GPUI`=gpui-0.3.0 (đều trong cargo registry); `MB`=`test-env/mem-bench.ps1`.

## 1. Toolchain và build thử
| Mục | Kết quả |
|---|---|
| Toolchain cài sẵn | rustc/cargo 1.100.0, `stable-x86_64-pc-windows-msvc`: đạt mức ≥ 1.95 (`rust-version` của `JFK`, `JFL`) |
| Build release (dự án rỗng ở thư mục tạm ngoài repo, chỉ biên dịch dependency) | Đạt: `gpui-kit =1.1.0` + `jellyflow-gpui-kit =0.21.0` 3 phút 19 giây; thêm `jellyflow-layout =0.21.0` và feature `profiler` cũng đạt. Chưa chạy cửa sổ nào |
| Thư viện hệ thống | Linker MSVC và Windows SDK (`fxc.exe` biên dịch HLSL trong `gpui_renderer_d3d11-0.3.0/build.rs`; đổi bằng env `GPUI_FXC_PATH`/`GPUI_SHADERS_DIR`). Máy này có SDK 10.0.26100. Không cần cmake, nasm, bindgen |
| Giấy phép | `gpui-kit` Apache-2.0; `jellyflow*` MIT OR Apache-2.0 |

**Plan lệch:** `plan.md:49` ghim `=1.1.0` cho `gpui-kit` nhưng Cargo vẫn lấy `gpui-base`, `gpui-component`, `gpui-component-macros`, `gpui-kit-assets` **1.2.0** (`gpui-kit` khai `^1.1.0`); `gpui` là 0.3.0. Chưa thử ép các crate này về 1.1.0 (`cargo update --precise`).

## 2. API
| Nhu cầu | API (file:dòng) |
|---|---|
| Canvas | `JFK/src/shared/canvas/mod.rs:227` `FlowCanvas<S>`, `:367` `new(id, source, renderer, cx)`, `:89` `FlowCanvasEvent`, `:616` nhãn cạnh |
| Node tuỳ biến | `JFK/src/shared/node.rs:638` `node_renderer`, `:649` `node_renderer_mut`, `:595` `nodrag`, `:728` `edge_label_renderer` |
| Cổng theo hàng | `JFK/src/shared/node.rs:568` `NodeRenderContext::track_port(port, side, element)`, `:561`; model `JF/src/model/ports.rs:66`, cạnh `records.rs:320` |
| Kiểu cạnh | `JF/src/model/edge.rs:268` `EdgeRoute` có `SmoothStep` (:291, có `border_radius`), `Orthogonal` (:283); marker `:136` |
| Minimap | `mod.rs:1042` vị trí, `:659` style, `:666` overlay; `CanvasAppearance` (`shared/source.rs`); pan/zoom bằng minimap chưa xác minh |
| Zoom, fit | `canvas/viewport.rs:599` `fit_view`, `:560` `center_on`, `:450` `fit_bounds`; `ZoomRange` mặc định **0.1–4.0** (`JF/src/viewport.rs:798`, đặt ở `profile.rs:127`), ERD hiện tại là 0.1–2 |
| Layout | Lõi `jellyflow` không có layout phân lớp tổng quát. Nằm ở crate **thứ ba** `jellyflow-layout`: `JFL/src/lib.rs:141` `layout`, `:149`; `request.rs:44` `LayoutDirection`, `:483` `LayoutSpacing {nodesep 48, ranksep 80, edgesep 24}`; feature mặc định `shoal`, có `dagre`, `force`. Không phải ELK; khoảng cách giữa thành phần rời (60) với shoal chưa xác minh |
| Thời gian khung hình | Feature `profiler` của `gpui-kit`; `GPUI/src/app.rs:2665` `App::foreground_journal()` → `profiler/journal.rs:1325` `collector()` → `:1358` `collect_unseen()`; sự kiện Draw/Present/Input `:79-97`, `dirty_to_present_duration` `:224`; `window.rs:3389` `request_animation_frame`. Chưa chạy thử. `FrameStats` (`JF/src/scene/frame.rs:222`) chỉ đếm node/cạnh, không đo thời gian |
| Bộ gõ, font | Windows backend có xử lý WM_IME (`gpui_platform_windows-0.3.0/src/events.rs:154`), chữ bằng DirectWrite; hành vi thật chưa xác minh |

## 3. Đo RAM ERD hiện tại
**Cách ly (đã có sẵn):** đặt env `APPDATA` riêng cho process app (`MB:562-589`). DB app, settings, khoá mã hoá, log đều đi qua `portable.DataDir` (`internal/pkg/db/init_db.go:19`, `modules/setting/json_file.go:12`, `pkg/utils/crypto.go:92`, `pkg/logger/logger.go:36`); user data WebView2 cũng được `MB` kiểm cách ly. Profile thật không bị động. Không được có `S3Browser.exe` khác đang chạy (`MB:565`); `MB:1271,1320` cảnh báo nếu dữ liệu thật đổi.

| Cách mở | Dữ kiện |
|---|---|
| Bản release + `APPDATA` riêng | Số RAM sát thực tế, mở ERD bằng tay |
| Bản đo tag `devtools` + env `S3B_BENCH_CDP_PORT` | `go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench` (`test-env/README.txt` mục 10); tự động hoá qua CDP; ERD là page thứ hai (`?window=erd`, `frontend/src/main.tsx:17`) |
| `s3b-check desktop` | Không dùng được ngay: chỉ cách ly khi exe build tag `portable`, mà tool chỉ chép file (`tools/s3b-check/src/desktop.rs`, `prepare`) nên thiếu thư mục `webview2/` mà bản portable trỏ tới (`main.go:49-62`); hành vi khi thiếu chưa xác minh. Tool mở CDP bằng `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`, còn README mục 10 ghi Wails xoá env này (mâu thuẫn, chưa xác minh) |

- Đường mở ERD: kết nối profile → mở cây → chuột phải node schema (MySQL/MariaDB: node database đã mở) → `contextMenu.viewErd` (`sql/navbar/DbProfiles.tsx:192-203,397-399`). SQLite có node schema hay không: chưa xác minh.
- `MB` **không có** kịch bản ERD và chưa có bộ sinh schema 1000/2000 bảng. Đo cả cây process (Private Working Set); có chế độ `-ProcessName`/`-CompareExe` cho app ngoài (dùng được cho process GPUI, chưa thử).
- DB thử: compose `postgres` profile `db`, `127.0.0.1:10032` (`test-env/docker-compose.yml:266-287`), hoặc file SQLite tự sinh (không cần Docker).
- Git ignore: `tools/s3b-check/.gitignore:1` `/target/`. `.gitignore` gốc không có rule `target/` chung nên thư mục mới dưới `tools/` cần `.gitignore` riêng.

## 4. R12: `parse_shell`
**Không gọi được từ ngoài module:** `fn parse_shell` không có `pub` (`rust/src/drivers/mongodb/command.rs:185`), chỉ dùng trong `command` và module con (nơi gọi duy nhất `:143`). `pub mod command` (`mongodb/mod.rs:42`) không đổi điều đó. Đường đang dùng: `pub fn parse(text) -> Parsed` (`command.rs:125`, gọi ở `actor.rs:389`); `pub fn parse_one` (`shell.rs:92`) nằm trong `mod shell` riêng tư (`mod.rs:50`) nên chỉ dùng được trong `drivers/mongodb`. Thay chữ "chưa xác minh" ở `investigation.md:180`.

## 5. R10, R15: double click có lan lên không
| Trường hợp | Kết luận (đọc code, chưa chạy) |
|---|---|
| Ô lọc đặt **trong** `DbTreeRow` | Có lan: click → `onSelect` (`DbTreeRow.tsx:77`), dblclick → đóng/mở nhóm (`:78`, `:65`). Chevron chỉ chặn click (`:53`), không chặn dblclick |
| Ô lọc là **hàng riêng** ngang cấp | Không có handler click/dblclick ở vùng bọc hàng (`DbProfiles.tsx:372-388`). Nhưng vùng bọc có `onContextMenu` (`:337`, xử lý `:151`): chuột phải trong ô nhập đi qua handler này |
| Dropdown của thanh tiêu đề (R15) | **Có thể lan**: Mantine `Popover` mặc định `withinPortal: true` (`@mantine/core/cjs/components/Popover/Popover.cjs:41`). Nếu dropdown là con của `Group` trong cây React thì sự kiện vẫn nổi tới `onDoubleClickHeader` (`MainLayout.tsx:110-112,132`), còn `closest('button, [data-no-maximise]')` dò theo DOM (dưới `body`) nên không thấy vùng loại trừ → phóng to/thu nhỏ cửa sổ khi dblclick vào chỗ không phải nút trong dropdown. Thay chữ "chưa xác minh" ở `investigation.md:283` |

## Dòng cũ được thay
| Dòng | Nay |
|---|---|
| `investigation/R1.md:26` | git ignore: mục 3 |
| `investigation/R1.md:54` | đo khung hình GPUI: mục 2 |
| `investigation/R1.md:62` | React Flow `maxZoom` mặc định = 2 (đã thấy trong `node_modules/@xyflow`) |
| `investigation/R1.md:68` | toolchain, giấy phép, API: mục 1, 2 |
