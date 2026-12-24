# verifier — SP-22/mongo_documents — verify F16 (RG-F16-01, VF-MGD-01..18) — vòng 9 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/103-react-tester.md, logs/mongo_documents/105-e2e-writer.md, logs/mongo_documents/094-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
1. e2e-writer: `verify/mongo_documents/verify.spec.mts` dòng 2385 tìm ô "Authentication method" bằng `getByRole('textbox', ...)`, trong khi Mantine `Select` có role `combobox`. VF-MGD-18 dừng ở đây (hết 420000 ms), 5 biến thể còn lại bị bỏ qua.
2. e2e-writer: bảng "Kết quả" của `scenario.md` chưa có dòng VF-MGD-18 (verifier không được thêm dòng).
3. react-frontend (đo lại trên máy rảnh trước khi sửa code): VF-MGD-07 KHÔNG ĐẠT 3/3 lượt ở ngưỡng cuộn 4000px.

## Kết quả
### s3b-check verify --base origin/SP-22/release --require-db (exit 0, ĐẠT, 464 s)
Phạm vi 927 file (rust 16, go 0, fe 195); lớp rust, go, fe; coverage 73 file FE production đã đổi.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | CẢNH BÁO | `rust/src/bench_alloc.rs`, `rust/src/lib.rs`: allocator đo sau feature `bench-alloc` (log 016, 037), chấp nhận |
| File Go đổi có test | PASS | |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | không có code mới |
| Test cũ không bị sửa | CẢNH BÁO | các file đều từ task trước, đã chấp nhận ở log 094; F16 chỉ thêm test |
| i18n đủ 7 ngôn ngữ | PASS | |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest | PASS | 274 file, 6304/6304 |
| console sạch khi chạy test | PASS | |
| FE coverage >= 95% dòng đổi | PASS | 73 file |
| cargo fmt, clippy, build, test | PASS | |
| go vet, build, test, golangci-lint | PASS | |
| bindings mới nhất (`bindings --check`) | PASS | |
| RG của plan | PASS | RG-F16-01 PASS, toàn bộ suite PASS |
| Checklist verifier của plan | FAIL | đo lại VF-MGD-07 không đạt ngưỡng; B1 desktop chưa kiểm (không có case auto-desktop, chuyển danh sách kiểm tay) |
| Verify Playwright | FAIL | ĐẠT 16, KHÔNG ĐẠT 2, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 17 dòng và dòng ngày; thiếu dòng VF-MGD-18 |

Test cũ phải pass nguyên trạng: không có thay đổi trong cây làm việc; `DeleteBucketModal.test.tsx` chỉ thêm dòng so với base.

### Playwright (chế độ server, Docker profile db,s3 healthy, `e2e:build` exit 0)
- Lượt 1 (cả bộ): VF-01..06 đạt, VF-07 lỗi, 40 bài sau bị bỏ qua do serial.
- Lượt 2 (`VF-MGD-(0[89]|1[0-8])`, `--max-failures 0`): ĐẠT 34, KHÔNG ĐẠT 1, bỏ qua 5. VF-08, 09 (4/4), 10..15, 16 (6/6), 17 đạt.
- Lượt 3, 4: chạy lại VF-07 (`--keep`), đều lỗi; app giữ lại đã tắt bằng `e2e --stop`.
- Lượt 5, 6: VF-18 medium light, dark (`--global-timeout 240`) để lấy ảnh; hết giờ ở cả hai, teardown bị cắt nên dữ liệu thử có thể còn trong MinIO/DB test.

VF-MGD-07 (ms; 5 lượt đo mỗi lần chạy):

| Lần | Expand All | Bật/tắt tối đa | 120px: khung > 50 | 4000px: khung > 50 | 4000px: khung dài nhất |
|---|---|---|---|---|---|
| 1 | 188/188/161/213/202 | 42 | 0 | 1/2/0/1/0 | 67 |
| 2 | 182/238/190/168/282 | 38 | 0/0/2/0/2 | 2/1/1/0/1 | 67 |
| 3 | 253/266/234/188/257 | 47 | 1/0/1/0/0 | 1/3/1/0/0 | 83 |

Mong đợi 4000px: trung vị 0, không lượt nào > 2, dài nhất <= 67. Vòng 8 đạt (dài nhất 50, Expand All tối đa 197). Chưa rõ nguyên nhân: số đo vòng này cao hơn cả ở Expand All, có agent khác chạy cùng lúc; CPU 24% đo một lần sau các lượt. WebView2 chưa kiểm. Bằng chứng: `verify/mongo_documents/out/results/VF-MGD-07-vong9/`.

VF-MGD-18:
- Light small: lỗi ở bước kiểu đăng nhập (mục 1). Trước bước đó không có lỗi đo nào được báo. Bằng chứng: `out/results/VF-MGD-18-vong9/`.
- Ảnh medium light và dark đã xem một phần các ảnh zoom (s3, menu, tooltip, objects, upload, connect): không thấy chữ hay icon bị góc bo cắt; số "Thực tế" trên ảnh chú thích đã xem khớp "Mong đợi". Không xem hết từng ảnh zoom.
- Chưa có ảnh, chưa kiểm: oidc, settings, toast, sql, popup, find, tree, erd; cỡ small và large chưa đo xong.
