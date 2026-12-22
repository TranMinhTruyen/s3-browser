# 012 verifier, SP-22/user_bugs

- `s3b-check verify --include <7 file FE> --require-db`: exit 1. FAIL: FE coverage (connectSchema.ts B 3/4, dbProfileStore.ts B 5/6), cargo test (mysql `close_inside_a_transaction_with_a_big_cursor_is_fast::mysql`, "hết hạn chờ: p2_close", tests/my_common/mod.rs:328; lặp 3 lần đều lỗi; `cargo test --workspace --no-fail-fast` chỉ có đúng test này lỗi). CẢNH BÁO: test cũ bị sửa 1 dòng ở stringUtils.test.ts, ErdPickers.test.tsx, rust/tests/unit/drivers/actor.rs (cả ba nằm trong "được phép sửa theo plan").
- vitest 5688 đạt, go test -tags portable đạt, clippy/fmt/lint/tsc đạt.
- postgres_cancel_lost + postgres_cancel_race chạy 10 lần: đạt (7 + 11 test mỗi lần).
- Bindings: `noPassword?: boolean` có ở frontend/bindings/S3Browser/models/db/models.ts; import @wails đủ; chỉ test Go mới hơn bindings.
- Verify Playwright: BỎ QUA, chờ sửa FAIL. scenario.md không đổi. Không bật Mongo tạm.
