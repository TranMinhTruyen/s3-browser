# 029 investigator — design_workspaces (bổ sung cho 028-planner)

Graph: không cập nhật (chỉ đọc Grep/Read, câu hỏi hẹp). Không sửa code.

## 1. Component Splitter
- Là **Mantine core `Splitter`** (`@mantine/core` 9.9.1, `frontend/node_modules/@mantine/core/package.json`), không phải component tự viết. Không có theme override Splitter nào (grep `src/common/theme`: không có).
- Nguồn: `node_modules/@mantine/core/esm/components/Splitter/Splitter.mjs`; CSS: `node_modules/@mantine/core/styles/Splitter.css`.
- Mặc định `Splitter.mjs:37-42`: `orientation:"horizontal"`, `lineSize:2`, **`withHandle:true`**, `resetOnDoubleClick:true`.
- Vars `Splitter.mjs:43-46`: `--splitter-line-size = rem(lineSize)`; `--splitter-handle-color` = prop `handleColor` (qua getThemeColor, nhận cả `var(--x)`; không đặt thì undefined).
- Nơi sinh nền trắng:
  - Dải (`handle`, class `m_27f81bce`): `Splitter.css:19-28`, `background-color: var(--splitter-handle-color, var(--mantine-color-body))`; rộng `flex: 0 0 var(--splitter-line-size, 0.125rem)`. Nền thường là body trắng (design.css đặt body; chưa đo).
  - Thumb (class `m_22feb770`, chỉ khi `withHandle`): `Splitter.css:54-57` nền `--mantine-color-white` + viền `gray-3` (light); `:59-62` `dark-6`/`dark-4` (dark); kích thước `:64-72` (ngang 0.75rem x 3.75rem, dọc ngược lại); màu icon `Splitter.css:50` `--mantine-color-dimmed`; focus `:79-81` box-shadow `--mantine-primary-color-filled`.
- Cách đổi màu được hỗ trợ: prop `handleColor` (đổi nền dải, chỉ dải) và `lineSize`; `classNames`/`styles` với key `handle`, `thumb`, `root` (`Splitter.mjs:100,118`); `getHandleProps(index)` cho className/style/mod từng dải (`:93`); `withHandle={false}` hoặc `getHandleProps` trả `withHandle` từng dải (`:93,117`). Thumb **không** có CSS var màu riêng: đổi nền/viền thumb phải qua `classNames.thumb` hoặc `styles.thumb`.
- **Làm rõ mâu thuẫn 022 / 027**: 027 đúng. `SqlWorkspace.tsx:78` là `<Splitter h="100%">` không truyền `withHandle` nên dùng mặc định `true` (`Splitter.mjs:40`) → có thumb 12x60 trắng, 6 chấm. Nhận định "không bật withHandle nên không có chấm" của 022 sai (nhầm "không truyền" với "tắt"). Nền dải: `--mantine-color-body` (đúng như 022) vì `handleColor` không đặt.

## 2. Mọi nơi dùng Splitter (không tính test)
| File:dòng | orientation | withHandle | lineSize / handleColor / classNames |
|---|---|---|---|
| `pages/sql/SqlWorkspace.tsx:78` (pane 79, 82) | ngang (mặc định) | mặc định true | không |
| `pages/s3/S3Workspace.tsx:8` (pane 9, 12) | ngang | mặc định true | không |
| `pages/sql/components/SqlTabDetail.tsx:299` (pane 300, 331) | `vertical` | mặc định true | `classNames={{ handle: classes.handle }}` |
| `pages/erd/components/ErdWorkspace.tsx:53-57` (pane 61, 64, 67) | ngang | `{false}` | `lineSize={1}`, `handleColor="var(--ds-hairline)"` |
- Không còn nơi nào khác trong `frontend/src` (Grep `Splitter|withHandle`, loại test). `ErdWorkspace` là mẫu đã làm đúng cách: handleColor hairline, 1px, không thumb.
- `SqlWorkspace` và `S3Workspace` giống hệt nhau (props, pane `defaultSize 18%/85%`, `min`, `p="0.25rem"`). Sửa riêng một nơi sẽ lệch nhau (F5 bước 5). `SqlTabDetail` dùng `lineSize` 2 mặc định với `.handle` border-block 1px nên dải vẫn rộng/cao 2px.

