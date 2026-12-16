# code-reviewer — SP-21/mongo_redis_connect — C1, Q1–Q7, T1, T2 — vòng 2 — 2026-12-08
- Trạng thái: XONG (ĐẠT)
- Phản hồi log: sprints/sprint-21/logs/mongo_redis_connect/010-code-reviewer.md, 012–017
## Cần xử lý

### Trạng thái từng mã lỗi (vòng 1)
- C1: đã sửa đúng. `SqlResultPanel.tsx:20,138` là `provider: Provider | null` (bắt buộc); nơi gọi production duy nhất `SqlTabDetail.tsx:293` đã truyền `provider`; test dùng `base` chung có `provider: null`, assert không đổi.
- Q1: đã sửa đúng (doc `mod actor` ở 6 driver, `Cmd::ListDatabases` thêm MongoDB, Redis).
- Q2: đã sửa đúng (`drivers/actor.rs:115-119`).
- Q3: đã sửa đúng (`rust/README.md:19`).
- Q4: đã sửa đúng (`mongodb/schema.rs:29` dùng `super::ADMIN_DB`, cùng giá trị).
- Q5: đã sửa đúng (`MAX_REDIS_DATABASE = 65535`, `dbProfileSchema.ts:31,87-88`; test biên 65535/65536 có sẵn).
- Q6: đã sửa đúng. `validateConfig`: MongoDB/Redis thiếu host → "host is required"; 4 provider cũ giữ "host and username are required"; vẫn bọc `errInvalidConfig` (DBE010). Test tạm 25 case PASS và đã xoá.
- Q7: đã sửa đúng. `rust_ffi` chỉ coi là uỷ quyền khi thân có `s3b_ffi::call(`/`s3b_ffi::free(`; đã đối chiếu `ffi.rs`: `s3b_call`, `s3b_free` gọi đúng dạng đầy đủ đó, `s3b_init`/`s3b_cancel` tự bọc `catch_unwind`, nên check vẫn PASS với code hiện tại và bắt được hàm chỉ nhắc tới `s3b_ffi::OK`.
- T1: đã sửa đúng. Hai test mới gọi thẳng `databases()` (tín hiệu đã huỷ; huỷ khi `CONFIG GET` đang Hang) và assert `CANCELLED`; xoá nhánh `Err(e) if e.code == CANCELLED` thì lỗi rơi vào `Err(_) => None` → `Ok(16 db)` → test đỏ.
- T2: đã sửa đúng (`afterEach` reset `mocks.scale`/`mocks.visible`, `JsonDocumentList.test.tsx:46-49`).

### Phát hiện mới
- T3 [low] [redis/actor.rs (unit):1025](rust/tests/unit/drivers/redis/actor.rs#L1025): test cũ `list_databases_when_cancelled_is_an_error_not_the_fallback` vẫn giữ tên cũ dù thực chất chỉ kiểm actor từ chối lệnh đã huỷ trước khi chạy (vòng 1 T1 bước 3 đề xuất đổi tên) → đổi thành `list_databases_cancelled_before_running_is_rejected`. Agent: `rust-tester`

### Kế hoạch sửa
Bỏ qua được (low, không chặn): T3
Cần người dùng quyết trước: không có

## Kết quả
- Phạm vi vòng 2: chỉ các hunk sửa theo mã vòng 1 (không có snapshot `review-n.diff`, đối chiếu theo log 012–017 và `git diff HEAD` của đúng file/đoạn liên quan). Phần lõi đã khớp ở vòng 1 không review lại.
- Không có hunk mới đổi chữ ký, nhánh lỗi hay đường nóng ngoài các mã cũ. Q6 chỉ tách message, không đổi message code, không cần sinh lại bindings.
- Ghi chú từ tester (không phải phát hiện): 4 test frontend timeout 5000ms khi chạy toàn bộ song song (react-tester 015), test MariaDB `cancel_while_peeking...` dựa vào đồng hồ thật flaky 1 lần (rust-tester 016); chạy riêng đều PASS. Verifier nên chạy lại để xác nhận.
- Vấn đề có sẵn: test MariaDB `rust/tests/mysql.rs:550` assert `t0.elapsed() < 2s` dễ flaky khi máy tải.
- Cần cập nhật CLAUDE.md: không.
- Kết luận: ĐẠT (chỉ còn T3 low).
<!-- end -->
