# react-tester — SP-22/design_base — T1, T2, T3 — vòng 1 — 2026-12-21
- Trạng thái: XONG
- Phản hồi log: 045-code-reviewer.md
- Tiếp tục từ: không có

## Đã làm
- T1 (RG-F3-01): assert `getByRole('dialog', { name })` ở `ModalHeader.test.tsx` (2 chỗ: case đầu thêm assert, case mới có icon) và 1 case mới "names the dialog after its title" trong suite của 19 modal (DateTimePicker 3 kiểu, DbProfile 3 chế độ qua it.each). Tổng 25 case mới + 1 assert thêm vào case cũ.
- T2 (RG-F2-02): 1 case mới trong `MainLayout.test.tsx` (S3 -> SQL -> S3, node tải xuống/tải lên giữ nguyên identity và visible).
- T3 (F5.5): 2 case ĐỎ trong `UpdateSection.test.tsx`.

## Kết quả lệnh
- vitest 21 file (trừ UpdateSection): 541 pass, 0 fail.
- UpdateSection: 11 pass, 2 fail (đỏ đúng chủ ý). Lý do: `expect(element).toHaveClass("ds-pill")` ở nút "Check for updates" (case 1) và "Update now" (case 2) — thiếu class, không phải lỗi query.
- biome check, oxlint, tsc --noEmit: sạch.

## Kiểm tra bắt lỗi
Lập luận (không sửa code app): `name` của dialog đến từ `aria-labelledby` của `Modal.Title`; đổi sang `Title` thì name rỗng, assert `{ name }` đỏ. Case MainLayout so identity node sau hai lần đổi mode: bọc cửa sổ tiến độ bằng `mode === 'S3'` sẽ unmount và case đỏ. Chưa thử đột biến thật trên code app theo yêu cầu.

## Lệch so với danh sách
- `ConfirmModal`: case dùng `type: 'info'` nên tên dialog là "Info".
- `ConnectModal`, `CreateForeignKeyModal`, `SettingModal`... đúng như danh sách.

## Lỗi cho react-frontend
- UpdateSection.tsx: nút "Check for updates", "Download", "Update now" chưa có `ds-pill` + variant theo F5.5 (2 case T3 đỏ).

## T4
- Tạo `frontend/src/test/components/modals/modalLayout.test.ts` (1 case `MODAL_CHROME_HEIGHT` dạng rem và >= 98px). vitest pass, biome, oxlint, tsc sạch.
