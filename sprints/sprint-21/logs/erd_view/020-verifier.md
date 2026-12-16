# verifier — SP-21/erd_view — F29 — vòng 4 (sau sửa V1, V2, V3) — 2026-12-15
- Trạng thái: XONG (Playwright ĐẠT; vitest CHƯA ĐẠT vì test flaky, xem F1)
- Phản hồi log: 019-verifier.md
- Mốc: rust=e69de29bb2d1 (không đổi Rust) go=3fcccc2b6b42 fe=ed2a036ccee4

## Cần xử lý
- F1 (react-tester, mức thấp nhưng lặp lại): `s3b-check verify --only fe --require-db` FAIL vitest 1/5542: `src/test/pages/erd/modals/CreateForeignKeyModal.test.tsx:331` > "relies on the generic toast when the call itself throws, and stays open": `expected "vi.fn()" to be called 1 times, but got 2 times` (`toast.error` bị gọi 2 lần). Đây là lần thứ hai file này fail khi chạy chung toàn bộ suite (lần trước ở 016 là test khác trong file, "clears the previous error..."); chạy riêng file 10 lần liên tiếp (lặp 10 lần, các dòng ghi nhận đều `31 passed`) và 8 lần ở vòng 3 đều PASS, không có lần fail riêng lẻ. Suite đầy đủ fail 1 trong 2 lần chạy ở vòng 3-4 (vòng 3 PASS, vòng 4 FAIL) nên không phải "máy bận một lần". Nghi: `toast.error` mock không được reset giữa test hoặc `callIPC` gọi toast hai lần khi bị trễ dưới tải (chưa có bằng chứng xác định). Agent nên sửa: react-tester (làm test không phụ thuộc thời gian, reset mock trong `beforeEach`; nếu `callIPC` thật sự toast hai lần thì chuyển react-frontend).

## Kết quả
### s3b-check verify --only fe --require-db (237 s)
PASS: i18n 7 ngôn ngữ, file FE đổi có test, không `console.*`, tsc, oxlint, biome, knip, console sạch khi chạy test, coverage Branches/Lines ≥ 95% (8 file đạt). FAIL: vitest 1/5542 (F1). Go, Rust BỎ QUA (không đổi, chỉ lớp fe).

### Test cũ
`Combobox.test.tsx`, `dbObjectSource.test.ts`: chỉ thêm dòng, người điều phối đã chấp nhận (F29 đổi hai file này).

### Playwright (build lại `bun run e2e:build` thành công; chạy đủ 16 test trong một lần: 16 passed, 1,4 phút)
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-ERD-01..05, 08, 09 | ĐẠT | |
| VF-ERD-06 (MySQL, MariaDB, SQL Server) | ĐẠT | |
| VF-ERD-07 | ĐẠT | |
| VF-ERD-10 | ĐẠT | Ảnh 10-03 (large): ô hồ sơ hiện đủ "VF ERD PostgreSQL", ba ô và các nút bên phải không tràn toolbar. Dấu + ở nền tối nhìn rõ. |
| VF-ERD-12 | ĐẠT | Ảnh 12-02: tab thành `ERD public`, ô database `e2e_erd`, schema `public` đủ chữ. |
| VF-ERD-13 (PG, MySQL, MariaDB) | ĐẠT | Ảnh 13-01: ô schema gõ `aud` còn `audit`, không hỏng dây chuyền. |
| VF-ERD-11 | MANUAL | |
Bảng kết quả `scenario.md` đã cập nhật (dòng 01..10, 12, 13, dòng ngày).

## Tiến độ
<!-- end -->
