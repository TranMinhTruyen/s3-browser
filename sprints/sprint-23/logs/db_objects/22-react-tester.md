# react-tester — SP-23/db_objects — F3 bước 7 (B3) — vòng sửa — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/19-code-reviewer-recheck.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho react-frontend (B3): [ObjectsTable.tsx:137](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L137) `div[role="grid"]` chưa có `onClick`.
  - Kịch bản: click hàng `t2`. Mong đợi: lưới có focus ngay (`scrollRef.current?.focus({ preventScroll: true })`). Thực tế: focus ở hàng.
  - Kịch bản: click hàng `t2`, cuộn bằng con lăn tới khi hàng bị gỡ, bấm Enter hoặc ArrowDown rồi Enter. Mong đợi: lưới còn focus, mở `t2` / `t3`. Thực tế: focus về `body`, phím không tác dụng.
  - Tiêu chí xong: 3 test FAIL dưới đây PASS; test giữ focus ở nút đếm vẫn PASS.
- Ghi chú cho verifier (không chặn): `ObjectRow.test.tsx` > "shows the exact count in place of the estimate, marked by a tooltip" chập chờn: FAIL 3 lần (`Unable to find role="tooltip"`; một lần chạy cả thư mục, hai lần chạy riêng file), sau đó PASS 3 lần liên tiếp cả file, không đổi code hay test. Chưa rõ nguyên nhân; chưa sửa (ngoài phạm vi B3).

## Kết quả
- Chế độ: vòng sửa, viết trước (test tái hiện B3). Q1, Q3, F2 bước 4: không thêm test (đúng yêu cầu).

### Test viết trước
File: `frontend/src/test/pages/sql/components/objects/ObjectsTable.virtual.test.tsx` (virtualizer thật, chỉ thêm case).

| Tên test | Mã | Trên code hiện tại |
|---|---|---|
| gives the grid the keyboard as soon as a row is clicked, without scrolling | F3 b7 / B3 | FAIL mới |
| still answers {Enter} after the wheel has scrolled the clicked row away | F3 b7 / B3 | FAIL mới |
| still answers {ArrowDown}{Enter} after the wheel has scrolled the clicked row away | F3 b7 / B3 | FAIL mới |
| leaves the focus on the count button when its icon is clicked | F3 b7 (nhánh target trong `button`) | PASS (giữ hành vi, chặn sửa sai) |

- Chạy `vitest run .../objects/ObjectsTable`: 3 failed, 18 passed. Không có warning/`stderr` trong output lọc.
- `tsc --noEmit`: sạch. `biome check --write` trên file test: không phải sửa (chỉ có thông báo lệch phiên bản schema `biome.json` 2.6.11 so với CLI 2.6.12, có sẵn).
- Không chạy coverage và `s3b-check verify` (pha viết trước).
