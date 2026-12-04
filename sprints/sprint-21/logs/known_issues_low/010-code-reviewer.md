# code-reviewer — SP-21/known_issues_low — N1, B1, F1, F2 — vòng 1 — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/known_issues_low/009-verifier.md

## Cần xử lý

### B1 [medium] `PagedTable::next_page` trả `sqlError` thay vì `cancelled` khi huỷ rơi đúng lúc prepare
- Vị trí: [actor.rs:72-80](rust/src/drivers/sqlite/actor.rs#L72) (`open_cursor(...)?` trong `next_page`), [actor.rs:396-413](rust/src/drivers/sqlite/actor.rs#L396).
- Vấn đề: đường mới của N1 prepare lại câu ở mỗi `fetch`. `hold` (`common.rs:337-338`) đặt `set_running(conn_id, job.id)` rồi gọi `next_page`; `s3b_cancel` tới trong khoảng này gọi `sqlite3_interrupt`, cờ interrupt làm `sqlite3_prepare` (parser kiểm `isInterrupted`) trả `interrupted`. `open_cursor` map mọi lỗi prepare thành `SQL_ERROR`, nên `fetch` bị huỷ trả `sqlError "interrupted"` thay cho `cancelled` (lệch RG-N1-03). Chính `execute` đã biết race này và xử lý ở [actor.rs:311-316](rust/src/drivers/sqlite/actor.rs#L311) ("`s3b_cancel` có thể bật cờ ngay sau kiểm tra đầu vòng lặp rồi interrupt làm prepare lỗi `interrupted`: đó là huỷ"); cursor `Held` cũ không prepare trong `next_page` nên trước đây không có race này.
- Kịch bản: tab Data SQLite, `fetch` trang 2; người dùng bấm huỷ đúng lúc actor vừa nhận `fetch` → Go nhận `sqlError` → FE hiện toast lỗi SQL "interrupted" thay vì im lặng huỷ. Hiếm (cửa sổ vài µs) nhưng cũng làm test huỷ của tab Data có thể flaky khi sửa T1.
- Phương án sửa (`rust-native`, chỉ `actor.rs`):
  ```rust
  // trước
  let mut held = open_cursor(self.conn, &sql, self.cursor_id).await?;
  // sau
  let mut held = open_cursor(self.conn, &sql, self.cursor_id)
      .await
      // Huỷ rơi đúng lúc prepare làm SQLite trả `interrupted`: đó là huỷ, không phải lỗi SQL (như `execute`).
      .map_err(|e| if cancel.is_cancelled() { cancelled() } else { e })?;
  ```
  Không đổi `common.rs`, `open_cursor` (nhánh `execute`/`Held` giữ nguyên).
- Test cần thêm/sửa: gộp vào T1 (test huỷ tất định phải luôn ra `cancelled`).
- Tiêu chí xong: mọi lỗi từ `open_cursor` trong `next_page` khi `cancel.is_cancelled()` đều thành `CANCELLED`; `cargo test --test sqlite_table_rows` chạy lặp 20 lần không lần nào ra `sqlError`.
- Agent sửa: `rust-native` (+ `rust-tester`)

### B2 [medium] Danh sách co theo nội dung của `UploadLimitModal` thấp hơn tổng chiều cao hàng ở small/large sau F2 → hiện thanh cuộn, hàng cuối bị cắt
- Vị trí: [UploadFileList.tsx:178](frontend/src/pages/s3/modals/upload/UploadFileList.tsx#L178), [UploadFileList.tsx:199](frontend/src/pages/s3/modals/upload/UploadFileList.tsx#L199) (`rowsHeight`), [UploadLimitModal.tsx:84](frontend/src/pages/s3/modals/upload/UploadLimitModal.tsx#L84).
- Vấn đề: F2 làm tròn kích thước hàng (`Math.round(36 * scale)` = 32/41) nhưng khung cuộn của `UploadLimitModal` vẫn tính `rowsHeight(n) / 16` rem = `36n` px ở medium, tức `31.5n` px (small) / `40.5n` px (large). Nội dung (`getTotalSize`) = `32n` / `41n` → tràn `0.5n` px.
- Kịch bản: cỡ small, upload chạm giới hạn với 5 hàng (nhóm + file, < 320/36 ≈ 8 hàng nên danh sách co theo nội dung): khung 157.5 px, nội dung 160 px → xuất hiện thanh cuộn dọc, hàng cuối bị cắt 2.5 px. Trước F2 hai số bằng nhau (157.5 = 157.5). `DeleteConfirmModal`/`UploadPickerModal` dùng `LIST_HEIGHT` cố định nên không bị.
- Phương án sửa (`react-frontend`, trong phạm vi file F2):
  1. `UploadFileList.tsx`: đổi `rowsHeight` thành tính theo px đã scale và làm tròn giống `estimateSize`:
     ```ts
     // trước
     export const rowsHeight = (count: number) => count * ROW_HEIGHT;
     // sau
     /** Chiều cao theo px của `count` hàng ở cỡ đang dùng (khớp `estimateSize` đã làm tròn), cho danh sách co theo nội dung. */
     export const rowsHeight = (count: number, scale: number) => count * Math.round(ROW_HEIGHT * scale);
     ```
  2. `UploadLimitModal.tsx` (component đang render `VirtualRowList`): `const scale = useUiScale();` và
     `height={Math.min(rowsHeight(rows.length, scale), LIST_MAX_HEIGHT * scale)}` (số px, đúng ngoại lệ "số px của virtualizer x `useUiScale()`" ở `frontend.md`).
  Ở medium giá trị y như cũ (36n, tối đa 320) → RG-F2-01 giữ nguyên.
- Phương án khác: để `VirtualRowList` tự dùng `maxHeight` khi co theo nội dung; không chọn vì đổi API dùng chung với 2 modal khác.
- Test cần thêm/sửa (`react-tester`): `UploadLimitModal.test.tsx` mục "list height": ở small với 3 hàng, `style.height` của khung cuộn = `96px` (= 3 x 32); large = `123px`; medium giữ giá trị cũ (`108px` hoặc rem cũ tương đương, sửa assert theo đơn vị mới); trường hợp nhiều hàng bị chặn ở `LIST_MAX_HEIGHT * scale` (280/320/360 px).
- Tiêu chí xong: với mọi `n` dưới ngưỡng, chiều cao khung = `virtualizer.getTotalSize()` ở cả 3 cỡ.
- Agent sửa: `react-frontend` (+ `react-tester`)

### T1 [medium] Test huỷ của tab Data không chắc assert `cancelled` (RG-N1-03 yếu hơn plan)
- Vị trí: [sqlite_table_rows.rs](rust/tests/sqlite_table_rows.rs) `cancel_during_table_fetch_is_cancelled_and_drops_cursor`.
- Vấn đề: bảng 25.000 dòng, `fetch` một trang hết bảng xong trong vài ms nên thường trả `done` trước khi huỷ; test chấp nhận cả hai (`if r["ok"] == false ...`), và `fetch` sau đó trả `cursorNotFound` trong cả hai trường hợp. Plan RG-N1-03 yêu cầu "huỷ trong lúc `fetch` → `cancelled`". Test hiện có thể pass dù đường huỷ của `PagedTable` hỏng.
- Phương án sửa (`rust-tester`): dùng view vô hạn như `sqlite_cursor.rs::cancel_table_rows_mid_page_then_new_cursor_works`: `CREATE VIEW inf AS {INFINITE_ROWS}`, `tableRows` view `inf` pageSize 10 (→ `PagedTable`), rồi `fetch` pageSize/maxPageBytes 4e9 trong `run_and_cancel` (hoặc vòng cancel hiện tại), assert **bắt buộc** `err_code == "cancelled"`, rồi `fetch` cùng cursor → `cursorNotFound`, `SELECT 8` vẫn chạy. Thêm assert lặp (vd. 10 lần) để bắt race prepare của B1.
- Tiêu chí xong: bỏ nhánh chấp nhận `done`; test chạy lặp 20 lần pass.
- Agent sửa: `rust-tester`

### Low (không chặn)
- Q1 [low] [submodule_conn_mng.go:424](internal/modules/db/submodule_conn_mng.go#L424): `!closed` trong `if stillConnected && !closed && !raced` thành thừa vì nhánh `closed` đã `return` sớm ở dòng 405 → bỏ `!closed`. Agent: `go-backend`
- Q2 [low] [actor.rs:1](rust/src/drivers/sqlite/actor.rs#L1): `//!` vẫn ghi actor "giữ cursor (câu SELECT đang mở) giữa các lệnh" cho mọi cursor; tab Data giờ không giữ câu mở → thêm "(tab SQL; tab Data đọc lại theo `OFFSET`, xem `PagedTable`)". Agent: `rust-native`
- C1 [low] [actor.rs:152-171](rust/src/drivers/sqlite/actor.rs#L152): plan N1 bước 3 ghi `table_rows` trả `Option<PagedTable>` và `base_sql: sql`; code giữ `table_rows` trả `Held` rồi đổi sang `PagedTable` trong `run`, gọi `table_sql` lần hai. Hành vi và thứ tự bước 4 đúng, bước 4 cho phép chỉnh chữ ký trong file → chấp nhận, không cần sửa; chỉ ghi để planner biết lệch câu chữ.
- T2 [low] tiêu chí F1 "toggle một node có 100 node anh em → chỉ `DbTreeRow` của node đó render lại (đếm qua mock/Profiler)" chỉ được phủ gián tiếp bằng test identity của `flattenTreeCached`; nếu muốn chặt hơn thêm test trong `DbProfilesTree.test.tsx` mock `DbTreeRow` đếm render. Agent: `react-tester`
- Q3 [low] [ConnectionProfileItem.tsx:53](frontend/src/pages/s3/navbar/ConnectionProfileItem.tsx#L53): thẻ `h={CARD_HEIGHT}` (4.25rem = 59.5/76.5 px) nằm trong khung đã làm tròn 60/77 px → hở 0.5 px dưới thẻ; không thấy rõ, ngoài danh sách file F2, để nguyên hoặc làm khi chạm file này. Agent: `react-frontend`

### Kế hoạch sửa
1. rust-native: B1 (+ Q2 nếu tiện)
2. go-backend: Q1 (tuỳ chọn, low)
3. react-frontend: B2
4. rust-tester: T1 (gồm kiểm B1)
5. react-tester: test cho B2 (mục "Test cần thêm/sửa" của B2)
Cần người dùng quyết trước: không
Bỏ qua được (low, không chặn): Q1, Q2, Q3, C1, T2

## Kết quả

- Phạm vi: `git diff HEAD` + file untracked của branch (`flattenTree.ts`, `flattenTree.test.ts`, `rust/tests/sqlite_table_rows.rs`), đối chiếu plan `known_issues_low.md` (N1, B1, F1, F2, RG, Checklist review) và log verifier 009.
- Checklist review:
  - `closeConns` luôn ngoài `m.mu` (tabConnOf nhánh `closed` mới unlock trước; `closeAll` sau `Unlock`): đạt.
  - `PagedTable` không giữ `Stmt` giữa hai `next_page` (khối `{}` drop `held` trước khi trả): đạt. Không `unwrap/expect` production mới; comment Rust tiếng Việt.
  - Không đổi `common.rs`, driver khác, `DbTreeRow.tsx`, `dbObjectSource.ts`, `internal/handlers/**`, `models/**`: đạt (git diff rỗng ở các đường dẫn này).
  - Race `closeAll`/`tabConnOf`: đánh dấu theo từng `pendingOpen`, cả `opening` lẫn `dbOpening`; `openDatabase` nhánh `closed` đóng conn vừa mở, không ghi `dbs`: đạt.
- RG đã đọc lại: RG-N1-01..05 đúng (cột/thứ tự/done/cursorId qua `execute` trang đầu; `tableNotFound` giữ; `fetch` sai id → `cursorNotFound` qua `hold`; `Execute` không đổi; `first_statement` ASCII không đổi, cắt UTF-8 đúng, kể cả `i` nhảy quá 500 qua chuỗi trích dẫn). Ngoại lệ: đường huỷ (B1, T1). RG-B1-01..05 đúng (`prepare` sqlite trả NullString trước nhánh giữ secret; provider mạng giữ nguyên). RG-F1-01..03 đúng: `flattenTreeCached` so từng dòng với source Mantine 9 `flatten-tree-data.mjs` (cùng `hasChildren`, `linesPath`, `parent`, thứ tự duyệt); `openProfile` chỉ có 2 nơi gọi (effect không cờ, `toggleProfile` cờ `true`). RG-F2-01: medium không đổi (88→88, 36→36, 68→68, 100→100, cột 160→160).
- V1 của verifier: 5 test cũ đổi assert px lẻ → nguyên (469.125→469, 419.625→420, 31.5/40.5→32/41, 59.5/76.5→60/77, translateY 171→172) là hệ quả đúng và trực tiếp của F2, giá trị khớp `Math.round`; không phải phát hiện, chỉ cần planner ghi bổ sung vào "Test cũ được phép sửa".
- Hiệu năng: `flattenTreeCached` vẫn O(số hàng hiện) mỗi lần như Mantine, thêm một `WeakMap.get` + so `linesPath` (≤ độ sâu cây) mỗi hàng; đổi lại toggle một node chỉ hàng đổi nhận object mới nên `memo(DbTreeRow)` bỏ qua các hàng còn lại. N1: mỗi trang thêm 1 prepare + bước qua `offset` dòng; với pageSize Go 10.000 và số đo của verifier (trang đầu, Fetch all không chậm hơn) chấp nhận.
- Lệnh: không chạy lại bộ kiểm tra (dùng bảng 009-verifier, tất cả PASS trừ V1 đã nhận xét ở trên).

### Vấn đề có sẵn
- không có

### Cần cập nhật CLAUDE.md
- không có

Kết luận: CHƯA ĐẠT (chặn: B1, B2, T1)
