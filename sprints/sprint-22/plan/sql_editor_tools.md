# Plan SP-22/sql_editor_tools (R8: nút Run, ô database, Ctrl+Space; R9)

- Câu trả lời liên quan: Q3=A, Q5=A, Q7=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (kiểu nút thanh công cụ)

## Thứ tự chạy
- Tuần tự: B1 → sinh bindings → go-tester → F1 → F2 → F3 → react-tester. Không song song: F3 cần binding; F1 và F3 cùng sửa `SqlTabActionBar.tsx`.

## Hiện trạng và bảng tác động
Căn cứ: `investigation.md` §8, §9; `investigation/bs-3.md` mục 4.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| `SqlTabActionBar` | `pages/sql/components/SqlTabActionBar.tsx:115-193` | hành vi nút, bố cục | medium | RG-F1-01, RG-F3-02 | §8, §9 |
| `useSqlRunner.run` | `pages/sql/hooks/useSqlRunner.ts:56-108` | bỏ tự kết nối | medium | RG-F1-02 | §8 |
| `mongoCompletionSource` | `pages/sql/utils/editorCompletions.ts:93-132` | thêm nhánh khi gọi chủ động | medium | RG-F2-01 | §8 |
| `sqlEditorTheme`, `SqlEditor` | `pages/sql/components/sqlEditor/` | cỡ chữ theo biến, phím mới | medium | RG-F3-01 | §9 |
| `AppSettings`, `SaveSettingInput`, `sanitize`, `validate`, `save` | `models/setting/`, `internal/modules/setting/submodule_setting_mng.go` | thêm field | medium | RG-B1-01, RG-B1-02 | bs-3 mục 4 |
| `settingStore` | `common/stores/settingStore.ts` | thêm state riêng | low | RG-F3-03 | bs-3 mục 4 |

## Quyết định kỹ thuật
- Cỡ chữ lưu bằng px; `0` nghĩa là theo cỡ giao diện (small 12, medium 14, large 17). Nhờ vậy người chưa chỉnh vẫn đổi theo Settings như hiện nay.
- Giá trị nằm trong file cài đặt nhưng **tách khỏi** nháp của modal Settings: Save, Reset, Cancel ở Settings không đụng tới. Có handler riêng chỉ ghi trường này.
- Cỡ chữ đặt bằng biến CSS `--sql-editor-font-size` trên `<html>` vì popup gợi ý nằm trong `document.body`. Chỉ `sqlEditorTheme` đọc biến này nên phần khác của app không đổi.
- Không tạo lại `EditorView` khi đổi cỡ: giữ nội dung, vùng chọn, undo; chỉ gọi `view.requestMeasure()`.
- Ctrl+Space: chỉ thêm gợi ý khi `context.explicit`; popup tự hiện khi gõ không đổi. Bộ gõ Windows có thể giữ tổ hợp này trước khi app nhận, app không can thiệp được: ghi vào báo cáo sprint.

## Hợp đồng giữa các lớp
### Go ↔ Frontend (binding, model, event)
- `models.AppSettings` và `models.SaveSettingInput` thêm **cùng vị trí cuối**: ``SqlEditorFontSize int `json:"sqlEditorFontSize,omitempty"` `` (0 hoặc 8–32).
- Handler mới `setting_handler.go`: `func (h *SettingHandler) SetSqlEditorFontSize(size int) models.Output[bool]`. Ngoài khoảng → STE004; ghi file lỗi → STE002; thành công → `true`, không message.

### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
| `sqlTab` | `toast.notConnected` | Profile {{name}} is not connected. Connect it first. | `name` |
| `sqlTab` | `tooltip.fontDecrease` | Decrease editor font size (Ctrl+-) | |
| `sqlTab` | `tooltip.fontIncrease` | Increase editor font size (Ctrl++) | |

