# react-frontend — SP-22/layout_audit — F2 (SP1, ND1–ND5) — vòng 2 — 2026-12-26
- Trạng thái: ĐANG CHẠY
- Phản hồi log: sprints/sprint-22/logs/layout_audit/08-verifier.md
- Tiếp tục từ: lượt react-frontend trước (hết lượt, chưa ghi log; chỉ có spec tạm frontend/e2e/.run/nd/, chưa đổi code)

## Cần xử lý
(đang làm)

## Thiết kế
- ND1: `TabScroller` chỉ là vùng cuộn khi tràn (`overflowX` auto/hidden). Vì sao: vạch lệch ≤ 1px do lớp cuộn composited bị làm tròn khác khung nội dung; đổi 1 dòng, vẫn cuộn bằng code được.
- ND2: `scroll-padding-inline` đầu dải +2px (chromeTab.module.css). Vì sao: tab được cuộn tới phải cách mép ≥ 2 chân thì chân trái mới không bị ẩn; không đổi cách mũi tên căn tab.
- ND3: `TabScroller` thêm `data-more` (còn tab bên phải) -> CSS cắt thêm `--ds-tab-gap` ở mép phải; mốc ẩn chân phải lùi theo. Vì sao: cuối dải giữ nguyên, không đổi bố cục flex.
- ND4: chưa tràn thì khung cuộn lấn đủ 1 chân dưới nút "+" (margin-right) nên "+" cách tab cuối đúng `--ds-tab-gap`. CSS, không JS.
- SP1: `getNavbarSize()` trong `common/utils` (dùng cho S3 và SQL): 18% hẹp hơn 15rem thì pane cỡ cố định '15rem', ngược lại '18%'; dùng cho `defaultSize` và `min`, giữ `miw`.

## Kết quả
- SP1: đã sửa code, chưa kiểm
- ND1: đã sửa code, chưa kiểm
- ND2: đã sửa code, chưa kiểm
- ND3: đã sửa code, chưa kiểm
- ND4: đã sửa code, chưa kiểm
- ND5: không dựng lại được vạch đen (quét DSF 1/1.25/1.5/1.75/2, sáng/tối, 3 cỡ, ERD và SQL, chọn tab cuối và vừa thêm tab)
