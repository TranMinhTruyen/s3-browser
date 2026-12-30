# 64 — planner — erd_gpui_trial

- Trạng thái: SẴN SÀNG cho U5–U10; Q30 còn mở, chỉ chặn bước ship
- Đầu vào: quyết định của người dùng 2026-12-30, log 10, 12, 14, 48, 63, `bs-3`, `bs-4`, `bs-9`

## Quyết định
- U5–U10 làm ngay, tuần tự U5 → U6 → U7 → U8 → U9 → U10. Không nhóm song song vì các task cùng sửa `gc/mod.rs`, `gallery/`, `assets.rs`, `COMPONENTS.md`, và test chưa biên dịch được làm hỏng `cargo test` chung.
- U11 bước 8b, 8c và vòng 2 hoãn, chưa huỷ. Chỉ làm khi planner ghi "mở lại 8b" ở §Thứ tự chạy. Ngưỡng ở Quyết định 13 không đổi. `MIN_ZOOM` giữ 10%.
- Rà U5–U9 theo file React hiện tại và code sau U18: thêm §Dữ liệu và chữ ký của U5–U9, năm RG (RG-U5-01..03, RG-U6-01..02), `assets.rs` vào mục File vì icon thiếu phải thêm vào bộ asset (U16), file test riêng cho từng task. U10 không đổi bước.
- U3-X (nút xoá ô tìm ERD) đã được làm ở log 12, 14; code còn đó. Không tạo task mới: bấm thử ở U5 bước 6, giữ bằng RG-U6-01 khi U6 sửa `FieldInput`.
- Modal xuất: hai ô mật khẩu kiểm độc lập, hai lỗi hiện cùng lúc được, như `ExportProfileModal.tsx`.

## Chưa xác minh
- Chưa có lần đo nào so với React theo Quyết định 13 (8b BLOCKED, log 48).
- Nút xoá ô tìm ERD chưa ai bấm thử. Cỡ Small, Large chưa xem bằng mắt.
- Log 63: không đo được coverage của crate (`cargo llvm-cov` báo thiếu `*.profraw`), chưa rõ nguyên nhân.

## Cần xử lý
- orchestrator: giao `rust-tester` U5, rồi `rust-ui` U5; gỡ U3-X khỏi "Việc mở" của checkpoint.
- orchestrator: hỏi Q30 trước bước ship.

## Cần hỏi người dùng
1. Q30 — header `Ship branch`: Bản thử ERD Rust chưa được đo so với ERD React vì phần đo và làm mượt đã hoãn. Khi viết xong các component (U5–U10), có đưa branch này lên luôn không?
   - Ship sau U10 (Recommended): branch lên ngay, ba tính năng còn lại của sprint không phải chờ; báo cáo ghi "chưa đo", đo và làm mượt thành việc sau.
   - Đo xong mới ship: giữ branch lại, làm 8b, 8c trước; cần quyền chạy PresentMon trên máy, và sprint kéo dài thêm.
