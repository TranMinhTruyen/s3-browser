# rust-tester — SP-22/mongo_documents — T1 (RG-N3-03) — vòng 2 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/017-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
không áp dụng (chỉ thêm test)

## Kết quả
- Chế độ: Sprint bổ sung (T1). Không sửa code production.
- File test: `rust/tests/unit/drivers/mongodb/command.rs`, thêm `rg_n3_03_json_create_and_aggregate_are_accepted_in_typed_order` (chỉ thêm dòng).
- `verify --only rust --require-db --base origin/SP-22/release`: ĐẠT. cargo test 2181 PASS, 0 FAIL, 6 ignored; không thấy dòng skip. fmt, clippy, build PASS.
- Hai CẢNH BÁO của tool là trên cả diff của branch: "Test cũ không bị sửa" (dòng của `command.rs` trong đó không do lần chạy này, lần này chỉ chèn), "File Rust đổi có test" (`bench_alloc.rs`, `lib.rs`).

| Mã RG | Tên test | Kết quả |
|---|---|---|
| RG-N3-03 (đường JSON) | `rg_n3_03_json_create_and_aggregate_are_accepted_in_typed_order` | PASS (ngay trên code hiện tại) |

Phủ: JSON `create` + `capped`/`size`; `aggregate` + `pipeline` + `cursor` (có và không `allowDiskUse`, `collation`); `create` đứng trước `aggregate`. Assert được nhận, `Kind`, thứ tự khoá, giá trị và kiểu BSON của `create`.
