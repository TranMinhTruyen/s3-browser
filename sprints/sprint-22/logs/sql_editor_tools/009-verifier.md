# verifier — SP-22/sql_editor_tools — B1, F1, F2, F3, VF-SET-01..05 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
### Lỗi cho e2e-writer (VF-SET-01, 02, 03, 05)
- `sprints/sprint-22/verify/sql_editor_tools/verify.spec.mts:77` (`button(page, 'tooltip.connect')`), dùng ở dòng 142 (`connect()`) và 190/193/201.
- Lỗi: `strict mode violation: getByRole('button', { name: 'Connect', exact: true }) resolved to 2 elements`: một nút ở sidebar, một nút trên thanh công cụ trong `tabpanel` của tab SQL. Cả hai là UI hợp lệ, code không sai.
- Cách sửa: giới hạn nút Connect trong `tabpanel` đang hiển thị (locator Playwright gợi ý: `getByRole('tabpanel', { name: ... }).getByRole('button', { name: 'Connect' })`).
- Tiêu chí xong: `E2E_DIR=../sprints/sprint-22/verify/sql_editor_tools node_modules/.bin/playwright test` 5 case đạt. Các bước sau dòng lỗi của 4 case này chưa được kiểm.
- Kèm theo (không làm case fail): ở `out/VF-SET-04-01.png` chữ ghi chú 2 đè lên thanh tab và thanh công cụ, khó đọc.

## Kết quả
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| s3b-check verify (`--base origin/SP-22/release --require-db`) | PASS | exit 0; vitest 255 file, 5779 test; coverage 8 file đạt; go vet/build/test/golangci-lint đạt; console sạch |
| Test cũ không bị sửa | PASS | CẢNH BÁO 5 file, cả 5 nằm trong "Test cũ được phép sửa theo plan"; nhóm phải giữ nguyên không đổi ngoài case cho phép của `editorCompletions.test.ts` |
| bindings mới nhất | PASS | có `SetSqlEditorFontSize`, `sqlEditorFontSize`; bindings mới hơn file Go; import `@wails/...` đều tồn tại; không có snapshot |
| Kịch bản RG của plan | PASS | RG-B1-01, 02, F1-01, 02, F2-01, F3-01, 02, 03; không skip |
| Checklist verifier | PASS | `sql.spec.ts`: 6 passed |
| Verify Playwright | FAIL | ĐẠT 1, KHÔNG ĐẠT 4, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 5 dòng và dòng ngày |

- Cả bộ chạy `serial` dừng ở VF-SET-01; sau đó chạy riêng từng case bằng `-g VF-SET-0N --output ../sprints/sprint-22/verify/sql_editor_tools/out/results/VF-SET-0N`.
- Trace/ảnh lỗi: `sprints/sprint-22/verify/sql_editor_tools/out/results/`.
- Ảnh `out/VF-SET-04-01.png`, `-02.png`: không lộ tên user hay đường dẫn máy.
- Case `DateTimePickerModal` từng quá 5000 ms: lần này đạt cùng cả bộ.
