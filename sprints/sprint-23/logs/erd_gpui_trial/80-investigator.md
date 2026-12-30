# 80 — investigator — RAM màn ERD GPUI (bổ sung #12) — 2026-12-30

- Kết quả: XONG, `sprints/sprint-23/investigation/bs-12.md`.
- `graphify update .`: thành công.
- Không sửa code, không đụng `target/release`; không file tạm trong repo.
- Đo PWS trên bản sao exe release đặt ngoài repo.
- Lệch với vai trò mặc định (investigator không build): bên gọi cho phép build với target dir riêng, nên đã build bản sao crate trong thư mục scratch (allocator ghi call stack; công tắc tắt minimap). Target dir đó đã xoá sau khi đo.
- Chỉ dừng các tiến trình do chính lượt này mở.
- Chưa đo: RAM còn giữ sau khi zoom qua 0,3 rồi về fit; G3, G4, G6, G10.
