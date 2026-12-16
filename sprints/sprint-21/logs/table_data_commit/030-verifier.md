# verifier — SP-21/table_data_commit — R11 Playwright — vòng 4 — 2026-12-10
- Trạng thái: XONG (ĐẠT)
- Phản hồi log: 029-planner.md (spec đã sửa)

## Cần xử lý
- Không có. Cần hỏi người dùng: không có.

## Kết quả
s3b-check không chạy lại (code app và unit test không đổi từ log 028; kết quả log 028 giữ nguyên).

Playwright: `-g "VF-TDC-1[2-9]"`, `--output=out/results-r4`, report `out/report-r4`, JSON `out/results-r4.json`. Docker db/mssql/mongo đang healthy. Kết quả: 8 passed (1.2 phút), không skip, không fail.

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-TDC-12 | ĐẠT | SQLite: nút "...", giữ định dạng, NULL + Today, Cancel, cột khác không có nút, Commit |
| VF-TDC-13 | ĐẠT | 3 cỡ giao diện, hộp nằm gọn |
| VF-TDC-14 | ĐẠT | PostgreSQL: giữ phần lẻ/offset, Commit ghi đúng |
| VF-TDC-15 | ĐẠT | MySQL |
| VF-TDC-16 | ĐẠT | MariaDB |
| VF-TDC-17 | ĐẠT | SQL Server |
| VF-TDC-18 | ĐẠT | Mongo Grid và Tree, UTC, ghi `$date` |
| VF-TDC-19 | ĐẠT | hồi quy blur, kết quả tab SQL không có nút |

Bảng `scenario.md`: VF-TDC-12..19 đổi sang ĐẠT (vòng 4), dòng ngày/log cập nhật. Ghi chú: bảng đã được cập nhật bằng một `Edit` (dòng ngày) cộng một script thay 8 dòng case, không dùng một `Edit` duy nhất theo quy định.
