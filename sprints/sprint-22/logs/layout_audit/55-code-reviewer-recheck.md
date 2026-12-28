# code-reviewer-recheck — SP-22/layout_audit — B1, ND7, ND8 — vòng 3 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/49-code-reviewer-recheck.md, 51-react-frontend.md, 53-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

### Kết quả review lại
```
B1: đã sửa đúng
Q2: chưa sửa (chấp nhận lý do: low, không chặn)
C2: chưa sửa (chấp nhận lý do: low, không chặn)
```

### B2 [medium] Cuối dải tràn, mũi tên ">" khoá trong lúc còn tab khuất: tab cuối chạy xuống dưới nút "<"
- Vị trí: [TabScroller.tsx:357](frontend/src/components/tabs/TabScroller.tsx#L357), [chromeTab.module.css:65](frontend/src/components/tabs/chromeTab.module.css#L65)
- Vấn đề: lỗi mới do sửa ND7. `data-more` lấy từ `!state.atEnd`, mà `atEnd` là "mũi tên phải khoá" (`pos >= keepFoot(el, max) - EPS`, dòng 194), không phải "hết nội dung khuất". Trước ND7 khung cuộn kết thúc ngay mép trái nút "<" (`margin-right: -gap`) nên thiếu `data-more` thì tab chỉ bị cắt sát nút. Nay khung lấn xuống dưới nút `foot - gap` (11/12/13px) và chỉ `--chrome-clip-gap` của `data-more` cắt phần đó.
- Kịch bản: dải tràn, tab đang chọn nằm cách mép trái vùng nhìn 0..2 x foot khi cuộn hết (đúng ca Q1=A trong checkpoint). Bấm ">" hoặc lăn tới cuối: `settle` đưa về đích của `keepFoot`, ">" khoá, `data-more` tắt, còn khuất `d = 1..2 x foot + 1` px. Mép phải tab cuối ở `mép trái nút "<" - gap + d`, nên khi `d > gap` (4/4/5px) tab cuối cùng nút đóng của nó chui dưới "<" tới 11..13px: mất khe của ND3/ND7, bấm vào phần đó của tab trúng "<". Xác minh bằng đọc code và tính từ CSS, chưa đo trong trình duyệt.
- Log 53 ghi ca này chỉ xảy ra khi "vùng nhìn hẹp". Không đúng: điều kiện của `keepFoot` chỉ phụ thuộc vị trí tab đang chọn so với `scrollWidth - clientWidth`, cửa sổ rộng bình thường vẫn gặp.
- Phương án sửa:
  1. `frontend/src/components/tabs/TabScroller.tsx`: tách "còn nội dung khuất bên phải" khỏi "mũi tên khoá".
  ```tsx
  // trước
  type ScrollState = { overflow: boolean; atStart: boolean; atEnd: boolean };
  data-more={!state.atEnd || undefined}
  // sau
  type ScrollState = { overflow: boolean; atStart: boolean; atEnd: boolean; more: boolean };
  data-more={state.more || undefined}
  ```
  Trong `measure`: thêm `more: pos < max - EPS` vào `next`, thêm `prev.more === next.more` vào phép so sánh. State khởi tạo thêm `more: false`. `atEnd` (khoá mũi tên) giữ nguyên, nên quyết định Q1=A và `keepFoot` không đổi. Không đổi CSS.
- Phương án khác: trả lại `margin-right: -gap` khi thiếu `data-more`; không chọn vì ở cuối dải thật sẽ quay lại khe rộng mà ND7 yêu cầu bỏ.
- Test cần thêm: `frontend/src/test/components/tabs/TabScroller.test.tsx`, cạnh `marks hidden tabs on the right at scroll position` (dòng 591): dựng ca `keepFoot` khoá ">" khi `scrollLeft < scrollWidth - clientWidth`, assert nút ">" disabled **và** vùng nhìn còn `data-more`.
- Tiêu chí xong: test trên PASS; các ca `data-more`, `TabFrame.endGap` cũ PASS mà không sửa; `verifier` đo trong trình duyệt thật ca này: tab cuối cách "<" ít nhất một khe.
- Agent sửa: `react-tester` → `react-frontend`

### Low
- T1 [low] [TabFrame.dragCorner.test.tsx:117](frontend/src/test/components/tabs/TabFrame.dragCorner.test.tsx#L117): chỉ assert `border-start-start-radius`; ở trình duyệt thật animation `chrome-corner` thắng khai báo thường, nên bỏ dòng `animation: none` thì dải tràn lỗi lại mà test vẫn PASS → thêm assert `animation` là `none` khi đang giữ tab ở đầu. Agent: `react-tester`.

### Kế hoạch sửa
```
1. react-tester: tái hiện B2 → react-frontend: B2
Bỏ qua được (low, không chặn): T1, Q2, C2
```

## Kết quả
### Phạm vi
- Diff-của-diff thô rất lớn vì `review-3.diff` xếp file khác thứ tự. So từng file, bỏ các file ngoài branch: 476 dòng đổi, trong đó khoảng 360 là test, khoảng 60 là code sản phẩm. Hơi quá ngưỡng ~400 nhưng nhỏ hơn diff vòng trước, nên vẫn review hẹp.

### Đã kiểm
- B1: `<Text span inherit fw={500}>`, test assert `data-inherit` và `fontWeight`. Đúng phương án.
- INFO-1 (của verifier): `pointerEvents: 'none'` trên khung ảnh kéo; lớp chắn riêng vẫn nhận chuột khi đang kéo. Không thấy vấn đề.
- ND7: ở cuối dải thật khe bằng `--ds-tab-gap`; khi còn `data-more` điểm cắt giữ nguyên so với nút "<" (cách một khe); nút "<" (`position: relative`, đứng sau trong DOM) nằm trên khung cuộn. Ngoại lệ là B2.
- ND8: thuộc tính đặt trên con trực tiếp của `.strip`; độ ưu tiên luật mới thắng `.panel.panel > *`; React không xoá thuộc tính khi render lại; bật/tắt chỉ bằng DOM, không thêm render trên đường kéo. Thả và huỷ đều tắt.
- Đơn giản: không thấy vượt ngưỡng `review.md` §Giới hạn đơn giản.
- Không chạy test, tsc, lint (việc của `verifier`). Chưa xem trong trình duyệt thật.

### Cần cập nhật CLAUDE.md
- Không.

**Kết luận**: CHƯA ĐẠT, chặn bởi B2.
