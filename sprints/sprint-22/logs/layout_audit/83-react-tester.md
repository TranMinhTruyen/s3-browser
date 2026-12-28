# react-tester — SP-22/layout_audit — V5/B3 (test tái hiện khung trắng khi đổi cỡ chữ) — vòng sửa — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/81-verifier.md, 82-code-reviewer-recheck.md
- Tiếp tục từ: không có

## Cần xử lý
- **B3 / lỗi 81 (react-frontend)** — [keepTopLine.ts:52](../../../../frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts#L52): editor đang hiện, đổi cỡ chữ (hoặc cỡ giao diện khi cỡ chữ để mặc định) làm bước nhảy > 1000px.
  - Mong đợi: ngay khung vẽ đầu, dòng đang giữ đã nằm ở mép trên.
  - Thực tế: khung đầu không có dòng nào (`AssertionError: frame 0: expected [] to include 194`), do cuộn trong `queueMicrotask` sau vòng đo, DOM chỉ dựng lại khi có sự kiện `scroll` ở khung sau.
  - Tiêu chí xong: 5 test mới PASS; 2 test "without restarting the measure loop" và 141 test còn lại của `sqlEditor/` vẫn PASS, không cảnh báo console.
  - Đã thử trên bản sao tạm của file test (giả lập bằng stub `queueMicrotask`, đã xoá, không sửa code production):
    - Phát `scroll` trên `scrollDOM` ngay sau khi đặt `scrollTop` trong microtask: 39/39 PASS.
    - Cuộn đồng bộ vô điều kiện: 5 test mới PASS nhưng 2 test measure loop FAIL ("Measure loop restarted more than 5 times"). Nếu cuộn đồng bộ thì chỉ khi editor đang hiện.
  - Sau khi sửa: verifier đo lại trên app thật (khung trắng và Measure loop).

## Kết quả
- Chế độ: viết trước (vòng sửa). vitest `sqlEditor/`: FAIL 5 (đúng 5 test mới), PASS 141; không có cảnh báo console. `biome check` file test và `tsc --noEmit`: sạch. Không chạy verify/coverage (viết trước).

### Test viết trước
File: `frontend/src/test/pages/sql/components/sqlEditor/SqlEditor.fontSizeScroll.test.tsx`, nhóm "no blank or wrong frame on a jump of more than 1000px, editor visible".

| Tên test | Mã | Trên code hiện tại |
|---|---|---|
| editor font size smaller 32 to 14, old position beyond the new end | B3 | FAIL mới |
| editor font size smaller 32 to 14, no clamp involved | B3 | FAIL mới |
| editor font size smaller 32 to 8 | B3 | FAIL mới |
| editor font size bigger 14 to 32 | B3 | FAIL mới |
| interface size large to small with the default editor font size | B3 | FAIL mới |

Cách kiểm: sau thay đổi, tiến từng animation frame (`vi.advanceTimersToNextFrame`, 10 khung), chụp dòng ở mép trên sau callback và microtask của khung; sự kiện `scroll` kiểu trình duyệt chỉ chạy ở khung sau. Không spy vào cách cài đặt.

Test cũ: giữ nguyên, không sửa assert.
