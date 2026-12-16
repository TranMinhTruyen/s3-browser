# code-reviewer — SP-21/mongo_redis_connect — R10 review vòng 4 — 2026-12-09
- Trạng thái: XONG (ĐẠT, chờ bảng verifier chạy song song)
- Phản hồi log: 026-code-reviewer.md, 027-react-frontend.md, 028-react-tester.md
## Cần xử lý

### 0. Kết quả review lại
- B4: đã sửa đúng. `MongoGrid.tsx:274-283` focus `scrollRef` trước `onToggleColumn` (blur đồng bộ → `onSetCell` dùng `cols` của render hiện tại); `:291-297` effect `onEndReached` bỏ qua khi `editing`, có trong deps. Test: nút tiêu đề + nút trong ô lưu đúng field, focus về grid, `onEndReached` chờ tới khi đóng editor.
- P1 (Q42=A): đã sửa đúng. `useTableEdits.setCellValues` một `setEdits`, O(số hàng), cùng luật `setCells` (trùng gốc xoá thay đổi, hàng xoá/không tồn tại/cột vượt bỏ qua, không đổi gì trả `prev`); `setCells`/`setCell` không đổi, test cũ `useTableEdits.test.ts` chỉ thêm (RG-F22-04 giữ). `commitDocs` gom `Map` gọi `onSetDocs` một lần ở `apply`/`addField`/`removeFields`; `TableDataView.onSetDocs` → `setCellValues(v, 0)` ổn định identity. `DataGrid`/`useGridEdit`/change set không đổi.
- P2: đã sửa đúng (`useMongoDocs.ts:131-145` cache `{raw, doc}` theo chỉ số, test spy `JSON.parse` + identity).
- B5: đã sửa đúng. `pinnedRange.ts` dùng chung, `MongoTree.tsx:382-395` ghim theo `editing.id` (findIndex chỉ khi đang sửa, ~10.000 so sánh/lần render, chấp nhận). Test: editor còn mount với chữ đang gõ khi cuộn xa, Enter lưu đúng path, node biến mất không ghim.
- T4: đã sửa đúng (describe "empty collection (T4)" trong `MongoGrid.test.tsx`).
- C2: đã sửa đúng (VF-MRC-22 small/medium/large: form, nút xoá, nút trong ô; đã xem ảnh large-form: form trọn trong hàng, khung 600px không tràn).
- Q8: đã sửa đúng. Q9: đã sửa đúng (comment vì sao không có lỗi).

### 1. Danh sách phát hiện (diff mới)
- Q10 [low] [MongoTree.tsx:384-386](frontend/src/components/display/mongoView/MongoTree.tsx#L384): `getVirtualIndexes` của tanstack chỉ memo theo `rangeExtractor`/range/count (`virtual-core/dist/esm/index.js:1026-1043`), mà `extractRange` giữ identity và đọc `pinnedRef` → sau khi đóng editor, node đã ghim còn trong `virtualItems` tới lần cuộn sau, và `lastRow` (`:400`) có thể lấy hàng của node đó → một lần `onEndReached` sớm (chỉ tải trước một trang, vô hại). Sửa nếu muốn: `const pinned = editing ? items.findIndex(...) : -1; const extractRange = useCallback(r => withPinned(r, pinned), [pinned]);` (bỏ luôn ghi ref trong render). Grid dùng `pinnedRef` của `useGridEdit` (không được sửa) nên giữ nguyên; ở Grid đã được chặn bởi điều kiện `editing`. Agent: `react-frontend`
- Q11 [low] [useMongoDocs.ts:132-145](frontend/src/components/display/mongoView/useMongoDocs.ts#L132): `editedCache` không bao giờ xoá entry → sau Rollback một thao tác hàng loạt 10.000 document vẫn giữ 10.000 document đã parse tới khi unmount. Sửa nếu muốn: giữ map kết quả lần trước trong ref và tra từ đó (`prev.get(index)` kèm `raw`), mỗi lần dựng map mới nên tự bỏ hàng không còn sửa. Agent: `react-frontend`

### 2. Kế hoạch sửa
Không có mục chặn. Bỏ qua được (low, không chặn): Q10, Q11.

## Kết quả
- Phạm vi: phần đổi theo 027/028 (không có snapshot `review-*.diff`; đối chiếu bằng `git diff HEAD` các file `useTableEdits.ts`, `TableDataView.tsx` và đọc đoạn mới ở `mongoView/*` cùng test).
- `setCellValues` so từng nhánh với `setCells` một ô: tương đương (giá trị đã có giống → bỏ; chưa có mà trùng gốc → bỏ; trùng gốc → xoá ô, rỗng → xoá hàng). `Array.prototype.with` qua tsc/WebView2 được.
- Hiệu năng 10.000 document: thao tác cả cột giờ tuyến tính (một updater, mỗi hàng ≤ 3 `JSON.stringify` trong `commitDocs`); `editedDocs` chỉ parse hàng đổi chuỗi.
- Test: useTableEdits 10 ca mới, useMongoDocs assert `onSetDocs` 1 lần, pinnedRange 10 ca, MongoGrid B4/onEndReached/T4, MongoTree B5, MongoDocumentView/TableDataView nối `onSetDocs`. 028 báo verify FE ĐẠT, coverage file đổi đạt.
- Lưu ý cho orchestrator: `plan/mongo_redis_connect.md` dòng 239, 245, 247, 311, 361, 387 vẫn ghi "không sửa `useTableEdits.ts`"/`commitDoc` gọi `edit.onSetCell`; chưa ghi Q42=A → cập nhật plan để checklist dòng 387 không bị verifier báo FAIL. `verify/mongo_redis_connect/scenario.md` chưa có VF-MRC-22/23.
- Cần cập nhật CLAUDE.md: không.
- Kết luận: ĐẠT (không còn mã từ medium trở lên; điều kiện: bảng verifier song song không có FAIL do thay đổi này).
<!-- end -->
