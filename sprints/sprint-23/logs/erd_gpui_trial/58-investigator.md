# 58 — investigator — bổ sung #11 (U16, U17, U18) — 2026-12-30

- Kết quả: XONG, chi tiết ở `sprints/sprint-23/investigation/bs-11.md`.
- U16: icon `zoom-in`/`zoom-out` (và `table-2`, `spline`) không có trong bộ asset mặc định đã đăng ký.
- U17: backend Windows của gpui 0.3.0 vẽ `OpenHand`/`ClosedHand` thành mũi tên.
- U18: khung minimap không bị bỏ mà co về 2×2 px ở sơ đồ rất lớn.
- Cần hỏi người dùng: kiểu con trỏ cho U17 (xem bs-11).
- Đã chạy: `graphify update .` (thành công, 22630 node), `git diff --stat`, `ls`, grep/đọc source trong repo và cargo registry. Không sửa code, không build, không test.
