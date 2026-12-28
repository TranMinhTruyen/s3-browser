# 012 planner — vướng mắc C1 (design_workspaces)

Trạng thái: SẴN SÀNG

Đầu vào: `010-code-reviewer.md` (C1, B1), `011-investigator.md`.

## Nguyên nhân
Plan sai so với code: F3.4–F3.5 vừa yêu cầu `ds-quiet` vừa yêu cầu đỏ cho nút bỏ file, nhưng `.ds-quiet.ds-quiet` (`design.css:292-295`) ép `color: var(--ds-ink)` nên đè `color="red"`. F3.5 còn trỏ nhầm `AuthOidcFields.tsx:187` (đó là nút Huỷ `ds-pill outline`, không phải nút xoá trường).

## Hướng đã chọn (tự quyết, tách theo nhóm)
- Nút huỷ transfer (`TransferPanel.tsx:30`, `TransferRow.tsx:63`): `ds-quiet` trung tính, đúng F3.4 và `plan.md` §4.
- Nút bỏ file (`UploadFileList.tsx:149`, `FilePathField.tsx:65-66`): `ds-quiet` + `data-danger`; `design.css` thêm rule `[data-danger]` màu `--ds-danger` (đặt trước rule disabled) và hover nền `--ds-danger` 10%.
- Lý do: giữ đúng cả hai điều đã duyệt (kiểu `ds-quiet` của §4 và "đỏ khi bỏ file" của F3.5); không thêm phụ thuộc; token `--ds-danger` có sẵn ở hai theme; có tiền lệ `WindowControls.module.css:2-5`. Phương án A (subtle đỏ) trái §4 và `frontend-ui.md:24`; B (ink thuần) bỏ mất "đỏ khi bỏ file" đã duyệt.
- Không có ngoại lệ với §4. `plan.md` §4 ghi thêm biến thể `data-danger`; §8 gợi ý bổ sung `frontend-ui.md:24`.

## Mã đã cập nhật
- `plan/design_workspaces.md`: Quyết định kỹ thuật (thêm dòng C1); F3 thêm `design.css` vào file, "Còn phải làm", bước 4, bước 5 (bỏ AuthOidcFields); F4 bước 2 nêu vùng chọn trên hàng/ô có trạng thái (B1, giữ RG-F4-01); Case mới thêm 2 dòng F3; VF-DSW-04 thêm kiểm vùng chọn trên hàng mới/ô đã sửa; Checklist review thêm 1 dòng.
- `plan.md` §4 dòng "Nút icon ở chỗ khác", §8.
- `plan/history.md` một dòng.

## Agent cần giao lại
1. react-tester: 2 dòng F3 mới trong bảng Case mới (đỏ trước).
2. react-frontend: F3 bước 4–5 (4 nút + `design.css`), cùng B1, Q1, C2, C3, C4, Q2 của review 010.
3. e2e-writer: cập nhật VF-DSW-04 (vùng chọn trên hàng mới và ô đã sửa khác màu lúc chưa chọn).
4. verifier rồi code-reviewer vòng 2.
