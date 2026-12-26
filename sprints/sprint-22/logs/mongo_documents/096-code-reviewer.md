# code-reviewer — SP-22/mongo_documents — UI-13, UI-14, UI-15, F14, F15, RG-F14-01, RG-F15-01, PERF-F15-01 — vòng 4 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/090-react-frontend.md, sprints/sprint-22/logs/mongo_documents/095-code-reviewer-recheck.md
- Tiếp tục từ: không có

## Cần xử lý

**0. Kết quả lỗi cũ (log 077)**
- Q1: đã sửa đúng
- Q2: đã sửa nội dung, còn thiếu một dấu cách trong comment (xem dưới)
- Q3: chưa sửa (ngoài phạm vi được giao)

**1. Phát hiện** (chỉ `low`, không chặn)
- Q2 [low] `frontend/src/components/tabs/SortableTab.module.css:2`: comment ghi "ERD:tab" thiếu dấu cách → sửa thành "ERD: tab". Agent: `react-frontend`
- Q3 [low] `biome.json:2`: `$schema` 2.6.11, CLI 2.6.12, biome in một mục info → đổi số bản trong URL thành 2.6.12. Cần planner thêm file vào phạm vi, hoặc để branch sau. Agent: `react-frontend`
- Q4 [low] `frontend/src/components/tabs/SortableTabRow.tsx:250-255` (suy từ đọc code, chưa chạy trên trình duyệt): khi dải tràn, kéo một tab chưa chọn đang bị khuất một phần thì tab được chọn lúc đang kéo nên effect cuộn bỏ qua; sau khi thả hoặc Esc, `activeTab` và `tabCount` không đổi nữa nên tab đang chọn có thể vẫn khuất một phần. Plan chỉ yêu cầu không cuộn lúc đang kéo → nếu muốn sửa: khi kết thúc kéo, chỉ trong trường hợp lần kéo đó đã đổi tab đang chọn, gọi `scrollIntoView({ block: 'nearest', inline: 'nearest' })` một lần; giữ "không cuộn khi chỉ sắp xếp lại" của tab đã chọn sẵn. Agent: `react-tester` (test tái hiện) → `react-frontend`

**2. Kế hoạch sửa**
Không bắt buộc. Nếu còn lượt react-frontend: Q2. Q3 để branch sau. Q4 xem khi chạy VF-MGD-16, 17 trên app thật rồi quyết.

## Kết quả

| Mục | Kết quả |
|---|---|
| UI-13 | đạt: chân tab cao `calc(var(--chrome-foot) + 1px)`, có test |
| UI-14, F14 bước 1–5 | đạt: khớp plan; vị trí chặn ở mép và vùng va chạm dùng cùng một toạ độ |
| UI-15, F15 bước 1–3 | đạt: khớp plan; vùng đệm, đo tab và trượt về chỗ đúng hợp đồng |
| RG-F14-01, RG-F15-01 | đạt: hành vi cũ còn trong code, test assert kỳ vọng cũ |
| PERF-F15-01 | đạt: test đếm render, tab khác và ảnh kéo render 0 lần; `onDragMove` không `setState` |
| Checklist: tham chiếu ổn định | đạt: `modifiers`, `measuring`, `dropAnimation`, `collisionDetection` |
| Checklist: file không được đổi | đạt: `SortableTab.tsx`, `TabScroller.tsx`, store không đổi giữa hai snapshot |
| Thiết kế và giới hạn đơn giản | đạt: khớp log 090, component dưới 150 dòng |

- File production ngoài bốn file F14, F15: `design.css`, `SortableTab.module.css` đổi do sửa Q1, Q2; `playwright.config.ts` đổi `reuseExistingServer` theo `E2E_REUSE`, đi cùng thay đổi `s3b-check` của người dùng, không phải lỗi.
- Test cũ bị sửa chỉ ở chỗ hành vi đổi theo plan; không thấy assert nào yếu đi.
- Lệnh đã chạy: `tsc --noEmit` đạt; `oxlint` trên `components/tabs` và test của nó không báo gì; `biome check` trên hai thư mục đó và `design.css` không lỗi (chỉ info Q3); vitest `components/tabs`, `ErdApp.tabDrag`, `S3TabPage`, `SqlTabPage`: 13 file, 284/284 đạt.
- Đối chiếu với source `@dnd-kit/core` là đọc code, không đo trên trình duyệt.
- Chưa kiểm: hình ảnh thật ở 3 cỡ và 2 theme (log 090 cũng ghi chưa xem tay), tỉ lệ màn hình 125–175%, độ mượt và việc sập khi kéo nhiều lần trên WebView2. VF-MGD-16, 17 đã viết, theo log 093 chưa chạy; cần chạy trước khi coi UI-14, UI-15 là xong trên app thật.

**3. Kết thúc**
- **Vấn đề có sẵn:** không có.
- **Cần cập nhật CLAUDE.md:** không có do phần này.
- **Kết luận:** ĐẠT
