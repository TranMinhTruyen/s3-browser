# react-tester — SP-22/mongo_documents — F7 (đỏ, 4 assert) — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/mongo_documents/026-planner.md`
- Tiếp tục từ: `sprints/sprint-22/logs/mongo_documents/025-react-tester.md`

## Cần xử lý
không có

## Kết quả
- Chế độ: Đỏ (F7). Sửa 4 assert theo 026-planner, chỉ thêm prop mới, giữ so khớp nguyên object. Q1 của 025 đã đóng.
- vitest (3 file đã sửa): 8 FAIL / 239 PASS. 8 FAIL gồm 4 assert vừa sửa và 4 case `SP-22 F7` có từ 025; diff của cả 8 chỉ là thiếu `danger: true` hoặc `secondaryColor: 'green'`.
- `biome check --write`: không đổi gì. Không chạy coverage và `s3b-check verify` (chế độ đỏ).

### Test đỏ
| File (dưới `frontend/src/test/`) / test | Mã | Trên code hiện tại |
|---|---|---|
| `pages/s3/navbar/ConnectionProfiles.test.tsx` / deletes a disconnected profile after one confirmation | F7 bước 3 | FAIL mới |
| `pages/sql/navbar/DbProfiles.test.tsx` / confirms once for a disconnected profile, deletes it and clears it from tabs | F7 bước 3 | FAIL mới |
| `pages/sql/stores/sqlTabStore.file.test.ts` / modified: offers Overwrite / Save as and force-writes on primary | F7 bước 5 | FAIL mới |
| `pages/sql/stores/sqlTabStore.file.test.ts` / deleted: offers Save to same path / Save as | F7 bước 5 | FAIL mới |

### File đã sửa
- Ba file trong bảng trên.
