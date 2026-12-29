# code-reviewer — SP-23/db_objects — N1,B1,F1,F2,F3,RG-N1-01,RG-B1-01,RG-F1-01,RG-F1-02,RG-F2-01,RG-F2-02 — vòng 1 — 2026-12-29

- Trạng thái: XONG (kết luận CHƯA ĐẠT)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### P1 [high] Sắp theo cột "Rows" vượt mốc 50 ms của PERF-F3-01
- Vị trí: [sortTables.ts:11-22](../../../../frontend/src/pages/sql/components/objects/sortTables.ts#L11)
- Vấn đề: `valueOf` gọi `tableKey` (`JSON.stringify`) hai lần trong **mỗi phép so sánh**, nên chi phí là n·log n lần stringify.
- Kịch bản: 10.000 bảng, bấm tiêu đề "Rows" → khoảng 236.000 lần `JSON.stringify`, trung vị 189–197 ms (đo bằng Node với bản chép của hàm, máy đang tải); giao diện khựng. Lặp lại sau mỗi lần đếm xong khi đang sắp theo cột này. Cùng dữ liệu, tính giá trị trước một lần: khoảng 20 ms.
- Phương án sửa:
  1. Tính giá trị một lần cho mỗi bảng, rồi so sánh trên giá trị đó:
     ```ts
     // trước: return tables.toSorted((a, b) => { const left = valueOf(a); const right = valueOf(b); ... });
     return tables
       .map(table => ({ table, value: valueOf(table) }))
       .sort(({ value: left }, { value: right }) => {
         if (left === null || right === null) return Number(left === null) - Number(right === null);
         if (typeof left === 'number') return (left - Number(right)) * direction;
         return collator.compare(left, String(right)) * direction;
       })
       .map(entry => entry.table);
     ```
  2. Giữ nguyên nhánh `!sort` trả lại đúng tham chiếu `tables`.
- Phương án khác: không cần.
- Test cần thêm/sửa: `sortTables.test.ts` giữ nguyên. Thêm một case đếm: 1.000 bảng, `counts` rỗng, spy `JSON.stringify`, sắp theo `rows` → số lần gọi ≤ 1.000 (đếm, không đo giờ).
- Tiêu chí xong: test cũ và case đếm pass.
- Agent sửa: `react-tester` thêm case đếm, `react-frontend` sửa (không đổi hành vi, có thể sửa thẳng).

### P2 [high] Mỗi lần render khi cuộn duyệt lại toàn bộ danh sách
- Vị trí: [ObjectsTable.tsx:68](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L68), [ObjectsTable.tsx:82](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L82)
- Vấn đề: `getItemKey` là hàm mới ở mỗi render. `virtual-core` nhớ `getMeasurements` theo tham chiếu hàm này, nên mỗi render dựng lại measurements cho cả `count` hàng và stringify từng khoá. `onKeyDown` cũng stringify cả danh sách qua `findIndex` ở mỗi lần nhấn phím.
- Kịch bản: 10.000 bảng, cuộn → 10.000 lần `JSON.stringify` mỗi lần render, đo khoảng 5 ms trung vị, 11 ms tối đa riêng phần này; tăng theo số bảng.
- Phương án sửa (mẫu có sẵn: `MongoTree.tsx:475`):
  1. Trước `useVirtualizer`:
     ```ts
     const keys = useMemo(() => tables.map(tableKey), [tables]);
     const getItemKey = useCallback((index: number) => keys[index], [keys]);
     ```
  2. `getItemKey: index => tableKey(tables[index]),` → `getItemKey,`.
  3. Trong `onKeyDown`: `const index = selected === null ? -1 : keys.indexOf(selected);` và `setSelected(keys[next]);`; thêm `keys` vào deps.
- Phương án khác: không cần.
- Test cần thêm/sửa: không bắt buộc; `ObjectsTable.test.tsx` giữ nguyên và phải pass.
- Tiêu chí xong: `getItemKey` giữ tham chiếu khi `tables` không đổi; `onKeyDown` không còn gọi `tableKey`.
- Agent sửa: `react-frontend`.

### B1 [medium] Click một hàng rồi giữ phím mũi tên thì mất bàn phím giữa chừng
- Vị trí: [ObjectsTable.tsx:78-91](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L78), [ObjectRow.tsx:58](../../../../frontend/src/pages/sql/components/objects/ObjectRow.tsx#L58)
- Vấn đề: hàng có `tabIndex={-1}` nên click đưa focus vào hàng, không vào lưới. Khi lựa chọn đi xa, virtualizer gỡ hàng đang giữ focus, focus rơi về `body`.
- Kịch bản: click hàng đầu, giữ mũi tên xuống quá khung nhìn cộng 10 hàng overscan → mũi tên và Enter ngừng tác dụng cho tới khi click lại. Xác định bằng đọc code, chưa chạy tay trên app.
- Phương án sửa: sau `e.preventDefault();` (dòng 85) thêm `scrollRef.current?.focus({ preventScroll: true });`. Đặt sau chỗ kiểm `closest('button')` nên phím trên nút đếm không đổi.
- Phương án khác: bỏ `tabIndex` ở hàng để click đưa focus lên lưới; không chọn vì ảnh hưởng luật a11y của lint.
- Test cần thêm/sửa: `ObjectsTable.test.tsx`: click hàng `a`, nhấn `{ArrowDown}` → `screen.getByRole('grid')` có focus (`toHaveFocus`), nhấn `{Enter}` → `onOpen` được gọi với `TABLES[1]`. Case hiện có gọi `grid.focus()` trước nên không bắt được lỗi.
- Tiêu chí xong: case mới fail trước khi sửa, pass sau khi sửa.
- Agent sửa: `react-tester` → `react-frontend`.

### B2 [medium] (lệch plan) Bảng phân mảnh PostgreSQL luôn trả `rows` null, kể cả sau ANALYZE
- Vị trí: [postgres/schema.rs:489](../../../../rust/src/drivers/postgres/schema.rs#L489)
- Vấn đề: plan yêu cầu relkind `r,p,f` lấy `reltuples`, chỉ < 0 mới thành null. Code loại hẳn `p`; lệch này không nêu trong `## Thiết kế`. Từ PostgreSQL 14, `ANALYZE` ghi `reltuples` cho bảng cha.
- Kịch bản: PG 17, bảng `p` phân mảnh 300 dòng, `ANALYZE p` → cột Rows vẫn hiện "—". Chưa chạy lại trên DB thật (dựa vào hành vi PG 14+); test mới dưới đây xác nhận.
- Phương án sửa:
  ```sql
  -- trước
  CASE WHEN c.relkind <> 'p' AND c.reltuples >= 0 THEN c.reltuples::int8 END
  -- sau: PG < 14 luôn ghi 0 cho 'p', nên 0 ở 'p' vẫn coi là chưa biết
  CASE WHEN c.reltuples > 0 OR (c.relkind <> 'p' AND c.reltuples = 0) THEN c.reltuples::int8 END
  ```
- Phương án khác: giữ null cho `p` và sửa plan; kém hơn vì mất số liệu đã có.
- Test cần thêm/sửa: `rust/tests/table_stats_postgres.rs`, trong `table_stats_sums_the_whole_partition_tree_for_a_partitioned_table`: giữ assert "p chưa ANALYZE", rồi chạy `ANALYZE` bảng `p` và đọc lại, `rows` của `p` = 300.
- Tiêu chí xong: assert mới fail trước, pass sau; `rows` của `p` chưa ANALYZE vẫn null.
- Agent sửa: `rust-tester` → `rust-native`.

### C1 [medium] Cắt chữ bằng `Text truncate="end"` thay cho `TruncatedText`
- Vị trí: [ObjectsView.tsx:87](../../../../frontend/src/pages/sql/components/objects/ObjectsView.tsx#L87), [ObjectsTable.tsx:47](../../../../frontend/src/pages/sql/components/objects/ObjectsTable.tsx#L47)
- Vấn đề: trái `frontend.md` (dùng `components/display/TruncatedText`). Chữ bị cắt không có tooltip.
- Kịch bản: tên `database.schema` dài hơn 20rem, hoặc tiêu đề "Rows (estimated)" và bản dịch dài hơn trong cột 7rem → không đọc được phần bị cắt.
- Phương án sửa:
  1. `ObjectsView.tsx`: `<TruncatedText size="sm" fw={600} maw="20rem">{…}</TruncatedText>`.
  2. `ObjectsTable.tsx`: `<TruncatedText size="sm" fw={600}>{t(COLUMNS[column].label)}</TruncatedText>`.
  3. Import từ `@/components/display/TruncatedText`; bỏ import `Text` ở file không còn dùng.
- Phương án khác: không cần.
- Test cần thêm/sửa: không; test tìm theo chữ và role giữ nguyên.
- Tiêu chí xong: không còn `truncate="end"` trong `components/objects/`.
- Agent sửa: `react-frontend`.

### Low (không chặn)
- Q1 [low] [ObjectsView.tsx:27-31](../../../../frontend/src/pages/sql/components/objects/ObjectsView.tsx#L27): `unavailable` xử lý `!scope`, rồi `ObjectsView` kiểm lại `!scope` → cho `unavailable` nhận `ObjectScope` và bỏ nhánh null, gọi sau `if (!scope)`. Agent: `react-frontend`.
- Q2 [low] [sqlite/actor.rs:340](../../../../rust/src/drivers/sqlite/actor.rs#L340): nhận biết mở giao dịch bằng `sql.starts_with("BEGIN")`, phụ thuộc cách viết câu lệnh → dùng `!conn.is_autocommit()` nếu có sẵn ở chỗ đó, hoặc giữ nguyên. Agent: `rust-native`.
- Q3 [low] [dbObjectSource.ts:25](../../../../frontend/src/pages/sql/utils/dbObjectSource.ts#L25): import giá trị `OBJECTS_TAB_ID` từ `sqlTabStore` kéo store này cùng các modal của nó vào bundle cửa sổ ERD → đặt hằng ở module nhẹ, `sqlTabStore` xuất lại. Plan chỉ định vị trí hiện tại nên cần planner đồng ý. Agent: `react-frontend`.

### Kế hoạch sửa
1. `rust-tester`: thêm assert sau `ANALYZE` cho B2. Sau đó `rust-native` sửa B2.
2. `react-tester`: thêm case focus cho B1 và case đếm cho P1. Sau đó `react-frontend` sửa B1, P1, P2, C1 trong một lượt, kèm Q1.
3. Go: không có việc. Bindings: không đổi.
- Báo cho planner trước: không có mục nào chặn việc sửa.
- Cần người dùng quyết trước: không có.
- Bỏ qua được (low, không chặn): Q1, Q2, Q3.

### Báo cho planner
- PLAN-1/PLAN-2 (log 09), cần ghi vào plan: phạm vi SQLite hiện tên hồ sơ; cột schema `minmax(6rem,1fr)`; icon `Sigma`; ô tìm và cách sắp về mặc định khi phạm vi mất; file thêm `ObjectsTable.tsx`, `sortTables.ts`; file sửa thêm `TabScroller.tsx`, `chromeTab.module.css`. Đã xem, không thấy hại.
- Q3: chọn nơi đặt `OBJECTS_TAB_ID`.

## Kết quả

- Theo task: N1 đạt trừ B2. B1 (Go), F1, F2 đạt. F3 chưa đạt vì P1, P2, B1, C1.
- Checklist review của plan: a, b, c không bị phá. Tham số được bind hoặc quote ở mọi driver; kết quả tải và đếm trễ bị bỏ; mở bảng, kết nối theo tab, menu chuột phải, giao diện tab S3 và ERD không đổi.
- Hồi quy: đọc test RG-N1-01, RG-B1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02, đều assert kỳ vọng cũ. `SqlTabPage.test.tsx`, `SqlTabPageClose.test.tsx` chỉ đổi truy vấn để bỏ qua tab Objects.
- i18n: đủ key ở 7 ngôn ngữ.
- Giới hạn của lượt review: không chạy build, lint, test (việc của verifier). Test Rust của MySQL, MongoDB, Redis và `unit/drivers/mod.rs` chỉ xem tên case, chưa đọc từng assert. Có thử truy vấn container PostgreSQL test để xác nhận B2 nhưng kết nối bị từ chối (sai role), không có gì được chạy.
- Chưa đo: tốc độ truy vấn `sys.allocation_units` có `OR` ở SQL Server với nhiều bảng.

### Vấn đề có sẵn
- Driver PostgreSQL giữ kết nối đã chết trong registry; lệnh sau trả `sqlError` thay vì `connNotFound` (trái `rust.md`).
- `rust/tests/postgres.rs:996` `abandoning_a_big_cursor_gives_no_canceling_statement_error` quá hạn khi máy tải nặng, chạy riêng thì pass.

### Cần cập nhật CLAUDE.md
Không có.

**Kết luận**: CHƯA ĐẠT — P1, P2, B1, B2, C1
