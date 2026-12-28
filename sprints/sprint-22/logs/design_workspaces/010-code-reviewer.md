# 010 code-reviewer — review vòng 1 (design_workspaces)

Trạng thái: KHÔNG ĐẠT

Phạm vi: `review-1.diff` (F1–F5, RG-F3-03). Bỏ qua `.claude/settings.json`, `.codex/agents/*.toml`. `tintedColor.ts` và `tintedColor.test.ts` bị xoá, khớp plan.

## Cần xử lý

### 0. Lỗi cũ
Không có (vòng 1).

### 1. Lỗi

**B1 [high] DataGrid: chọn hàng mới/sửa/xoá hoặc ô đã sửa thì không thấy vùng chọn (phá RG-F4-01)**
- Vị trí: `frontend/src/components/display/dataGrid/DataGrid.module.css`, gồm `.selected` và các rule `.rowNew`, `.rowEdited`, `.rowDeleted`, `.cellEdited` khai báo sau nó. Class được ghép ở `DataGrid.tsx:337-409`.
- Vấn đề: trước đây `.selected` là `background-image: linear-gradient(...)`, tức một lớp phủ nằm trên `background-color` của trạng thái, nên thấy cả hai. Nay `.selected` là `background-color: color-mix(accent 12%)`, cùng specificity (một class) với các rule trạng thái. Các rule trạng thái đứng sau nên thắng, và màu chọn biến mất.
- Kịch bản: thêm một hàng (hàng có `.rowNew`) rồi bấm số hàng để chọn (`sel.kind === 'row'`): hàng vẫn chỉ có nền xanh, không có dấu hiệu đang chọn. Tương tự khi sửa một ô (`.cellEdited`) rồi kéo chọn vùng chứa ô đó: ô vẫn vàng, không có accent.
- Phương án sửa (giữ plan, không gradient): thêm selector ghép đặt **sau** các rule trạng thái, trộn accent lên màu trạng thái:
  ```css
  .rowNew.selected { background-color: color-mix(in srgb, var(--ds-accent) 12%, color-mix(in srgb, var(--mantine-color-green-filled) 14%, transparent)); }
  .rowEdited.selected { background-color: color-mix(in srgb, var(--ds-accent) 12%, color-mix(in srgb, var(--mantine-color-yellow-filled) 14%, transparent)); }
  .rowDeleted.selected { background-color: color-mix(in srgb, var(--ds-accent) 12%, color-mix(in srgb, var(--mantine-color-red-filled) 14%, transparent)); }
  .cellEdited.selected { background-color: color-mix(in srgb, var(--ds-accent) 12%, color-mix(in srgb, var(--mantine-color-yellow-filled) 30%, transparent)); }
  ```
  Đồng thời sửa comment của `.selected`, vì nó vẫn ghi "lớp phủ" trong khi không còn đúng.
- Test cần thêm/sửa: jsdom không tính cascade nên không có unit test. Kiểm bằng Playwright VF-DSW-04: chụp hàng `.rowNew` cùng `.selected` và ô `.cellEdited` cùng `.selected`, rồi so `getComputedStyle(...).backgroundColor` với màu khi chưa chọn; hai giá trị phải khác nhau.
- Tiêu chí xong: ở cả theme sáng và tối, một hàng hoặc ô vừa có trạng thái vừa được chọn hiện màu khác với khi chỉ có trạng thái. `s3b-check verify --only fe` ĐẠT.
- Agent sửa: react-frontend.

**C1 [medium] Nút bỏ/huỷ trong hàng và ô nhập dùng `variant="subtle" color="red"` thay vì `ds-quiet` (lệch F3 bước 4–5). Báo cho planner**
- Vị trí: `TransferPanel.tsx` (nút cancelAll), `TransferRow.tsx` (nút cancel), `UploadFileList.tsx` (nút remove), `FilePathField.tsx` (nút clear).
- Vấn đề: plan F3 bước 4–5 và `plan.md` §4 yêu cầu nút icon trong hàng và ô nhập dùng `ds-quiet`, "đỏ khi là thao tác bỏ file". Nhưng `.ds-quiet.ds-quiet` ép `color: var(--ds-ink)` nên đè mất `color="red"`. Hai yêu cầu này không thể cùng đúng. Agent đã tự chọn `subtle` + đỏ mà không ghi vào phần Thiết kế (002). Ngoài ra, nút huỷ transfer (TransferRow, TransferPanel) theo plan là trung tính, nhưng trong code vẫn để đỏ.
- Kịch bản: các nút này có nền hover kiểu Mantine subtle, khác các nút `ds-quiet` cạnh đó (ví dụ chevron của DbProfileItem), nên không nhất quán với bảng kiểu chung.
- Báo cho planner. Cần người dùng quyết:
  - (A) Chấp nhận `variant="subtle" color="red"` cho thao tác bỏ hoặc huỷ, rồi ghi lại vào plan §4 như một ngoại lệ của `ds-quiet` (Recommended).
  - (B) Dùng `ds-quiet` thuần (màu ink) cho mọi nút trong hàng và ô nhập, kể cả nút bỏ hoặc huỷ.
  - (C) Thêm biến thể `ds-quiet` màu danger vào `design.css` (ví dụ `.ds-quiet[data-danger]` dùng `--ds-danger`) và áp cho 4 nút trên.
