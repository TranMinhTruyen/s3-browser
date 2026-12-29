# rust-tester — SP-23/erd_gpui_trial — U1 (viết trước) — vòng 2 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `03-planner.md` (bảng "Việc cho rust-tester")
- Tiếp tục từ: `02-rust-tester.md`

## Cần xử lý
### Báo cho orchestrator
- `tools/erd-gpui-trial/tests/perf_generate.rs` (vòng 1) có một dòng `assert!` chưa đúng `rustfmt` (edition 2021 và 2024). Vòng này chỉ được thêm vào `cli.rs`, `schema_sql.rs` nên chưa sửa. `rust-ui` không sửa test, nên `s3b-check verify --only ui` sẽ FAIL ở bước fmt nếu crate được format kiểm cả test. Đề nghị cho `rust-tester` chạy `rustfmt` file này (chỉ khoảng trắng, không đổi assert) trước khi ghi hash test.
- Cập nhật hash test trong checkpoint (`cli.rs`, `schema_sql.rs` đã đổi).

## Kết quả
### Test viết trước
19 test cũ giữ nguyên assert; thêm 14 test (`cli.rs` 9, `schema_sql.rs` 5).

| File / test mới | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `tests/cli.rs`: `parse_without_args_gives_every_default`, `parse_reads_every_window_flag`, `parse_maps_each_choice_to_its_variant`, `parse_reads_emit_sql`, `parse_leaves_zoom_limits_to_the_view`, `parse_rejects_out_without_bench`, `parse_rejects_non_finite_zoom`, `parse_rejects_flag_without_value`, `usage_lists_every_flag` | U1 b2 | chưa có / FAIL |
| `tests/schema_sql.rs`: `quotes_inside_names_are_doubled`, `composite_key_and_every_fk_action`, `table_without_pk_has_no_primary_key`, `empty_schema_only_creates_the_schema` | U1 b5 | chưa có / FAIL |
| `tests/schema_sql.rs`: `generated_flags_match_the_foreign_keys` (kèm: file `--emit-sql` bằng `to_sql(generate(1000, 1))`) | U1 b3–4 | chưa có / FAIL |

FAIL hiện tại: `manifest path tools/erd-gpui-trial/Cargo.toml does not exist` (chưa có crate).
Đã kiểm với crate stub tạm ngoài repo: 33/33 PASS (test biên dịch được với đúng chữ ký của plan và qua được ca đúng). `s3b-check recheck` đã chạy. Không có RG.

Lệnh hẹp: `cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml` (`--test cli|schema_sql|perf_generate`).

### Ràng buộc test đặt lên code (rust-ui đọc, thay cho mục cùng tên ở log 02)
- Binary `erd-gpui-trial`; lib `erd_gpui_trial` công khai `cli` và `schema::{generate, sql}` theo plan §Dữ liệu và chữ ký của U1. Test import: `cli::{parse, Args, Bench, Scenario, UiMode, UiSize, USAGE}`, `schema::{Schema, Table, Column, ForeignKey, FkAction}`, `schema::generate::generate`, `schema::sql::to_sql`. Field phải `pub` (test dựng struct đủ field, thêm field khác là không biên dịch).
- `parse`: `Err` là một dòng, không rỗng. `--zoom` hữu hạn ngoài 0,1–2 được giữ nguyên giá trị. `USAGE` chứa đủ 9 cờ.
- Tham số sai: mã thoát 2, stderr là cách dùng (có chữ `--tables`). Ghi file lỗi: mã thoát 1, stderr không rỗng, không panic.
- `--emit-sql` ghi đúng nguyên văn `to_sql(&generate(tables, seed))`.
- `to_sql`: câu đầu `CREATE SCHEMA IF NOT EXISTS "erd_trial";`; schema rỗng chỉ có câu đó. Bảng viết `"erd_trial"."ten"`, mọi định danh trong nháy kép, `"` trong tên nhân đôi; `data_type` nguyên văn. Mọi `CREATE TABLE` trước `ALTER TABLE`. PK là một mục không đặt tên trong `CREATE TABLE`; không có cột PK thì SQL không có chữ `PRIMARY`. Mỗi FK đúng một câu `ALTER TABLE ... ADD CONSTRAINT "x" FOREIGN KEY (..) REFERENCES "erd_trial"."t" (..) ON DELETE .. ON UPDATE ..`, giữ thứ tự cột của `source_columns`, `target_columns`.
- `generate`: `is_pk` kéo theo `not_null`; `is_fk` khớp `source_columns` hai chiều; `target_columns` là đúng tập cột PK của bảng đích; không tên bảng, cột, constraint nào chứa `"`; hai đầu FK cùng họ kiểu. Số cột 1000/2000 bảng đúng 36.500/75.000; FK 421–513 / 841–1027.
- Nạp được vào Postgres: tên không trùng sau khi cắt 63 byte (tên bảng, cột trong bảng, tên khoá, constraint trong một bảng).
- Dạng đặc biệt (1000 và 2000 bảng seed 1; 1000 bảng seed 7): FK nhiều cột, FK tự trỏ, bảng không quan hệ, bảng 1 cột, bảng 200 cột, tên đúng 63 ký tự và không tên nào dài hơn; tên Việt, Nhật (có kana), Trung (chữ Hán không kèm kana), Nga, Đức (có ä/ö/ü/ß).
- `--tables` 1, 2, 3, 10 xuất đúng số bảng, không panic.
- PERF-U1-01: `generate(2000, 1)` ≤ 200 ms bản release.

### Không test được
- U1 b1 (tạo crate), b6 (`COMPONENTS.md`): build và tài liệu.
- Nạp SQL 2000 bảng vào Postgres thật: crate không có client DB; thuộc "Tiêu chí xong", verifier kiểm.
- `main` in lý do rồi `USAGE`: test chỉ kiểm mã 2 và `--tables` có trong stderr.

### File đã sửa
- `tools/erd-gpui-trial/tests/cli.rs`
- `tools/erd-gpui-trial/tests/schema_sql.rs`
