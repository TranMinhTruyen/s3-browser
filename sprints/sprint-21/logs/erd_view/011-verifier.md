# verifier — SP-21/erd_view — vòng 1 — 2026-12-15
- Trạng thái: CÓ FAIL
- Phản hồi log: 007-main-session.md, 008-react-tester.md, 009-go-tester.md, 010-e2e-writer.md
## Cần xử lý
- [e2e-writer] verify.spec.mts:382 đếm edge = 5, thực tế 6 (một edge mỗi cặp cột, fk_notes_item 2 cột; đúng plan `toEdges`). Sửa số mong đợi (số cặp cột).
- [e2e-writer] verify.spec.mts:503 `dialog.locator('code')` không tồn tại (Mantine `Code block` là `<pre>`), CreateForeignKeyModal.tsx:192.
- [e2e-writer] verify.spec.mts:630 "Interface size" là slider, không phải combobox.
- [e2e-writer hoặc planner] verify.spec.mts:580 VF-ERD-08: Connect chỉ phát event cho database chính (submodule_conn_mng.go:276), tab ERD ở database khác không bật lại tới khi mở lại database. Thêm bước mở lại database vào spec, hoặc hỏi người dùng có muốn Connect bật lại cả tab ERD.
- [main-session/planner] Test cũ bị sửa trái "Test cũ được phép sửa: không có": 9 file test/components/layouts/MainLayout*.test.tsx và test/pages/sql/SqlWorkspaceFiles.test.tsx, settingUtils.test.ts (mock @wailsio/runtime; log 007 đã nêu). Cần người dùng/planner duyệt ngoại lệ.
- [react-tester] `settingConst.ts` đổi (font mặc định sf-pro) chưa có file test riêng; được phủ gián tiếp bởi settingUtils.test.ts và test/locales/fontLabels.test.ts. Ghi lý do vào "Không test được" hoặc thêm test.
## Kết quả
- s3b-check verify --require-db: 1 FAIL (File FE đổi có test: settingConst.ts); còn lại PASS. vitest 237 file / 5432 test PASS (DbProfileModal không flake lần này), coverage 25 file >= 95%, cargo test, clippy, go vet, golangci-lint PASS.
- Bindings: mới hơn Go ở main.go/handlers theo mtime thư mục; file binding mới nhất 11:17, Go mới nhất submodule_setting_mng.go 14:36 (đổi font mặc định, không đổi signature): không cần sinh lại.
- Build: elk-worker.min-*.js có trong dist/assets; @xyflow/react và elkjs chỉ nằm trong chunk ErdApp, không ở index.
- Đo PG 200 bảng: không chạy (ngoài phạm vi lần này).
- Playwright (server mode build mới, container có sẵn, không bật/tắt): ĐẠT 02, 03, 05, 06 (x3), 07, 09; KHÔNG ĐẠT 01, 04, 08, 10 (đều lỗi spec/plan, chi tiết trên); 11 MANUAL. Case PG 02, 03, 05, 09 chạy riêng bằng -g vì serial skip sau khi case trước fail.
- Cập nhật bảng scenario.md: 11 dòng.
## Vòng 2 — 2026-12-15
- Trạng thái: ĐẠT
- s3b-check verify --only fe --require-db: ĐẠT (i18n, tsc, oxlint, biome, knip, vitest 237 file / 5432 test, console sạch, coverage 25 file, "File FE đổi có test" PASS). Rust, Go không chạy lại.
- Build lại `bun run e2e:build`, chạy toàn bộ spec không -g: 12 test PASS (1.2 phút). VF-ERD-01..10 ĐẠT, VF-ERD-11 MANUAL. Bảng scenario.md đã cập nhật.
- Việc sửa mock ở test cũ không tính FAIL theo plan "Điều chỉnh sau khi code".
- Chưa làm: đo PG 200 bảng (checklist verifier của plan), VF-ERD-11 (người dùng).
<!-- end -->
