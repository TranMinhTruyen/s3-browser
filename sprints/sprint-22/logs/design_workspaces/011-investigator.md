# Điều tra bổ sung — C1 (nút bỏ/huỷ: `ds-quiet` vs đỏ) — 2026-12-21

## 1. Nút liên quan (hiện trạng)
| Nút | Vị trí | Hiện tại | Plan |
|---|---|---|---|
| cancelAll | frontend/src/pages/s3/transfer/TransferPanel.tsx:30 | `ActionIcon variant="subtle" color="red" size="md"` | F3.4: `ds-quiet` |
| cancel (hàng) | frontend/src/pages/s3/transfer/TransferRow.tsx:63 | `variant="subtle" color="red"` | F3.4: `ds-quiet` (reviewer: nên trung tính) |
| remove | frontend/src/pages/s3/modals/upload/UploadFileList.tsx:149 | `size="sm" variant="subtle" color="red"` | F3.5: `ds-quiet`, đỏ khi bỏ file |
| clear | frontend/src/pages/s3/modals/connect/fields/FilePathField.tsx:65-66 | `variant="subtle" color="red"` | F3.5: `ds-quiet`, đỏ khi bỏ file |
| removeSelected | UploadPickerModal.tsx:278 | `color="red"` (light, F3.6) | F3.6 đã chốt `light red`; không thuộc C1 |
| AuthOidcFields.tsx:187 | không phải nút xoá trường: là `Button ds-pill outline` "oidcCancel" | Plan F3.5 ghi sai dòng/đối tượng; không có ActionIcon xoá trường ở đây (chưa xác minh trường khác trong file: grep `ActionIcon` không chạy) |

## 2. Định nghĩa hiện tại
- `.ds-quiet.ds-quiet` (design.css:292-295): `background-color: transparent; color: var(--ds-ink)` (specificity 2 class → đè `color="red"` của Mantine).
- Hover design.css:301-303: nền `color-mix(--ds-ink 8%)`. Disabled :297. Pressed :305 (accent).
- Trong `.ds-nav` bị ghi đè thành ink của nav (:223-237).
- Token danger có sẵn: `--ds-danger` (design.css:57 sáng, :74 tối), dùng ở :179,:184,:194.
- Tiền lệ biến thể đỏ trên `ds-quiet`: WindowControls.module.css:2-5 (hover đỏ nền `--mantine-color-red-filled`, chữ trắng, selector `.close.close.close:global(.ds-quiet):hover`).
- Quy ước: docs/conventions/frontend-ui.md:24 — nút icon ngoài thanh công cụ dùng `ds-quiet`; chỉ nói "xoá đỏ" cho thanh công cụ `.ds-bar`, không nói gì cho nút bỏ trong hàng/ô nhập. plan.md:71 `ds-quiet` cho hàng danh sách/ô nhập; không dòng nào trong plan.md ghi "đỏ" cho chúng (đỏ chỉ ở plan/design_workspaces.md:73).
- Nơi dùng `ds-quiet` khác trong s3: không có (grep pages/s3 không thấy `ds-quiet`); dùng ở ComboboxClearButton.tsx:28, SearchInput.tsx:59 (nút clear trung tính = tiền lệ cho ô nhập), DbProfileItem.tsx:109.

## 3. Test sẵn có
- Không có assert `data-variant`/màu của 4 nút trong test TransferPanel/TransferRow/UploadFileList/FilePathField (grep `data-variant|subtle|danger`: chỉ UploadFileList.test.tsx:106-107 là Badge, :262 `--ds-danger` là màu khác). Phương án B/C không buộc sửa assert hiện có; chỉ cần thêm test cho class/attr mới. (Reviewer 010:38 giả định có assert; không thấy.)

## 4. Dữ kiện theo phương án (không chọn)
- A: không đổi code 4 nút, chỉ ghi ngoại lệ vào plan §4/F3. Nền hover kiểu subtle (khác `ds-quiet` hàng xóm); `color="red"` dùng palette Mantine, không phải `--ds-danger`.
- B: thêm `className="ds-quiet"`, bỏ `variant`/`color`. 4 nút thành ink; mất tín hiệu "bỏ/huỷ". Khớp plan.md:71 và SearchInput/ComboboxClearButton.
- C: thêm vào design.css rule mới (ví dụ `.ds-quiet.ds-quiet[data-danger]` màu `--ds-danger`, hover nền `color-mix(--ds-danger …)`), 4 nút thêm `ds-quiet` + `data-danger`. Cần sửa design.css (+ có thể frontend-ui.md:24 do người dùng cập nhật theo CLAUDE.md §4.7) và test mới cho thuộc tính. Cùng hướng với tiền lệ WindowControls.module.css. `--ds-danger` có sẵn cả hai theme nên không cần token mới.
- Lưu ý chung: reviewer ghi TransferRow/TransferPanel "theo plan trung tính" nhưng F3.4 không nói rõ; F3.5 mới nói "đỏ khi bỏ file" (UploadFileList, FilePathField). Hai nhóm có thể chọn khác nhau (ví dụ cancel transfer trung tính, bỏ file đỏ).
