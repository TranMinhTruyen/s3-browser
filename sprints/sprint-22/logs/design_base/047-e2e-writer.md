# e2e-writer — SP-22/design_base — sửa theo 044-verifier.md — 2026-12-21
- Trạng thái: XONG (chưa chạy Playwright, việc của verifier)

## Đã sửa (verify.spec.mts)
- VF-DSB-05 `createDbProfile`: double-click `demo` lặp (toPass) tới khi `Tables` hiện, rồi double-click `Tables` tới khi `orders` hiện, rồi mở `orders`. Các locator `demo`, `Tables`, `orders` giới hạn trong thẻ profile (rủi ro a).
- (b) `data-col="3"` = `ordered_at`: khớp seed `test-env/db/seed/mysql.sql` (id, customer_id, status, ordered_at, total); `data-col` là `col.index` (DataGrid.tsx). Giữ nguyên, thêm chú thích.
- (c) Thêm `selectObject`: chọn checkbox trong hàng chứa `layout.txt`, thay `getByRole('checkbox').first()`; dùng ở VF-DSB-05 bước 09 và VF-DSB-06-02.
- VF-DSB-06-01: lấy nút Delete bằng `button(current, DELETE_BUCKET, 'delete')`, assert disabled, điền tên bucket vào ô textbox, assert enabled, rồi mới chụp ảnh và đọc màu. Không nới assert.
- VF-DSB-06-02 và 05-09/10: `deleteConfirmButton` neo regex `^Delete \(\d+\)$` (nhãn thật `Delete (n)`), bỏ `.last()`; thêm assert enabled.

## Sửa lại theo coordinator (cây DB không nằm trong thẻ)
- Căn cứ: DbProfiles.tsx:322-379 thẻ (`DbProfileItem`, root có `data-profile-key`) và hàng cây là div ngang cấp trong cùng danh sách ảo.
- `createDbProfile`: lấy `data-profile-key` từ thẻ; `database` = `[data-profile-key=<key>][data-database="demo"]` (DbTreeRow.tsx:73-74); `Tables`, `orders` = getByText trong `treeList` = `profileCard.locator('xpath=../..')` (danh sách navbar, không gồm tab/ô dữ liệu).
- `dbProfileCard` vẫn đúng: chỉ thẻ chứa tên profile, hàng cây không chứa tên.
- `selectObject`: filter `div` có tên + có checkbox, `.last()` = div sâu nhất chứa cả hai (Card của hàng); checkbox nằm trong Card.Section, `.check()` ổn.
- Rủi ro: nếu có profile DB khác đang mở cây trong cùng danh sách thì `Tables`/`orders` trùng (strict mode lỗi); fixture hiện chỉ có một profile. Danh sách ảo chỉ render hàng trong khung nhìn.

## Rủi ro còn lại
- Double-click lặp `demo` có thể bung rồi thu gọn nếu database vừa ready giữa hai lần kiểm tra; đã chặn bằng `isVisible` trước mỗi lần dblclick.
- 05-02 (`dblclick` ô, `edit.pickDateTime`) chưa từng chạy tới, chưa kiểm được.
- biome check còn báo định dạng ở các dòng cũ không thuộc phần sửa (khoảng dòng 173, 200, 397); oxlint sạch. Không dùng `--write` theo luật.
