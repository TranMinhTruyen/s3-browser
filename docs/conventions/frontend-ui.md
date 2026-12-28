# Frontend UI: kích thước, design system, modal

`react-frontend` đọc (và `code-reviewer*` với diff UI). Luật trong `frontend.md` vẫn áp dụng.

## Kích thước rem
Tỷ lệ UI (Settings nhỏ/vừa/lớn = font-size của `<html>` 14/16/18px). Quy đổi theo 16px (`8px` → `0.5rem`).
- Prop Mantine (`p`, `gap`, `w`, `h`, `miw`, `size`...): chuỗi rem (`p="0.5rem"`), không dùng `"8px"` hay số. Token (`xs`...) chỉ khi đúng chính xác (spacing xs 10, sm 12, md 16, lg 20, xl 32px).
- CSS module và `style={{}}`: rem.
- Ngoại lệ px: border/outline/`outline-offset` (1–2px); px của virtualizer (`estimateSize`, gap) = hằng px × `useUiScale()` rồi `Math.round`, kèm `useRemeasureOnScale`; px đo được (`useElementSize`, ResizeObserver) không đưa vào prop kích thước của Mantine (bị nhân tỷ lệ hai lần): dùng `style` hoặc `calc(<rem> + <N>px)`.
- Icon lucide: không có `size` → `LucideProvider` (`1.5rem`, `main.tsx`); cỡ khác dùng chuỗi rem (`size="1rem"`), không dùng số.
- Code cho cả 3 cỡ ngay từ đầu. px lẻ ở cỡ nhỏ/lớn (`1.75rem` = 24.5px ở 14px):
  - Căn giữa trong hộp cố định: làm tròn cỡ hộp bằng `round(nearest, <value>, 2px)` như `ActionIcon.module.css`; chữ in hoa trong hộp thấp (badge, tag) dùng lại `components/display/badge.module.css` hoặc `text-box: trim-both cap alphabetic`.
  - Không tràn: phần tử định vị tuyệt đối hoặc co theo nội dung (nhãn mark, tooltip tự làm, popover) giới hạn chiều rộng theo container như `SliderInput.module.css`; text dài dùng `TruncatedText` hoặc xuống dòng; modal không cuộn ngang ở cỡ lớn.
  - Không đặt chiều rộng/cao px cố định cho container chứa text.
  - Báo cáo của bạn nói rõ đã kiểm 3 cỡ thế nào (trong app hoặc Playwright với root 14/16/18px); nếu chưa tự xem thì nói rõ.

## Design system
Mọi cửa sổ (S3, SQL, Settings, ERD) theo `.claude/skills/design/SKILL.md` qua `frontend/src/common/theme/design.css`; màn hình mẫu `pages/erd/`.
- `design.css` được import một lần trong `main.tsx`; component không import nó. Nó ánh xạ lại biến Mantine (màu, bo góc, đổ bóng).
- Màu/bo góc lấy từ token `--ds-*`; khung, thanh công cụ, nút, dòng danh sách dùng các class `.ds-*` có sẵn. Không có hex trong component. Thiếu token/class → thêm vào `design.css`.
- Góc bo chuẩn là góc của tab trên thanh tab S3/SQL/ERD: token `--ds-radius-md` (0.6875rem = 9.625/11/12.375px ở Nhỏ/Vừa/Lớn), cũng là `--mantine-radius-md` và bo mặc định của Mantine nên không đặt `radius` ở nơi gọi. Mọi hộp chữ nhật (nút, ô nhập, khung, bảng, modal, menu, tooltip, thông báo và nút trong thông báo) dùng đúng độ bo đó. Ngoại lệ: hình tròn; hình viên thuốc, gồm mọi nút trong hộp thoại và Settings (`ds-pill`), ô tìm kiếm (`SearchInput`, `radius="xl"`); ô nhỏ cao tới 22px xét ở cỡ Vừa (checkbox, `ActionIcon` cỡ `xs`/`sm`, nút đóng tab, nút xoá ô chọn, nút trong hàng của Tree) dùng `--ds-radius-sm` (0.5rem).
- Khác biệt bản desktop so với SKILL.md: chữ thân 12/14/17px ở Nhỏ/Vừa/Lớn, chiều cao nút Mantine `sm`, đơn vị rem, font theo Settings, theme tối suy ra từ màu ô tối.
- Cỡ chữ: token Mantine (`size="xs"|"sm"|"md"`, CSS `var(--mantine-font-size-*)`), không dùng `font-size` bằng rem. `design.css` ánh xạ chúng sang thang thiết kế (10, 12, 14, 17, 21, 28, 34px) theo cỡ UI (ngoại lệ px được phép). Khoảng cách và kích thước hộp vẫn dùng rem.
- Một màu nhấn (`--ds-accent`); không đổ bóng, không gradient; độ đậm 400 hoặc 600.
- Nút chính của hộp thoại: `className="ds-pill" variant="filled"`; nút phá huỷ thêm `color="red"`. Huỷ: `className="ds-pill" variant="outline"`, bên trái, **không** `color="red"`. Nút trên thanh công cụ (`.ds-bar`): `ActionIcon` mặc định (variant `light`, cỡ icon mặc định, `Group gap="xs"`), kể cả hành động chính; xoá vẫn màu đỏ; nút bật/tắt chế độ dùng `variant="filled"` khi bật. Nút icon ở chỗ khác (thanh nổi, input, dải tab, nút đóng hộp thoại): `className="ds-quiet"`.
- Thanh tiêu đề (`.ds-nav`) của mọi cửa sổ: nền đen, chữ/nút trung tính như `global-nav` trong SKILL.md, ở cả sáng và tối.
- Màu trạng thái (đã kết nối, lỗi, cảnh báo, dòng thêm/sửa/xoá): `green`/`red`/`yellow` của Mantine; không có màu trang trí nào ngoài màu nhấn.

## Modal
- Header: component dùng chung trong `components/modals` (icon + tiêu đề trên một hàng, căn giữa, tiêu đề dài bị cắt kèm tooltip); không tự đặt vị trí tiêu đề trong từng modal.
- Footer: Huỷ **bên trái**, các hành động (Reset, Apply, Save, OK, Upload...) **bên phải**, `<Group p="0.5rem" justify="space-between" wrap="nowrap">`.
- Thân có form/nội dung chính: `<Paper withBorder>` như `UploadPickerModal`.
