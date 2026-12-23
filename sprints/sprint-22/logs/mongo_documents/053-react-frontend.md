# react-frontend — SP-22/mongo_documents — UI-10 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/052-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Không có lỗi phải giao lại. Người điều phối nên biết ba điểm còn lại (chi tiết ở "Đánh đổi và phần còn lệch").

## Thiết kế
- Một biến `--ds-tab-gap: round(nearest, 0.25rem, 1px)` trong `design.css` (4/4/5px), theo nhịp 0.25rem sẵn có của dải tab, làm tròn về px nguyên. Dùng cho lề `‹ ›`, lề `+`, lề phải của khung S3/SQL và khe nút `+` tới nút cửa sổ ở ERD. Không thêm prop hay component.
- Bỏ lề phải của tab cuối để cuối dải không bị cộng thêm nửa khe tab.
- Sửa thêm sau khi đo: khe giữa các tab cũng dùng biến này, để bề rộng nội dung là số nguyên và vị trí cuối dải không lệch.

## Kết quả
### File (đường dẫn trong `frontend/src/`)
- `common/theme/design.css` (thêm `--ds-tab-gap`), `components/tabs/TabScroller.tsx` (chỉ `marginLeft` của `ScrollArrow`), `components/tabs/TabStrip.tsx`, `components/tabs/SortableTab.module.css`, `pages/erd/ErdApp.tsx`, `pages/erd/components/ErdTabs.tsx`.
- Không đổi locale, test, `button.module.css`. Đã build lại `frontend/dist` để đo.

### Số đo (CSS px; thứ tự: trước `‹` / giữa `‹ ›` / giữa `›` và `+` / sau `+`; 1024px, DPR 1)
| Cỡ, nơi, trạng thái | Trước | Sau |
|---|---|---|
| nhỏ, S3+SQL, giữa dải | 1.75 / 1.75 / 1.75 / 3.5 | 4 / 4 / 4 / 4 |
| nhỏ, S3+SQL, cuối dải | 3.69 / 1.75 / 1.75 / 3.5 | 3.69 / 4 / 4 / 4 |
| nhỏ, ERD, giữa và cuối | 1.75 / 1.75 / 3.5 / 10.5 | 4 (cuối 3.5) / 4 / 4 / 4 |
| vừa, S3+SQL, giữa dải | 2 / 2 / 2 / 4 | 4 / 4 / 4 / 4 |
| vừa, S3+SQL, cuối dải | 4.06 / 2 / 2 / 4 | 4.06 / 4 / 4 / 4 |
| vừa, ERD | 2 / 2 / 4 / 12 | 4 / 4 / 4 / 4 |
| lớn, S3+SQL, giữa dải | 2.25 / 2.25 / 2.25 / 4.5 | 5 / 5 / 5 / 5 |
| lớn, S3+SQL, cuối dải | 4.44 / 2.25 / 2.25 / 4.5 | 5.44 / 5 / 5 / 5 |
| lớn, ERD, giữa và cuối | 2.25 / 2.25 / 4.5 / 13.5 | 5 (cuối 4.5) / 5 / 5 / 5 |

- Không tràn (chỉ có `+`), khe tab cuối tới `+`: trước 3.5 / 4 / 4.5, sau 4 / 4 / 5.
- Giữ kết quả 052: lệch tâm `‹ › +` 0 (DPR 1, 1.25, 1.5); mép trái nội dung không đổi khi thêm tab, cuộn, đóng tab; bấm nút 283–383ms, không đi lùi, không long frame (kể cả CPU 4x); bấm dồn cùng vị trí cuối; tab active hiện trọn (phần che tối đa 0.5px); không có page error.

### Đánh đổi và phần còn lệch
- Ở cuối dải, khe trước `‹` vẫn lệch dưới 0.5px CSS (khi vẽ có thể chênh 1px: nhỏ ERD, lớn S3/SQL/ERD) vì bề rộng khung cuộn là số lẻ còn `scrollWidth`/`clientWidth` là số nguyên.
- ERD: khe `+` tới nút thu nhỏ cửa sổ từ 10.5/12/13.5px còn 4/4/5px; vùng kéo cửa sổ hẹp đi đúng phần đó khi tab tràn, `+` gần nút thu nhỏ hơn. Khoảng logo tới tab giữ nguyên.
- Đóng tab cuối: sau hiệu ứng thoát, `+` nhích thêm 2px một lần (tab cuối mới bỏ lề phải).

### Test
- `TabScroller.test.tsx` và `TabScroller.consumers.test.tsx`: 66/66 PASS.
- `vitest related` (6 file): 225/225 PASS.
- Coverage 4 file TSX đã đổi: statements 99.14, branches 97.84, functions 100, lines 100 (`TabScroller.tsx`: 98.41 / 96.61 / 100 / 100).
- Dòng chưa có test: giá trị khoảng cách trong CSS và style inline (jsdom không đo layout, đã đo trên trình duyệt).

### Kiểm tra
- `s3b-check verify --only fe --skip-tests`: tsc, oxlint, biome, knip, file FE có test, không `console.*` PASS; i18n bỏ qua (không đổi locale). CẢNH BÁO "Test cũ không bị sửa": `TabScroller.test.tsx` 11 dòng cũ (tester sửa từ log 051). Kết luận tool: ĐẠT.
- Đã rà lại: 6/6 file production đã đổi. Tự tìm và sửa 1 lỗi: cuối dải lệch khe do bề rộng tab lẻ px.
- Function đã sửa (cho `react-tester`): không đổi logic; chỉ style JSX trong `ScrollArrow`, `TabStrip`, `ErdLayout`, `ErdTabs`.
- Cỡ giao diện: nhỏ, vừa, lớn (root 14/16/18px) đã đo và chụp trên bản server cho tab SQL và ERD; tab S3 đã đo, không chụp. Chưa đo trên WebView2 thật.
- Ảnh (chụp lại): `sprints/sprint-22/verify/mongo_documents/out/UI-10-{sql,erd}-{small,medium,large}.png` và `...-end.png`.
- Log đã đọc: 052-react-frontend.md.
