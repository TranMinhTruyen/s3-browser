# react-frontend — SP-23/db_objects — V3-1 (F3 b2, b4) — vòng sửa sau review 3 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/db_objects/25-verifier.md, 27-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- V3-1: `countTableRows(scope, table, signal): Promise<number | null>` (sửa) — `callIPC` trả `undefined` (thành công, Go bỏ body 0) → `0`; `null` (lỗi/huỷ) → `null`; số giữ nguyên.
  Vì sao: sửa ở nơi đổi nghĩa giá trị; không đổi `Output`/`callIPC` dùng chung, `useTableStats` không đổi. Ước lượng: +2 dòng, 0 hàm mới.

## Kết quả
- V3-1: đã sửa. Nguyên nhân gốc: `?? null` gộp `undefined` (body 0 bị `omitempty`) với lỗi.
- File đã sửa: `frontend/src/pages/sql/utils/dbObjectSource.ts`. Không đổi locale, test, bindings.
- Function đã sửa: `countTableRows`.
- Test viết trước: 3 case FAIL đã PASS; 3 file hẹp 30/30. `vitest related` PASS (51 file, 1149 test).
- Coverage `dbObjectSource.ts` (chỉ chạy test hẹp): lines 100%, branches 98,29%; nhánh chưa phủ ở dòng 186, 288, không phải dòng vừa sửa.
- tsc sạch; `biome check --write` không sửa gì (chỉ báo info lệch schema `biome.json` 2.6.11 / CLI 2.6.12, có sẵn).
- Đã rà lại: 1/1 file đã đổi, lỗi tự tìm thấy: không có.
- `s3b-check verify --base 03088558 --only fe --skip-tests`: ĐẠT. i18n, File FE đổi có test, console.*, tsc, oxlint, biome, knip PASS; Rust/Go BỎ QUA; CẢNH BÁO "Test cũ không bị sửa" (`SqlTabPage.test.tsx` 7 dòng, `SqlTabPageClose.test.tsx` 2 dòng, plan cho phép, có từ trước).
- Cỡ giao diện: chưa xem tay (không đổi bố cục). Chưa chạy lại Playwright VF-DBO-05 (thuộc verifier).
