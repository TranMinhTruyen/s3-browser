# verifier — SP-22/design_base — vòng 19 — 2026-12-21
- Trạng thái: s3b-check (fe) ĐẠT; Playwright: 01, 03, 04, 06 ĐẠT; 05 KHÔNG ĐẠT do spec (e2e-writer); 02, 07 MANUAL; 08 BLOCKED.
- Hash: fe=d45a7866f24d, fetest=465537e4ab44 (rust/go/gotest/rusttest = rỗng).

## s3b-check verify (--only fe, so với staging qua GIT_DIR/GIT_WORK_TREE)
- Phạm vi 242 file (rust 5, go 0, fe 79); coverage 34 file; 227s. Exit 0, kết luận ĐẠT.
- tsc, oxlint, biome, knip, vitest (243 file, 5666 test), console sạch, coverage dòng đổi, "File FE đổi có test": PASS.
- "Test cũ không bị sửa": CẢNH BÁO, giống lượt 044. Trong danh sách plan: App, CloseButton, AppToaster, modalColors, DeleteBucketModal, DeleteResultModal, HistoryModal, UploadFileList, UploadLimitModal, UploadPickerModal. Ngoài danh sách: WarningIcon, ConnectModal.auth, ExportProfileModal test và `rust/tests/*` là của PR #78 (c9e17b99), không thuộc branch. Chấp nhận, PASS kèm lý do.

## Playwright (server mode, build lại `e2e:build` sau khi vitest xong)
Lượt đủ: 3 ĐẠT (01, 03, 04), 05 KHÔNG ĐẠT, 06 không chạy (serial, sau 05 lỗi). Chạy riêng `-g VF-DSB-06`: ĐẠT.

### VF-DSB-05 KHÔNG ĐẠT (lỗi spec, 5 chỗ; chạy tới hết 15 modal bằng bản sao thử trong `frontend/e2e/.run/probe/`, đã xoá)
Spec chạy hiện tại dừng ở bước 02, nhưng bản sao sửa 5 chỗ dưới đây chạy hết 15 modal, đạt, nên code app đúng hợp đồng. Sửa lần lượt:
1. verify.spec.mts:253 và :431: `[data-row="0"][data-col="3"]` không khớp phần tử nào. Trong `DataGrid.tsx` (dòng 339 và 361) `data-row` nằm trên div hàng, `data-col` trên ô con. Sửa: `[data-row="0"] [data-col="3"]` (có dấu cách). Dữ liệu đã tải, cột 3 = `ordered_at`.
2. verify.spec.mts:454: `button(page, COMMON, 'button.close')` trùng 2 phần tử (X của Settings và nút Close của cụm nút cửa sổ). Sửa: `button(current, COMMON, 'button.close')` (current = dialog Settings).
3. verify.spec.mts:458: `closeWith(page, current, cancel)` với `current` là `getByRole('dialog').last()` (locator lười). Sau khi bấm Back, dialog cuối là Settings nên `toBeHidden` hết hạn. Sửa: chỉ `await cancel.click()` (dòng 459 đã đóng Settings), hoặc chọn dialog theo tên (tiêu đề hộp "unsaved").
4. verify.spec.mts:484: `button(page, CONNECTIONS, 'tooltip.connect')` trùng 2 nút (thanh profile, và nút bị vô hiệu trong tab). Sửa: thêm `.first()`, hoặc giới hạn trong thanh profile.
5. verify.spec.mts:506: `button(current, COMMON, 'button.close')` trùng X tiêu đề và nút Close chân modal; spec cần nút chân modal (outlined). Sửa: thêm `.last()`.
Ảnh lỗi chứa tên profile và cổng DB nội bộ: không lưu ở đâu ngoài `out/VF-DSB-05-01.png`.

### VF-DSB-06 ĐẠT (chạy riêng)
Hộp xoá bucket và hộp xoá object: nút Delete đỏ, khác nút Huỷ. Ảnh out/VF-DSB-06-01.png, 06-02.png.

## Ghi chú
- scenario.md: bảng kết quả cập nhật bằng hai `Edit` (khối bảng, dòng ngày), không `Write`. 02, 07 giữ MANUAL, 08 giữ BLOCKED.
- Tiến trình do mình khởi động đã tự kết thúc; không dừng gì khác.
