# 031 react-tester — design_workspaces (F6, chế độ đỏ)

Thêm 1 test mỗi file, chỉ sửa test:
- `frontend/src/test/pages/s3/S3Workspace.test.tsx`: Splitter root có `--splitter-handle-color: var(--ds-hairline)`, `--splitter-line-size` = `calc(0.0625rem * var(--mantine-scale))` (rem(1)), không có `.mantine-Splitter-thumb`, đúng 1 `role="separator"` (F6 bước 2, RG-F6-01).
- `frontend/src/test/pages/sql/SqlWorkspace.test.tsx`: như trên, thêm 2 pane, sidebar ở pane 1, Loader ở pane 2 trước `tabsReady`, rồi hiện tab page (F6 bước 1, RG-F6-01).

Kết quả trên code hiện tại: test cũ PASS (3); test mới FAIL (2) vì `--splitter-handle-color` rỗng, line-size hiện là 0.125rem, còn thumb. Test mới gộp phần RG (pane, separator, Loader) với phần mới; phần RG đứng riêng đã được test cũ và các assert này giữ.
Coverage: code F6 chỉ là prop JSX, không có nhánh mới; chưa chạy coverage/4b (đỏ).
