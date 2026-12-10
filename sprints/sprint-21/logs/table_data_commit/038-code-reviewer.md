# code-reviewer — SP-21/table_data_commit — R12 (căn giữa ActionIcon trong ô/hàng) — vòng 5 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: 036-react-frontend.md; đầu vào: review-5.diff (3 file CSS, +7 dòng). Vòng 4 (035) đã ĐẠT, không còn mã cũ cần kiểm.
## Cần xử lý

### 0. Kết quả review lại
Không có mã cũ đang mở (035 ĐẠT).

### 1. Danh sách phát hiện
Không có phát hiện từ `medium` trở lên.

- Q1 [low] [DataGrid.module.css:153](frontend/src/components/display/dataGrid/DataGrid.module.css#L153): `.cellPick` chỉ gắn vào ô đang sửa có nút chọn (DataGrid.tsx:363, MongoGrid.tsx:426), nên input của ô sửa có nút giờ nằm đúng tâm (cao 2rem-2px, tâm 1rem), còn input của ô sửa thường (`.cell:has(> .editor)`, không có `.cellPick`) vẫn cao 2rem-1px, chữ cao hơn tâm 0.5px. Hai loại ô đang sửa lệch nhau 0.5px, mắt khó thấy, không thuộc phạm vi R12 (chỉ ActionIcon) → nếu muốn đồng nhất thì chuyển `padding-top: 1px` từ `.cellPick` sang `.cell:has(> .editor)` (rule đó đã có sẵn ở dòng 166 và áp dụng cho mọi ô đang sửa, cả DataGrid lẫn MongoGrid). Agent: `react-frontend`
- C1 [low] 3 file CSS: comment bù viền viết theo 3 kiểu khác nhau (block trên rule ở DataGrid, comment cuối dòng ở MongoGrid, comment trên thuộc tính ở MongoTree) → nếu sửa Q1 thì gom về một kiểu (comment một dòng trên thuộc tính). Agent: `react-frontend`

Đã kiểm, không có vấn đề:
- Cách sửa đúng: `.cell`/`.row` là `box-sizing: border-box`, cao 2rem, `border-bottom: 1px`, nên content box cao 2rem-1px và tâm flex nằm ở (2rem-1px)/2. Thêm `padding-top: 1px` làm content box 2rem-2px bắt đầu từ 1px, tâm = 1rem = tâm ô, khớp chữ `line-height: 2rem` của ô thường (line box 2rem bắt đầu từ mép trên, tâm 1rem). Bù đúng ở cả 3 cỡ vì cả viền lẫn padding đều 1px, không phụ thuộc rem.
- `.summary` gắn thẳng lên `.cell` (MongoGrid.tsx:472): `.cellText` cao 2rem (kế thừa line-height) lớn hơn content box 2rem-2px, flex `align-items: center` cho tràn đều hai phía nên tâm vẫn 1rem; `overflow: hidden` của ô chỉ cắt phần line box thừa, không cắt glyph. Chiều cao ô không đổi (border-box).
- `.headerContent` (MongoGrid.tsx:359) dùng `height: 100%`; thêm `box-sizing: border-box` là cần thiết, nếu không phần tử cao 2rem-1px + 1px padding sẽ tràn đúng 1px xuống viền. Nhãn cột trong `.headerContent` giờ cùng tâm với chữ các ô tiêu đề khác. Mọi cột MongoGrid đều đi qua `.headerContent` nên tiêu đề không lệch nhau; tiêu đề DataGrid (SQL) không dùng selector này.
- `.row` MongoTree dùng cho hàng field (MongoTree.tsx:245) và hàng "+"/form thêm field (MongoTree.tsx:176). Hàng không có nút (chỉ key/value/type) cũng được dời 0.5px xuống, tức là chữ về đúng tâm, không lệch. `.valueEditing` (1.5rem), `.addName`/`.addValue` (1.75rem) nhỏ hơn content box nên căn giữa bình thường. `style` của hàng chỉ đặt `transform` và `paddingLeft` (không ghi đè `padding-top`).
- Virtualizer: MongoTree/MongoGrid/DataGrid chỉ dùng `estimateSize` = `Math.round(ROW_HEIGHT * scale)`, không có `measureElement`; chiều cao hàng giữ 2rem nhờ border-box, nên vị trí hàng không đổi.
- Selector không dùng ở nơi khác: `classes.row` ở `JsonDocumentList.tsx`, `DbTreeRow.tsx` là module CSS khác.
- Cách gọn hơn: thêm `padding-top` thẳng vào `.cell` sẽ đẩy chữ `line-height` của mọi ô thường xuống 1px (sai); đổi viền dưới sang `box-shadow: inset` đụng `box-shadow` của `.indexNew/.indexEdited/.indexDeleted` và đổi toàn bộ grid. Cách hiện tại là tối thiểu.
- Quy ước rem/3 cỡ: `padding-top: 1px` là phần bù đúng bằng viền 1px nên phải là px (viết rem sẽ ra 0.875/1.125px ở small/large và lệch lại); có comment giải thích. Agent đã đo Playwright ở cả 3 cỡ 14/16/18px, DPR 1/1.5/4, độ lệch svg -0.5 → 0 ở 8 vị trí (log 036).
- Test: chỉ đổi CSS, không đổi TSX; jsdom không đo được layout nên không cần unit test mới; script đo tạm `verify/table_data_commit/out/r12/measure.spec.mts` nằm trong vùng `.gitignore` (`sprints/*/verify/*/out/*`), không bị commit.

### 2. Kế hoạch sửa
Không có việc bắt buộc.
Bỏ qua được (low, không chặn): Q1, C1.

## Kết quả
- Cần cập nhật CLAUDE.md / docs/conventions/frontend.md (người dùng tự sửa): mục "Kích thước viết bằng rem", ngoại lệ giữ px chưa liệt kê "padding/khoảng bù đúng bằng một viền px (ví dụ `padding-top: 1px` bù `border-bottom: 1px` để căn giữa nội dung flex trong ô border-box)". Nên thêm để lần sau reviewer/agent không coi đây là vi phạm rem.
- Kết luận: ĐẠT
<!-- end -->
