# react-tester — SP-22/mongo_documents — F17 b12, b13, F18 b4 (R16) — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/150-planner.md
- Tiếp tục từ: không có

## Cần xử lý
- C1 (react-frontend) Làm F17 b12, b13 và F18 b4 cho 14 test đỏ pass (bảng dưới). Đây là red của TDD, không phải lỗi mới.
- C2 (react-frontend) `tsc --noEmit` hiện chỉ có 5 lỗi, đều do test dùng `ignoreError` chưa có trong `Optionals` (`ipcUtils.test.ts`: TS2353 x3, `tableCommit.test.ts`: TS2339 x2). Hết khi làm F17 b13.
- T1 (thấp, orchestrator) 7 test timeout khi chạy full kèm coverage (log 149), ngoài vùng sửa: chỉ ghi nhận, lần này không chạy full nên không kiểm lại.

## Kết quả
- Chế độ: Sprint viết trước (F17 b12, b13, F18 b4) + bổ sung (`useSqlRunner.ts` 216, 241).
- vitest hẹp (5 file test đã sửa + `useTableRows.test.tsx`): 193 PASS, 14 FAIL (đều là test mới hoặc test đổi theo plan, fail đúng lý do).
- Console: SẠCH (không thấy stderr/`act`).

### Test viết trước
| File / tên test | Mã task | Trên code hiện tại |
|---|---|---|
| `ipcUtils.test.ts` / stays silent when the call throws and nobody waits | F17 b13 | FAIL mới |
| `ipcUtils.test.ts` / toasts the error while somebody still waits | F17 b13 | PASS cũ |
| `ipcUtils.test.ts` / ignoreError does not change an answered call (2 case) | F17 b13 | PASS cũ |
| `useSqlRunner.test.tsx` / the run ignores a thrown error only once nobody waits (detach, unmount) | F17 b13 | FAIL mới (2) |
| `useSqlRunner.test.tsx` / a backend call that throws, dùng `callIPC` thật: run và page load, rời tab/unmount không toast | F17 b13 | FAIL mới (4) |
| `useSqlRunner.test.tsx` / như trên, chỉ bấm Cancel còn ở tab thì toast 1 lần | F17 b13 | PASS cũ (2) |
| `useSqlRunner.test.tsx` / the page load ignores a thrown error (detach, unmount, run mới) | F17 b13 | FAIL mới (3) |
| `tableCommit.test.ts` / ignores a thrown error only after the request was canceled | F18 b4 | FAIL mới |
| `tableCommit.test.ts` / còn mở tab thì 1 toast | F18 b4 | PASS cũ |
| `tableCommit.test.ts` / đã đóng tab thì 0 toast | F18 b4 | FAIL mới |
| `CreateForeignKeyModal.test.tsx` / stays silent when the call itself throws after the dialog closed | F18 b4 | FAIL mới |
| `SqlMessageList.test.tsx` / shows only the time when no rowsAffected (`null`) | F17 b12 | FAIL mới |
| `SqlMessageList.test.tsx` / still shows 0 rows affected | F17 b12 | PASS cũ |

Test cũ đã đổi theo case b12 của plan: hai test "F17 step 11" trong `SqlMessageList.test.tsx` đổi fixture `rowsAffected: undefined` thành `null`.

### Bổ sung (hành vi đã đúng nên pass ngay)
- `useSqlRunner.test.tsx` / "F17 step 9: drops a page and a stream error that arrive after detach|unmount, without toast" (216, 240).
- `useSqlRunner.test.tsx` / "F17 step 8: stays silent and marks the result truncated when the stream rejects after the switch is turned off" (241).

### Kịch bản hồi quy của plan
| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F17-01 | `useTableRows.test.tsx` / unticking while it runs aborts it, keeps loaded rows and ends the cursor (file không sửa) | PASS |
| RG-F17-02 | `useSqlRunner.test.tsx` / loads one page, then fetches all the rest until done | PASS |
| RG-F18-01 | `CreateForeignKeyModal.test.tsx` / a failure while the dialog is open is shown in it and cancels nothing | PASS |

### Coverage
Chạy hẹp `useSqlRunner.test.tsx` với `--coverage.reportOnFailure` (9 test đỏ của file này vẫn đang fail).

| File | Branches | Lines | Đạt |
|---|---|---|---|
| `pages/sql/hooks/useSqlRunner.ts` | 98.97% | 100% | Đạt; nhánh còn thiếu ở dòng 54 (`if (!last) return prev;`, không thuộc hai dòng được giao) |

Coverage cho F17 b12, b13, F18 b4: đo sau khi có code.

### File test sửa (trong `frontend/src/test/`)
- `common/utils/ipcUtils.test.ts`
- `pages/sql/hooks/useSqlRunner.test.tsx`
- `pages/sql/utils/tableCommit.test.ts`
- `pages/sql/components/sqlResult/SqlMessageList.test.tsx`
- `pages/erd/modals/CreateForeignKeyModal.test.tsx`

Đã `biome check --write` các file trên. Không sửa code production. Chưa chạy `s3b-check verify` (chế độ viết trước, còn test đỏ).