- Test cần thêm/sửa: theo phương án được chọn. Với (B) hoặc (C), react-tester sửa các assert về `data-variant` và màu của 4 nút.
- Tiêu chí xong: plan ghi rõ phương án; code của 4 nút khớp với phương án đó.
- Agent sửa: planner quyết, sau đó react-tester và react-frontend làm.

### 2. Low
- Q1 [low] `DataGrid.module.css`: rule `.index.selected` là CSS chết, vì ô index không bao giờ nhận `.selected` (`DataGrid.tsx`). Xoá rule này → react-frontend.
- C2 [low] `DataGrid.module.css`: `.rowDeleted` dùng 12% trong khi plan ghi 14% cho cả new/edited/deleted. Đổi sang 14% → react-frontend.
- C3 [low] `MongoTree.module.css`: `.key` chưa đặt màu `var(--ds-ink)` như F4 bước 3 yêu cầu. Thêm `color: var(--ds-ink)` → react-frontend.
- C4 [low] `MongoTree.module.css`: `.valueEditing` vẫn dùng outline `--mantine-primary-color-filled`, trong khi DataGrid dùng `--ds-accent`. Đổi sang `var(--ds-accent)` → react-frontend.
- Q2 [low, chưa xác minh] `SqlTabDetail.module.css .handle`: dùng `box-sizing: border-box` cộng `border-block: 1px` trên handle Splitter có flex-basis mặc định 0.125rem. Hai viền 1px chiếm hết bề dày, nên nền handle không còn thấy và handle hiện thành một vạch hairline 2px. Nếu đúng ý thiết kế thì giữ; nếu không thì dùng một viền (`border-top`) → react-frontend kiểm bằng mắt khi chạy VF.

## Kết quả

### 3. Đã kiểm, ổn
- Mọi token `--ds-*` mà diff dùng đều có trong `design.css`.
- `EmptyState` khớp hợp đồng (kiểu error có `TriangleAlert` và màu error) và có 3 case test. Đã áp đúng 5 nơi.
- F1: thẻ profile có vạch trái `0.25rem` dùng `--profile-color`, bỏ hàm tính màu, chữ dùng `--ds-ink`; `tintedColor` đã bị xoá.
- F2 khớp plan (DbTreeRow `ds-row`, icon muted, opacity khi chưa ready).
- RG-F3-03: các test cũ (chưa chọn thì disabled; bỏ 2/3 file còn `0/2 files`) cùng case mới cho light đỏ đều assert đúng kỳ vọng; UploadPickerModal dùng `color="red" variant="light"`.
- Checklist: chiều cao hàng 88/68/32/28/TAB_HEIGHT không đổi; item ảo vẫn `memo`; không có backdrop-filter hay box-shadow trong hàng/ô (`ds-float` chỉ dùng ở FindReplacePanel, đúng plan); không đổi hook, store, IPC hay nội dung chữ.
- Các file plan liệt kê nhưng không đổi (nhóm nút header, navbar, StatusDot, BucketItem, DeleteKeyList, DataGrid.tsx, MongoGrid.tsx, MongoTree.tsx): 002 giải thích là vốn đã khớp, chấp nhận.
- AuthOidcFields:187 trong plan trỏ vào nút huỷ OIDC chứ không phải nút xoá trường; tham chiếu dòng đã cũ, không phải lỗi.

### Kế hoạch sửa
1. Planner quyết C1 (Cần người dùng quyết, A/B/C) rồi cập nhật plan §4 và F3.
2. react-frontend sửa B1, Q1, C2, C3, C4, Q2. Nếu C1 chọn B hoặc C thì react-tester sửa test trước, sau đó react-frontend sửa 4 nút.
3. Verifier chạy VF-DSW-04 để xác nhận B1.

Kết luận: KHÔNG ĐẠT
