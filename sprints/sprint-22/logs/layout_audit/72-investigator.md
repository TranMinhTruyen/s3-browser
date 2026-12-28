# 72 — investigator: nhảy cuộn khi đổi cỡ chữ editor (V5)

- Ngày: 2026-12-28; commit gốc 337fb4ed (`SP-22/layout_audit`). Không sửa code app/test.
- `graphify update .`: thành công. Đo: chế độ server qua `s3b-check e2e`, tài liệu 400 dòng. WebView2 desktop: chưa đo. Không chạy unit test/build.
- Viết tắt `cm` = `frontend/node_modules/@codemirror/view/dist/index.js` (6.44.5).

## 1. Nguyên nhân gốc (đã chứng minh bằng trace + mã CM)
- Vòng đo của CM bù neo cuộn **tương đối**: `scrollTop += diff` (cm:8510-8534; neo lấy ở cm:8432-8446).
- Khi giảm cỡ chữ, tài liệu thấp đi, trình duyệt **kẹp `scrollTop` về max mới trước**, CM cộng `diff` âm lên giá trị đã kẹp: thực = `max(0, min(cũ, maxMới) + diff)`, đúng phải là `cũ + diff`.
- Lỗi xảy ra đúng khi `scrollTop cũ > max cuộn mới`. Tăng cỡ chữ không kẹp.
- Trace 32->14 ở 50%: cũ 8685, max mới 7288, CM đặt 2399 (= 7288 - 4889) → dòng 123; đúng phải 3796 → dòng 194. Ở 25% không kẹp nên giữ đúng dòng 97. Số học khớp các dòng đo của `71-verifier.md`.
- `scrollAnchorAt` cm:6871. Bản sửa 337fb4ed (đo lại dòng) không phải nguyên nhân.
- Theme/extension/CSS app không góp phần: CM tự đặt `overflowAnchor: none` (cm:7060); `sqlEditorTheme.ts` chỉ đặt font bằng biến CSS; không thấy CSS app đè `cm-*`/`overflow-anchor`. Phía app chỉ là mọi chiều cao đổi cùng lúc qua `--sql-editor-font-size` (`SqlEditor.tsx:73-83`).

## 2. Cùng hành vi đích còn hỏng ở hai đường khác (đã đo)
| Đường | Đo được (dòng trên cùng) | Ghi chú |
|---|---|---|
| Đổi cỡ UI, cỡ chữ editor mặc định (0) | 90%: 17->14: 340→300; 14->12: 335→311. 50% và tăng: đúng | Effect cỡ chữ không chạy, chỉ `useRemeasureOnScale` gọi `requestMeasure()` (`SqlEditor.tsx:199-203`) |
| Editor đang ẩn (đổi ở tab khác) | 14->32: 186→82; 32->14: 194→372; 15->14: 337→361; đối chứng 14->14 không đổi | Sai cả khi **tăng**: `display:none` giữ `scrollTop` px (`TabFrame.tsx:53`). Workspace mode khác (`MainLayout.tsx:169-173`): chưa đo, giả thuyết là cũng bị |

## 3. Đề xuất sửa tối thiểu (planner/người gọi chốt phạm vi)
Nguyên tắc: nhớ **vị trí tài liệu** của dòng trên cùng theo layout cũ, rồi cuộn **tuyệt đối** tới nó sau khi đổi.
- Chụp: `top = view.lineBlockAtHeight(scrollTop - view.documentPadding.top + 1).from`, bỏ qua khi `scrollTop == 0`.
- Đặt: `scrollTop = lineBlockAt(top).top + documentPadding.top`, không đổi cuộn ngang.

| Nguyên mẫu đo trên app (32↔14, 32↔8, 14↔8, 20->14, 15->14 ở 25/50/90/100%) | Kết quả |
|---|---|
| Hiện tại | Lỗi như mục 1 |
| `view.scrollSnapshot()` trước khi đổi biến CSS | Giữ dòng ở mọi ca đã đo. **Suy từ mã, chưa đo**: offset lưu theo px cũ, dòng trên cùng bị cuộn dở sâu hơn chiều cao dòng mới sẽ lệch khoảng 2 dòng → không nên dùng một mình |
| Đích theo dòng như trên | Giữ dòng. 100%: cuối tài liệu kẹp vật lý (388→372/351), giới hạn hiển nhiên. 20->14 ở 25%: 96→95, sai số ngay ranh giới dòng (đo dùng +2px) |
| Ẩn: nhớ vị trí lúc còn hiện, dispatch khi đang ẩn, sau khi đổi | 8/8 giữ dòng khi hiện lại |