## 3. `.handle` và test
- `pages/sql/components/SqlTabDetail.module.css:1-5`: dòng 1 là comment; `.handle { box-sizing: border-box; border-block: 1px solid var(--ds-hairline); }`. Chỉ file này có `.handle` gắn Splitter (`ErdCanvas.module.css:147` `.node .handle` là handle React Flow, không liên quan). Không CSS nào trong `src` nhắc `--splitter-*` hoặc `.mantine-Splitter-*`.
- Test FE đụng Splitter:
  - `test/pages/s3/S3Workspace.test.tsx:15-18`: kiểm `.mantine-Splitter-pane` (2 pane, hai nội dung khác pane). Không kiểm handle/thumb/style.
  - `test/pages/erd/components/ErdWorkspace.test.tsx:10-29`: **mock** Splitter (`data-testid="splitter"`, bỏ qua mọi prop style); không kiểm lineSize/handleColor/withHandle. Đổi prop Splitter ở ERD không làm test này đỏ.
  - Không có test cho `SqlWorkspace` / `SqlTabDetail` kiểm class hay style Splitter (Grep `Splitter|splitter|\.handle|separator` trong `src/test` cho file `*Workspace*`, `*TabDetail*`: chỉ hai file trên). Chưa rà các test khác ngoài tên file đó; Grep `-il` toàn `src/test` cho Splitter chỉ ra thêm hai file này.
- E2E: `frontend/e2e/*.ts` không nhắc Splitter (Grep). VF-DSW-04 dùng selector `role=separator` (xem 5).

## 4. Mở tab query có editor trong SQL workspace
- Tab đầu khi vào SQL workspace đã là tab query rỗng: `sqlTabStore.ts:105-108` `initialState()` (tab `newTab()` = `{profileId:null, database:null}` `:98`, không có `table`) → `SqlTabPage.tsx:11-13`: không `table` thì render `SqlTabDetail` (có Splitter dọc `SqlTabDetail.tsx:299`). Nếu còn tab này thì không cần thao tác nào; e2e có thể cần quay lại tab đầu (hoặc state khôi phục từ `tabs.json` `sqlTabStore.ts:586-598`; chưa xác minh với seed e2e).
- Thao tác ngắn nhất để tạo mới: bấm nút **Plus** cuối dải tab: `components/tabs/TabStrip.tsx:205` `ActionIcon onClick={addTab}`, tooltip = `aria-label` key `common:tab.add` (en "Add tab", `locales/en/common.json:16`; `ActionIcon.tsx:12-13` tooltip làm aria-label mặc định). Handler `sqlTabStore.ts:255-269` `addTab` (giới hạn `MAX_SQL_TABS`, toast `sqlTab:toast.tabLimit`); tab mới active, `queryByTab` rỗng, không `table`.
- Tab mở từ cây (`openTableTab`, gọi ở `SqlWorkspace.tsx:63`) là tab bảng (`TableStructureDetail`), không có editor.
- Dải editor/kết quả của tab query: `role="separator"` `aria-orientation="vertical"`. Chú ý: Splitter ngang (sidebar) có `aria-orientation="horizontal"`; vì thế "dải dọc 2px" nhìn thấy trong 027 là separator `aria-orientation=horizontal` (tên hướng của hook theo `orient`, `use-splitter.mjs:519-520`; chưa xác minh giá trị orient cho `orientation="vertical"`: đọc `use-splitter.mjs` quanh :519 trước khi viết selector).

## 5. Thuộc tính trạng thái hover / kéo
- Dải (`handle`): từ `use-splitter.mjs:519-524,594-597`: `role="separator"`, `aria-orientation`, `aria-valuenow/min/max`, `aria-disabled`, `data-active` (khi đang kéo/giữ: `activeHandle === index`), `data-orientation`, `data-index`, `data-disabled`. Thumb: `data-orientation`, `data-active` (`Splitter.mjs:119-120`).
- Mantine CSS **không có** rule `:hover` hay `[data-active]` nào (đã đọc toàn `Splitter.css` 81 dòng): hover/kéo hiện chưa đổi màu gì. Chỉ có `:focus-visible` cho thumb (`:79-81`) và con trỏ `col-resize`/`row-resize` (`:30-36`).
- Selector dùng cho F6: `.handle:hover`, `.handle[data-active]` (dải), `.thumb[data-active]`; theo bảng thuộc tính, `data-active` là thuộc tính duy nhất có sẵn cho "đang kéo". Không có data-attribute hover (phải dùng `:hover`). Cần class qua `classNames={{ handle, thumb }}` hoặc `getHandleProps` ở từng nơi vì không có theme override toàn cục.

## Điểm chưa rõ (cho planner)
- Giá trị `aria-orientation` của separator trong `SqlTabDetail` (orientation="vertical") chưa đọc (mục 4 cuối).
- Tab đầu của SQL workspace trong e2e có còn khi seed/khôi phục `tabs.json` không (chưa xác minh; cách kiểm: đọc `e2e/sql.spec.ts` seed và `serializeTabs`).
