# code-reviewer — SP-21/sql_connect_modal — B7, F16, F17, F18, RG-B7-01..03, RG-F16-01..02, RG-F17-01..02, RG-F18-01..03 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/007-verifier.md
## Cần xử lý

### 1. Danh sách phát hiện

Không có phát hiện từ `medium` trở lên.

- Q1 [low] [playwright.config.ts:24](../../../../frontend/playwright.config.ts#L24): đổi `viewport` 1280x800 → 1920x1080 nằm ngoài plan (không task nào liệt kê file này, không log agent nào ghi đã sửa; file đổi lúc 14:29, giữa log 005 và 006 của verifier). Thay đổi áp cho mọi spec `frontend/e2e/**` và mọi kịch bản verify. Ý định giữ thì ghi lý do vào checkpoint/decisions và để ở PR `sprint_docs` hoặc commit riêng; không thì trả lại 1280x800 (người dùng hoặc orchestrator quyết, không chặn). Agent: không giao (orchestrator xác nhận với người dùng).
- C1 [low] [003-react-frontend.md](003-react-frontend.md): báo cáo `react-frontend` ghi "Cỡ giao diện: chưa xem tay" (mục "Kích thước viết bằng rem" yêu cầu tự kiểm 3 cỡ). Đã bù bằng VF-SCM-07 (ảnh small/medium/large, footer và checkbox không tràn; xem `verify/sql_connect_modal/out/VF-SCM-07-large.png`), nên không cần làm lại. Agent: không giao.
- Q2 [low] [DbProfileModal.tsx:54-56](../../../../frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx#L54): dòng thứ hai của doc comment modal dài khoảng 150 ký tự (dài hơn các dòng còn lại trong file) → ngắt dòng cho cùng độ rộng với code xung quanh. Agent: `react-frontend` (chỉ khi có vòng sửa khác).
- B1 [low] [dbProfileStore.ts:211-216](../../../../frontend/src/pages/sql/stores/dbProfileStore.ts#L211): nếu modal đóng sau khi Go đã qua bước `isCallCanceled` (sau `open`, trong `create`/`savePassword`), Go vẫn `attach` nhưng FE vào nhánh `signal?.aborted` → `loadDbProfiles` đặt `isConnected: false` cho profile đó. Trạng thái tự khớp lại ở lần Connect sau (Go `connect`/`connectInput` thấy `mainOf` đã có và trả thành công không mở thêm), cửa sổ rất hẹp; đúng theo plan F16 bước 2. Ghi nhận, không sửa. Agent: không giao.

Đã đối chiếu, không có phát hiện:
- Checklist review: mọi nhánh lỗi sau `open` thành công (huỷ, `create` lỗi, `savePassword` lỗi) gọi `closeConns(connId)`; `closeConns` luôn ngoài `mu` (trong `attach` gọi sau `Unlock`); `attach` là chỗ duy nhất ghi `m.mains[...] =` (grep `m.mains\[` chỉ có dòng 248 ghi). Không log `openParams`/`Secret`/`Password` (`paramsFail` chỉ log `profileId`, `provider`; `failCall` chỉ nhận `path`; `openError` chỉ `database/host/port`). Secret chỉ ghi qua `seal` khi `SavePassword` và provider mạng (đường mới: `create` qua `prepare`, input.Secret rỗng khi không tick; đường có id: điều kiện `stored.Provider != providerSqlite`). `testInput` không ghi DB app, không đụng `mains`. Đường có id dùng `profileParams(stored)`, chỉ thay `Password`; `savePassword` lấy mọi field khác từ `stored`.
- FE: `connectWithInput` qua `runExclusive` khi có id; huỷ → không `set`, chỉ `loadDbProfiles`; Test connection kiểm `signal?.aborted` trước toast; `onSubmitConnect`, `onSubmitTestConnection`, `onClickTestConnection`, `onClickConnect` đều `useCallback` với deps ổn định.
- Hành vi cũ: RG-B7-01 (`profileParams` giữ thứ tự errUnsupported trước giải mã, sqlite không giải mã; `connect` gọi `attach` đúng vị trí), RG-B7-02 (nhánh lỗi `connect` không đổi), RG-B7-03 (`create`/`update`/`prepare` không đổi); RG-F16-01/02 (`saveDbProfile`, `connectDbProfile`, `toDbProfileInput` không đổi); RG-F17-01/02 (chế độ profile giữ tiêu đề, nút, `showKeepPassword` chỉ thêm `!isConnect`); RG-F18-01..03 (Import giữ `notifyNoBackend`, guard `DbProfiles` giữ trước nhánh mới, `SqlTabDetail`/`useSqlRunner` không đổi). Test sửa đúng phạm vi plan cho phép (fixture `hasSecret: true`, tách `it.each` Connect/Import).
- File "không được đổi" (`DbProfileRefInput`, `ConnectDb`, `prepare`, `validateConfig`, `submodule_query_mng.go`, `pages/s3/**`, `sqlToast.ts`, `DbProfileItem.tsx`, `SqlTabDetail.tsx`, `useSqlRunner.ts`, `internal/pkg/db/**`): không bị đổi.
- Hợp đồng: tên method, chữ ký, `ConnectDbInput` (json `profile`, `savePassword`), alias cạnh `DbProfileRefInput`, 4 key i18n R8 đủ 7 ngôn ngữ, không message code/event mới. Lệch nhỏ có lợi: bước 6.7 tách thành helper `savePassword` (cùng hành vi plan, tester đã phủ).
- Hiệu năng: không chạm đường nóng; một lần `open`, mở xong mới ghi DB app; selector store trả hàm/bool.

### 2. Kế hoạch sửa
Không có mục chặn.
Bỏ qua được (low, không chặn): Q1 (người dùng xác nhận giữ hay trả viewport), C1, Q2, B1.

## Kết quả
- Phạm vi: `git diff HEAD` 24 file (review-pack), snapshot `review-1.diff`.
- Bảng verifier 006/007: mọi mục PASS (Playwright 7/7 ĐẠT, M1/M2 manual); go-tester B7 + RG-B7-01..03 PASS (không chạy được `-race` do thiếu cgo, đã ghi trong 002); react-tester coverage 5 file ≥ 98.8%.
- Vấn đề có sẵn: không có mới đáng ghi (rủi ro R8 "profile mạng không cần mật khẩu mở modal mỗi lần Connect" đã nằm trong MEMORY mục 2).
- Cần cập nhật CLAUDE.md: không.
- Kết luận: ĐẠT
<!-- end -->
