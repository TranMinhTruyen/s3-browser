# rust-native — SP-21/mongo_shell_syntax — N8 (sửa B1-B6) — vòng 1 — 2026-12-14
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mongo_shell_syntax/006-code-reviewer.md
## Cần xử lý
- Cho rust-tester: test `rust/tests/unit/drivers/mongodb/shell.rs` `insert_update_delete_drop` (dòng ~172, `junk: 1`) fail CHỦ Ý do B3 (nay báo `unsupported option junk`). Sửa: bỏ `junk`, thêm case khoá lạ (`junk`, `sort`, `upsret`) ra lỗi; thứ tự khoá `spec` theo thứ tự người dùng gõ. Test cũ khác không fail.
- Test mới cần: B1 (update không toán tử / replaceOne có toán tử / pipeline / `replaceOne(f,{})`), B2 (`.sort`, `.sort é`, `.limit;`, `.limit[5)` + quét cắt ở mọi ranh giới ký tự), B4 (16 khoá EJSON, `t: 4294967295`, `$date` numberLong/chuỗi), B5 (`NumberLong(9007199254740991)` ok, `...993` lỗi, dạng chuỗi và `{$numberLong}` giữ), B6 (`db.x.getCollection('y').drop()` lỗi unsupported).
## Kết quả
Chỉ sửa `rust/src/drivers/mongodb/shell.rs`.
- B1 đã sửa: sau ba `want`, xét khoá đầu của đối số 2 (đúng phương án). Lỗi báo tại `(`.
- B2 đã sửa: `call` tự `skip_ws` + `eat('(')`. Ba nơi gọi còn lại đứng sẵn tại `(`, không đổi hành vi.
- B3 đã sửa: xoá `copy_keys`, vòng lặp báo `unsupported option <k>`.
- B4 đã sửa: `plain_tag_numbers` gọi khi `object` gặp `}`, chỉ xét object một khoá. Đã rà 16 khoá: chỉ `$minKey`, `$maxKey`, `$date`, `$timestamp{t,i}` chứa số trơn; còn lại là chuỗi/bool/object chuỗi (`$oid`, `$numberX`, `$regularExpression`, `$uuid`, `$binary`, `$symbol`, `$code`, `$undefined`, `$dbPointer`) hoặc `$scope` (document thường, giữ thẻ). Khác reviewer: `plain` chỉ chạy khi giá trị là object (reviewer ghi "as_i64 nhận cả chuỗi" nên `$date: "2024-..."` suýt bị phá).
- B5 đã sửa: `as_i64` parse thẳng chuỗi của `$numberInt`/`$numberLong`; `$numberDouble` chỉ nhận nguyên và `|x| <= 2^53-1`. `as_f64` tách `number_tag` dùng chung. Nơi gọi `as_i64`: chỉ `NumberLong`, `NumberInt` (limit/skip dùng `Want::Integer` theo thẻ, ISODate dùng chuỗi, không qua `as_i64`) nên input hợp lệ không đổi; `NumberLong(1e18)` literal nay lỗi (đúng chủ ý, mất chính xác); `Long(3000000000)` vẫn chạy. Đổi chữ lỗi NumberLong.
- B6 đã sửa: `getCollection` chỉ nhận khi `coll.is_empty()`.
- Tự kiểm (CARGO_BUILD_JOBS=2): `cargo fmt` ok, `clippy --lib -D warnings` ok; `cargo test --lib mongodb`: 178 pass, 1 fail (test `junk` nói trên).
- API cho Go: không đổi (method, JSON, mã lỗi, chữ ký FFI giữ nguyên; chỉ thêm các lỗi parse mới trong cùng định dạng `invalid command: ... line:col`).
## Tiến độ
- B2, B6, B1, B3, B4, B5 xong trong shell.rs; fmt, clippy, test lib mongodb chạy.
<!-- end -->
