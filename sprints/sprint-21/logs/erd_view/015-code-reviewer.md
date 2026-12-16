# code-reviewer — SP-21/erd_view — kiểm mã 012 và lưới nền ERD — vòng 2 — 2026-12-15
- Trạng thái: XONG, kết luận ĐẠT
- Phản hồi log: 012-code-reviewer.md, 007 (Sửa thêm), 013-rust-tester.md, 014-react-tester.md

## Cần xử lý
Không có phát hiện mới.

```
B1: đã sửa đúng
B2: đã sửa đúng
B3: đã sửa đúng
B4: đã sửa đúng
Q1: đã sửa đúng
B5: không sửa (low, chủ ý, không chặn)
```

## Kết quả
- Phạm vi: chỉ các hunk khác nhau giữa `review-1.diff` và `review-2.diff`. Không chạy lại `s3b-check` và Playwright theo yêu cầu.
- B1 `erdStore.load`: `keepLayout` gồm `keepPositions`, `rootPx` không đổi và mọi bảng đã có vị trí; dùng chung cho việc bỏ qua ELK và giữ `viewport`. Test phủ cả bảng mới và đổi cỡ.
- B2 `sqlite/schema.rs`: tìm bảng đích qua `HashMap` dựng một lần, đổi tên bảng và cột về tên thật; đích không tồn tại thì giữ nguyên chữ đã viết. `toEdges` bỏ cặp không có cột đích, nhãn vẫn ở cặp đầu. 5 test Rust assert đúng giá trị, gồm PK nhiều cột và tự tham chiếu.
- B3 `isSameFk`: so cột nguồn, cột đích (cho phép rỗng) và bảng đích dạng `bảng` hoặc `schema.bảng`. Test có hai khoá cùng cột khác bảng đích và bảng trùng tên ở schema khác.
- B4 `storedFkName`: chỉ cắt 63 byte với `postgres`, không cắt giữa ký tự; MySQL thiếu khoá ngoại vẫn cảnh báo.
- Q1: `erd.name` đã xoá ở cả 7 ngôn ngữ.
- `ErdGrid`: hai `Background` có `id` khác nhau nên pattern SVG không trùng; selector zoom trả boolean nên kéo hay zoom chỉ render lại `ErdGrid` khi qua ngưỡng 0.3; nền trong suốt để hai lớp không che nhau, màu nền lấy từ khung `main` của `ErdApp`. Token `--ds-grid*` có ở cả theme sáng và tối.
- `proOptions` là hằng ngoài component; `@xyflow/react` giấy phép MIT. CSS của dòng chữ React Flow đã bỏ cùng lúc, không để lại style thừa.
- Còn mở ngoài review: VF-ERD-11 (người dùng kiểm tay); Go `-race` chưa chạy được trên máy này. Log 013 và 014 ghi có lần chạy fail (013 không rõ test nào; 014 là timeout khi máy bận), chạy lại đều đạt; bên gọi xác nhận `s3b-check --require-db` đã ĐẠT trên code này.
- Kết luận: ĐẠT.
<!-- end -->
