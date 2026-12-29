# planner — SP-23/erd_gpui_trial — U1 (bước 3b) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: `02-rust-tester.md` (3 câu hỏi)
- Tiếp tục từ: không có

## Cần xử lý
Không có câu hỏi cho người dùng: cả ba là quyết định kỹ thuật.

### Trả lời câu hỏi
1. `cli::parse`, `Args`: đã chốt ở `plan/erd_gpui_trial.md` §Dữ liệu và chữ ký của U1. Thêm hai lỗi trước đây chưa ghi: `--out` thiếu `--bench`, `--zoom` là `nan`/`inf`.
2. Nháy kép: chốt field của `Schema`, `Table`, `Column`, `ForeignKey` và chữ ký `to_sql`, test bằng schema dựng tay. Không cho `generate` sinh tên chứa `"`, vì SQL đó còn nạp vào ERD hiện tại để đo ở U4, tên lạ có thể làm hỏng phép đo. Test U3 (`build_graph`) cũng cần dựng schema tay.
3. Số FK: giữ ±10%. 1000 bảng: 421–513; 2000 bảng: 841–1027. Số cột vẫn phải đúng chính xác.

### Việc cho rust-tester (trước khi giao rust-ui)
Giữ nguyên 19 test đang có, không bỏ, không sửa assert. Thêm:

| File | Test cần thêm | Mã |
|---|---|---|
| `tests/cli.rs` | `parse(&[])` → `Args` với đủ 8 giá trị mặc định | U1 b2 |
| `tests/cli.rs` | `--tables 2000 --seed 7 --theme dark --size large --zoom 0.5 --bench zoom --out b.json --ready-file r.json` → đúng từng field | U1 b2 |
| `tests/cli.rs` | `--theme light`, `--size small`, `--size medium`, `--bench pan`, `--bench drag` → đúng biến thể; `--emit-sql s.sql --tables 10` → `emit_sql`, `tables` | U1 b2 |
| `tests/cli.rs` | lỗi: `--out` thiếu `--bench`; `--zoom nan`, `--zoom inf`; mỗi cờ có giá trị đứng cuối mà thiếu giá trị | U1 b2 |
| `tests/schema_sql.rs` | schema dựng tay có `"` trong tên bảng, cột, FK → SQL có `""` ở từng chỗ, đọc lại bằng `parse` có sẵn ra đúng tên gốc | U1 b5 |
| `tests/schema_sql.rs` | FK 2 cột dựng tay → một constraint, đúng thứ tự cột hai đầu; đủ 5 `FkAction` ở `ON DELETE` và `ON UPDATE` | U1 b5 |
| `tests/schema_sql.rs` | bảng không có cột PK → không có `PRIMARY KEY`; `Schema::default()` → chỉ có câu `CREATE SCHEMA` | U1 b5 |
| `tests/schema_sql.rs` | `generate(1000, 1)`: `is_pk` → `not_null`; `is_fk` khớp `source_columns` hai chiều; `target_columns` là toàn bộ cột PK của bảng đích; không tên nào chứa `"` | U1 b3–4 |

`tests/schema_sql.rs` đã có struct `Table` riêng: import kiểu của crate qua bí danh để không trùng tên.
Test mới phải fail vì chưa có crate. Chạy xong, orchestrator cập nhật hash test trong checkpoint.

### Báo cho orchestrator
Plan của U2–U9 cũng nêu hàm mà chưa ghi đủ tên field và kiểu tham số (ví dụ `tokens`, `selection`, `search` ở U2, U3; `summarize` ở U4). `rust-tester` có thể dừng với cùng loại câu hỏi ở mỗi task. Đề nghị gọi `planner` chốt chữ ký U2–U4 một lần trước khi viết test U2; U5–U9 để sau cổng dừng. Chưa làm ở lần này vì ngoài ba câu được giao.

## Kết quả
- `plan/erd_gpui_trial.md`: thêm §Dữ liệu và chữ ký của U1; sửa U1 bước 2–4, U2 bước 2–3 (dùng lại `UiMode`, `UiSize` của `cli.rs`), ba dòng U1 ở bảng Case mới.
- `plan/history.md`: thêm một dòng.
- Không đổi phạm vi, mã task, RG, checklist, cổng dừng hay `plan.md`.
