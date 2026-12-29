# rust-ui — SP-23/erd_gpui_trial — U4 (§Làm nốt U4, bước 2–6) — 2026-12-29
- Trạng thái: đang làm
- Log đã đọc: 14-rust-ui.md

## Thiết kế
- Không thêm code Rust. Sửa lỗi trong `scripts/measure-react.{ps1,mjs}`, đo, ghi `REPORT.md`, `scripts/README.md`.

## Đã làm
- Chỗ tắc: script mở schema `public`, trong khi `--emit-sql` tạo bảng ở `erd_trial`. Thêm: reload cửa sổ ERD làm mất tab; Go giữ settings trong bộ nhớ (mỗi theme, cỡ phải mở app mới).
- Đo React 2000 và 1000 bảng, 3 lần mỗi tổ hợp: `out/react-runs.csv`, `out/react-median.csv`. 1000 bảng cả 3 lần mở ra vùng trống (`openedBlank=1`).
- 18 ảnh cặp đôi trong `report-images/`; `REPORT.md` đã chấm cổng 1 KHÔNG ĐẠT, 2 ĐẠT, 3 chờ người dùng, 4 ĐẠT, 5 KHÔNG ĐẠT.
- Số trong `REPORT.md`: React ở `out/react-median.csv`, bản thử ở `out/median.csv`.
- Lệnh gốc: `node`/`playwright` qua `measure-react.ps1` (s3b-check không có việc đo).
- Sửa nhỏ sau đo: README thêm `openedBlank`; `node --check` đạt. Không đổi code Rust nên không chạy lại verify.
- Dọn: `s3b-check env down --profile db`. Database erd200, erd1000, erd2000 còn trong volume test. Minimap chưa thử (đã thêm vào mục người dùng kiểm tay).
