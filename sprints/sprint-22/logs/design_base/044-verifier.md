# verifier — SP-22/design_base — vòng 18 — 2026-12-21
- Trạng thái: s3b-check (fe) ĐẠT; Playwright: 01, 03, 04 ĐẠT; 05 và 06 KHÔNG ĐẠT do spec (e2e-writer).

## s3b-check verify (--only fe, diff so với staging 555d1aef qua GIT_DIR/GIT_WORK_TREE)
- Phạm vi 220 file (rust 5, go 0, fe 66); coverage 33 file; 265s. Exit 0, kết luận tool ĐẠT.
- tsc, oxlint, biome, knip, vitest (242 file, 5638 test), console sạch, coverage dòng đổi, "File FE đổi có test": PASS.
- "Test cũ không bị sửa": CẢNH BÁO. File trong plan cho phép: App, CloseButton, AppToaster, modalColors, DeleteBucketModal, DeleteResultModal, HistoryModal, UploadFileList/LimitModal/PickerModal. Ba file ngoài danh sách (WarningIcon, ConnectModal.auth, ExportProfileModal test) là của PR #78 (c9e17b99) theo 045-code-reviewer.md, không thuộc branch; `rust/tests/*` cũng của PR #78. Chấp nhận, PASS kèm lý do.
- `design.css` chỉ import ở `main.tsx`: PASS. knip sạch: PASS.
- `frontend/harness-tmp.html`, `harness-tmp.tsx`, `vite.harness-tmp.config.ts` có trong diff so với staging nhưng không gây FAIL; nên xoá khỏi branch (file tạm).

## Playwright (server mode, `s3`, `db` healthy)
Chạy đủ: 3 ĐẠT, 1 KHÔNG ĐẠT, 1 skip; chạy riêng `-g VF-DSB-06`: KHÔNG ĐẠT.

### VF-DSB-05 KHÔNG ĐẠT
- Bước 2 (`createDbProfile`, verify.spec.mts:232): `page.getByText('Tables', { exact: true }).dblclick()` timeout, không thấy phần tử.
- Thực tế (ảnh lỗi + snapshot): sau expand profile, hiện danh sách database; `demo` có biểu tượng đã mở nhưng chevron vẫn thu gọn, không có nhánh con. Theo `DbTreeRow.tsx:62-67`, double-click database trạng thái `closed` chỉ gọi `onOpenDatabase`, không toggle nhánh; chỉ khi đã `ready` mới toggle.
- Cách sửa: sau double-click `demo`, chờ database mở xong rồi bung bằng chevron của hàng `demo` hoặc double-click lần 2; chờ `Tables` hiện trước khi click. Sau đó `Tables` dblclick bung bảng (không double-click nếu đã bung, tránh thu gọn), rồi `orders` dblclick (khớp e2e/sql.spec.ts:124-131).
- Selector sau đó đọc code, rủi ro: (a) `getByText('orders', {exact:true})` có thể trùng chuỗi khác trong cây, nên giới hạn trong thẻ profile. (b) bước 02 `[data-row="0"][data-col="3"]` giả định cột `ordered_at` ở chỉ số 3; cần khớp seed. (c) bước 07 `DeleteBucketModal` cũng có nút Delete disabled tới khi nhập tên bucket (không ảnh hưởng vì chỉ kiểm Huỷ). (d) bước 09 `page.getByRole('checkbox').first()` có thể trúng checkbox khác ngoài danh sách object. Chưa xác nhận bằng chạy (case dừng ở bước 2).
- Ảnh: out/VF-DSB-05-01.png (ảnh lỗi trong out/results/, chứa thông tin kết nối nên không chép vào log).

### VF-DSB-06 KHÔNG ĐẠT
- Hộp xoá bucket, verify.spec.mts:539: `expect(reds).toContain(deleteStyle.background)`: nhận `rgb(240, 240, 240)`, mong đợi một trong `rgb(201,42,42)`, `rgb(224,49,49)`, `rgb(250,82,82)`.
- Nguyên nhân: nút Delete đang `disabled` (xám) vì ô "Bucket name" chưa nhập tên bucket (ảnh lỗi thấy rõ). Code đúng hợp đồng (nút phá huỷ `filled` đỏ khi bật).
- Cách sửa: điền ô tên bucket (`zz-...-delete`) rồi đọc màu nút Delete. Hộp xoá object (VF-DSB-06-02) chưa chạy tới; chú ý nút `.last()` khớp regex "Delete" có thể là nút khác nếu có nhiều nút.
- Ảnh: out/VF-DSB-06-01.png.

## Ghi chú
- scenario.md: bảng kết quả cập nhật bằng ba `Edit` (cùng một khối bảng, hai dòng ngày cộng bảng), không `Write`.