## Task backend (go-backend)
### B1: Lưu cỡ chữ editor (R9)
- Mục tiêu: lưu được cỡ chữ mà không ảnh hưởng luồng Settings.
- File (sửa): `models/setting/setting_output.go`, `models/setting/setting_input.go`, `internal/modules/setting/submodule_setting_mng.go`, `internal/modules/setting/module.go`, `internal/handlers/setting_handler.go`
- Bước thực hiện:
  1. Thêm field ở hai struct theo hợp đồng, cùng thứ tự để `models.AppSettings(input)` còn ép kiểu được.
  2. Hằng `minSqlEditorFontSize = 8`, `maxSqlEditorFontSize = 32`. `sanitize`: khác 0 và ngoài khoảng → 0. `validate`: khác 0 và ngoài khoảng → lỗi (STE004).
  3. `save`: sau khi đọc `current`, đặt `in.SqlEditorFontSize = current.SqlEditorFontSize` ở mọi nhánh, để Settings không ghi đè.
  4. Method mới `setSqlEditorFontSize(size int) error` trong submodule: khoá `mu`, đọc file, đổi một trường, ghi file. Module và handler theo hợp đồng.
- Hành vi cũ phải giữ: RG-B1-01, RG-B1-02.
- Tiêu chí xong: gọi handler với 20, mở lại app → `GetSettings` trả 20; lưu Settings sau đó vẫn 20.
- Cần sinh lại bindings: có | sqlc: không

## Task frontend (react-frontend)
### F1: Khoá Run và ô database khi chưa kết nối (R8, Q5)
- Mục tiêu: không chạy, không chọn database trước khi kết nối xong.
- File (sửa): `frontend/src/pages/sql/components/SqlTabActionBar.tsx`, `frontend/src/pages/sql/hooks/useSqlRunner.ts`, `frontend/src/pages/sql/components/SqlTabDetail.tsx`, `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlTab.json`, `frontend/e2e/sql.spec.ts` (chỉ hàm `openSqlTab`, bước 4)
- Bước thực hiện:
  1. `SqlTabActionBar`: Run `disabled={!isConnected || running || busy}`; Combobox database `disabled={!isConnected}`. `isConnected` lấy từ profile đang chọn (đã có cho nút Connect). Xoá comment dòng 135 "Running only needs a chosen profile, not a connection."
  2. `useSqlRunner.run`: sau kiểm `busy`, thêm: `!profile.isConnected` → `toast.warning(t('toast.notConnected', { name: profile.name }))` rồi trả về, trước mọi thay đổi state. Bỏ khối gọi `connectProfile` và import.
  3. `SqlTabDetail`: Ctrl+E vẫn gọi `run`, nên hiện toast trên.
  4. `frontend/e2e/sql.spec.ts:38-43`, hàm `openSqlTab` (hai case "run SQL and page through a large result", "cancel a running query" đang dựa vào tự kết nối): sau `toBeVisible()` của card thêm `await card(page).dblclick();`; cuối hàm thêm `await expect(page.getByRole('button', { name: t(TAB, 'tooltip.execute'), exact: true })).toBeEnabled();`. Sửa JSDoc của hàm: hồ sơ đã kết nối. Không đổi assert hay case nào.
- Hành vi cũ phải giữ: RG-F1-01, RG-F1-02. Nút Connect của tab vẫn dùng `connectProfile`.
- Tiêu chí xong: profile chưa kết nối: Run và ô database khoá; Ctrl+E ra đúng một toast; đang kết nối vẫn khoá; kết nối xong thì mở.

