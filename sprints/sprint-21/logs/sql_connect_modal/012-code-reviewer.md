# code-reviewer — SP-21/sql_connect_modal — vòng sửa UI: Modal.Body cuộn (DbProfileModal) + test "body scroll layout" — vòng 2 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/011-verifier.md
## Cần xử lý

### 0. Kết quả review lại
Q1: chưa sửa (low, không giao; thay đổi viewport của người dùng, nằm ngoài branch theo bên gọi)
C1: không cần sửa (đã bù bằng VF-SCM-07)
Q2: chưa sửa (low, doc comment DbProfileModal.tsx:53-55 vẫn dài; vòng này có sửa file nên có thể gộp, không chặn)
B1: ghi nhận, không sửa (đúng plan F16)

### 1. Danh sách phát hiện

Không có phát hiện từ `medium` trở lên.

- Q3 [low] [DbProfileModal.tsx:188-194](../../../../frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx#L188): chuỗi `calc(100dvh - 2 * var(--modal-y-offset) - ${MODAL_CHROME_HEIGHT})` và object `style` dựng inline mỗi render, trùng nguyên văn với `BODY_MAX_HEIGHT` của `MfaCodeModal.tsx:30` → khai báo hằng cấp module `const BODY_MAX_HEIGHT = ...` (hoặc cả `BODY_STYLE`) như `MfaCodeModal`, viết `style={{ overflow: 'auto', maxHeight: BODY_MAX_HEIGHT }}`. Không đổi hành vi, test hiện tại vẫn qua. Agent: `react-frontend` (chỉ khi có vòng sửa khác).

Đã đối chiếu, không có phát hiện:
- Cấu trúc khớp pattern `MfaCodeModal`/`ConnectModal`/`HistoryModal`: Header (p 0.5rem, CloseButton) → Divider → Modal.Body (overflow auto, trần theo viewport trừ `MODAL_CHROME_HEIGHT`) → Divider → footer `Group p="0.5rem" wrap="nowrap"` ngoài body. Phần chrome của DbProfileModal đúng các thành phần mà `modalLayout.ts` cộng (header 0.5rem*2 + nút đóng, 2 divider, footer 0.5rem*2 + nút), footer `nowrap` nên không cao thêm khi hẹp; `MODAL_CHROME_HEIGHT` tính bằng rem nên co giãn theo 3 cỡ.
- Không đặt `height`/`min()` cố định là đúng (khác `HistoryModal`/`ConnectModal` cần thân cao cố định): chiều cao form đổi theo provider/mode, chỉ cần trần.
- Create/edit/connect: style áp chung, không đụng logic submit, `form.onSubmit`, nút submit vẫn nằm trong `<form>` (form bọc cả `Modal.Content`), `locked`/`configLocked` không đổi.
- Test "body scroll layout": `it.each` 3 mode, assert `overflow`, `maxHeight` đúng chuỗi, nút hành động ngoài body nhưng trong `Modal.Content` (đúng yêu cầu header/footer cố định); không dùng sleep, không che console. Verifier 011: vitest 4695 PASS, coverage DbProfileModal 100% nhánh, Playwright VF-SCM-08 (khung 1280x500) ĐẠT, header đứng yên, footer trong khung.

### 2. Kế hoạch sửa
Không có mục chặn.
Bỏ qua được (low, không chặn): Q1, Q2, Q3, B1, C1.

## Kết quả
- Phạm vi: `git diff --no-index review-1.diff review-2.diff`, chỉ hunk `DbProfileModal.tsx` (import `MODAL_CHROME_HEIGHT`, style Modal.Body) và `DbProfileModal.test.tsx` (describe "body scroll layout"); bỏ qua `.claude/agents/qa-tester.md`, `docs/conventions/testing.md`, `frontend/playwright.config.ts` theo yêu cầu bên gọi.
- Bảng verifier 011: mọi mục PASS.
- Vấn đề có sẵn: không.
- Cần cập nhật CLAUDE.md: không.
- Kết luận: ĐẠT
<!-- end -->
