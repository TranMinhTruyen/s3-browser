# code-reviewer — SP-22/sql_editor_tools — B1, F1, F2, F3, RG-* — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: 005-react-tester.md, 006-go-backend.md, 007-react-frontend.md, 008-e2e-writer.md
- Tiếp tục từ: không có

## Cần xử lý
Mã `B1` dưới đây là mã phát hiện của review, không phải task B1 của plan.

### B1 [high] Ctrl+Space ngay sau `,` trong object (không có dấu cách) gợi ý sai hàm giá trị
- Vị trí: [editorCompletions.ts:118](frontend/src/pages/sql/utils/editorCompletions.ts#L118), hàm `explicitCompletions`
- Vấn đề: lệch plan F2 bước 4 ("sau `,` trong object không gợi ý"). Điều kiện loại chỉ so `node.name === 'ObjectExpression'`. Khi con trỏ sát dấu phẩy, `resolveInner(pos, -1)` trả node `,` (cha mới là `ObjectExpression`), nên nhánh loại không chạy. Đã xác minh bằng script gọi thẳng hàm.
- Kịch bản: gõ `db.users.find({ a: 1,` rồi Ctrl+Space → hiện 7 hàm (`ObjectId`, `ISODate`...) ở chỗ chờ tên khoá; chọn thì ra câu lệnh sai cú pháp. Thêm một dấu cách sau phẩy thì đúng (không gợi ý).
- Phương án sửa:
  1. Trong `explicitCompletions`, xét node cha khi node là dấu phẩy:
  ```ts
  // trước
  // Sau `,` ngay trong object là chỗ chờ tên khóa, không phải giá trị.
  const awaitsValue = /[([:,]$/.test(head) && !(head.endsWith(',') && node.name === 'ObjectExpression');
  // sau
  // Sau `,` ngay trong object là chỗ chờ tên khóa; con trỏ sát dấu phẩy thì node là chính dấu đó.
  const owner = node.name === ',' ? node.parent : node;
  const awaitsValue = /[([:,]$/.test(head) && !(head.endsWith(',') && owner?.name === 'ObjectExpression');
  ```
  Giữ nguyên `isInDbArgs(context.state, node)`. Đã kiểm trên cây cú pháp: phẩy trong mảng có cha `ArrayExpression`, giữa đối số có cha `ArgList`, nên hai chỗ này vẫn gợi ý.
- Test cần thêm: `frontend/src/test/pages/sql/utils/editorCompletions.explicit.test.ts`
  - Nhóm `gives nothing on Ctrl+Space in %s`, kỳ vọng `null` (phải đỏ trước khi sửa): `db.users.find({ a: 1,|`, `db.users.find({ a: 1,| })`, `db.users.find({ a: { b: 1,|`.
  - Nhóm `offers the value functions %s with nothing typed`, kỳ vọng `VALUE_FUNCTIONS` và `from === pos` (đã xanh, giữ hành vi): `db.users.find({ a: { $in: [1,|] } })`, `db.users.find({},|)`.
- Tiêu chí xong: 5 case trên và toàn bộ test `editorCompletions*` hiện có đều pass; không sửa case cũ.
- Agent sửa: `react-tester` (test tái hiện) → `react-frontend`

**Kế hoạch sửa**
```
1. react-tester: tái hiện B1 → react-frontend: B1
Báo cho planner trước: không có
Cần người dùng quyết trước: không có
```

## Kết quả
| Task / RG | Kết quả đọc code và test |
|---|---|
| B1 (Go), RG-B1-* | Khớp plan; `save` giữ cỡ chữ đang lưu, giá trị ngoài 8–32 bị từ chối; test assert đủ kỳ vọng cũ |
| F1, RG-F1-* | Khớp; Run và ô chọn DB khoá khi chưa kết nối, `run` cảnh báo rồi return trước mọi đổi state; nút Connect và navbar giữ hành vi cũ |
| F2, RG-F2-* | Khớp trừ phát hiện B1; gõ thường không đổi |
| F3, RG-F3-* | Khớp; listener wheel có gỡ, timer lưu dùng chung, đủ key ở 7 locale |

- `SqlTabActionBar` là hàm cũ dài được thêm quá 10 dòng: plan F3 bước 7 yêu cầu hai nút, lý do ở log 007 hợp lý, không báo lỗi.
- Test cũ bị sửa nằm trong danh sách plan cho phép.
- Lệnh tôi đã chạy: `go test` của `internal/modules/setting` và `internal/handlers` đạt; vitest `pages/sql`, `common/stores`, `components/modals/setting` 2065/2065 đạt; `biome check src/pages/sql src/common` đạt.
- Chưa kiểm được: kiểu TypeScript (`npx tsc` không chạy được vì không tìm thấy trình biên dịch, dựa vào `verifier`); e2e chưa chạy; chưa xem tay toolbar ở 3 cỡ UI và với tên encoding dài nhất ở 1024px.
- Vấn đề có sẵn: không có
- Cần cập nhật CLAUDE.md: không có

**Kết luận**: CHƯA ĐẠT — chặn bởi B1
