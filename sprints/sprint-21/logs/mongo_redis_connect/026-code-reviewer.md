# code-reviewer — SP-21/mongo_redis_connect — R10 (N15, F19–F22) + mã vòng 2 — vòng 3 — 2026-12-09
- Trạng thái: XONG (CHƯA ĐẠT)
- Phản hồi log: 019-code-reviewer.md, 020–025
## Cần xử lý

### 0. Kết quả review lại (mã vòng 1–2)
- C1, Q1–Q7, T1, T2: đã sửa đúng (đã xác nhận ở 019, các hunk đó không đổi thêm trong working tree).
- T3: đã sửa đúng (`rust/tests/unit/drivers/redis/actor.rs`: `list_databases_cancelled_before_running_is_rejected`).

### 1. Danh sách phát hiện (R10)

### B4 [high] Grid: bấm nút mở rộng/thu gọn cột khi đang sửa ô làm editor nhảy sang cột khác và lưu giá trị vào sai field
- Vị trí: [MongoGrid.tsx:46-50](frontend/src/components/display/mongoView/MongoGrid.tsx#L46) (`onMouseDownToggle` gọi `preventDefault`), [MongoGrid.tsx:174-181](frontend/src/components/display/mongoView/MongoGrid.tsx#L174) (`onSetCell` tra `cols[col]` ở thời điểm lưu), [MongoGrid.tsx:281-287](frontend/src/components/display/mongoView/MongoGrid.tsx#L281), [MongoGrid.tsx:295-300](frontend/src/components/display/mongoView/MongoGrid.tsx#L295)
- Vấn đề: `useGridEdit` giữ ô đang sửa theo **chỉ số cột** (`editing.col`), `onSetCell` đổi chỉ số đó sang đường dẫn bằng `cols` **lúc lưu**. Nút mở rộng ở tiêu đề và trong ô chặn `mousedown` (`preventDefault`) nên input đang sửa không mất focus, không blur, không lưu; sau đó `onToggleColumn` chèn/bỏ cột con nên mọi cột phía sau dịch chỉ số. Lần render sau, ô ở chỉ số `editing.col` là cột khác: input cũ bị gỡ (chữ đã gõ mất), input mới hiện ở cột khác với `defaultValue = editing.start` (giá trị cột cũ); Enter/blur → `docs.apply` vào đường dẫn của cột mới. Plan (Checklist review, mục "R10 rủi ro") yêu cầu "ô đang sửa lưu đúng đường dẫn cũ".
- Kịch bản: tab Data `typed_docs`, Grid: double-click ô `price` hàng 0 (nằm sau `meta`), gõ `9` → bấm nút Expand ở tiêu đề `meta` → `meta.color`, `meta.size` chèn vào trước `price` → editor hiện ở cột `meta.color` hoặc `meta.size` với chữ `1.5`, Enter → document có `meta.color = "1.5"` (kiểu String), `price` không đổi, `9` đã gõ bị mất; hàng thành Edited với thay đổi người dùng không làm. Tương tự khi trang mới tải về thêm khoá con cho cột đang mở rộng trong lúc editor mở (cuộn bằng bánh xe tới cuối khi đang sửa).
- Phương án sửa:
  1. `MongoGrid.tsx` `onClickToggle`: trước khi đổi cột, chuyển focus về khung grid để input blur ngay (blur đồng bộ → `closeEdit` → `onSetCell` vẫn dùng `cols` cũ của lần render hiện tại → đúng đường dẫn):
  ```tsx
  // trước
  const onClickToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      onToggleColumn(e.currentTarget.dataset.id ?? '');
    },
    [onToggleColumn]
  );
  // sau
  const onClickToggle = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const id = e.currentTarget.dataset.id ?? '';
      // Nút chặn mousedown nên input đang sửa vẫn giữ focus; lưu nó trước khi tập cột đổi vì useGridEdit giữ ô theo chỉ số cột.
      scrollRef.current?.focus({ preventScroll: true });
      onToggleColumn(id);
    },
    [onToggleColumn]
  );
  ```
  2. Effect `onEndReached` (`:295-300`): không tải trang khi editor đang mở (trang mới có thể thêm khoá con làm dịch cột): thêm `editing` vào điều kiện đầu (`if (!hasMore || loading || editing || …) return;`) và vào deps. Editor đóng thì effect chạy lại và tải tiếp.
  - Không đổi `useGridEdit`/`DataGrid` (plan cấm). Giữ `preventDefault` ở `onMouseDownToggle` (chặn kéo vùng chọn).
- Phương án khác: đóng băng `cols` khi `editing` khác null (state dẫn xuất) — phức tạp hơn, không chọn.
- Test cần thêm/sửa (`MongoGrid.test.tsx`): (a) mở editor ô `price` hàng 0, đổi chữ thành `9`, bấm nút Expand ở tiêu đề `meta` → `onSetCell` đúng 1 lần với document có `price` = `{"$numberDouble":"9.0"}` và `meta` không đổi, không còn `[data-editing]`; (b) như trên nhưng không gõ → `onSetCell` không được gọi, không có input ở cột `meta.*`; (c) nút trong ô cũng vậy; (d) editor mở + hàng cuối trong ngưỡng → `onEndReached` không gọi; đóng editor → gọi 1 lần.
- Tiêu chí xong: kịch bản trên → `price` = 9, `meta.color` không đổi, Changed rows 1.
- Agent sửa: `react-frontend` (+ `react-tester`)

### P1 [high] Thao tác hàng loạt ở Grid/Tree (Set NULL, Delete, Delete field trên cả cột) gọi `onSetCell` một lần mỗi hàng → O(n²) trong `useTableEdits`
- Vị trí: [useMongoDocs.ts:256-264](frontend/src/components/display/mongoView/useMongoDocs.ts#L256) (`commitDoc`), [useMongoDocs.ts:266-292](frontend/src/components/display/mongoView/useMongoDocs.ts#L266), [useMongoDocs.ts:332-343](frontend/src/components/display/mongoView/useMongoDocs.ts#L332); nơi nhận: [useTableEdits.ts:49-79](frontend/src/pages/sql/hooks/useTableEdits.ts#L49)
- Vấn đề: `apply`/`removeFields` gom theo hàng rồi gọi `edit.onSetCell(row, 0, json)` cho **từng hàng**. `onSetCell` = `setCells([row],[0],v)`, mỗi lần là một updater `setEdits`; trong một batch React chạy k updater nối tiếp, mỗi updater có thay đổi làm `new Map(prev.edited)` (prev là kết quả updater trước) → tổng chép k(k-1)/2 entry. `DataGrid` SQL tránh việc này bằng `onSetCells` một lần cập nhật, nhưng Mongo cần giá trị khác nhau cho từng hàng nên không dùng được.
- Kịch bản: 10.000 document đã tải, chọn cả cột `name` (bấm tiêu đề) → Ctrl+0, hoặc chuột phải → Delete field ("xoá field khỏi mọi document" là thao tác tự nhiên với Mongo). Mô phỏng đúng vòng updater (script scratchpad `bench.mjs`): 10.000 hàng ≈ 1,9 s chỉ riêng phần chép Map, 25.000 hàng ≈ 12 s (bậc hai); UI treo trong thời gian đó.
- Phương án sửa: **Cần người dùng quyết** (plan cấm sửa `useTableEdits.ts` và chốt "mỗi hàng `commitDoc` một lần"):
  - A (đề xuất): thêm vào `useTableEdits` hàm `setCellValues(values: ReadonlyMap<number, string | null>, col: number)` (một `setEdits`, cùng luật của `setCells`: trùng giá trị đã tải thì xoá thay đổi, bỏ hàng đã xoá); `TableDataView` truyền thêm prop `onSetDocs={(v) => setCellValues(v, 0)}` cho `MongoDocumentView` → `useMongoDocs`; `commitDoc` đổi thành gom `Map<row, string>` rồi gọi một lần ở cuối `apply`/`addField`/`removeFields`. `GridEdit`, `useGridEdit`, `DataGrid` không đổi; change set vẫn `columns ["document"]`.
  - B: giữ nguyên, ghi vào rủi ro/report (thao tác hàng loạt trên vài nghìn document treo vài giây).
- Test cần thêm/sửa: `useTableEdits.test.ts` cho `setCellValues` (trùng gốc xoá thay đổi, hàng xoá bỏ qua, hàng mới); `useMongoDocs.test.tsx`: `apply` 3 hàng → `onSetDocs` đúng 1 lần, `onSetCell` 0 lần; RG-F22-04 vẫn pass nguyên trạng.
- Tiêu chí xong: Ctrl+0 trên cột của 10.000 document → một lần `setEdits`; thời gian thao tác tăng tuyến tính.
- Agent sửa: `react-frontend` (+ `react-tester`) sau khi người dùng chọn.

### P2 [medium] `editedDocs` parse lại mọi document đã sửa sau mỗi lần sửa
- Vị trí: [useMongoDocs.ts:122-128](frontend/src/components/display/mongoView/useMongoDocs.ts#L122)
- Vấn đề: `edited` đổi identity sau mỗi lần sửa nên `useMemo` chạy `JSON.parse` lại **toàn bộ** document đang sửa, kể cả những document chuỗi không đổi; kéo theo `editDocs` mới → mọi `childrenOf` của đường dẫn đang mở quét lại hết `editDocs`.
- Kịch bản: sau một thao tác hàng loạt làm 10.000 document thành Edited (P1), mỗi lần sửa thêm một ô parse lại 10.000 document (×40 field) cộng quét lại cho mỗi cột đang mở rộng; với vài chục document đang sửa thì không đáng kể.
- Phương án sửa: cache theo chỉ số hàng, chỉ parse khi chuỗi đổi:
  ```ts
  const [editedCache] = useState(() => new Map<number, { raw: string | null | undefined; doc: Doc }>());
  const editedDocs = useMemo(() => {
    const out = new Map<number, Doc>();
    for (const [index, cells] of edited) {
      const raw = cells.get(0);
      let hit = editedCache.get(index);
      if (!hit || hit.raw !== raw) {
        hit = { raw, doc: parseDoc(raw) };
        editedCache.set(index, hit);
      }
      out.set(index, hit.doc);
    }
    return out;
  }, [edited, editedCache]);
  ```
  (Entry cũ sau Rollback vô hại vì so `raw`.)
- Test cần thêm/sửa: `useMongoDocs.test.tsx`: sửa hàng 0 rồi rerender với `edited` thêm hàng 1 (hàng 0 cùng chuỗi) → spy `JSON.parse` chỉ 1 lần; `getDoc(0)` giữ identity.
- Tiêu chí xong: mỗi lần sửa chỉ parse document vừa đổi.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B5 [medium] (chưa xác minh) Tree: node đang sửa cuộn ra khỏi khung thì input bị gỡ, chữ đã gõ mất và không mở được editor khác
- Vị trí: [MongoTree.tsx:383-389](frontend/src/components/display/mongoView/MongoTree.tsx#L383), [MongoTree.tsx:497](frontend/src/components/display/mongoView/MongoTree.tsx#L497)
- Vấn đề: virtualizer Tree không ghim hàng đang sửa (Grid có `withPinned`). Cuộn bánh xe khi editor mở → `MongoTreeRow` unmount; nếu WebView2 không phát `blur` cho phần tử bị gỡ (đặc tả HTML không phát) thì `editingRef` vẫn giữ, `onDoubleClickRow` bỏ qua mọi lần double-click khác (`if (editingRef.current …) return`) tới khi cuộn lại đúng node (input mount lại với chữ ban đầu). Cần kiểm: Playwright mở editor ở node 1, cuộn 2.000 px, double-click giá trị node khác.
- Phương án sửa: ghim hàng đang sửa như Grid: lưu `editing.id`, tính `editingIndex = editing ? items.findIndex(i => i.id === editing.id) : -1` (chỉ khi đang sửa), `rangeExtractor: range => withPinned(range, pinnedRef.current)` (chuyển `withPinned` của `MongoGrid.tsx:36-41` sang `mongoValue.ts` hoặc file nhỏ dùng chung trong `mongoView/`, không sửa `DataGrid`).
- Test cần thêm/sửa: `MongoTree.test.tsx`: mở editor, đổi `scrollTop` để node ra khỏi khung → input vẫn trong DOM, Enter lưu đúng `path`.
- Tiêu chí xong: editor còn mount khi cuộn xa; Enter lưu đúng node.
- Agent sửa: `react-frontend` (+ `react-tester`)

### T4 [medium] Thiếu test F20 "collection rỗng: Add row khi chưa có cột"; nhánh `MongoGrid.tsx:147, 177` bị báo "không phủ được" nhưng có đường UI thật
- Vị trí: [MongoGrid.test.tsx:188-192](frontend/src/test/components/display/mongoView/MongoGrid.test.tsx#L188); log 023 mục "Nhánh không phủ được".
- Vấn đề: plan (Case mới F20, cuối dòng) yêu cầu "collection rỗng: Add row không lỗi khi chưa có cột (`getValue` ô (0, 0) → `''`)". Test hiện chỉ render `rows: []` **không** `edit`. Đường thật: `rows: []` + `edit.newRows` từ `[]` → `[[null]]` → `useGridEdit` (`useGridEdit.ts:135-149`) gọi `startEdit(0, 0)` → `getValue(0, 0)` với `cols = []` → dòng 147; editor đóng → `onSetCell(0, 0, …)` → dòng 177. Đây chính là rủi ro #25 của plan.
- Phương án sửa: thêm test: render Harness `rows: []`, `edit = makeGridEdit()`; rerender với `makeGridEdit({ newRows: [[null]] })` → không throw, không có tiêu đề, không có `[data-editing]` input; gọi blur/keydown trên grid không gọi `onSetCell`/`onEditError`.
- Tiêu chí xong: dòng 147, 177 được phủ; case khớp plan.
- Agent sửa: `react-tester`

### C2 [medium] Chưa kiểm 3 cỡ cho phần UI mới ngoài VF-MRC-07 (form thêm field ở Tree, nút trong ô Grid, nút xoá field)
- Vị trí: log 022 ("Cỡ giao diện: chưa xem tay"); 025 (VF-MRC-14..21 chỉ chạy một cỡ).
- Vấn đề: theo `frontend.md` mục "Kích thước viết bằng rem", component mới phải được xác nhận ở small/medium/large. Code dùng rem đúng (không thấy px sai), nhưng form `MongoAddForm` (input 8rem + Select 7rem + 2 nút xs + thụt `depth` rem) trong hàng cao `2rem`, và nút `cellToggle` trong ô hẹp (min 48px × scale) chưa đo ở 14/16/18px.
- Phương án sửa: `react-frontend` chạy Playwright ở root 14/16/18px: (1) Tree, node 1 mở, bấm "+": form nằm trọn trong hàng (cao ≤ `Math.round(32*scale)`), không tràn ngang ở khung rộng 600px, Select không bị cắt; (2) Grid, kéo cột `_id` về độ rộng nhỏ nhất, hover hàng: nút trong ô nằm trọn trong ô, icon căn giữa; (3) nút xoá field Tree hiện khi hover, cột kiểu không bị đẩy. Ghi kết quả vào log; lệch thì sửa CSS.
- Tiêu chí xong: log ghi đã đo 3 cỡ, có ảnh.
- Agent sửa: `react-frontend`

- Q8 [low] [TableDataView.tsx:115-153](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx#L115): fragment `<>…</>` bọc nút sửa giờ không còn điều kiện nào → bỏ fragment, để các nút là con trực tiếp của `Group`. Agent: `react-frontend`
- Q9 [low] [MongoGrid.tsx:187-188](frontend/src/components/display/mongoView/MongoGrid.tsx#L187): `onSetCells` chỉ nhận `null` (Ctrl+0, Set NULL) hoặc `''` (Delete); `apply` với hai giá trị này không bao giờ trả lỗi (`''` bị bỏ với kiểu khác String, String luôn hợp lệ) → `if (error) onEditError(error)` là nhánh chết (react-tester cũng báo không phủ được) → bỏ, gọi `docs.apply(targets, value)` thẳng, thêm comment một dòng vì sao không có lỗi. Agent: `react-frontend`

### 2. Kế hoạch sửa
1. react-frontend: B4, P2, B5, C2 (đo 3 cỡ), Q8, Q9; P1 sau khi người dùng chọn.
2. react-tester: test cho B4 (a–d), P2, B5, T4; P1 theo phương án được chọn.
Cần người dùng quyết trước: P1
Bỏ qua được (low, không chặn): Q8, Q9

### Cần hỏi người dùng
- P1: Thao tác hàng loạt trên document Mongo (Set NULL/Delete/Delete field cả cột) đang O(n²) (~2 s với 10.000 document, ~12 s với 25.000). Xử lý thế nào?
  - A (Recommended): cho phép thêm `setCellValues` (một lần cập nhật nhiều hàng) vào `useTableEdits.ts` và prop `onSetDocs` từ `TableDataView` (nới quy định "không sửa `useTableEdits.ts`" của plan R10).
  - B: giữ nguyên, ghi vào rủi ro/report sprint.

## Kết quả
- Phạm vi: toàn bộ working tree so với `86ffc11` (review-pack 33 file). Rust N15 (`ejson.rs`): đúng plan bước 1–5 (Int32/Int64/Double/Date canonical, xoá nhánh ISO và `push_padded`, cấp `size * 2`, doc `//!`); test so `into_canonical_extjson` với chuẩn hoá double theo bit, có hồi quy Int64 > 2^53, ngày âm/> 9999; test Docker chỉ đổi chuỗi số/ngày. Không thấy nơi khác parse chuỗi document (FE chỉ `mongoView/**`).
- `mongoValue.ts`: Int32/Int64 chỉ qua `BigInt`/chuỗi, không `Number()` (đạt bất biến Q40/Q33); `formatRelaxed` = `JSON.stringify(…, 2)` khi không có thẻ; lỗi đệ quy `$date` (023) đã sửa ở 024.
- `useMongoDocs`: cache `WeakMap` theo hàng, quét cột tăng dần, identity `childrenOf` giữ khi không đổi (cả tầng `editDocs`), `commitDoc` dùng chung, về gốc gửi chuỗi gốc, `_id` hàng đã tải khoá, Rollback làm cột chỉ có ở document đang sửa mất — đúng plan. Chỉ còn P1/P2 về chi phí.
- `MongoGrid`: virtualize hàng + cột, chỉ ô đang hiện tính chữ; xoá vùng chọn theo `colsKey` (không xoá khi chỉ đổi nội dung — tốt hơn plan, giữ chọn sau mỗi lần sửa); nút trong ô ẩn/hiện bằng CSS, chung `expanded`. `MongoTree`: dựng danh sách phẳng O(số document + node đang mở) mỗi lần `docs` đổi (~10.000 phần tử nhẹ, chấp nhận), editor giữ `path` nên không bị lỗi kiểu B4.
- Nhánh "không phủ được" ở 023: phần lớn là guard kiểu TS (`dataset.id ?? ''`, `value ?? ''`, `itemOf` null, `closed` của blur sau Enter) — giữ được; ngoại lệ: `MongoGrid.tsx:147/177` có đường UI thật (T4), `:188` là nhánh chết (Q9).
- Không đổi `DataGrid.tsx`, `DataGrid.module.css`, `useGridEdit.ts`, `useGridSelection.ts`, `useTableEdits.ts`, `useTableRows.ts`, Go, bindings (verifier 025).
- Vấn đề có sẵn: `scenario.md` của verify còn ghi VF-MRC-14..21 "chưa chạy" dù 025 đã chạy ĐẠT (025 đã nêu).
- Cần cập nhật CLAUDE.md: không. (Đã grep `docs/conventions`, `rust/README.md`: không còn chữ "relaxed".)
- Kết luận: CHƯA ĐẠT — chặn bởi B4, P1 (cần người dùng quyết), P2, B5, T4, C2.
<!-- end -->
