# Điều tra bổ sung #1 — design_workspaces (Báo cho planner của 002) — 2026-12-21

Không chạy `graphify update` (câu hỏi chỉ cần Grep chuỗi trên `frontend/`, đã quét cả `frontend/src/test`).

## 1. Nơi còn dùng tintedColor / getProfileTextColor / getProfileBackground
| Symbol | Kết quả Grep (`frontend/`, trừ node_modules) |
|---|---|
| `tintedColor` | định nghĩa [tintedColor.ts:14](frontend/src/common/theme/tintedColor.ts); dùng duy nhất [UploadPickerModal.tsx:9,279](frontend/src/pages/s3/modals/upload/UploadPickerModal.tsx) (`{...tintedColor('red', 'button')}` trên nút `removeSelected`); test [tintedColor.test.ts](frontend/src/test/common/theme/tintedColor.test.ts) |
| `getProfileTextColor`, `getProfileBackground` | 0 kết quả (đã bị xoá khỏi mã nguồn và test) |

- Plan nói xoá `tintedColor` ở F3 nhưng danh sách file F3 không có `UploadPickerModal.tsx` → agent báo đúng. Muốn xoá hàm phải thêm vào F3: `UploadPickerModal.tsx` (bỏ import dòng 9 và spread dòng 279; nút Xoá đã chọn cần màu đỏ khác: chọn `color="red" variant="light"` hay kiểu khác là quyết định của planner), xoá `tintedColor.ts` và `tintedColor.test.ts` (plan đã cho phép xoá test này, [design_workspaces.md:120](sprints/sprint-22/plan/design_workspaces.md)).
- Test sẵn có phủ UploadPickerModal: Grep `UploadPickerModal` trong `frontend/src/test` chưa chạy; react-tester cần kiểm khi thêm task (chưa xác minh).

## 2. EmptyState
- HistoryModal [HistoryModal.tsx:67-69](frontend/src/pages/s3/modals/history/HistoryModal.tsx): `label.emptyLbl` là giá trị rỗng của ô `destPath` trong một thẻ lịch sử (nhánh `item.destPath ? <Anchor> : <Text>`), không phải trạng thái rỗng của danh sách → **không** dùng EmptyState. Agent đúng.
- SqlResultPanel [sqlResult/SqlResultPanel.tsx:176-181](frontend/src/pages/sql/components/sqlResult/SqlResultPanel.tsx): `statements.length === 0 && !cancelled` trả `Loader` khi `running`, ngược lại `null` → không có chữ rỗng; điều kiện hiện tại không đổi (plan dòng 23: "không đổi điều kiện hiện") → **không** áp. Đường dẫn plan ghi `pages/sql/components/SqlResultPanel.tsx` không tồn tại; đúng là `pages/sql/components/sqlResult/SqlResultPanel.tsx`. Nếu sau này muốn thêm chữ "chưa chạy truy vấn" thì là tính năng mới + key i18n, ngoài phạm vi.

## 3. Đo cuộn F4 (10.000 dòng × 20 cột)
Dữ kiện có sẵn:
- WebView2 gắn Playwright qua CDP: [desktop.fixtures.ts:43-58](frontend/e2e/desktop.fixtures.ts) (`connectOverCDP(E2E_CDP_URL)`), cấu hình [playwright.desktop.config.ts](frontend/playwright.desktop.config.ts); lệnh chạy ở [desktop.fixtures.ts:3-5](frontend/e2e/desktop.fixtures.ts) (`s3b-check desktop --exe <portable> --with <dll> -- playwright test -c ...`). File ghi "MẪU ĐỂ DUYỆT, chưa chạy trên Windows" → khả thi nhưng chưa được kiểm chứng; chưa xác minh bằng cách chạy.
- Dữ liệu: bản portable khởi động trống. [sql.spec.ts:57-70,90-105](frontend/e2e/sql.spec.ts) tạo profile SQLite `dbFile` ([sql.spec.ts:15](frontend/e2e/sql.spec.ts), seed bằng `node:sqlite`), chạy `SELECT * FROM users ORDER BY id`, trang đầu 10.000 hàng, cuộn bằng `scrollTop` của cha `[class*="_canvas_"]` ([sql.spec.ts:100-103](frontend/e2e/sql.spec.ts)). Dùng được làm nguồn cho DataGrid (qua `TableDataView`/kết quả SQL); cần bảng ≥ 20 cột (seed hiện chưa biết số cột, chưa xác minh).
- Lưới ảo hoá `useVirtualizer`, `ROW_HEIGHT = 32` × `useUiScale` ([DataGrid.tsx:17,104](frontend/src/components/display/dataGrid/DataGrid.tsx)).
- Cách đo khả thi: trong `page.evaluate`, đặt `scrollTop` tăng dần bằng `requestAnimationFrame` 5 giây trên phần tử cuộn, ghi hiệu `performance.now()` giữa các khung → trung bình FPS và khung dài nhất; hoặc CDP `Tracing`/`Performance.getMetrics` qua `context.newCDPSession(page)`. Chạy trước/sau trên cùng exe portable: bản "trước" cần build commit gốc branch (`git log`/`git diff` chỉ xem; build do người/agent có quyền).
- Điều kiện cho plan: (a) thêm task đo cho verifier/e2e-writer (không phải react-frontend), (b) cần exe portable + `s3b_db.dll`, màn hình Windows mở khoá, (c) hai bản build (gốc và sau), (d) seed bảng ≥ 20 cột × ≥ 10.000 hàng, (e) lặp ≥ 3 lần lấy trung vị vì WebView2 dao động, (f) ngưỡng "không kém quá 5%" ở [design_workspaces.md:86](sprints/sprint-22/plan/design_workspaces.md) nên ghi cả cỡ giao diện đo (scale mặc định). Phương án dự phòng nếu desktop không chạy được: đo trên web (`playwright.config.ts` + `server.mjs`, Chromium), nêu rõ số này không phải WebView2 — là lựa chọn của planner/người dùng.

## Lệnh đã chạy
- Grep `tintedColor|getProfileTextColor|getProfileBackground` trong `frontend/`; đọc HistoryModal, SqlResultPanel, UploadPickerModal, desktop.fixtures.ts, sql.spec.ts, plan design_workspaces.md.
