# rust-ui — SP-23/erd_gpui_trial — U1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `04-rust-tester.md`

## Cần xử lý
### Dòng chưa có test
- `tools/erd-gpui-trial/src/main.rs`: nhánh chạy không có `--emit-sql` in "The ERD window is not built yet (task U3)." và thoát mã 1 (tạm, U3 thay bằng cửa sổ).

### Lưu ý
- `cargo build`/`cargo check` in 2 cảnh báo manifest `unused dependency` (`jellyflow-gpui-kit`, `jellyflow-layout`): plan yêu cầu khai ở U1, U3 mới dùng. `clippy -D warnings` vẫn PASS.
- `tests/perf_generate.rs` được `cargo fmt` đổi định dạng (ngoại lệ được giao). Hash sha256 (12 ký tự): `29721d121014` -> `f42262e46862`. Ba file test còn lại không đổi: `cli.rs` `6511abfd66ac`, `schema_sql.rs` `50a49138925a`, `common/mod.rs` `15573fb329db`.
- Chưa nạp SQL 2000 bảng vào Postgres (thuộc "Tiêu chí xong", verifier kiểm).

## Kết quả
- U1 (bước 1-6): xong.
- Test viết trước -> pass: 33/33.
- `s3b-check verify --only ui`: fmt PASS, clippy PASS, test PASS, "Test cũ không bị sửa" PASS. Lần chạy đầu clippy FAIL `chunks_exact_to_as_chunks` ở `src/schema/generate.rs:133` (lint của Rust 1.100), đã đổi sang `as_chunks_mut::<2>()`, hành vi giữ nguyên.
- `cargo build --release --locked`: đạt. `--tables 2000 --emit-sql`: mã 0, 81.935 dòng.
- Đã rà lại: mọi file production mới; tự tìm thấy và sửa: `cli::parse` dài quá 50 dòng (chuyển bảng lựa chọn thành hằng số).
- Giao diện: chưa xem tay (U1 không có cửa sổ).
- API component (bước 6): ghi ở `tools/erd-gpui-trial/COMPONENTS.md`, không thiếu API nào so với plan.

## Thiết kế
- U1: `cli::parse(args: &[String]) -> Result<Args, String>` (thêm) — vào: tham số dòng lệnh; ra: `Args`; lỗi: một dòng theo plan.
  Vì sao: một vòng lặp qua các cờ, bảng lựa chọn là hằng số, helper `number`/`choice` dùng nhiều lần. Ước lượng: ~130 dòng.
- U1: `generate(tables, seed) -> Schema` (thêm) — vào: số bảng, seed; ra: schema tất định; lỗi: không có.
  Vì sao: splitmix64 tự viết (plan không cho thêm `rand`); dạng đặc biệt ở vị trí bảng cố định nên đúng với mọi seed; tổng cột chính xác nhờ chuyển cột theo cặp. Ước lượng: ~200 dòng.
- U1: `to_sql(&Schema) -> String` (thêm) — vào: schema; ra: SQL Postgres; lỗi: không có.
  Vì sao: nối chuỗi, một hàm `quote`. Ước lượng: ~80 dòng.
- U1: `main` (thêm) — tham số sai mã 2, ghi SQL lỗi mã 1.

## File (đều mới, trong `tools/erd-gpui-trial/`)
- `.gitignore`, `rust-toolchain.toml`, `Cargo.toml`, `Cargo.lock`, `README.md`, `COMPONENTS.md`
- `src/lib.rs`, `src/main.rs`, `src/cli.rs`, `src/schema/{mod,generate,sql}.rs`
- Crate phụ thuộc (theo plan U1 bước 1): `gpui-kit` (UI), `jellyflow-gpui-kit` (canvas ERD), `jellyflow-layout` (dagre), `serde`, `serde_json` (`preserve_order`).

## Hàm đã sửa
- Đều mới: `cli::parse` (`src/cli.rs`), `generate` (`src/schema/generate.rs`), `to_sql` (`src/schema/sql.rs`), `main` (`src/main.rs`).
