# react-frontend — SP-21/mongo_redis_connect — R10 sửa theo review vòng 3 (026) — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: 026-code-reviewer.md
## Tiến độ
- B4: MongoGrid `onClickToggle` focus scrollRef trước `onToggleColumn`; effect `onEndReached` bỏ qua khi `editing`.
- P1 (Q42=A): `useTableEdits.setCellValues(values, col)`; `TableDataView` → prop `onSetDocs`; `MongoDocumentView` → `useMongoDocs({onSetDocs})`; `commitDocs` gom Map, gọi một lần ở apply/addField/removeFields.
- P2: `editedCache` theo chỉ số hàng `{raw, doc}`.
- B5: `pinnedRange.ts` (withPinned dùng chung), MongoTree ghim node đang sửa bằng `rangeExtractor`.
- Q8 bỏ fragment TableDataView; Q9 bỏ nhánh `if (error)` ở `onSetCells`.
- C2: thêm VF-MRC-22 (3 cỡ), VF-MRC-23 (B4, B5) vào verify.spec.mts; `bun run e2e:build`; VF-MRC-14..23 PASS. Ảnh: sprints/sprint-21/verify/mongo_redis_connect/out/VF-MRC-22-{small,medium,large}-{form,remove,cell}.png, VF-MRC-23-b4.png.
- Lệnh: biome check --write; s3b-check verify --only fe --skip-tests (chỉ FAIL "File FE đổi có test" cho pinnedRange.ts, chờ react-tester).
## Cần xử lý
- Không có.
## Kết quả
- C2 đo 14/16/18px: form thêm field cao ≤ 28/32/36px, trọn trong hàng, không tràn ngang cây, khung 600px nút Cancel còn trong khung; nút trong ô `_id` hẹp nhất nằm trọn trong ô; nút xoá field nằm trong hàng, cột kiểu không dịch. Không lỗi hiển thị, không sửa CSS.
