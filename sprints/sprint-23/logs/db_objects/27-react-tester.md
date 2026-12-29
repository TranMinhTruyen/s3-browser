# react-tester — SP-23/db_objects — V3-1 (F3 b4, viết trước) — vòng sửa sau review 3 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/25-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho react-frontend (V3-1): `countTableRows` ([dbObjectSource.ts](frontend/src/pages/sql/utils/dbObjectSource.ts)) làm `?? null` nên thành công thiếu `body` (`undefined`, Go `omitempty` bỏ số 0) bị coi như lỗi.
  - Mong đợi: `undefined` -> `0`, ô số dòng hiện `0` (cả khi ước lượng là null hay số cũ); `null` (lỗi/huỷ) giữ `null`, ô giữ giá trị cũ.
  - Thực tế: ô vẫn hiện `—` hoặc số ước lượng cũ.
  - Tiêu chí xong: 3 test FAIL dưới đây PASS, các test còn lại vẫn PASS. Không đổi `Output` dùng chung.

## Kết quả
### Test viết trước
File dưới `frontend/src/test/pages/sql/`.

| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `utils/dbObjectSource.scope.test.ts` / countTableRows after a successful answer whose zero body was omitted | V3-1, F3 b2 | FAIL mới |
| `utils/dbObjectSource.scope.test.ts` / countTableRows after a failed or cancelled call | V3-1 hồi quy | PASS cũ |
| `components/objects/ObjectsView.count.test.tsx` / shows 0 for an empty table with no estimate ... | V3-1, F3 b4 | FAIL mới |
| `components/objects/ObjectsView.count.test.tsx` / shows 0 for an empty table with a stale estimate ... | V3-1, F3 b4 | FAIL mới |
| `components/objects/ObjectsView.count.test.tsx` / keeps the previous value ... a failed answer without result and body | V3-1 hồi quy | PASS cũ |
| `components/objects/ObjectsView.count.test.tsx` / keeps the previous value ... a rejected call | V3-1 hồi quy | PASS cũ |
| `components/objects/ObjectsView.count.test.tsx` / keeps the previous value ... a cancelled count answers late | V3-1 hồi quy | PASS cũ |

- Chạy hẹp 2 file trên và `hooks/useTableStats.test.ts`: 3 FAIL, 27 PASS. Console: không thấy warning/error của React.
- `ObjectsView.count.test.tsx` dùng `callIPC` thật, chỉ giả binding (đúng JSON Go gửi).
- `biome check --write` trên 2 file: không sửa gì; exit 1 do `biome.json` khai schema 2.6.11 còn CLI 2.6.12 (có sẵn, không thuộc thay đổi này).
- Không chạy `s3b-check verify` (pha viết trước); `--base 03088558` dùng cho lần kiểm đầy đủ sau.

### File test sửa / tạo mới
- Tạo: `frontend/src/test/pages/sql/components/objects/ObjectsView.count.test.tsx`
- Sửa (chỉ thêm case): `frontend/src/test/pages/sql/utils/dbObjectSource.scope.test.ts`
