# rust-tester — SP-23/erd_gpui_trial — U1 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
### Cần hỏi người dùng
Plan chưa chốt tên field và chữ ký nên ba phần dưới đây chưa có test (không tự đặt tên). Chuyển `planner` trước.

1. U1 b2: plan không ghi chữ ký `cli::parse` và tên field của `Args`, nên case "mặc định" và "đủ tham số" (cửa sổ) không test được. Xử lý thế nào?
   - (Recommended) Planner chốt chữ ký `parse` và field `Args` vào "Hợp đồng giữa các lớp", `rust-tester` bổ sung hai case này.
   - Bỏ hai case unit test, verifier kiểm bằng ready JSON và ảnh.
2. U1 b5: quy tắc "nháy kép trong tên được nhân đôi" chỉ test được khi có tên chứa `"`; bước 4 không đòi `generate` sinh tên như vậy, còn field của `Schema` chưa chốt để test dựng tay. Xử lý thế nào?
   - (Recommended) Thêm vào U1 b4 một tên bảng và một tên cột có dấu `"`, `rust-tester` thêm assert trên file `--emit-sql`.
   - Planner chốt field của `Schema`, `Table`, `Column`, `ForeignKey` và chữ ký `to_sql`, `rust-tester` test bằng schema dựng tay.
3. U1 b4: "khoảng 467 FK mỗi 1000 bảng" không ghi dung sai; test đang cho ±10% (1000 bảng: 421–513). Giữ không?
   - (Recommended) Giữ ±10%.
   - Planner chốt dung sai hoặc số chính xác.

## Kết quả
### Test viết trước
| File / test | Mã | PASS cũ / FAIL mới |
|---|---|---|
| `tests/cli.rs`: `zero_tables_is_usage_error`, `non_numeric_or_missing_table_count_is_usage_error`, `unknown_theme_is_usage_error`, `unknown_size_is_usage_error`, `non_numeric_seed_or_zoom_is_usage_error`, `bench_without_out_is_usage_error`, `unknown_bench_scenario_is_usage_error`, `unknown_flag_is_usage_error`, `emit_sql_with_zero_tables_writes_nothing` | U1 b2 | chưa có / FAIL |
| `tests/cli.rs`: `emit_sql_under_a_regular_file_exits_1`, `emit_sql_onto_a_directory_exits_1` | U1 b5 | chưa có / FAIL |
| `tests/schema_sql.rs`: `schema_of_1000_tables`, `schema_of_2000_tables`, `another_seed_keeps_counts_and_shapes`, `same_seed_gives_identical_file`, `different_seed_gives_different_schema`, `default_seed_is_1`, `very_small_schemas_are_valid` | U1 b3–5 | chưa có / FAIL |
| `tests/perf_generate.rs`: `perf_u1_01_generate_2000_tables_within_200_ms` | PERF-U1-01 | chưa có / FAIL |

FAIL hiện tại: `manifest path ... tools/erd-gpui-trial/Cargo.toml does not exist` (chưa có crate).
Lệnh hẹp: `cargo test --locked --release --manifest-path tools/erd-gpui-trial/Cargo.toml` (`--test cli|schema_sql|perf_generate`).
Đã kiểm bộ test với một crate stub tạm ngoài repo: 19/19 PASS (lỗi trong chính test đã được loại trừ ở mức biên dịch và ca đúng). `s3b-check recheck` đã chạy. Không có RG.

### Ràng buộc test đặt lên code (rust-ui đọc)
- Binary tên `erd-gpui-trial`; lib `erd_gpui_trial` công khai `schema::generate::generate(tables, seed)` (test PERF import đúng đường dẫn này).
- Tham số sai: mã thoát 2, stderr là cách dùng (có chữ `--tables`). Ghi file lỗi: mã thoát 1, không panic.
- DDL: bảng viết `"erd_trial"."ten"`, mọi định danh trong nháy kép; mọi `CREATE TABLE` trước `ALTER TABLE`; FK chỉ qua `ALTER TABLE ... ADD CONSTRAINT "x" FOREIGN KEY (..) REFERENCES "erd_trial"."t" (..)`, cột đích là PK/UNIQUE, hai đầu cùng họ kiểu. `CREATE SCHEMA` được phép.
- Nạp được vào Postgres: tên không trùng sau khi cắt 63 byte (tên bảng, cột trong bảng, tên khoá, constraint).
- Dạng đặc biệt (cả 1000 và 2000 bảng, seed 1; 1000 bảng seed 7): FK nhiều cột, FK tự trỏ, bảng không quan hệ, bảng 1 cột, bảng 200 cột, tên đúng 63 ký tự và không tên nào dài hơn; tên Việt, Nhật (có kana), Trung (chữ Hán không kèm kana), Nga, Đức (có ä/ö/ü/ß).
- `--tables` 1, 2, 3, 10 vẫn xuất đúng số bảng, không panic.

### Không test được
- U1 b1 (tạo crate), b6 (tài liệu `COMPONENTS.md`): build và tài liệu.
- Nạp SQL 2000 bảng vào Postgres thật: crate không có client DB (b1 giới hạn dependency); thuộc "Tiêu chí xong", verifier kiểm.
- `is_pk`, `is_fk`, tên constraint trong struct: không lộ qua dòng lệnh, chờ câu hỏi 2.

### Ghi chú
- PERF-U1-01 đo giờ thật (lấy lần nhanh nhất trong 5, bỏ qua ở bản debug) vì plan đòi mốc thời gian; `testing.md` §TDD khuyên đếm, nhưng hàm thuần này không có gì để đếm.

### File đã thêm
- `tools/erd-gpui-trial/tests/common/mod.rs`
- `tools/erd-gpui-trial/tests/cli.rs`
- `tools/erd-gpui-trial/tests/schema_sql.rs`
- `tools/erd-gpui-trial/tests/perf_generate.rs`
