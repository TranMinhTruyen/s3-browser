# rust-ui — SP-23/erd_gpui_trial — U11 b6a–6d, U12 — vòng 1 — 2026-12-29

- Trạng thái: XONG (6a, 6b, 6c, U12); 6d và lần "thử một lần" của 6c: BLOCKED (thiếu PresentMon console)
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/26-rust-tester.md
- Tiếp tục từ: lượt trước (hết lượt, chưa ghi log)

## Thiết kế
Lượt trước viết code nhưng chưa ghi Thiết kế; ghi lại theo code đã có.

- U12: `from_metadata(json, schema) -> Result<Schema, String>` (thêm) — vào: JSON `schemaMetadata`, tên schema; ra: bảng không phải view, schema không có thì rỗng; lỗi: một dòng
  Vì sao: dùng lại `Schema`; stdin đọc ở `main::load` trước khi mở cửa sổ
- U11 6a: `parse_positions(json, schema, size) -> Result<Positions, String>` (thêm), `frame_trace(times) -> Vec<TraceFrame>` (thêm); `relayout` dùng rect cho sẵn thay `layout_graph`
  Vì sao: dùng lại `node_size`, `bounds`, `write_json`; hai hàm thuần để test không cần cửa sổ
- U11 6b, 6c: `measure-react` thêm bước `positions`; `react-app.ps1` (thêm) gom phần mở app dùng chung cho `measure-react.ps1` và `measure-smooth.ps1`
  Vì sao: tránh chép hai lần phần dựng DB và khởi động app

## Kết quả
- U12: xong. `go tool wails3 task tools:erd-gpui-trial` exit 0, exe được chép vào `build/bin/`.
- U12 bước 5 (chạy thật, stdin UTF-8, tối, cỡ vừa): schema `public` ready 2 bảng/4 cột, 175,6 ms; schema không có ready 0 bảng; stderr rỗng. Đã xem ảnh: tên tiếng Việt đúng, khoá ngoại đúng, `Tables (0)` không panic.
- 6a: xong. Chạy chức năng 2000 bảng, zoom 1, pan, `--positions` + `--frames`: exit 0, trace đủ trường (không phải số đo chấm điểm).
- 6b: xong; hai lần mở cho file positions giống nhau (ghi trong `scripts/README.md`).
- 6c: script xong; tự kiểm bằng CSV viết tay: 3 khung lỡ, max 50,1 ms, khớp plan. Chưa thử với PresentMon thật.
- 6d: chưa làm (BLOCKED).
- `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS). Test: 171/171.
- Lượt này không sửa code production.

## API thiếu trong plan
- Cột CSV của PresentMon (README-ConsoleApplication.md): với `--qpc_time_ms` cột là `CPUStartQPCTime`.

## Dòng chưa có test
- `scripts/*.ps1`, `scripts/measure-react.mjs`; nhánh stdin ở `main.rs`, nhánh `--positions` ở `screen.rs`, `--frames` ở `screen/measure.rs` (cần cửa sổ; đã chạy tay).

## Báo cho planner
- 6d và lần thử của 6c cần `PresentMon.exe` bản console ở `tools/erd-gpui-trial/out/tools/`; hiện không có (máy chỉ có service). Cần hỏi người dùng việc tải từ GameTechDev/PresentMon Releases.
- Plan ghi cột `CPUStartTime`; tên đúng khi dùng `--qpc_time_ms` là `CPUStartQPCTime` (script đang dùng tên này).
- File mới `scripts/react-app.ps1` không có trong danh sách file của plan.
