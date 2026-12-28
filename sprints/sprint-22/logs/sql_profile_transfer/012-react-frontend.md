# 012 react-frontend (sửa nhỏ theo 011)

Thiết kế: chỉ đổi `if (profile) addImported(profile);` thành `if (!profile) return; addImported(profile);` trong `importFromFile`; hành vi giữ nguyên.

Kết quả `s3b-check verify --only fe --base origin/SP-22/release`: tsc, oxlint, biome, knip, vitest (5713/5713), i18n, console đều PASS. Coverage FAIL: SqlHeaderButtonGroup.tsx B 87,5% (7/8), L 100% (16/16). Vẫn thiếu đúng 1 nhánh sau khi đổi, nên nhánh thiếu không đến từ `if (profile)`; nhiều khả năng là nhánh ảo của v8 ở try/finally trong `onClickImportProfile`. Không đổi thêm cấu trúc theo yêu cầu.

XONG (coverage nhánh chưa đạt, cần quyết định tiếp).
