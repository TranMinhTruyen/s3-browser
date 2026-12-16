# react-tester — SP-21/erd_view — hồi quy B6, B7, P1 (review 021) — 2026-12-15
- Trạng thái: XONG

## Test đã thêm (chỉ `frontend/src/test/**`)
- B6 `ErdPickers.test.tsx`: chọn lại hồ sơ hiện tại không gọi `pickTarget`; chọn lại database hiện tại ở tab schema `sales` gọi `pickTarget` với `schema: 'sales'`. `erdStorePickers.test.ts`: `pickTarget` về đúng đích hiện tại giữ `order`, `positions`, `viewport`, không chạy layout.
- B7 `erdStorePickers.test.ts` (nhóm `openErd while a pick is running`): `openErd` khi `OpenDatabase` đang chờ → tab giữ nguyên, `pick` null, không đọc schema; `openErd` xoá `pick` đang chờ database.
- P1 `erdStorePickers.test.ts` (nhóm `schema list reuse`): cùng database dùng lại `schemas` (không gọi `loadSchemas`, tab mới giữ danh sách); `schemas` null gọi 1 lần; cùng tên database khác hồ sơ gọi 1 lần; database khác gọi 1 lần.
- Không test cũ nào khẳng định hành vi sai, không phải sửa assert cũ.

## Kết quả
- vitest `src/test/pages/erd`: 18 file, 375 test PASS. tsc, biome sạch.
- Coverage: erdStore.ts nhánh 99.17%, ErdPickers.tsx 100%.
- Không có lỗi production mới.
