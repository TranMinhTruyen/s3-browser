# rust-ui — SP-23/erd_gpui_trial — U4 (+U3-X) — 2026-12-29
- Trạng thái: XONG một phần; U4 bước 3, 4, 6 (ảnh cặp đôi) chưa làm
- Log đã đọc: 10-rust-ui.md, 11-rust-tester.md

## Thiết kế
- `bench.rs`: hàm thuần tóm tắt khoảng cách khung và ghi JSON.
- `erd/screen/measure.rs`: vòng `on_next_frame`, đọc journal present, ba kịch bản pan/zoom/kéo.
- `scripts/measure.ps1`: chạy 3 lần, lấy trung vị, chỉ dừng process do chính nó mở.
- U3-X: `FieldInput::cleanable` dùng nút xoá của `Input` (không tự vẽ).

## Đã làm
- [x] `--ready-file`, `--bench`; test viết trước pass.
- [x] U3-X nút xoá (chưa bấm thử tay; thiếu tooltip "Clear").
- [x] Đo bản thử (`measure.ps1 -CleanBuild`), số trong `tools/erd-gpui-trial/REPORT.md` mục 3.
- [x] `REPORT.md`, ảnh bản thử trong `report-images/`.
- [x] `s3b-check verify --only ui`: ĐẠT (fmt, clippy, test PASS; test cũ không bị sửa).
- [x] Xem tay U3: sáng/tối, small/large/medium, zoom 0,1, minimap hiện.
- [ ] Minimap kéo/cuộn: chưa kiểm (script không đưa được cửa sổ lên trước).
- [ ] Đo ERD hiện tại (bước 3, 4) và ảnh cặp đôi (bước 6): chưa làm, hết ngân sách lượt.

## Sai khác so với plan
- Đếm khung bằng `ForegroundJournalEntry::Boundary(IntervalBoundary::Presented)`; `ForegroundEvent::Present` không xuất hiện với khung vẽ mới.
- `erd/layout.rs`: id node, edge theo thứ tự (id UUID ngẫu nhiên làm Dagre đổi bố cục mỗi lần chạy).
- Cửa sổ mở phóng to (từ U3); §Dòng lệnh ghi 1280x800.

## Dòng chưa có test
- `erd/screen/measure.rs`, `FieldInput::cleanable`, bố cục ổn định trong `layout_input`.

## Số đáng chú ý
- 2000 bảng, zoom 1: zoom trung bình 31,5 ms, chậm nhất 54,1 ms (kém mốc sprint-21).
