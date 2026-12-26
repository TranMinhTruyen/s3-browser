# code-reviewer-recheck — SP-22/mongo_documents — R16 (test chập chờn theo tải) — vòng 5 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: `172-code-reviewer-recheck.md`, `173-react-tester.md`, `174-react-tester.md`
- Tiếp tục từ: không có

## Cần xử lý
Không có mục chặn, không có phát hiện mới. Phạm vi: phần khác nhau `review-13.diff` → `review-14.diff` (+106 dòng, chỉ test): `parsedState.ts` (mới), `editorCompletions.explicit.test.ts`, `editorCompletions.test.ts`, `SqlEditor.test.tsx`. Code app không đổi.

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
| C5 | low | chưa sửa |

Các mã mở đều low, không có hunk mới chạm tới.

### Kế hoạch sửa
```
Không bắt buộc sửa trước khi ship.
Tuỳ chọn còn để lại (như log 172): C4, C5 (react-tester); C2, C3 (rust-native); T1 (rust-tester); B4 (react-tester → react-frontend); Q1 (rust-tester → rust-native)
```

## Kết quả
- Assert không bị nới: không dòng `expect`, kỳ vọng hay tên case nào đổi trong các hunk mới.
- `parsedState` đúng với `@codemirror/language`: dùng `ensureSyntaxTree` thật qua `vi.importActual` (hai file completions mock hàm này), nên các assert `not.toHaveBeenCalled` không bị helper làm sai; `state.update({})` đưa cây đã phân tích vào state mới; không phân tích xong thì ném lỗi, không pass rỗng.
- Case đo 10.000 dòng vẫn chạy trên state chưa phân tích trước, cùng tham số như cũ (`['users']`, `explicit = false`).
- Không chạy test; việc hết chập chờn lấy từ log 173/174 và `verifier`.
- Ghi chú cho orchestrator: `frontend/src/test/_helpers/parsedState.ts` còn untracked, phải commit cùng ba file test. Ghi chú hành vi production (Ctrl+Space khi cây chưa phân tích tới con trỏ) ở log 173 mục 2 nằm ngoài hunk mới, chưa đánh giá ở vòng này.

**Kết luận: ĐẠT**
