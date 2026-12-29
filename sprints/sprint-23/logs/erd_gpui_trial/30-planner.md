# planner — SP-23/erd_gpui_trial — làm menu ERD Rust trước vòng đo–sửa — 2026-12-29

- Trạng thái: XONG
- Yêu cầu: người dùng trả lời poll "Làm menu ngay": U12, B1, F1 không chờ ERD Rust đạt mục tiêu "mượt hơn React"
- Log đã đọc: 25-planner.md

## Đã đổi trong plan
- `plan/erd_gpui_trial.md` §Thứ tự chạy mục 3, 4: bỏ câu cấm viết test, code U12 khi chưa đạt mục tiêu; U5–U10 vẫn chờ.
- `plan/erd_gpui_trial.md` U12, dòng "Phụ thuộc": U11 bước 1–5, làm cùng lượt với U11 bước 6a–6d.
- `plan.md` rủi ro 9: chỉ còn U5–U10 chờ.
- `plan/history.md`: thêm một dòng.

## Thứ tự mới
U11 bước 6a–6d cùng lượt với U12 → B1 → F1 → U11 bước 7, 8 (khi còn ô chưa đạt) → U5–U10.
- Bước 6b–6d bị `BLOCKED` (ví dụ thiếu PresentMon) hay còn ô chưa đạt không chặn B1, F1.
- Không build, test hay làm menu cùng lúc với phép đo 6d.

## Không đổi
- Bước, hợp đồng, test, RG, VF, ngưỡng của mọi task: `rust-ui` đang code không phải làm lại gì.

## Cần xử lý
- Orchestrator: khi `rust-ui` xong U12 thì giao B1 cho `go-backend`, rồi F1 cho `react-frontend`; test đã viết trước ở log 26, 27, 28.
