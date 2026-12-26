# react-frontend — SP-22/mongo_documents — R16/F17 b12, b13, F18 b4 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/154-react-tester.md (C1, C2), 153-go-backend.md (mục 1)
- Tiếp tục từ: không có

## Cần xử lý
1. V1 (orchestrator, người dùng quyết): `s3b-check verify` dòng biome FAIL, 1 lỗi duy nhất là format của `frontend/tsconfig.json` (thay đổi của người dùng, không đụng theo yêu cầu). biome trên 5 file tôi sửa: không lỗi. Kèm info (không phải lỗi): `biome.json` ghi schema 2.6.11, CLI là 2.6.12.
2. T1 (thấp, orchestrator): chạy `vitest related` kèm coverage với timeout mặc định có 5 test `TestTimeoutError` 5000ms (`CreateForeignKeyModal.test.tsx` 3, `SqlTabDetail.file.test.tsx` 1, `MainLayoutRetry.test.tsx` 1). Cùng phạm vi chạy `--testTimeout=30000`: 2306/2306 pass. Cùng loại với T1 của log 154.

## Thiết kế
- F17 b12: `SqlMessageList` (sửa) điều kiện `rowsAffected !== undefined` thành `!== null` — vào: `number | null`; ra: `null` thì chỉ hiện thời gian, `0` vẫn hiện; lỗi: không có (theo plan)
  Vì sao: binding điền `null` khi Rust không gửi field. Ước lượng: 1 dòng, 0 hàm mới
- F17 b13: `Optionals.ignoreError` (thêm), `callIPC` catch (sửa), `messagesWhileWaiting` (sửa) — vào: `() => boolean`; ra: `true` lúc lỗi ném ra thì `null`, không toast, không `rejectAction`; vắng hoặc `false` thì như cũ (theo plan)
  Vì sao: đặt ở `messagesWhileWaiting` nên `run`, `loadMore` dùng chung. Ước lượng: +4 dòng, 0 hàm có tên mới
- F18 b4: `commitTableChanges`, `CreateForeignKeyModal.onClickCreate` (sửa) truyền `ignoreError: () => request.cancelled` (theo plan)
  Vì sao: dùng lại cờ `cancelled` của `DbRequest`. Ước lượng: +3 dòng, 0 hàm mới

## Kết quả
- Task đã làm: F17 b12, b13, F18 b4. Không làm được: không có. Không có "Báo cho planner".
- File sửa (`frontend/src/`): `common/utils/ipcUtils.ts`, `pages/sql/hooks/useSqlRunner.ts`, `pages/sql/utils/tableCommit.ts`, `pages/erd/modals/CreateForeignKeyModal.tsx`, `pages/sql/components/sqlResult/SqlMessageList.tsx`. Không thêm file, không đổi locale, không sửa file test, không đụng `tsconfig.json`.
- Theo mã của log 154: C1 đã làm; C2 đã hết (`tsc --noEmit` exit 0).

### Test viết trước → pass
| Phạm vi | Kết quả |
|---|---|
| 5 file test của log 154 + `useTableRows.test.tsx` | 207/207 PASS (14 test đỏ nay pass), exit 0 |
| `vitest related` 5 file đã sửa | 77 file, 1966/1966 PASS |
| `vitest related` 10 file FE của F17, F18, có coverage, `--testTimeout=30000` | 87 file, 2306/2306 PASS |

Console: không thấy stderr, `Warning:`, `act(`.

### Coverage (cả file, 10 file production của F17, F18)
Tổng: Lines 100% (575/575), Branches 98.9% (544/550), Functions 100%.

| File có nhánh chưa phủ | Branches | Lines |
|---|---|---|
| `SqlTabActionBar.tsx` | 96.66% | 100% |
| `SqlTabDetail.tsx` | 98.11% | 100% |
| `useSqlRunner.ts` | 98.97% | 100% |
| `dbObjectSource.ts` | 98.93% | 100% |

Các file còn lại 100%. Đạt ngưỡng 95%. Dòng chưa có test: không có.

### Đã rà lại
`git diff` của 5/5 file đã sửa, đọc thêm file mới của F17 `common/utils/dbRequest.ts`. Lỗi tự tìm thấy: không có. `useTableRows.ts`, `sqlTabStore.ts` không đổi (checklist review của plan).

### Function đã sửa (cho react-tester)
`callIPC` (`Optionals.ignoreError`), `messagesWhileWaiting` (dùng bởi `run`, `loadMore` của `useSqlRunner`), `commitTableChanges`, `CreateForeignKeyModal.onClickCreate`, `SqlMessageList`.

Test cũ cần cập nhật theo plan: không có.

### s3b-check verify (`--only fe --skip-tests --base origin/SP-22/release`)
| Kiểm tra | Kết quả |
|---|---|
| tsc | PASS |
| oxlint | PASS |
| biome | FAIL (V1, chỉ `tsconfig.json`) |
| knip | PASS |
| i18n đủ 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không console.* trong production | PASS |
| Test cũ không bị sửa | CẢNH BÁO (so với branch release, gồm việc các vòng trước của branch; vòng này không sửa test) |

Kết luận tool: CÓ FAIL (chỉ do V1).

### Cỡ giao diện
Chưa xem tay. Vòng này chỉ đổi điều kiện hiện chữ và cách xử lý lỗi, không đổi bố cục hay kích thước; VF-MGD-19 tới 23 chưa chạy ở bước này.
