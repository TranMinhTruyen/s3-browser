# code-reviewer-recheck — SP-22/mongo_documents — R16 (test chập chờn) — vòng 3 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: `165-code-reviewer.md`, `166-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
Không có mục chặn. Phạm vi: phần khác nhau `review-11.diff` → `review-12.diff`, một hunk test (`DbProfileModal.test.tsx`, +4 dòng); phần còn lại là `memory/**` (không review). Code production không đổi.

### 0. Mã cũ
| Mã | Mức | Kết quả |
|---|---|---|
| B1 | high | đã sửa đúng (đóng từ vòng 2) |
| B2 | medium | đã sửa đúng (đóng từ vòng 2) |
| B3 | medium | đã sửa đúng (đóng từ vòng 2) |
| C1 | low | đã sửa đúng (đóng từ vòng 2) |
| B4 | low | chưa sửa |
| Q1 | low | chưa sửa |
| C2 | low | chưa sửa |
| C3 | low | chưa sửa |
| T1 | low | chưa sửa |

B4, Q1, C2, C3, T1: lý do "low không lặp vòng, vào báo cáo" được chấp nhận; chi tiết ở log `157-code-reviewer.md` (B4, Q1) và `165-code-reviewer.md` (C2, C3, T1).

### Phát hiện mới
- C4 [low] [DbProfileModal.test.tsx:112](frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx#L112): comment trong `fillPostgres` ghi dán "để test không vượt timeout 5 giây", không còn đúng vì dòng 40 đã đặt `testTimeout: 30_000` cho cả file → đổi thành "để test không chậm thêm khi chạy có coverage". Tiêu chí xong: file không còn nhắc hạn 5 giây như hạn đang áp dụng cho test. Agent: `react-tester`.

### Kế hoạch sửa
```
Không bắt buộc sửa trước khi ship.
Tuỳ chọn, làm khi có lần sửa kế ở các file này:
1. react-tester: C4 (chỉ comment)
Còn để lại: C2, C3 (rust-native), T1 (rust-tester), B4 (react-tester → react-frontend), Q1 (rust-tester → rust-native)
```

## Kết quả
- Hunk mới: `vi.setConfig({ testTimeout: 30_000 })` ở cấp module, trước `describe`, cùng cách với `src/test/main.test.tsx:69`; không đổi test hay assert nào. Đúng với log `166-react-tester.md`.
- Xác minh bằng đọc diff và đọc file; không chạy test. Kết quả vitest lấy từ `verifier`.

**Kết luận: ĐẠT**
