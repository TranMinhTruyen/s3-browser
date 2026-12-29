# planner — SP-23/erd_gpui_trial — U11 6d đo ở 120 Hz — 2026-12-29

- Trạng thái: XONG
- Yêu cầu: Q28 = A, đo 6d ở 120 Hz; viết lại ngưỡng theo nhịp 8,33 ms; sửa tên cột CSV
- Log đã đọc: 35-rust-ui.md

## Đã đổi trong plan
- Quyết định 13: nhịp `1000 / 120` ms; khung lỡ khi khoảng cách > 12,5 ms, đếm `round(khoảng / nhịp) - 1`. Ba điều kiện đạt (a), (b), (c) không đổi.
- U11 6c: tên cột `CPUStartQPCTimeInMs`; tự kiểm mới; mục "Sửa script theo 120 Hz" (4 điểm trong `measure-smooth.ps1`, và README).
- U11 6d: màn hình 120 Hz; log ghi thêm `PresentMode`, số dòng `NA`; không đo lại cổng 1 (số cũ ở 60 Hz).
- U11 bước 7: ngưỡng lọc khung 25 → 12,5 ms.
- Checklist verifier, `plan.md` (Q28, rủi ro 10), `plan/history.md`.

## Căn cứ
Tính lại CSV của lần thử `20261229-212309` (zoom 1, `pan`, 1 lần) theo luật mới: bản thử 43 khung lỡ / 568, React 3 / 595; luật 60 Hz cho 1 và 1. Khoảng cách của hai bên đều nằm sát bội số của 8,33 ms, nên đổi ngưỡng trong vùng 9,5–14 ms không đổi kết quả.

## Cần xử lý
- Orchestrator: giao `rust-ui` U11 6c mục "Sửa script theo 120 Hz", rồi 6d. Báo người dùng trước khi đo: khoảng 45 phút không dùng máy, không che cửa sổ.
- Lần thử cho thấy ô zoom 1 `pan` nhiều khả năng `KHÔNG ĐẠT` cả ba điều kiện; 6d xong thì làm bước 7.
