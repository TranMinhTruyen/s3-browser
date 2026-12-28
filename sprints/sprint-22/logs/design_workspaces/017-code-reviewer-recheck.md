# 017 code-reviewer-recheck — review vòng 2 (design_workspaces)

Trạng thái: ĐẠT

Phạm vi: diff-của-diff `review-1.diff` -> `review-2.diff` (337 dòng, nhỏ hơn diff vòng 1). Hunk mới: design.css (`data-danger`), DataGrid.module.css, MongoTree.module.css, 4 nút (TransferPanel, TransferRow, UploadFileList, FilePathField) và 4 file test. Không có "không sửa".

## Cần xử lý

### 0. Lỗi cũ
- B1: đã sửa đúng (`.rowNew/.rowEdited/.rowDeleted/.cellEdited.selected` đặt sau các rule trạng thái, specificity cao hơn, trộn accent 12% lên đúng màu trạng thái; comment `.selected` đã sửa)
- C1: đã sửa đúng (theo 012-planner: 2 nút huỷ transfer là `ds-quiet` trung tính; 2 nút bỏ file là `ds-quiet` + `data-danger`)
- Q1: đã sửa đúng (rule `.index.selected` đã xoá)
- C2: đã sửa đúng (`.rowDeleted` 14%)
- C3: đã sửa đúng (`.key` có `color: var(--ds-ink)`)
- C4: đã sửa đúng (`.valueEditing` outline `--ds-accent`)
- Q2: chưa sửa (hunk không chạm `SqlTabDetail.module.css .handle`; mục "chưa xác minh", để verifier kiểm bằng mắt)

### 1. Lỗi mới
Không có.

### 2. Low
- Q2 [low, chưa xác minh] còn mở như vòng 1, không chặn.

## Kết quả

### 3. Đã kiểm, ổn
- `design.css`: rule `[data-danger]` đặt trước rule `:is(:disabled,[data-disabled])` cùng specificity (0,3,0) nên disabled vẫn thắng (nút clear khi `!path` hiện màu line); hover danger đặt sau hover chung nên thắng; token `--ds-danger` có sẵn.
- Test mới (FilePathField, UploadFileList, TransferPanel, TransferRow) assert đúng `ds-quiet` và có/không có `data-danger`, khớp quyết định C1.
- Kế hoạch sửa: không còn việc nào mở ngoài Q2 (low).

Kết luận: ĐẠT
