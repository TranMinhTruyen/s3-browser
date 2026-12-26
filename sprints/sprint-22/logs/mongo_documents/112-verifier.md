# verifier — SP-22/mongo_documents — verify cả 3 lớp, UI-17/18, VF-MGD-01..18 — vòng 10 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/106-verifier.md, 109-e2e-writer.md, 110-react-frontend.md, 111-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
- Người dùng: 10 test S3 bị bỏ qua (VF-MGD-09 S3 light và dark, 11 S3, 12 S3, 18 trang S3 6 biến thể) vì không có `test-env/.env.e2e` và biến `E2E_S3_*` không có trong process hay Windows User scope. Đặt file rồi chạy lại: `s3b-check e2e --e2e-dir sprints/sprint-22/verify/mongo_documents --grep "VF-MGD-(09|11|12)|VF-MGD-18 .*trang S3"`.
- Người dùng (kiểm tay app desktop): B1 (mở cửa sổ chính và ERD, kéo, phóng to; đóng app khi còn tab SQL chưa lưu, làm hai lần, không treo); UI-14/15 (kéo tab qua lại 20 lần ở S3, SQL, ERD; lưu SQL trước); UI-16 (ba cỡ: cửa sổ chính, ERD, Settings, hộp thoại kết nối và upload); VF-MGD-07 trên WebView2 chưa kiểm.
- e2e-writer (low, không làm FAIL): ảnh `out/VF-MGD-18-<theme>-medium-toast.png` chụp lúc toast còn đang trượt vào (mờ, lấn mép trên cửa sổ); nên chờ hết chuyển động rồi chụp. Ảnh zoom không thấy góc cắt chữ, icon; vị trí cuối của toast chưa xác nhận được từ ảnh.
- Báo cho planner: `plan/` chưa ghi UI-17, UI-18 (người dùng thêm giữa sprint).

## Kết quả
- Phạm vi: `--base origin/SP-22/release --require-db`; rust 16, go 0, fe 197 file; `frontend/package.json` và `rust/Cargo.lock` nâng phiên bản.
- `@codemirror/view`: chỉ một bản 6.44.5; tsc, vitest đạt (lỗi ở log 111 không còn).

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | CẢNH BÁO | `rust/src/bench_alloc.rs`, `rust/src/lib.rs`: code đo sau feature `bench-alloc` mặc định tắt (log 016, 037), chấp nhận |
| File Go đổi có test; alias.go | PASS | |
| Message code, i18n | PASS | |
| Test cũ không bị sửa | CẢNH BÁO | 27 file test do các task trước và UI-17; không file nào thuộc danh sách "phải pass nguyên trạng" bị đổi dòng cũ (diff chỉ thêm) |
| File FE đổi có test; không `console.*` | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest, console sạch | PASS | 275 file, 6323/6323 |
| FE coverage dòng đổi >= 95% | PASS | 73 file |
| cargo fmt, clippy, build (DLL release) | PASS | |
| cargo test | PASS | lượt đầu FAIL do container mssql chưa chạy (12 test `create_foreign_key.rs` không nối được); bật profile `mssql`, chạy lại `--only rust` đạt; đã `env down --profile mssql` sau đó |
| go vet, go build, go test, golangci-lint | PASS | 5 package Go đạt |
| bindings mới nhất | PASS | `bindings --check` khớp |
| Kịch bản RG của plan | PASS | toàn bộ suite đạt, gồm RG-B1-01 |
| Checklist verifier của plan | PASS | mục B1 desktop: chưa kiểm (không có case auto-desktop), chuyển kiểm tay theo checklist; bảng đo ở log cũ chỉ tra bằng grep, không soát lại từng bảng |

- Playwright lượt 1 `--grep "VF-MGD-(0|1[0-7])"`: 37 đạt, 4 bỏ qua (S3), 0 lỗi, 498s. Lượt 2 `--grep "VF-MGD-18 "`: 18 đạt, 6 bỏ qua (S3), 0 lỗi, 77s.
- Case: ĐẠT 14 (01-08, 10, 13-17), BLOCKED 4 (09, 11, 12, 18), KHÔNG ĐẠT 0, MANUAL 0.
- VF-MGD-07 (Chromium, 5 lượt): Expand All 100-122 ms; bật/tắt 18-21 ms; cuộn 120px và 4000px không khung nào > 50 ms, dài nhất 33 ms. Đạt ngưỡng F9.
- UI-17/18 (VF-MGD-15, 16): 12 biến thể đạt; ảnh cho thấy tab cuối đủ hai chân cong; khoảng tới nút cuộn đo được 16,3px (medium, SQL).
- VF-MGD-18: ảnh `-s3`, `-menu`, `-tooltip`, `-objects`, `-upload` trong `out/` là của lượt trước (20:04), không dùng làm bằng chứng.
- Bảng kết quả `scenario.md`: đã cập nhật 18 dòng và dòng ngày.
- Không chạy `graphify`, không lệnh git đổi cây. Container `db`, `s3` còn chạy.
