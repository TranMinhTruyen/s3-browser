# 001 rust-native — N1 (HOÀN THÀNH)
- main.rs: thêm `temp_db_path()` (AtomicU64), `bench_db` gọi `bench_db_at(kind,args,env,path)`; rows rỗng trả Vec rỗng trước khi tạo file. Test `bench_db_sqlite_measures_every_row_count` dùng `bench_db_at` + assert path riêng.
- Cargo.toml: `libsqlite3-sys = "0.40"`; Cargo.lock không đổi.
- `cargo test --example db_bench` x10: 10/10 đạt (không tạo tải CPU theo điều phối); fmt, clippy -D warnings đạt.
- Báo cho planner: không có.
