# react-frontend — SP-22/sql_editor_tools — ANN-1 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- A1 (e2e-writer): ảnh đã chụp chưa đổi; muốn VF-SET-04-01 hết chồng khung thì chạy lại spec để chụp lại.
- Dòng chưa có test: `frontend/e2e/annotate.ts` là helper e2e, ngoài vitest/coverage; chỉ kiểm bằng vẽ thử Playwright (bảng dưới).

## Thiết kế
- ANN-1: `drawAnnotations` (sửa, không đổi API) — vào: các box; ra: viền có phần nới theo từng cạnh, phần tử sát nhau cách ≥ 8px; lồng/giao nhau giữ PAD 4px; lỗi: không có
  Vì sao: tính ngay trong `frames` (hàm phải tự chứa để chạy trong trang); mũi tên dùng lại `touches`, `nearest` gộp hai đoạn tính from/to. +40/-14 dòng, 2 hàm trong `drawAnnotations` (`nearest` 2 chỗ dùng; `crosses` tách cho dễ đọc)

## Kết quả
- File đã sửa: `frontend/e2e/annotate.ts`.
- Viền: cặp phần tử không giao (chấp nhận lấn ≤ 1px do toạ độ lẻ) mà sát nhau thì thu đúng cạnh giáp nhau, chia đôi; phần tử quá nhỏ không thu đủ thì bên kia thu bù; viền không hẹp hơn min(12px, phần tử + 8px).
- Chữ/mũi tên: trong 8 chỗ ứng viên, ưu tiên chỗ mũi tên không đi qua viền khác; không có thì như cũ. Nhánh dự phòng `scan` (quét cả màn hình) và `dx/dy` **chưa** xét mũi tên cắt viền (muốn xét phải đổi cách chấm điểm của `scan`, làm đổi vị trí ở ca lồng nhau) — bỏ qua theo yêu cầu 4.
- Đánh đổi: hai phần tử cách 1px thì viền lấn mỗi bên 3.5px (kể cả viền trắng khoảng 7px), chữ sát mép phần tử có thể bị che một phần.
- Vị trí chữ có thể đổi so với trước ở ảnh có phần tử sát nhau (viền co lại nên thêm chỗ trống) hoặc mũi tên từng cắt viền khác.
- `s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT (tsc, oxlint, biome, knip, i18n, console PASS). CẢNH BÁO "Test cũ không bị sửa" là các file test của task trước trên branch, việc này không đụng test.
- `tsc --noEmit -p e2e/tsconfig.json`: PASS.
- Vẽ thử bản cũ/mới bằng Playwright trên trang tạm trong scratchpad (ngoài repo), đã xem ảnh:

| Ca | Mới |
|---|---|
| sát dọc 1px (và hình học như VF-SET-04-01) | khe 8px, hai viền tách rõ |
| sát ngang 1px | khe 8px |
| lồng nhau | ảnh giống hệt bản cũ (so byte) |
| phần tử 2px kẹp giữa hai phần tử | khe 8px hai bên, viền giữa rộng 10px |
| chéo góc cách 1px | khe 8px (chỉ thu theo chiều ngang) |
| mũi tên từng cắt ngang viền khác | chữ chuyển sang phía không cắt |
| ba phần tử xa nhau | ảnh giống hệt bản cũ (so byte) |

- Cỡ giao diện: không áp dụng (không đổi UI app).
