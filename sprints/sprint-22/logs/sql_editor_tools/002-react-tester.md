# react-tester — SP-22/sql_editor_tools — F1, F2, F3, RG-F1-*, RG-F2-*, RG-F3-* — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Báo cho planner 1 (mức cao, F2 bước 2): test cũ "phải pass nguyên trạng" mâu thuẫn hành vi mới
- `frontend/src/test/pages/sql/utils/editorCompletions.test.ts:228-231` "gives nothing when no letter of the value was typed, even when explicit" assert `toBeNull()` cho `db.users.find({ a: |` và `db.users.find({ a: [|` với `explicit = true`.
- F2 bước 2 và "Tiêu chí xong" yêu cầu đúng hai vị trí đó trả `VALUE_FUNCTIONS`. Plan lại xếp file này vào "Test cũ phải pass nguyên trạng".
- Đã làm: không sửa test cũ; viết test mới theo plan (`editorCompletions.explicit.test.ts`). Test cũ đang PASS và sẽ FAIL sau khi F2 được code.
- Phương án: (a, đề xuất) thêm test này vào "Test cũ được phép sửa theo plan" và tester đổi nó ở bước bổ sung (hai assert explicit chuyển sang test mới); (b) bỏ F2 bước 2, khi đó phải bỏ 6 test đỏ "offers the value functions ...".
- `react-frontend` không được coi test này là lỗi của mình.

### Ghi nhận cho planner 2 (mức thấp): test cũ đã sửa ngoài nhóm "auto-connect"
`frontend/src/test/pages/sql/components/SqlTabDetail.test.tsx` có các case không phải auto-connect nhưng trái R8/F1 (plan cố ý đổi hành vi), đã cập nhật:
- "stores the profile picked in the dropdown on this tab": Run SQL của profile chưa connect từ `toBeEnabled` thành `toBeDisabled` (thêm assert Connect bật).
- Hai case database selector (PostgreSQL, login database): thêm tiền điều kiện `setConnected(..., true)`; assert giữ nguyên, vẫn PASS trên code hiện tại.
- "picking a database does not open it when the profile is not connected" thành "locks the database picker while the profile is not connected".

## Kết quả

### Test đỏ
Đường dẫn tính từ `frontend/src/test/`.

| File / tên test | Mã task / RG / PERF | Trên code hiện tại (PASS cũ / FAIL mới) |
|---|---|---|
| `pages/sql/components/SqlTabActionBar.test.tsx`: Run SQL khoá khi chưa connect; `lock until connected` (chưa connect, đang connect) | F1 | FAIL mới (3); case `connected` PASS (giữ hành vi) |
| `pages/sql/hooks/useSqlRunner.test.tsx`: chỉ cảnh báo (PostgreSQL có/không lưu mật khẩu, SQLite), giữ kết quả cũ khi đã disconnect | F1 | FAIL mới (4) |
| `pages/sql/components/SqlTabDetail.test.tsx`: Run khoá, Ctrl+E một toast, database picker khoá, profile vừa chọn | F1 | FAIL mới (4) |
| `pages/sql/utils/editorCompletions.explicit.test.ts`: Ctrl+Space ra `db`, VALUE_FUNCTIONS, COLLECTION_METHODS | F2 | FAIL mới (13) |
| `common/stores/settingStoreFontSize.test.ts`: hằng số, load, bước, kẹp 8/32, debounce 300 ms, lỗi lưu | F3 | FAIL mới (15) |
| `pages/sql/components/sqlEditor/SqlEditor.fontSize.test.tsx`: biến CSS, requestMeasure, undo, phím, Ctrl+wheel, gỡ listener | F3 | FAIL mới (9) |
| `pages/sql/components/SqlTabDetail.toolbar.test.tsx`: thứ tự nút, Cancel, hai nút cỡ chữ, khoá ở 8/32 | F3 | FAIL mới (6) |
| `pages/sql/components/sqlEditor/sqlEditorTheme.test.ts`: fontSize theo `--sql-editor-font-size` | F3 | FAIL mới (1) |

Tổng 55 test đỏ, lý do fail đúng là thiếu hành vi mới. Console: SẠCH (không có warning `act`, không có `stderr`).

### Kịch bản hồi quy của plan

| Mã RG | File test / tên test | Kết quả |
|---|---|---|
| RG-F1-01 | `SqlTabActionBar.test.tsx`: hai test `RG-F1-01` (Run, chọn profile/database, Cancel); Connect đã có sẵn | PASS |
| RG-F1-02 | `useSqlRunner.test.tsx`: test sẵn có (run, cancel, chạy chồng, load more) | PASS |
| RG-F2-01 | `editorCompletions.test.ts` (sẵn có); `editorCompletions.explicit.test.ts` > `positions that stay silent` | PASS (xem Báo cho planner 1) |
| RG-F3-01 | `SqlEditor.test.tsx` (Ctrl+E/F/Q); mới `SqlEditor.keys.test.tsx` (Tab, Enter) | PASS |
| RG-F3-02 | `SqlTabActionBar.file.test.tsx` (sẵn có, không đổi) | PASS |
| RG-F3-03 | mới `settingStoreFontSizeKeep.test.ts`, `SettingModalFontSize.test.tsx` | PASS |

### Ghi chú cho react-frontend
- Tên mà test dựa vào: state `sqlEditorFontSize`, action `changeSqlEditorFontSize(step)`, hằng `SQL_EDITOR_FONT_MIN/MAX`, `SQL_EDITOR_DEFAULT_PX`, binding `SetSqlEditorFontSize`, biến CSS `--sql-editor-font-size`, key `sqlTab` `toast.notConnected`, `tooltip.fontDecrease`, `tooltip.fontIncrease` (chữ `en` đúng như plan).
- Listener wheel gắn trên phần tử container của `SqlEditor` (div cha của `.cm-editor`).
- `tsc` sẽ báo lỗi trên test mới cho tới khi có state, action, hằng và binding (bình thường ở bước đỏ).

### Không test được
- Menu encoding `position="bottom-start"` và việc bỏ `ml="auto"`: jsdom không có layout; chỉ kiểm thứ tự DOM.
- Coverage và `s3b-check verify`: không chạy ở chế độ đỏ.

### File test đã sửa / tạo mới
- Sửa: `SqlTabActionBar.test.tsx`, `SqlTabDetail.test.tsx`, `useSqlRunner.test.tsx`, `sqlEditorTheme.test.ts`.
- Mới: `editorCompletions.explicit.test.ts`, `settingStoreFontSize.test.ts`, `settingStoreFontSizeKeep.test.ts`, `SettingModalFontSize.test.tsx`, `SqlEditor.keys.test.tsx`, `SqlEditor.fontSize.test.tsx`, `SqlTabDetail.toolbar.test.tsx`.
