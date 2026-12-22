# 013 react-tester (nhánh SqlHeaderButtonGroup.tsx)

Không sửa test nào (test hiện có đã phủ mọi nhánh logic); không sửa code.

Báo cáo coverage JSON (v8) của `SqlHeaderButtonGroup.tsx`, 4 điểm rẽ:
- dòng 36 `file?.path`: [6, 6], đủ cả hai nhánh (null/path rỗng và có path).
- dòng 37 ternary: [4, 2], đủ (encrypted / plain).
- dòng 49 `importing.current`: [1, 12], đủ (bấm đôi bị chặn).
- dòng 40 `if (!profile) return`: [4, -2]. Nhánh "đi tiếp" có đếm âm, nên v8 tính là chưa phủ (cột "Uncovered" ghi dòng 40).

Thống kê statement cho thấy `if` ở dòng 40 chỉ đếm 2 lần nhưng `return` của nó đếm 4 lần. Thực tế test chạy tới dòng 40 ít nhất 5 lần (import thường thành công/thất bại, modal thành công/null/undefined) và `addImported` chạy 2 lần. Số đếm sai là hạn chế của v8 với phần code sau `await` trong hàm async: range tiếp tục sau await của ternary dòng 37-39 bị gộp sai, nên nhánh "đi tiếp" bằng parent trừ child ra số âm. Behaviour đã assert đủ: import thành công có thêm card (`SqlHeaderButtonGroupImport.test.tsx`), profile null thì không thêm. Thêm test không đổi được số này.

Kết quả `s3b-check verify --only fe --base origin/SP-22/release`: vitest 5713/5713 PASS, tsc, oxlint, biome, knip, i18n, console sạch đều PASS. Coverage FAIL: SqlHeaderButtonGroup.tsx B 87,5% (7/8), L 100% (16/16).

Không test được: nhánh "profile truthy" của dòng 40 (artifact v8).

Đề xuất đổi code tối thiểu (cho react-frontend, chưa kiểm chứng): đưa phần sau await ra hàm đồng bộ để v8 đếm đúng, ví dụ
```ts
const addIfImported = useCallback((profile: DbProfile | null | undefined) => {
  if (profile) addImported(profile);
}, [addImported]);
```
rồi `addIfImported(profile)` ở cuối `importFromFile`, hoặc dùng `profile && addImported(profile)`. Nếu cách này vẫn FAIL thì cần người dùng quyết định hạ ngưỡng cho nhánh artifact.

XONG (coverage nhánh chưa đạt, cần quyết định).
