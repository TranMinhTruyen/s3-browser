# react-tester — SP-22/layout_audit — V5 — vòng 1 — 2026-12-28
- Trạng thái: XONG (viết trước, test đang đỏ)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/72-investigator.md
- Tiếp tục từ: không có

## Cần xử lý
- **Lỗi cho react-frontend** (V5, `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx`): dòng trên cùng phải giữ nguyên ở cả 3 đường. 18 test đỏ trong `SqlEditor.fontSizeScroll.test.tsx`:

| Đường | Ca (mong đợi → thực tế, số dòng trên cùng) |
|---|---|
| Đổi cỡ chữ, đang hiện | 32→14 194→124 (cuộn dở 35px: 123); 32→8 250→1; 32→mặc định 194→124; 15→14 361→346/347; 32→14 cuộn dở 30px, không bị kẹp 97→98; 32→14→32 194→124; Ctrl+0 194→124 |
| Đổi cỡ khi editor ẩn | 14→32 186→82; 32→14 194→372; 15→14 337→361; mặc định→32 186→82; 32→8→24 186→109; hai editor (hiện + ẩn) 194→124 |
| Đổi cỡ giao diện, cỡ editor = 0 | large→medium 340→300; medium→small 335→312; large→small 300→243; ẩn, medium→large 194→160 |

  - Tiêu chí xong: 29/29 test của file này PASS, 96 test cũ trong `test/pages/sql/components/sqlEditor/` vẫn PASS, không còn `stderr` "Measure loop restarted more than 5 times" (hiện 9 lần, do code production; không tắt tiếng trong test).
  - Ca `32→14 cuộn dở, không bị kẹp (97→98)`: lỗi này không cần kẹp cuộn, CM giữ offset px lớn hơn chiều cao dòng mới. Sửa chỉ phần kẹp là chưa đủ.
  - Ca `scrollTop = 0` phải giữ 0 (đang PASS).

## Kết quả

### Test viết trước
File: `frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.fontSizeScroll.test.tsx` (29 test). Layout giả: `frontend/src/test/_helpers/codemirrorScroll.ts`.

| Nhóm / tên test | Mã | Trên code hiện tại |
|---|---|---|
| visible: `smaller 32 to 14, old position beyond the new end`, `... top line mostly scrolled away`, `smaller 32 to 8`, `back to the default from 32`, `smaller 15 to 14 near the end`, `... partly scrolled, no clamp involved`, `keeps the line through a shrink and back`, `keeps the line on Ctrl+0` | V5 (1) | FAIL mới |
| hidden: 4 ca `shows the same line again` (bigger/smaller/default), `after several changes while hidden`, `both the shown and the hidden editor` | V5 (2) | FAIL mới |
| UI size: `large to medium`, `medium to small`, `large to small`, `changes while the editor is hidden` | V5 (3) | FAIL mới |
| `smaller 32 to 14, no clamp`, `bigger 14 to 32` (2 ca), `Ctrl+wheel steps down one size`, `very top`, `at the very end`, `cannot bring to the top`, `not changed (control)`, `medium/small to large` (2 ca), `editor has its own font size` | guard | PASS cũ |

- `vitest run src/test/pages/sql/components/sqlEditor/`: 18 FAIL, 107 PASS (6 file cũ PASS). Không chạy kiểm đầy đủ (pha viết trước). biome đã format; tsc không báo lỗi ở hai file mới.
- Console: CÓ WARNING (`Measure loop restarted more than 5 times`, 9 lần, chỉ trong file mới).
- Kiểm tính khả thi: chạy bộ test với một bản sửa thử tạm trong thư mục test (nhớ vị trí qua listener `scroll`, chụp trong `useSettingStore.subscribe`, `scrollIntoView` + `EditorView.scrollHandler`): 28/29 PASS, không còn cảnh báo. Ca còn lại là lỗi của test `very top`, đã sửa. Đã xoá bản thử. Sau đó helper chỉ thêm kích thước cho thẻ bao editor, chưa chạy lại bản thử.

### Layout giả giả định gì
- Khung 560px, `line-height` 1.4, cỡ mặc định 12/14/17 theo `data-ui-size`; `scrollTop` kẹp [0, max] như trình duyệt, ẩn thì đọc 0 và giữ px cũ; phát `scroll`, `ResizeObserver`, `IntersectionObserver`.
- Ẩn = thẻ bao có `display: none`; nhận biết qua `clientHeight`/`offsetHeight`/rect/observer đều được. `offsetParent`, `checkVisibility` không được giả.
- "Trên cùng" = dòng còn thấy và mép trên cách đỉnh khung không quá 6px (chừa `yMargin` 5px của `scrollIntoView`). Test không dùng trường nội bộ CM hay tên hàm/hook của bản sửa.

### Không tái hiện được trong jsdom
- Ẩn do đổi workspace mode (`MainLayout.tsx`): cùng cơ chế `display: none` ở mức component, không có test riêng cho đường này.
- `20→14` ở cỡ giao diện 25% (sai số ngay ranh giới dòng, investigator mục 3) và ảnh hưởng zoom/DPI: jsdom không có làm tròn subpixel.
- Hành vi thật của WebView2 khi hiện lại editor ẩn và thứ tự sự kiện `scroll` sau khi kẹp: chỉ mô phỏng, verifier cần đo trên app.
- Cuối tài liệu: hai ca kẹp vật lý đã PASS trên code hiện tại trong jsdom, chỉ là guard.
