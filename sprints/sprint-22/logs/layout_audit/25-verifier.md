# verifier — SP-22/layout_audit — VF-LAY, ND2 cuối dải, kéo tab — vòng 6 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: logs/layout_audit/22-react-tester.md, logs/layout_audit/24-react-frontend.md
- Tiếp tục từ: logs/layout_audit/21-verifier.md

## Cần xử lý

### Lỗi cho react-frontend
1. `frontend/src/components/tabs/TabScroller.tsx` (`settle`/`schedule`, dòng 196-214) + `SortableTabRow.tsx` (`onDragStartTab`, `onDragEndTab`): kéo một tab CHƯA CHỌN đang cách mép trái 0-31px rồi thả tại chỗ thì tab được chọn nhưng mất chân trái (gap = d, khuất 17px, không cuộn lại). Tái hiện 12/12 (S3, SQL, ERD; d = 0, 8, 16, 31). Nguyên nhân (đọc code, khớp số đo): tab được chọn lúc bắt đầu kéo, effect `scrollIntoView` bỏ qua khi đang kéo, không có sự kiện scroll/resize nào nên `settle` không được hẹn lại với tab mới.
2. Cùng file: Esc khi đang kéo (sau khi dải đã cuộn làm chỗ cũ của tab sát mép trái) thì chân trái thường không được chỉnh lại: S3 d = 0, 8, 16, 32; SQL d = 16, 32; ERD d = 0, 8, 16, 32 (SQL d = 0, 8 đạt). Nguyên nhân (suy ra từ khung hình): sau Esc, tab trượt về chỗ cũ khoảng 200ms bằng transform; nhịp `settle` (0-150ms) đo giữa chừng nên thấy gap lớn, không chỉnh và không hẹn lại.

### Lỗi cho react-tester
- Thêm test red cho 2 ca trên (test jsdom hiện có cho thả/Esc vẫn PASS vì không có transform và luôn có scroll trước đó).
- `TabScroller.test.tsx`: 2 dòng test cũ bị đổi (chữ ký mock `FakeResizeObserver`, không đổi case hay assert) nhưng plan chỉ cho phép đổi `TabFrame.endGap.test.tsx`. Trả lại chữ ký cũ, hoặc planner bổ sung ngoại lệ.

### Báo cho planner
- "Test cũ được phép sửa theo plan" chưa có `TabScroller.test.tsx` (xem trên).

## Kết quả

### s3b-check verify (`--require-db`, 12 file FE)
- PASS: File FE đổi có test, không console.*, tsc, oxlint, knip, vitest (279 file, 6510 test), console sạch, coverage (12 file >= 95% dòng đổi).
- FAIL: biome (chỉ `frontend/tsconfig.json`, thay đổi ngoài branch, không tính).
- CẢNH BÁO Test cũ không bị sửa: `TabFrame.endGap.test.tsx` (plan cho phép), `TabScroller.test.tsx` 2 dòng (plan chưa cho phép).
- Lớp Go/Rust không đổi; bindings không cần kiểm.

### Docker, build
- env profile s3, db ĐẠT; `e2e:build` exit 0.

### VF-LAY
- VF-LAY-01 ĐẠT: selftest + 7 ngôn ngữ (16/16 mỗi ngôn ngữ); `out/audit.md` 135/135 test, 0 dòng lỗi.
- VF-LAY-02 ĐẠT: 10 PASS, 1 bỏ qua (meiryo-ui). VF-LAY-03 ĐẠT: 12/12.
- Chưa kiểm (không tính đạt): meiryo-ui (không có trên máy); sf-pro đo bằng Inter; 14 mục không rê được để kiểm tooltip (progress-window, large@1024x700).
- Bảng kết quả `scenario.md` đã cập nhật (3 dòng + dòng ngày).

### ND2 (spec tạm `frontend/e2e/.run/v25/`, số đo `verify/layout_audit/out/nd25/`; theme sáng, 1100x800, 12 tab)
- Cuối dải đã đạt ở S3/SQL/ERD: d = 31, 32, 33 (con lăn, lăn lặp, lăn ngang, mũi tên) đều gap = 33, đủ chân; tab cuối khuất 2/1/0px.
- d khác (2, 8, 16, 24, 40; giữa dải 0, 16, 31, 32, 33, 40): không hỏng. Các dòng `fails` còn lại là dương tính giả của spec (resize để dải không còn ở cuối; tab chọn nằm ngoài vùng nhìn bên phải sau khi bấm mũi tên).

### Kéo tab
- Giữ yên: S3, SQL dịch 0px (40 ca mỗi chế độ). ERD 0px trừ 5 ca "con trỏ 185px" dịch 173-177px: nhiều khả năng là autoscroll của dnd-kit (ERD không có navbar nên vùng nhìn rộng, 185px rơi trong 20% mép; ca 230px dịch 0px). Đây là suy luận, chưa đo lại.
- Thả: các ca cuộn trong lúc kéo đều được chỉnh chân (bắt đầu cuộn 212-408ms). Thả tại chỗ tab chưa chọn: lỗi 1. Esc: lỗi 2.
- Giật: không có chuyển động lùi (dải và ảnh kéo) ở mọi ca. Lệch ảnh kéo/chỗ tab lúc kết thúc khi thả tối đa 14px (S3), 10px (ERD), 1px (SQL), trong đó nền không cuộn đã 3-8px; bỏ 1 ca ngoại lai SQL (ảnh kéo chỉ đo được 9ms). Kết luận theo vị trí từng khung hình, chưa xem bằng mắt.
