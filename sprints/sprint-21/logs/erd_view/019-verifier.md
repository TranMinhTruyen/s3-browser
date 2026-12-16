# verifier — SP-21/erd_view — F29 — vòng 3 — 2026-12-15
- Trạng thái: XONG (CHƯA ĐẠT: 2 case KHÔNG ĐẠT)
- Phản hồi log: 016-react-tester.md, 017-go-tester.md, 018-e2e-writer.md
- Mốc: rust=e69de29bb2d1 (không đổi Rust) go=3fcccc2b6b42 fe=517ce5853e98

## Cần xử lý
- V1 (react-frontend, UI): VF-ERD-10 KHÔNG ĐẠT. Ô chọn hồ sơ ở toolbar ERD cắt chữ "VF ERD PostgreSQL" (dấu `...`) ở cỡ Medium và Large. Số đo (script đo trong thư mục tạm, cùng luồng VF-ERD-10): nút rộng 11rem = 154/176/198 px (small/medium/large); vùng chữ clientWidth 112/128/144; chữ scrollWidth 113/132/158. Thiếu 1/4/14 px; small chỉ lệch 1 px (nằm trong ngưỡng +1 của spec). Chữ cần khoảng 8,8rem + 3rem lề/icon, nên cần rộng từ ~12rem (hoặc min-width theo nội dung). Tên "VF ERD PostgreSQL" là tên hồ sơ thật của spec (17 ký tự), không phải tên test quá dài. Ô database/schema không bị cắt.
- V2 (e2e-writer, kèm câu hỏi cho orchestrator): VF-ERD-12 KHÔNG ĐẠT ở verify.spec.mts:755 (`strokes(dbRow(...e2e_erd))` phải có màu sẵn sàng). ERD đã chọn database, tự mở, hiện tab `ERD public`, bảng `orders`, ô schema `public`; chỉ cây ở trang chính vẫn mờ. Nguyên nhân: trang chính không nghe `DbConnectionChanged` (chỉ `pages/erd/hooks/useErdEvents.ts` nghe), plan F29 không yêu cầu cây chính đồng bộ. Hai hướng: (a) bỏ/sửa dòng 755 trong spec và scenario.md (e2e-writer); (b) người dùng muốn cây chính đồng bộ thì thêm vào plan cho react-frontend. Bước sau dòng 755 (bấm + lần hai, chọn lại sơ đồ đã mở, ảnh VF-ERD-12-02/03) chưa được chạy.
- V3 (e2e-writer, độ bền spec): spec không `serial`; khi một test hỏng thì Playwright khởi động worker mới và `beforeAll` DROP/tạo lại `e2e_erd` trong lúc app (backend) còn giữ kết nối cũ. Hậu quả đã thấy: ở lần chạy đủ VF-ERD-10 hỏng kéo VF-ERD-12 và VF-ERD-13 PG hỏng theo (trace: `GetSchemaTree` e2e_erd trả `DBE006 connection closed`). VF-ERD-13 PG chạy riêng (`-g`) PASS. Gợi ý: `beforeAll` không DROP khi database đang có kết nối từ app, hoặc ngắt kết nối hồ sơ trước khi tạo lại.
- Ghi chú không phải lỗi (cho planner/orchestrator): `OpenDatabase` coi database "đã mở" theo bảng nội bộ nên không phát hiện kết nối chết sau khi server cắt (cùng triệu chứng V3); ngoài phạm vi branch.
- Test cũ "Test cũ phải pass nguyên trạng": `Combobox.test.tsx` (+25 dòng) và `dbObjectSource.test.ts` (+9 dòng) bị đổi nhưng chỉ thêm dòng (0 dòng xoá/sửa); `Combobox.test.tsx` thuộc `test/components/**`. Bảng "Test cũ được phép sửa" của plan ghi "không có": cần orchestrator xác nhận chấp nhận thêm case hồi quy cho code F29 (`placeholder`, `clearable`, `scope`) hay không. Assert cũ không đổi.

## Kết quả
### s3b-check verify --require-db (280 s, lớp go + fe, rust không đổi)
Mọi dòng PASS: không còn `*_test.go`, alias.go, message code, i18n 7 ngôn ngữ, file FE đổi có test, không console.*, tsc, oxlint, biome, knip, vitest 239 file / 5542 test PASS, console sạch, coverage 8 file đạt, go vet, go build, golangci-lint. FFI Rust BỎ QUA (không đổi Rust).

### Flaky `CreateForeignKeyModal.test.tsx` > "clears the previous error when it runs again, and can then succeed"
- Lần chạy đủ này: không fail (5542/5542 PASS, 0 lần fail trong lần chạy đủ).
- Chạy riêng file 8 lần liên tiếp (`vitest run src/test/pages/erd/modals/CreateForeignKeyModal.test.tsx`): 8/8 lần `Tests 31 passed (31)`, 0 fail.
- Kết luận: không tái hiện được (0 fail trên 1 lần chạy đủ + 8 lần riêng lẻ). Không kết luận nguyên nhân; chỉ có một lần fail ở 016 khi chạy chung nhiều file, chưa có bằng chứng về cách tái hiện. Mức độ thấp, tiếp tục theo dõi.

### Bindings (Phần B)
Không có snapshot nên bỏ bước so sánh. `frontend/bindings/.../models.ts` có `connectedIds` trong `GetAllDbProfileOutput` (bindings sinh sau khi sửa `db_profile_output.go`, 16:14 so với 16:13). tsc PASS (từ s3b-check). Bindings khớp.

### Verify Playwright (build lại `bun run e2e:build` THÀNH CÔNG, 16 test chạy đủ: 13 PASS, 3 FAIL; sau đó chạy riêng lại)
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-ERD-01..05, 08, 09 | ĐẠT | |
| VF-ERD-06 (MySQL, MariaDB, SQL Server) | ĐẠT | |
| VF-ERD-07 | ĐẠT | |
| VF-ERD-10 | KHÔNG ĐẠT | V1 |
| VF-ERD-12 | KHÔNG ĐẠT | V2; tái hiện 2/2 khi chạy riêng |
| VF-ERD-13 (PG, MySQL, MariaDB) | ĐẠT | PG hỏng ở lần chạy đủ do V3, chạy riêng PASS; MySQL, MariaDB PASS ở lần chạy đủ |
| VF-ERD-11 | MANUAL | |
- Màu nút + ở nền tối (VF-ERD-10-01 small, VF-ERD-10-03 large chụp bằng script đo): dấu + trắng trên thanh tiêu đề xanh, nhìn rõ, nét hơi mảnh nhưng tương phản đủ. Không có lỗi.
- Ảnh VF-ERD-10-02..04 trong `out/` là ảnh cũ (vòng 2) vì test dừng ở Medium; chỉ VF-ERD-10-01 mới.
- `scenario.md`: bảng kết quả đã cập nhật (10 dòng ĐẠT/KHÔNG ĐẠT đổi, VF-ERD-12, 13 từ CHƯA CHẠY).

## Tiến độ
<!-- end -->