### F2: Gợi ý MongoDB khi nhấn Ctrl+Space (R8)
- Mục tiêu: có gợi ý ở ba vị trí requirement nêu.
- File (sửa): `frontend/src/pages/sql/utils/editorCompletions.ts`, `frontend/src/pages/sql/components/sqlEditor/SqlEditor.tsx` (chỉ comment dòng 102-103)
- Bước thực hiện: trong `mongoCompletionSource`, chỉ khi `context.explicit`:
  1. Editor trống, hoặc đầu câu lệnh với chữ đang gõ là tiền tố của `db` (rỗng, `d`, `db`) → một gợi ý `{ label: 'db', type: 'variable' }`, `from` là đầu chữ. Đầu câu lệnh: node cha là `Script` hoặc `ExpressionStatement` nằm trực tiếp trong `Script`.
  2. Trong `ArgList` của một lệnh `db...` tại vị trí chờ giá trị và chưa gõ chữ (sau `(`, `,`, `[`, `:`) → `VALUE_FUNCTIONS`, `from = context.pos`.
  3. `afterDb` có `prefix` khác rỗng mà `options` rỗng (collection không có trong metadata) → `COLLECTION_METHODS`.
  4. Vị trí chờ tên khoá (sau `{` hoặc sau `,` trong object) không gợi ý.
- Hành vi cũ phải giữ: RG-F2-01; chuỗi, template, regex, comment không có gợi ý.
- Tiêu chí xong: Ctrl+Space ở `|`, `d|`, `db|` ra `db`; `db.users.find({ a: | })` ra `ObjectId`; `db.foo.|` ra `find`.

### F3: Cỡ chữ editor và nút encoding (R9, Q7)
- Mục tiêu: chỉnh cỡ bằng phím, Ctrl+lăn chuột, nút; encoding đứng cạnh Run.
- File (sửa): `frontend/src/pages/sql/components/sqlEditor/{SqlEditor.tsx,sqlEditorTheme.ts}`, `frontend/src/pages/sql/components/SqlTabActionBar.tsx`, `frontend/src/common/stores/settingStore.ts`, `frontend/src/common/cnst/settingConst.ts`, `frontend/src/locales/<7 ngôn ngữ>/pages/sql/sqlTab.json`
- Bước thực hiện:
  1. `settingConst.ts`: `SQL_EDITOR_FONT_MIN = 8`, `SQL_EDITOR_FONT_MAX = 32`, `SQL_EDITOR_DEFAULT_PX = { small: 12, medium: 14, large: 17 }`.
  2. `settingStore`: state riêng `sqlEditorFontSize: number` (0 = theo cỡ giao diện), không thêm vào `AppSettingValues` hay `DEFAULT_SETTINGS`. `load` gán từ `GetSettings`. Action `changeSqlEditorFontSize(step: 1 | -1 | 0)`: `0` → 0; khác → cỡ hiện tại (0 thì lấy `SQL_EDITOR_DEFAULT_PX[applied.size]`) cộng `step`, kẹp 8–32. Cập nhật state ngay; gọi `SetSqlEditorFontSize` sau 300 ms kể từ lần đổi cuối, một timer dùng chung. Lỗi lưu hiện toast của `callIPC`, cỡ chữ đang hiện giữ nguyên.
  3. Một `useEffect` trong `SqlEditor` đặt biến `--sql-editor-font-size` trên `document.documentElement` (`<n>px`; 0 thì bỏ biến) rồi gọi `view.requestMeasure()`.
  4. `sqlEditorTheme.ts:10`: `fontSize: 'var(--sql-editor-font-size, var(--mantine-font-size-sm))'`. Chiều cao dòng dùng hệ số không đơn vị.
  5. Keymap `Prec.highest`: `Ctrl-=` và `Ctrl-+` (tăng), `Ctrl--` (giảm), `Ctrl-0` (về mặc định), kèm `mac: 'Cmd-…'`, `preventDefault: true`.
  6. Ctrl+lăn chuột: listener `wheel` `{ passive: false }` trên container của editor; `ctrlKey` thì `preventDefault`, cộng dồn `deltaY`, đủ 50 thì đổi một bậc và trừ lại. Không có Ctrl thì cuộn như cũ. Gỡ listener khi unmount.
  7. `SqlTabActionBar`: thứ tự mới: Run, (Huỷ khi đang chạy), encoding, giảm cỡ, tăng cỡ. Nút encoding: `Button variant="light" h="2.125rem" px="0.625rem"`, bỏ `ml="auto"`, `size="xs"`, `variant="subtle"`; `Menu position="bottom-start"`. Giữ `encoding.ariaLabel`, `data-action`, `data-encoding`, nội dung menu. Hai nút cỡ chữ: `ActionIcon` với icon `AArrowDown`, `AArrowUp`, tooltip theo key mới, khoá khi đã ở 8 hoặc 32.
