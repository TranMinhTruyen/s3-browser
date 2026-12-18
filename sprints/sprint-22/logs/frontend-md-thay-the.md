# Đoạn thay thế cho docs/conventions/frontend.md (R1)

Do planner soạn, theo Q1 = Đen. Người dùng tự dán trước khi code R1 (agent không sửa file quy ước). Số dòng tính theo bản hiện tại.

**Dòng 34**: thay phần trong ngoặc "ngoại lệ":

```markdown
(ngoại lệ: màu lưu như dữ liệu, ví dụ màu profile do user chọn)
```

**Dòng 46**: thay cả dòng:

```markdown
- Modal: header dùng component chung trong `components/modals` (icon và tiêu đề cùng một hàng, căn giữa, tiêu đề dài thì cắt có tooltip), không tự định vị tiêu đề trong từng modal. Footer đặt nút Huỷ bên **trái**, các nút hành động (Reset, Apply, Save, OK, Upload, ...) bên **phải**, dùng `<Group p="0.5rem" justify="space-between" wrap="nowrap">` để không nhảy layout khi đổi ngôn ngữ/font. Phần thân modal có form/nội dung chính thì bọc trong `<Paper withBorder>` giống `UploadPickerModal`.
```

**Dòng 48–50**: thay tiêu đề mục và đoạn mở đầu:

```markdown
## Thiết kế giao diện

Mọi cửa sổ (S3, SQL, Settings, ERD) theo ngôn ngữ thiết kế trong `.claude/skills/design/SKILL.md`, qua CSS chung `frontend/src/common/theme/design.css`. Màn hình mẫu: `pages/erd/`.
```

**Dòng 52**: thay cả dòng:

```markdown
- `design.css` import một lần ở `main.tsx`, dùng cho mọi cửa sổ; component không tự import. File này đổi biến Mantine (màu, bo góc, bóng) nên component dùng chung tự theo, không cần style riêng.
```

**Dòng 57–59**: thay cả ba dòng:

```markdown
- Nút chính trong hộp thoại: `className="ds-pill" variant="filled"`; thao tác phá huỷ (xoá...) thêm `color="red"`. Nút Huỷ: `className="ds-pill" variant="outline"`, bên trái, **không** `color="red"`. Nút trên thanh công cụ (`.ds-bar`): `ActionIcon` mặc định (variant `light`, icon cỡ mặc định, `Group gap="xs"`), kể cả hành động chính; nút xoá giữ màu đỏ; nút bật một chế độ thì `variant="filled"` khi đang bật. Nút icon ở chỗ khác (thanh nổi, ô nhập, dải tab, nút đóng hộp thoại): `className="ds-quiet"`.
- Thanh tiêu đề (`.ds-nav`) của mọi cửa sổ: nền đen, chữ và nút trung tính như `global-nav` trong `SKILL.md`, ở cả theme sáng và tối.
- Màu mang nghĩa trạng thái (đã kết nối, lỗi, cảnh báo, hàng thêm/sửa/xoá) dùng biến Mantine `green`/`red`/`yellow`; không dùng màu ngoài màu nhấn để trang trí.
```
