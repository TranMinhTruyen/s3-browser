# 014 react-frontend (vòng sửa 1)
Thiết kế: chỉ đổi CSS và className, không thêm logic; selector ghép `.<trạng thái>.selected` đặt sau rule trạng thái; `[data-danger]` trong design.css đặt trước rule disabled.
- F3.4: TransferPanel cancelAll, TransferRow cancel -> `className="ds-quiet"`.
- F3.5: UploadFileList remove, FilePathField clear -> `ds-quiet` + `data-danger`; design.css thêm rule `[data-danger]` (màu danger, hover 10%).
- B1: DataGrid.module.css thêm `.rowNew/.rowEdited/.rowDeleted/.cellEdited` + `.selected`; sửa comment `.selected`.
- Q1: xoá `.index.selected`. C2: `.rowDeleted` 14%. C3: MongoTree `.key` color ink. C4: `.valueEditing` outline `--ds-accent`.
- Q2: chưa xác minh bằng mắt (SqlTabDetail `.handle` border-block 1px); không đổi, để verifier xem trong VF.
- Kiểm: biome sạch; vitest related 22 file 505/505 PASS; s3b-check verify fe ĐẠT.
- B1 cần Playwright VF-DSW-04 (jsdom không tính cascade). Chưa xem tay 3 cỡ giao diện.
