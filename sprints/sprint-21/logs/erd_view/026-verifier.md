# verifier — SP-21/erd_view — sau sửa B5, B8, đồng bộ cây cửa sổ chính — 2026-12-16
- Trạng thái: XONG (CHƯA ĐẠT: VF-ERD-12 KHÔNG ĐẠT ở lần chạy đủ)
- Phản hồi log: 007-main-session.md, 025-react-tester.md
- Mốc: rust=e69de29bb2d1 go=e69de29bb2d1 (không đổi) fe=0d3693924801

## Cần xử lý
- V1 (e2e-writer): VF-ERD-12 KHÔNG ĐẠT ở lần chạy đủ 16 test, 2/2 lần: `verify.spec.mts:782` `expect.poll(strokes(dbRow(e2e_erd))).toContain(READY)`: `Expected "var(--mantine-color-violet-6)", Received ["var(--mantine-color-dimmed)"]`, quá 30 s. Chạy riêng `-g VF-ERD-12`: PASS 1/1 (tức `SqlWorkspace` tự mở database khi nhận `DbConnectionChanged` có hoạt động khi backend thật sự mở database). Nghi nguyên nhân (chưa chứng minh trực tiếp): ở lần chạy đủ các case trước đã mở `e2e_erd` ở backend, nên `OpenDatabase` do ERD gọi trả `true` ngay (`submodule_conn_mng.go:692-698`), không phát `DbConnectionChanged`; trace lần hỏng không có `GetAllDbProfile` sau `OpenDatabase` (trace lần PASS trước đó có). Cây của trang chính mới tải vẫn mờ. Hướng sửa spec: trước bước chọn database, đóng `e2e_erd` ở backend (hoặc ngắt kết nối/kết nối lại hồ sơ) để lần mở thật sự phát event. Nếu người dùng muốn cây chính phản ánh database đã mở sẵn ở backend (không chỉ khi có event) thì cần react-frontend, ngoài phạm vi plan hiện tại.

## Kết quả
- `s3b-check verify --only fe --require-db` (173 s): PASS. vitest 239 file, 5572/5572 PASS; `sqlFormat.test.ts` không fail lần này; coverage 4 file đạt; tsc, oxlint, biome, knip PASS; Go, Rust, i18n BỎ QUA (không đổi).
- Playwright erd_view: build lại `bun run e2e:build` thành công; chạy đủ 16 test, 2 lần: 15 passed, 1 failed (cùng VF-ERD-12). VF-ERD-12 chạy riêng: passed. Còn lại (01..11, 13) ĐẠT, VF-ERD-11 MANUAL.
- `frontend/e2e/sql.spec.ts`: 6 passed (14,3 s).
- `scenario.md` đã cập nhật (vòng 6; VF-ERD-12 KHÔNG ĐẠT).

## Tiến độ
<!-- end -->