- Nguyên mẫu "theo dòng" đã **sửa trường nội bộ** của `ScrollTarget` (`isSnapshot`, `yMargin`; cm:3577-3583, 8985-8989). Bản thật nên dùng API công khai: `EditorView.scrollIntoView(pos, {y:'start'})` + `EditorView.scrollHandler` đặt `scrollDOM.scrollTop` rồi trả `true`, chỉ cho đích được đánh dấu để không ảnh hưởng cuộn của `findReplace`. **Chưa đo biến thể này.**
- Thời điểm chụp: phải trước khi font DOM đổi. Chụp trong effect chỉ đủ cho một editor đang hiện + đổi cỡ chữ editor. Với nhiều tab (effect đầu tiên đã đặt biến trên `<html>`) và đổi cỡ UI (`applySettings` ghi font `<html>` đồng bộ, `settingStore.ts:81-92,126-130`), dùng `useSettingStore.subscribe` theo cỡ hiệu lực (chạy đồng bộ trong `set`). **Suy từ mã, chưa đo.**
- Editor ẩn đọc `scrollTop = 0` (đã đo) nên phải nhớ vị trí bằng listener `scroll` khi `clientHeight > 0`. Việc sự kiện cuộn do CM/kẹp có ghi đè giá trị nhớ hay không: chưa kiểm.
- File chạm: `SqlEditor.tsx` (người dùng duy nhất `SqlTabDetail.tsx:304`), có thể tách hook riêng vì quy ước độ dài component; không cần sửa store. Yêu cầu "mọi cách đổi" bao gồm toolbar, Ctrl +/-/0, Ctrl+wheel, Setting (kéo/Reset/Cancel), cỡ UI.

## 4. Test vitest tái hiện (**giả thuyết, chưa viết/chạy**)
Cho `react-tester`, ví dụ `test/pages/sql/components/sqlEditor/SqlEditor.fontSizeScroll.test.tsx`, mở rộng layout giả của `SqlEditor.fontSizeMeasure.test.tsx`:
- Trên `view.scrollDOM`: `clientHeight` 560, `style.overflowY='auto'`, `scrollHeight` = số dòng x (cỡ x 1.4) + padding; `scrollTop` getter/setter **kẹp [0, max] ở cả đọc lẫn ghi** và lưu giá trị đã kẹp (đây là thứ tái hiện lỗi; CM chỉ coi là khung cuộn khi `scrollHeight > clientHeight`, cm:666-687).
- `.cm-content` rect: `top = -scrollTop`, cao = cả nội dung; rect `.cm-line` tính theo số dòng thật (cộng gap phía trên).
- Ca: 400 dòng, cỡ 32, cuộn tới dòng ~194, `setSize(14)`, kỳ vọng dòng trên cùng không đổi. Trước khi sửa phải đỏ đúng với số của công thức mục 1; nếu không đỏ thì layout giả chưa đủ.
- Thêm ca: cuộn dở giữa dòng, `scrollTop` 0, sát cuối, đổi cỡ UI, editor ẩn (`clientHeight` 0, đọc `scrollTop` 0).

## 5. Khác
- "Measure loop restarted more than 5 times": **giả thuyết** — chỉ là triệu chứng đi kèm, xuất hiện cả ở ca giữ đúng dòng; chưa quy được nguyên nhân, không coi là tiêu chí đạt/trượt duy nhất.
- Script đo tạm và output: `frontend/e2e/.run/v72/` (gitignored; `--e2e-dir` phải nằm trong repo; chuyển sang scratchpad bị từ chối quyền nên để lại). Không ghi đè `sprints/sprint-22/verify/**`.
- Một lệnh `sed -n` đọc `node_modules` bị luật deny chặn; đã đọc bằng Read/Grep, không sửa gì.
- Đã chạy `s3b-check e2e --stop` (không còn app nào đang giữ).
