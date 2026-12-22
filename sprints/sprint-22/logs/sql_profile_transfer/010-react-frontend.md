# 010 react-frontend (F2, sửa nhỏ coverage nhánh)
Thiết kế: tách onClickImportProfile thành importFromFile + releaseImporting, dùng `.finally(releaseImporting)` thay try/finally; ref chặn bấm đôi giữ nguyên.
File: frontend/src/pages/sql/navbar/SqlHeaderButtonGroup.tsx
Kết quả: vitest related 6 file / 29 test PASS; s3b-check vitest 5713 PASS; biome/knip PASS. Coverage file: B 87.5% (7/8), L 100%.
Test cần tester xem: nhánh thiếu là dòng 40 `if (profile) addImported(profile)` nhánh profile falsy (import lỗi/huỷ mật khẩu) chưa có test; cần thêm test: ChooseDbImportFile trả file không mã hoá, ImportDbProfile trả null -> addImported không gọi.
XONG
