# code-reviewer-recheck — SP-22/mongo_documents — UI-17, UI-18, nâng dependency — vòng 6 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/107-code-reviewer-recheck.md, 110-react-frontend.md, 111-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

**0. Kết quả review lại (log 107)**
- Q2: chưa sửa (`SortableTab.module.css:2` còn "ERD:tab"); để ngỏ, `low` không chặn
- Q3: chưa sửa (`biome.json` còn schema 2.6.11); để ngỏ, `low` không chặn
- Q4: chưa sửa (effect cuộn ở `SortableTabRow.tsx` vẫn bỏ qua khi đang kéo, không chạy lại sau khi thả); để ngỏ, `low` không chặn
- C2: chưa sửa (bỏ qua theo lời giao việc); chấp nhận, `low` không chặn

**1. Phát hiện mới** (chỉ `low`; số B1 đã dùng làm mã task dependency nên đánh B2)
- B2 [low] [chromeTab.module.css:33](frontend/src/components/tabs/chromeTab.module.css#L33): khi dải tràn và chưa cuộn hết phải, tab khuất một phần bị cắt sát ngay mép trái nút "<" (khe 0px; trước là `--ds-tab-gap` 4/4/5px) vì `margin-right: -tab-gap` nay áp cả cho `[data-overflow]`. Đây là hệ quả của UI-18 (log 110 đã nêu), suy từ tính lề flex, chưa xem hình. → Không sửa bắt buộc; người dùng xem khi kiểm desktop. Cắt sớm lại bằng `--chrome-clip-end` đơn thuần sẽ cắt luôn chân phải tab cuối khi đã cuộn hết, nên nếu muốn có khe lúc đang giữa chừng thì là thay đổi thêm, chỉ làm khi người dùng yêu cầu. Agent: `react-frontend`

**2. Kế hoạch sửa**
Không bắt buộc.
Bỏ qua được (low, không chặn): Q2, Q3, Q4, C2, B2.

## Kết quả

Phạm vi: phần khác nhau giữa `review-6.diff` và `review-7.diff`. `git diff --no-index` thô ra hàng chục nghìn dòng chỉ vì file đã commit đổi thứ tự trong snapshot; so từng file (bỏ `index`, số dòng hunk) thì chỉ 11 file đổi nội dung và 2 mục mới (`TabFrame.endGap.test.tsx`, xoá `frontend/out/probe.png`), khoảng 400 dòng, trong đó 240 là một file test mới, production khoảng 60 dòng CSS/TSX; không đổi chữ ký public, IPC, nhánh lỗi hay đường nóng.

| Mục | Kết quả |
|---|---|
| UI-17 | đạt: bỏ cả hai quy tắc cắt chân phải (tab cuối, `[data-at-end]`), không còn nơi nào đặt hay đọc `data-at-end` trong production; tab đầu và ảnh kéo ở đầu dải vẫn thẳng trái; animation theo `view-timeline` không cắt chân tab cuối khi đã cuộn hết (mép tab nằm trong inset 2px) |
| UI-18 | đạt: tab cuối cách nút "<" / + đúng bằng `--chrome-foot` ở cả hai trạng thái tràn và không tràn; chân (thò `foot - 1`) không đè nút; giới hạn kéo (`frame.right - foot`) và cách tính cuộn của `TabScroller` không đổi. Hệ quả phụ: B2 |
| Nâng dependency (`package.json`) | đạt: bản cài khớp (`@codemirror/view` 6.44.5 chỉ còn một bản nên T1 của log 111 đã hết; 4 gói `@mantine/*` cùng 9.9.2; vite 8.4.6) |
| `rust/Cargo.lock`, `memory/decisions.md` | không review (file lock, memory) |
| Xoá `frontend/out/probe.png` | đúng hướng: ảnh rác đã commit nhầm, giữ trạng thái xoá |
| Giới hạn đơn giản, Thiết kế (log 110) | đạt: chủ yếu xoá bớt, code khớp Thiết kế, không thêm hàm hay prop |
| Test mới/đổi | assert theo yêu cầu UI-17/18 (chân phải, khoảng cách ở 3 cỡ, tràn và không tràn) |

- Không chạy bộ test/lint (`verifier` 112 chạy song song). Chưa xem hình thật ở 3 cỡ và 2 theme: chờ VF-MGD-15/16.
- UI-17, UI-18 chưa có trong plan (log 110 "Báo cho planner"; `plan/history.md` còn ghi "tab cuối thẳng phải"). Quyết định người dùng đã ghi ở `memory/decisions.md` và checkpoint chốt không lập lại plan, nên không tính là mục mở chặn.

**3. Kết thúc**
- **Vấn đề có sẵn:** không có.
- **Cần cập nhật CLAUDE.md:** §3 còn ghi Wails `v3.1.0` trong khi `go.mod` là `v3.2.0` (nâng từ commit trước trên branch, không phải hunk vòng này; cần người dùng đồng ý).
- **Kết luận:** ĐẠT
