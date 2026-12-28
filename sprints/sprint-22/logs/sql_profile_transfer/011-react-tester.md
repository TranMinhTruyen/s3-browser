# 011 react-tester (F2, bổ sung nhánh)
Không thêm test mới: các case đã có sẵn trong frontend/src/test/pages/sql/navbar/SqlHeaderButtonGroupImport.test.tsx (file thường + ImportDbProfile null; modal trả null/undefined) và đều PASS, nhưng nhánh vẫn 87,5% (7/8).
Nguyên nhân: nhánh còn thiếu là else ngầm của `if (profile) addImported(profile);` (dòng 40, câu lệnh cuối hàm, không có else/return) - v8 không sinh range cho else dù test đã đi qua profile falsy. Không thể phủ bằng test.
Đề xuất cho react-frontend: viết `if (!profile) return; addImported(profile);` (early return như dòng 36, v8 đếm được) rồi chạy lại verify.
s3b-check verify --only fe: vitest 5713 PASS, console sạch; coverage FAIL chỉ vì B 87.5% file này.
CHƯA XONG (chờ sửa code)