- Dùng lại: `useRemeasureOnScale` khi cỡ giao diện đổi.
- Hành vi cũ phải giữ: RG-F3-01, RG-F3-02, RG-F3-03.
- 3 cỡ giao diện: thanh công cụ vẫn một hàng ở 1024px; tên encoding dài nhất (có BOM) không xuống dòng; ô profile và database co lại trước (`flex-shrink: 1`, rộng tối thiểu 7rem).
- Tiêu chí xong: giữ Ctrl và lăn: chữ và số dòng đổi ngay, con trỏ và vùng chọn đúng chỗ, Ctrl+Z vẫn hoàn tác; mở lại app còn cỡ cũ; mọi tab SQL cùng cỡ.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| B1 | go-tester | `SetSqlEditorFontSize`, `sanitize` | 0, 8, 32 → lưu; 7, 33, -1 → STE004, file không đổi; file sẵn có giá trị 99 → đọc ra 0 |
| B1 | go-tester | `SaveSettings` | cỡ đang lưu 20, input gửi 0 → vẫn 20 |
| F1 | react-tester | `SqlTabActionBar`, `useSqlRunner` | chưa kết nối → khoá; Ctrl+E → một toast, không gọi `ExecuteSql`, không gọi `connectProfile` |
| F2 | react-tester | `mongoCompletionSource` | ba vị trí ở F2, `explicit` đúng → có; `explicit` sai → như cũ; trong chuỗi, comment → không; sau `{` → không |
| F3 | react-tester | `settingStore` | tăng từ 0 ở medium → 15; kẹp 8 và 32; bấm 5 lần trong 300 ms → một lần gọi IPC với giá trị cuối |
| F3 | react-tester | `SqlEditor` | phím, Ctrl+wheel, wheel không Ctrl; đổi cỡ không tạo lại view, undo còn |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B1-01 | go-tester | `module.SaveSettings` | thư mục cấu hình tạm | lưu mọi trường, theme sai | file đúng; STE004 |
| RG-B1-02 | go-tester | `module.GetSettings` | file cũ không có trường mới, file hỏng | đọc | giá trị cũ; mặc định |
| RG-F1-01 | react-tester | `SqlTabActionBar` | profile đã kết nối | Connect, Run, Huỷ, chọn database | gọi đúng handler |
| RG-F1-02 | react-tester | `useSqlRunner` | đã kết nối | chạy, huỷ, chạy chồng, tải thêm | như test sẵn có |
| RG-F2-01 | react-tester | `mongoCompletionSource`, `redisCompletionSource` | test sẵn có, trừ case dòng 228-231 | gõ tự nhiên | như cũ |
| RG-F3-01 | react-tester | `SqlEditor` | test sẵn có | Ctrl+E, F, Q, Tab, Enter | như cũ |
| RG-F3-02 | react-tester | `SqlTabActionBar.file` | tab có và không có file | mở menu encoding | "Mở lại với encoding" chỉ khi có file; gọi đúng encoding |
| RG-F3-03 | react-tester | `settingStore`, `SettingModal` | cỡ editor 20 | Reset, Save, Cancel | cỡ editor không đổi, không báo chưa lưu |

