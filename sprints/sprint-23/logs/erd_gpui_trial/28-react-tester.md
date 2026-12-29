# react-tester — SP-23/erd_gpui_trial — F1, RG-F1-01, RG-F1-02 (viết trước) — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
Chạy hẹp 3 file: 60 test, 39 PASS, 21 FAIL (đều là test mới của hành vi mới). Console sạch. `tsc`: chỉ 3 lỗi TS2305 (`HasErdRust`, `OpenErdRust` chưa có trong bindings, chờ B1). Biome: không sửa gì. Không chạy `verify` đầy đủ (pha viết trước).

### Test viết trước
`Erd` = `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx`; `i18n` = `frontend/src/test/locales/sqlNavbarErdRust.test.ts`.

| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| Erd / `RG-F1-01 ...` (2 test) và các test View ERD sẵn có (mock `HasErdRust` = false) | RG-F1-01 | PASS cũ |
| Erd / `RG-F1-02 ...` (card chưa nối; database postgres ready/closed, mysql closed, mongodb) (5) | RG-F1-02 | PASS cũ |
| Erd / `sits right after View ERD on a postgres/sqlserver schema` (2) | F1 b1-2 | FAIL mới |
| Erd / `sits between View ERD and Close database on mysql/mariadb` (2) | F1 b1-2 | FAIL mới |
| Erd / `is absent when HasErdRust fails` | F1 b1 | FAIL mới |
| Erd / `asks for the exe only when the opened menu has View ERD, once per opening` | F1 b1 | FAIL mới |
| Erd / `disappears when the next opening answers false / a failure` (2) | F1 b1 | FAIL mới |
| Erd / `follows the answer of the open menu..., not a late one of a closed menu` (2) | F1 b1 | FAIL mới |
| Erd / `opens the Rust ERD ... light/dark color scheme, without OpenErd` (2; kèm không toast, menu đóng) | F1 b2 | FAIL mới |
| Erd / `sends the database as the schema for MySQL` | F1 b2 | FAIL mới |
| Erd / `does nothing when the profile disappeared before the click` | F1 b2 | FAIL mới |
| i18n / `is "View ERD (Rust)" in <7 ngôn ngữ>` (7) | F1 b3 | FAIL mới |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả trên code hiện tại |
|---|---|---|
| RG-F1-01 | Erd | PASS |
| RG-F1-02 | Erd | PASS |

### File đã đổi
- `frontend/src/test/pages/sql/navbar/DbProfilesErd.test.tsx`: factory mock thêm `HasErdRust`, `OpenErdRust`; `callIPC` mock trả false cho `HasErdRust` (theo "Test cũ được phép sửa theo plan"); thêm test mới; không đổi assert cũ.
- `frontend/src/test/pages/sql/navbar/DbProfilesFilter.test.tsx`: chỉ factory mock và `callIPC` mock như trên.
- `frontend/src/test/locales/sqlNavbarErdRust.test.ts` (mới).

### Ghi chú cho react-frontend
- Test chờ đúng lời gọi `callIPC(HasErdRust, [])` (hai tham số, như plan bước 1).
- `DbProfiles.test.tsx`, `DbProfilesTree.test.tsx` không có `HasErdRust` trong factory mock; theo `bs-5` các menu ở đó không có "View ERD" nên không được gọi `HasErdRust`.
