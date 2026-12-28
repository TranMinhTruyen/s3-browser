# code-reviewer-recheck — SP-22/mongo_documents — R16 (hạn chung cho test frontend) — vòng 4 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: `168-code-reviewer-recheck.md`, `169-react-frontend.md`, `170-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
Không có mục chặn. Phạm vi: phần khác nhau `review-12.diff` → `review-13.diff`, hai hunk: `frontend/vite.config.ts` (+2 dòng), `DbProfileModal.test.tsx` (gỡ hạn riêng, file về trùng HEAD). Code app không đổi.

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
| C4 | low | chưa sửa |

- C4: lý do giữ nguyên (comment có trong HEAD từ `512519ab`, sprint-20; file về trùng HEAD) chấp nhận được, low không chặn. Mã vẫn mở vì [DbProfileModal.test.tsx:108](frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx#L108) còn nhắc "timeout 5 giây" trong khi hạn chung là 30 giây.
- B4, Q1, C2, C3, T1: không có hunk mới, vẫn theo lý do "low không lặp vòng" đã chấp nhận ở vòng 3.

### Phát hiện mới
- C5 [low] [main.test.tsx:69](frontend/src/test/main.test.tsx#L69): `vi.setConfig({ testTimeout: 30_000 })` và comment dòng 68 (có từ trước) nay trùng hạn chung ở `vite.config.ts:27` → gỡ hai dòng. Tiêu chí xong: không file test nào đặt lại đúng hạn chung. Agent: `react-tester`.

### Kế hoạch sửa
```
Không bắt buộc sửa trước khi ship.
Tuỳ chọn, làm khi có lần sửa kế ở các file này:
1. react-tester: C4 (chỉ comment), C5
Còn để lại: C2, C3 (rust-native), T1 (rust-tester), B4 (react-tester → react-frontend), Q1 (rust-tester → rust-native)
```

## Kết quả
- `testTimeout: 30_000` đặt đúng trong `test` của `frontend/vite.config.ts` (file cấu hình vitest duy nhất của frontend). Grep `src/test` không thấy test nào tự đặt hạn thấp hơn đè lên hạn chung.
- Hạn chung không đổi `asyncUtilTimeout` (2000 ms, `src/test/setup.ts:66`) của `findBy`/`waitFor` và `hookTimeout`: lỗi chập chờn loại đó, nếu có, không được hunk này xử lý.
- Không chạy test; việc cả bộ hết chập chờn lấy từ `verifier`.
- Ghi chú cho orchestrator (ngoài hunk mới, theo log 169, chưa chạy lại): `biome` FAIL ở `frontend/tsconfig.json`, thay đổi của người dùng.

**Kết luận: ĐẠT**
