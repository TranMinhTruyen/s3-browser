# react-frontend — SP-21/mysql_mssql_connect — B2, Q1, C1 — vòng 2 — 2026-12-04
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/mysql_mssql_connect/010-code-reviewer.md
## Cần xử lý
không có
## Kết quả
- B2: đã sửa (phương án 1). Loại cũ SQLite thì đổi cổng nếu cổng là cổng mặc định của bất kỳ loại mạng nào (hằng `DEFAULT_PORT_LIST`); cổng tự gõ giữ nguyên.
- Q1: đã sửa, gộp một return, `children: flat ? (nodes[0]?.children ?? []) : nodes`.
- C1: đã sửa comment.
- Test cũ cần cập nhật (react-tester): DbProfileModal.test.tsx:248 thành MySQL -> SQLite -> SQL Server ra 1433; thêm PG 15432 -> SQLite -> MySQL giữ 15432; sửa profile SQLite -> MySQL ra 3306.
- Hàm đã sửa: handler `form.watch('provider')` trong DbProfileModal; `buildTreeNodes`.
- s3b-check verify --only fe --skip-tests: ĐẠT (tsc, oxlint, biome, knip, i18n, console).
- Cỡ giao diện: chưa xem tay (không đổi UI).
## Tiến độ
- B2, Q1, C1 xong; biome check --write 3 file, verify fe PASS.
<!-- end -->