- Test cũ phải pass nguyên trạng: `editorCompletions.test.ts` (trừ case dòng 228-231), `SqlEditor.test.tsx`, `SettingModal*.test.tsx`, `settingStore*.test.ts`, `connectProfile.test.ts`.
- Test cũ được phép sửa theo plan; react-tester sửa, riêng spec e2e do react-frontend sửa:
  - `SqlTabActionBar.test.tsx:87-100` (R8, Q5) "connects and executes from the buttons", "keeps Run SQL enabled" → Run khoá khi chưa kết nối.
  - `useSqlRunner.test.tsx` (R8, Q5): case tự kết nối rồi chạy → toast, không chạy.
  - `SqlTabDetail.test.tsx` (R8, Q5), các case dùng Run, Ctrl+E hoặc ô database khi chưa kết nối:
    - "stores the profile picked in the dropdown on this tab" → Run khoá, Connect bật.
    - nhóm "network profile without a saved password" → nhóm "profile that is not connected": Run khoá tới khi kết nối; Ctrl+E ra một toast, không modal, không IPC.
    - "is shown for a PostgreSQL profile...", "lists every database of the tree..." → chỉ thêm chuẩn bị profile đã kết nối, giữ nguyên assert.
    - "picking a database does not open it when the profile is not connected" → "locks the database picker while the profile is not connected".
  - `editorCompletions.test.ts:228-231` (R8) "gives nothing when no letter of the value was typed, even when explicit": hai assert `explicit = true` ở `db.users.find({ a: |` và `[|` đổi từ `null` sang danh sách `VALUE_FUNCTIONS`; đổi tên case thành "offers the value functions on an explicit request when no letter was typed". Sửa trước khi làm F2, đỏ tới khi F2 xong. Case không explicit (dòng 223) giữ nguyên.
  - `sqlEditorTheme.test.ts` (R9): `fontSize` mới.
  - `frontend/e2e/sql.spec.ts` (R8, Q5): chỉ `openSqlTab`, theo F1 bước 4.

## Checklist verifier
- [ ] package Go: `internal/modules/setting`; binding `SetSqlEditorFontSize`, `AppSettings.sqlEditorFontSize`.
- [ ] coverage include: các file FE ở F1–F3 (không gồm `frontend/e2e/sql.spec.ts`).
- [ ] suite e2e sẵn có: sau `bun run e2e:build`, trong `frontend/` chạy `node_modules/.bin/playwright test sql.spec.ts`, không đặt `E2E_DIR` → mọi case đạt.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-SET-01 | R8 | Chọn profile PostgreSQL chưa kết nối → Run và ô database khoá; Ctrl+E → toast; Connect → cả hai mở, chạy được | auto-ui | `db` |
| VF-SET-02 | R8 | MongoDB: Ctrl+Space ở editor trống, `db.users.find({ a: ` và `db.foo.` → popup đúng; trong chuỗi → không có | auto-ui | `db` |
| VF-SET-03 | R9 | Ctrl+`+` 4 lần, Ctrl+lăn xuống, Ctrl+0 → cỡ chữ và số dòng đổi; chữ của thanh công cụ và lưới không đổi; nội dung, vùng chọn, undo còn | auto-ui | không cần |
| VF-SET-04 | R9 | Cỡ 24, gõ để hiện gợi ý → popup sát con trỏ; tải lại app → vẫn 24 | auto-ui | `db` |
| VF-SET-05 | R9 | Thanh công cụ ở 3 cỡ, 2 theme → encoding ngay sau Run, cùng chiều cao và nền với nút bên cạnh; đang chạy thì nằm sau nút Huỷ; menu đủ mục | auto-ui | `db` |

## Checklist review
- [ ] bất biến: Settings không ghi đè cỡ chữ; timer lưu không chạy nhiều bản; listener `wheel` được gỡ.
- [ ] `run` không đổi state nào khi chưa kết nối.
- [ ] không được đổi: `connectProfile`, luồng mở file, dialect, `detach`.

## Tiêu chí xong của branch
- [ ] Không có cách nào từ tab SQL làm app tự kết nối khi bấm Run hoặc Ctrl+E.
- [ ] Ctrl+Space có gợi ý ở ba vị trí; cỡ chữ editor chỉnh được và nhớ được.
