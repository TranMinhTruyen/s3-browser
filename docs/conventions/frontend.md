# Frontend (React 19 + TS)

Kích thước UI, design system và modal: `frontend-ui.md` (chỉ agent code phần UI). Lệnh: §Lệnh.

## Stack
Mantine 9, zustand 5 + immer qua `createAppStore(creator, name)`, NiceModal qua `createMantineModal`, i18next (en/vi/ja/zh-CN/zh-TW/ru/de), sonner (toast), `@tanstack/react-virtual`, lucide-react, zod, dayjs. Trình quản lý gói: **bun**. Alias: `@/` → `src`, `@components/`, `@common/`, `@wails/` → bindings.

## IPC
- Mọi lời gọi backend đi qua `callIPC(binding, args, {scope, signal, showMessage, resolveAction, rejectAction})` trong `frontend/src/common/utils/ipcUtils.ts`; hàm trả về `body` hoặc `null`. Việc có thể huỷ thì truyền `signal` của `AbortController`.

## Store (zustand)
- Interface `State` + `Action`, hằng `SCOPE`. `set(..., undefined, \`${SCOPE}/actionName\`)`; `reset()` gọi `invalidateLoads(SCOPE)`.
- Selector hẹp hoặc `useShallow`; **không** select cả object.

## Component
- Function component, `type XxxProps`, `export default`. Handler đặt tên `on` + sự kiện + đối tượng (`onClickConnect`). **Mọi** hàm khai báo trong component đều bọc `useCallback`.
- Danh sách lớn phải ảo hoá (virtualize).
- `Tabs` của Mantine mặc định `keepMountedMode="activity"` làm chết effect của panel bị ẩn: panel có trạng thái loading hoặc cursor dùng `keepMountedMode="display-none"` như `TabStrip`.
- Component Mantine được bọc trong `components/buttons|inputs|modals`. Component mới đặt trong một thư mục con của `components/` (`buttons`, `inputs`, `modals`, `layouts`, `display`...), không đặt thẳng trong `components/`; chỉ hiển thị (text, icon) → `display/`. Không có thư mục phù hợp → hỏi người dùng.
- Button: luôn dùng wrapper `components/buttons/Button` (không dùng `Button` của `@mantine/core`). Nó co theo container, cắt chữ bằng dấu ba chấm và hiện tooltip khi bị cắt; không thêm `Tooltip` trùng nhãn, không đặt chiều rộng cố định.
- ActionIcon: luôn dùng `components/buttons/ActionIcon` với prop `tooltip` đã dịch; nó tự thêm `Tooltip` và `aria-label` (không bọc `Tooltip` bên ngoài). Nó nằm trong một span `inline-flex`: prop margin (`m`, `ml`, `mr`...) và `style` áp lên span, prop khác (kể cả `className`, `ref`) áp lên nút; tooltip tắt khi `aria-expanded` (vd `Menu.Target` đang mở).
- Text một dòng có thể bị cắt: dùng `components/display/TruncatedText` (dấu ba chấm, tooltip khi bị cắt, `label`/`alwaysTip` cho nội dung tooltip khác), không dùng `Text truncate`.
- Màu: biến theme `var(--mantine-color-*)` và `light-dark(<light>, <dark>)`; không viết cứng hex/rgb/tên màu (ngoại lệ: màu lưu như dữ liệu, vd màu profile người dùng chọn). Biến thể `light` (Badge, Button...) dùng màu gốc `var(--mantine-color-<c>-6)`; `-light-color` chỉ cho chữ/viền.
- **Console sạch**: không có warning/error của React (thiếu `key`, setState sau unmount, controlled/uncontrolled, lồng DOM sai, prop DOM không hợp lệ, thiếu key i18next, warning của Mantine). Không có `console.log/warn/error` trong code production: lỗi hiện cho người dùng qua `callIPC`/toast, ghi log qua backend.

## i18n
- Không viết cứng chuỗi UI. **7 ngôn ngữ**: `en`, `vi`, `ja`, `zh-CN` (giản thể), `zh-TW` (phồn thể, từ vựng Đài Loan), `ru`, `de`. Danh sách nằm trong code (`LANGUAGES` trong `common/cnst/settingConst.ts`, `languages` trong `internal/modules/setting/submodule_setting_mng.go`), không nằm trong DB; ngôn ngữ đã chọn lưu trong `settings.json`.
- Mỗi component/trang một namespace trong `frontend/src/locales/<lang>/...`, đăng ký trong `resource.ts` của **cả 7**. Mọi file JSON có đúng bộ key của `en` và placeholder `{{x}}`/`{x}`.
- Thuật ngữ theo AWS console bản địa hoá (zh-TW: credentials/certificate → 憑證; ru: endpoint → «конечная точка»). "Path style" giữ tiếng Anh (trừ `ja`).
- Ngôn ngữ mới: thêm mã vào cả hai danh sách, tạo thư mục locale + `resource.ts`, thêm loader `import()` động vào `RESOURCE_LOADERS` trong `locales/i18n.ts` (chỉ `en` nạp tĩnh; ngôn ngữ khác nạp qua `loadLanguage` trước `changeLanguage`); CJK cần font dự phòng trong `getFontFamily`.

## Lệnh (trong `frontend/`)
Kiểm đầy đủ (tsc, oxlint, biome, knip, i18n, vitest, coverage): `s3b-check verify --only fe` ở gốc repo, xem `testing.md` §Chạy lệnh. Các lệnh dưới đây dùng để format `--write` và cho vòng lặp hẹp:
- Format/kiểm: `node_modules/.bin/biome(.exe) check <paths>`. Không dùng `npx biome` (trỏ tới gói `biome@0.3.3`). File dùng LF (`.gitattributes`, `biome.json`). Style: 2 dấu cách, nháy đơn, có chấm phẩy, rộng 120, trailingCommas es5, arrowParens asNeeded, nhóm import.
- Lint: `npx oxlint <paths>` (`.oxlintrc.json`).
- Code chết: `node_modules/.bin/knip(.exe)` (`knip.json`); `--production` tìm export chỉ test dùng. Export được dùng trong chính file của nó và chỉ export cho test thì không tính là code chết.
- Kiểm kiểu: `node_modules/.bin/tsc(.exe) --noEmit`. Không dùng `npx tsc`.
