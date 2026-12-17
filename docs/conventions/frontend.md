# Frontend (React 19 + TS)

> Tách từ `CLAUDE.md`. `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng; file này chỉ nạp khi agent cần lớp này.

## Stack

Mantine 9, zustand 5 + immer qua `createAppStore(creator, name)`, NiceModal qua `createMantineModal`, i18next (en/vi/ja/zh-CN/zh-TW/ru/de), sonner (toast), `@tanstack/react-virtual`, lucide-react, zod, dayjs. Package manager: **bun**.

Alias: `@/` → `src`, `@components/`, `@common/`, `@wails/` → bindings.

## IPC

- Mọi lời gọi backend đi qua `callIPC(binding, args, {scope, signal, showMessage, resolveAction, rejectAction})` trong `frontend/src/common/utils/ipcUtils.ts`.
- `callIPC` trả về `body` hoặc `null`. Thao tác có thể huỷ thì truyền `signal` của `AbortController`.

## Store (zustand)

- Interface `State` + `Action`, hằng `SCOPE`.
- `set(..., undefined, \`${SCOPE}/actionName\`)`; `reset()`gọi`invalidateLoads(SCOPE)`.
- Selector hẹp hoặc `useShallow`; **không bao giờ** select nguyên object.

## Component

- Function component, `type XxxProps`, `export default`.
- Hàm xử lý event đặt tên `on` + sự kiện + đối tượng (ví dụ `onClickConnect`).
- **Mọi hàm** khai báo trong component phải bọc `useCallback`.
- Danh sách lớn phải virtualize.
- Mantine `Tabs` mặc định `keepMountedMode="activity"` huỷ effect của panel ẩn: panel có state tải dữ liệu hoặc cursor đặt `keepMountedMode="display-none"` như `TabStrip`.
- Component Mantine được bọc lại trong `components/buttons|inputs|modals`.
- Button: luôn dùng wrapper `components/buttons/Button` (không import thẳng `Button` từ `@mantine/core`). Wrapper tự co theo container, cắt chữ bằng ellipsis và hiện tooltip khi chữ bị cắt; không bọc thêm `Tooltip` chứa đúng label của nút, không ép width cố định.
- ActionIcon: luôn dùng wrapper `components/buttons/ActionIcon` (không import thẳng `ActionIcon` từ `@mantine/core`), bắt buộc truyền prop `tooltip` (chuỗi đã dịch); wrapper tự bọc `Tooltip` và đặt `aria-label`, không bọc thêm `Tooltip` bên ngoài. Nút luôn nằm trong một span `inline-flex`: margin props (`m`, `ml`, `mr`...) và `style` áp lên span, các prop khác (kể cả `className`, `ref`) áp lên nút; tooltip tự tắt khi `aria-expanded` (ví dụ nút là `Menu.Target` đang mở).
- Component mới luôn đặt trong folder con của `components/` (`buttons`, `inputs`, `modals`, `layouts`, `display`...), không để file thẳng trong `components/`. Component chỉ hiển thị (chữ, icon) vào `display/`. Không có folder phù hợp thì hỏi người dùng.
- Chữ một dòng có thể bị cắt: dùng `components/display/TruncatedText` (ellipsis, tooltip khi bị cắt, `label`/`alwaysTip` khi tooltip cần nội dung khác) thay cho `Text truncate`.
- Màu: dùng biến theme `var(--mantine-color-*)` và `light-dark(<light>, <dark>)` để hỗ trợ cả light/dark theme; không hard-code hex/rgb/tên màu (ngoại lệ: màu lưu như dữ liệu, ví dụ màu profile do user chọn). Component variant `light` (Badge, Button...) truyền màu gốc `var(--mantine-color-<c>-6)`; biến `-light-color` chỉ dùng cho chữ/viền.
- **Kích thước viết bằng rem** để mọi thứ co giãn theo cỡ giao diện (Settings: small/medium/large = font-size `<html>` 14/16/18px). Quy đổi theo 16px (`8px` → `0.5rem`, `4px` → `0.25rem`).
  - Prop Mantine (`p`, `gap`, `w`, `h`, `miw`, `size`...): chuỗi rem như `p="0.5rem"`, không viết `"8px"` hay số. Dùng token (`xs`, `sm`, `md`...) chỉ khi đúng bằng giá trị cần (spacing: xs 10px, sm 12px, md 16px, lg 20px, xl 32px).
  - CSS module và `style={{}}`: rem.
  - Ngoại lệ giữ px: viền/outline/`outline-offset` (1–2px, để nét không bị mờ); số px của virtualizer (`estimateSize`, gap) — hằng px nhân `useUiScale()` rồi `Math.round` (tránh px lẻ ở small/large) kèm `useRemeasureOnScale`; px đo được (`useElementSize`, ResizeObserver) — không truyền vào prop kích thước Mantine (Mantine sẽ nhân theo cỡ lần nữa), dùng `style` hoặc `calc(<rem> + <N>px)`.
  - Icon lucide: không truyền `size` thì theo `LucideProvider` (`1.5rem`) ở `main.tsx`; cần cỡ khác thì truyền chuỗi rem (`size="1rem"`), không truyền số.
  - Sửa hoặc tạo component phải **code ngay từ đầu cho đúng cả 3 cỡ small/medium/large**, không code cho medium rồi để lỗi ở cỡ khác mới sửa. Ở small/large rem ra px lẻ (`1.75rem` = 24.5px ở 14px), nên khi code phải xử lý sẵn:
    - Căn giữa icon/chữ trong khung cố định: làm tròn kích thước khung bằng `round(nearest, <giá trị>, 2px)` như `ActionIcon.module.css`; chữ HOA trong khung thấp (badge, tag) dùng lại class của `components/display/badge.module.css` hoặc cùng cách `text-box: trim-both cap alphabetic`.
    - Không để tràn: phần tử định vị tuyệt đối hoặc co theo nội dung (nhãn mark, tooltip tự dựng, popover) phải giới hạn chiều rộng theo container như `SliderInput.module.css`; chữ dài dùng `TruncatedText` hoặc cho xuống dòng; modal không được cuộn ngang ở large.
    - Không ép chiều cao/rộng cố định bằng px cho khung chứa chữ; dùng rem hoặc để co theo nội dung.
  - Báo cáo của agent code ghi rõ đã kiểm cả 3 cỡ thế nào: xem trên app hoặc đo bằng Playwright với root 14/16/18px. Chưa xem tay thì ghi là chưa xem tay.
- **Console sạch**: code không được sinh warning hay error trong console của React (thiếu `key`, setState sau unmount, controlled/uncontrolled, DOM lồng sai, prop không hợp lệ truyền xuống DOM, i18next thiếu key, cảnh báo của Mantine...). Không để `console.log`/`console.warn`/`console.error` trong code production; lỗi cần báo cho người dùng thì đi qua `callIPC`/toast, cần ghi log thì đi qua backend.
- Modal: header dùng component chung trong `components/modals` (icon và tiêu đề cùng một hàng, căn giữa, tiêu đề dài thì cắt có tooltip), không tự định vị tiêu đề trong từng modal. Footer đặt nút Huỷ bên **trái**, các nút hành động (Reset, Apply, Save, OK, Upload, ...) bên **phải**, dùng `<Group p="0.5rem" justify="space-between" wrap="nowrap">` để không nhảy layout khi đổi ngôn ngữ/font. Phần thân modal có form/nội dung chính thì bọc trong `<Paper withBorder>` giống `UploadPickerModal`.

## Thiết kế giao diện

Mọi cửa sổ (S3, SQL, Settings, ERD) theo ngôn ngữ thiết kế trong `.claude/skills/design/SKILL.md`, qua CSS chung `frontend/src/common/theme/design.css`. Màn hình mẫu: `pages/erd/`.

- `design.css` import một lần ở `main.tsx`, dùng cho mọi cửa sổ; component không tự import. File này đổi biến Mantine (màu, bo góc, bóng) nên component dùng chung tự theo, không cần style riêng.
- Màu, bo góc lấy từ token `--ds-*`; khung, thanh công cụ, nút, hàng danh sách dùng class `.ds-*` có sẵn. Không viết hex trong component. Thiếu token hoặc class dùng lại được thì thêm vào `design.css`.
- Khác `SKILL.md` đó vì đây là app desktop: chữ thường 12/14/17px ở Small/Medium/Large, nút cao theo Mantine `sm`, đơn vị rem, font theo Settings, theme tối suy từ màu dark tile.
- Cỡ chữ: dùng token Mantine (`size="xs"`, `"sm"`, `"md"`..., trong CSS là `var(--mantine-font-size-*)`), không viết `font-size` bằng rem. `design.css` đặt các token này theo bậc chữ của design (10, 12, 14, 17, 21, 28, 34px) cho từng cỡ giao diện; đây là ngoại lệ được dùng px. Khoảng cách và kích thước khung vẫn dùng rem.
- Chỉ một màu nhấn (`--ds-accent`); không đổ bóng, không gradient; chữ đậm 400 hoặc 600.
- Nút chính trong hộp thoại: `className="ds-pill" variant="filled"`; thao tác phá huỷ (xoá...) thêm `color="red"`. Nút Huỷ: `className="ds-pill" variant="outline"`, bên trái, **không** `color="red"`. Nút trên thanh công cụ (`.ds-bar`): `ActionIcon` mặc định (variant `light`, icon cỡ mặc định, `Group gap="xs"`), kể cả hành động chính; nút xoá giữ màu đỏ; nút bật một chế độ thì `variant="filled"` khi đang bật. Nút icon ở chỗ khác (thanh nổi, ô nhập, dải tab, nút đóng hộp thoại): `className="ds-quiet"`.
- Thanh tiêu đề (`.ds-nav`) của mọi cửa sổ: nền đen, chữ và nút trung tính như `global-nav` trong `SKILL.md`, ở cả theme sáng và tối.
- Màu mang nghĩa trạng thái (đã kết nối, lỗi, cảnh báo, hàng thêm/sửa/xoá) dùng biến Mantine `green`/`red`/`yellow`; không dùng màu ngoài màu nhấn để trang trí.

## i18n

- Không hard-code chuỗi UI.
- Hỗ trợ **7 ngôn ngữ**: `en`, `vi`, `ja`, `zh-CN` (giản thể), `zh-TW` (phồn thể, từ vựng Đài Loan), `ru`, `de`. Danh sách ngôn ngữ nằm trong code (`LANGUAGES` ở `common/cnst/settingConst.ts` và `languages` ở `internal/modules/setting/submodule_setting_mng.go`), không đưa vào DB; ngôn ngữ đã chọn lưu trong `settings.json`.
- Namespace theo component/page trong `frontend/src/locales/<lang>/...`, đăng ký trong `resource.ts` của **cả 7 ngôn ngữ**. Mọi file JSON phải có đúng tập key và placeholder `{{x}}`/`{x}` như bản `en`.
- Thuật ngữ dịch theo AWS console đã bản địa hoá (ví dụ zh-TW: credentials/certificate → 憑證; ru: endpoint → «конечная точка»). "Path style" giữ nguyên tiếng Anh (trừ `ja`).
- Thêm ngôn ngữ mới: thêm mã vào cả 2 danh sách trên, tạo thư mục locale + `resource.ts`, thêm loader `import()` động vào `RESOURCE_LOADERS` trong `locales/i18n.ts` (chỉ `en` import tĩnh, ngôn ngữ khác nạp qua `loadLanguage` trước khi `changeLanguage`); ngôn ngữ CJK cần fallback font riêng trong `getFontFamily`.

## Lệnh (chạy trong `frontend/`)

Kiểm tra toàn bộ (tsc, oxlint, biome, knip, i18n, vitest, coverage) chạy bằng `s3b-check verify --only fe` ở gốc repo, xem mục "Chạy lệnh và đọc output" của `docs/conventions/testing.md`. Các lệnh dưới đây dùng cho format (`--write`) và khi lặp hẹp trên vài file.

- Format/check: Windows `node_modules/.bin/biome.exe check <paths>`, macOS/Linux `node_modules/.bin/biome check <paths>`. Không dùng `npx biome` (resolve nhầm sang package `biome@0.3.3`). File luôn lưu LF (theo `.gitattributes` và `biome.json`).
- Quy tắc format biome: (2 spaces, single quotes, semicolons, width 120, trailingCommas es5, arrowParens asNeeded, import groups).
- Lint: `npx oxlint <paths>` (theo `.oxlintrc.json`).
- Tìm code chết: Windows `node_modules/.bin/knip.exe`, macOS/Linux `node_modules/.bin/knip` (theo `knip.json`). Thêm `--production` để tìm export chỉ có test dùng; export vẫn được dùng trong chính file của nó và chỉ export cho test thì không coi là code chết.
- Type-check: Windows `node_modules/.bin/tsc.exe --noEmit`, macOS/Linux `node_modules/.bin/tsc --noEmit`. Không dùng `npx tsc` (không resolve được ở đây).
