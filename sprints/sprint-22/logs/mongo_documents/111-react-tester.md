# react-tester — SP-22/mongo_documents — F14, F15 (UI-17) — bổ sung — 2026-12-24

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/110-react-frontend.md
- Tiếp tục từ: không có (lượt 111 bị dừng trước đó chưa ghi log)

## Cần xử lý

- T1 (high, người dùng qua `orchestrator`; không phải lỗi code của F14/F15): `frontend/node_modules` có hai bản `@codemirror/view`. Gốc là 6.44.5 (khớp `package.json` đang sửa), còn `autocomplete`, `commands`, `lang-javascript`, `language`, `lint`, `search` giữ bản lồng 6.44.4 (`frontend/bun.lock` dòng 942-952; file này bị git ignore). Hậu quả trong `s3b-check verify`:
  - tsc FAIL: `TS2322` tại `src/pages/sql/components/sqlEditor/SqlEditor.tsx(145,79)`, `(145,97)`, `(151,46)` và `TS2345` tại `src/test/pages/sql/components/sqlEditor/SqlEditor.keys.test.tsx(42,23)`.
  - vitest FAIL 1 test: `SqlEditor.keys.test.tsx` "SqlEditor: Tab and Enter (RG-F3-01) > Tab accepts the highlighted suggestion", `expected 'pending' to be 'active'`.
  - Log 110 ghi tsc PASS và chỉ 5 test F14 fail, nên lỗi này xuất hiện sau đó. Nguyên nhân hai bản là suy luận từ thông báo tsc; chưa cài lại để xác nhận test đó pass.
  - Bản desktop build từ `node_modules` này có thể hỏng gợi ý trong SQL editor: nên xử lý trước khi người dùng kiểm desktop.
- Cần hỏi người dùng: xử lý hai bản `@codemirror/view` thế nào?
  1. (Recommended) Cài lại sạch trong `frontend/` (xoá `node_modules` và `bun.lock`, chạy `bun install`): còn một bản; các gói khác có thể lên bản mới trong dải `^`.
  2. Thêm `overrides` cho `@codemirror/view` trong `package.json`: ép một bản; thêm cấu hình phải bảo trì.

## Kết quả

- 5 test F14 đã được cập nhật sẵn trong HEAD `50d9c206` (không còn mong `data-at-end`); lượt này không sửa file test nào.
  - `frontend/src/test/components/tabs/SortableTabRow.test.tsx`: "when the drag of tab c starts", "when the picture is at left 485 while dragging", "marks the end the tab is dropped on", "marks the place of the tab itself when it is dropped outside".
  - `frontend/src/test/components/tabs/TabDragPreview.test.tsx`: dòng `data-at-end` của "only the left foot can be cut off" không cắt chân nào.
  - Đúng Q45: "UI-17: the picture of ... cuts the feet" (tab kéo tới cuối đủ hai chân).
- Chạy 2 file test: 64/64 PASS. biome trên 2 file: exit 0, không sửa gì (chỉ có thông báo `biome.json` schema 2.6.11 so với CLI 2.6.12).
- "Lỗi cho react-frontend": không có.

| File | Branches (C1) | Lines | Ghi chú |
|---|---|---|---|
| `frontend/src/components/tabs/SortableTabRow.tsx` | 98.03% | 100% | cả file, chỉ 2 file test trên; còn dòng 188 |

- "Dòng chưa có test" của log 110 (nhánh `?? ''` ở `SortableTabRow.tsx:205`): đã phủ.
- `s3b-check verify --only fe --base origin/SP-22/release --include frontend/src/components/tabs/SortableTabRow.tsx`: CÓ FAIL (T1). vitest 6322/6323 PASS, tsc FAIL. Không thấy `Warning:`/stderr trong `vitest.txt`; mục "console sạch" chỉ trích mã của test fail. `oxlint.txt`, `knip.txt` rỗng. Phần đầu bảng tổng (các dòng PASS/FAIL, coverage dòng đổi toàn branch) bị cắt khi lấy output nên không ghi ở đây.
- Cảnh báo "Test cũ không bị sửa" liệt kê file từ các task trước của branch; lượt này không đụng.
- `frontend/package.json`, `rust/Cargo.lock`: không đụng.
