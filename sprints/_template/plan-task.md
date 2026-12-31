# Task <mã>: <tên> (R1) — SP-NN/<slug>

- Branch: `plan/<slug>.md` (Thứ tự chạy, hợp đồng chung, Test hồi quy, checklist, tiêu chí xong của branch)
- Tester: rust-tester | go-tester | react-tester. Phụ thuộc: <mã task> | không

## Hợp đồng riêng của task
(Chữ ký, kiểu dữ liệu, message code, key i18n chỉ task này dùng; phần ≥ 2 task dùng nằm ở `plan/<slug>.md`.)

## API component
(Chỉ task U: tên, phiên bản đã ghim, chữ ký hoặc builder/props, ví dụ ≤ 6 dòng, link.)

## Task
- Mục tiêu / File / Bước thực hiện / Dùng lại / Hiệu năng / Hành vi cũ phải giữ / Không được làm / Tiêu chí xong
- Bước đã xong: `XONG (log NN): <kết quả>`; bản cũ bị thay chỉ ghi một dòng `plan/history.md`.

## Case mới
| Bước | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|
