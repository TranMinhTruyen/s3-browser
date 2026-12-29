# planner — SP-23/erd_gpui_trial — menu mở ERD Rust — 2026-12-29
- Trạng thái: BLOCKED (chờ Q21–Q24, chưa có task mới)
- Yêu cầu: thêm mục cạnh "View ERD" trong menu chuột phải của cây kết nối SQL, mở bản thử với schema thật (Q19), commit vào branch, chỉ hiện khi thấy exe (Q20).

## Cần xử lý
### Cần hỏi người dùng
Q21 nhãn menu, Q22 nơi tìm exe, Q23 bấm nhiều lần và đóng app, Q24 cài đặt truyền sang. Phương án ở `plan.md` §2.

### Cần điều tra bổ sung (cho `investigator`, chạy song song với poll)
1. `models/db/schema_output.go`: `SchemaMetadataOutput` trả JSON gốc ra bằng cách nào (`WithRaw`, getter, `MarshalJSON`).
2. Các test mock `@wails/.../dbhandler` và mở menu chuột phải trên node schema; `viewErd` trong `sqlNavbar.json` của 7 ngôn ngữ và nơi test đọc key.
3. Taskfile: thư mục và tên exe app khi `dev`, khi build; khai báo `tools:s3b-check` để làm mẫu cho lệnh build bản thử.
4. Test Go hiện có của `submodule_erd_mng.go` và `submodule_conn_mng.go`: cách giả native, có chạy trên Windows trong CI không.
5. (chỉ khi Q24 = B) nơi FE lưu và đọc cài đặt cỡ giao diện.
6. SQLite: hàng nào của cây hiện "View ERD" (`investigation/bs-1.md:37` còn ghi "chưa xác minh").

## Hướng thiết kế (chưa vào plan)
- Go: hai method mới ở `DbHandler`, một method báo có exe hay không, một method nhận `models.OpenErdInput` rồi mở exe. Lấy schema bằng `submoduleConnMng.schemaMetadata` (`submodule_conn_mng.go:627`), cùng nguồn với ERD React.
- Schema sang exe qua **stdin** của process con: không file trên đĩa. Metadata không có mật khẩu hay chuỗi kết nối; tham số dòng lệnh chỉ có tên schema và theme.
- Exe hiện là console app (`main.rs` không có `windows_subsystem`): mở bằng `CREATE_NO_WINDOW`, không dùng `HideWindow` vì nó có thể ẩn luôn cửa sổ GPUI. Process không gắn với ctx của lời gọi Wails.
- Message mới dự kiến: `DBE034` khi không mở được exe. Lỗi đọc schema dùng lại DBE014, DBE015, DBE017.
- FE: mục menu dùng lại điều kiện `menuErd` (`DbProfiles.tsx:224`) nên hiện đúng nơi "View ERD" hiện; chỉ hỏi có exe khi `menuErd` khác null.
- Rust: task mới sau U11, thêm cờ đọc JSON từ stdin và đổi sang `Schema` theo luật của `buildErdGraph` (bỏ view, `pk > 0`). Chế độ dữ liệu giả giữ nguyên.

## Giới hạn đã biết
Bản thử không vẽ bảng ngoài schema (U3), nên khoá ngoại sang schema khác không hiện; ERD React có vẽ. Metadata không có `ON DELETE`/`ON UPDATE`.

## File đã ghi
- `sprints/sprint-23/plan.md`: trạng thái, §0 R1, §1 (bỏ một dòng cũ), §2 (Q19–Q24).
- `sprints/sprint-23/plan/history.md`: một dòng.
- Chưa sửa `plan/erd_gpui_trial.md`, kể cả dòng "Không được làm: sửa app" (ở U4) và mục U11. Sửa cùng lúc viết task.
