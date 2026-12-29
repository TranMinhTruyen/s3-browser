# Verify Playwright và evidence QA

## Chạy Playwright (mọi agent và phiên chính)
- **Chỉ qua `s3b-check e2e`** (gốc repo), không gọi `playwright test` hay `bun run e2e` trực tiếp, không tự viết config trong `.run/`, không bọc `timeout`, không `DEBUG=pw:api` tay. Tool dùng `frontend/playwright.config.ts`, reporter JSON, in bảng: Case, Kết quả, Thời gian, Lỗi đầu, File lỗi.
- Build một lần mỗi branch (`bun run --cwd frontend e2e:build`), chỉ build lại khi code Go/Rust đổi. Tool tự chép exe + DLL vào `frontend/e2e/.run/app` (bỏ chép khi hash build không đổi), xoá dữ liệu app, mở app, tắt đúng pid của nó.
- **Lần đầu**: cả bộ của thư mục (`--e2e-dir <thư mục>`), chạy hết case. **Vòng sửa**: chỉ case lỗi và case bị ảnh hưởng (`process.md` §Chạy lại theo lớp) `--grep "<mã>|<mã>" --keep` (dừng ở lỗi đầu, giữ app cho lần sau; build đổi thì tool tự mở lại). Xong vòng sửa: `s3b-check e2e --stop`. `--keep` giữ dữ liệu app giữa các lần: case cần app trống thì không `--keep`.
- Timeout giữ mặc định (60 giây mỗi test, tool chặn trên 120); case treo là lỗi cần đọc, không tăng timeout.
- Case lỗi: `Read` file ở cột "File lỗi" (`error-context.md`: lỗi và ảnh chụp cây trang), không đọc `report.json`/`test.txt` cả file. Cần vết thao tác thì `--grep <mã> --api-log` (12 dòng `pw:api` cuối).
- "Cổng app đang bận" → chạy lại với `--kill-stale` (chỉ tắt `S3Browser-server.exe` của e2e).
- Secret S3: người dùng đặt trong `test-env/.env.e2e` (gitignored, agent không đọc được), dạng `E2E_S3_ENDPOINT=http://localhost:10010`, `E2E_S3_ACCESS_KEY=...`, `E2E_S3_SECRET_KEY=...` (P1 của `test-env/test-profiles.txt`). Tool chỉ nhận key `E2E_*`; không bao giờ ghi secret vào lệnh, log hay file khác. Thiếu file → case S3 `test.skip`, chấm `BLOCKED`.
- Desktop (`auto-desktop`) vẫn chạy bằng `s3b-check desktop`.

## Verify Playwright (branch có bảng "Verify Playwright")
- **Bắt buộc khi branch có task F** (UI): ít nhất 1 case `auto-ui`. Branch không có task F thì không có bảng, không có bước `e2e-writer`, và verifier ghi `BỎ QUA (không có task F)` cho dòng này, tính là đạt. Planner vẫn có thể thêm bảng cho branch không có F chỉ khi thay đổi hiện trên UI và không unit test nào chứng minh được.
- `planner` liệt kê case trong "Verify Playwright" của `plan/<slug>.md` (B2). `e2e-writer` viết chúng vào `sprints/sprint-NN/verify/<slug>/` ngay trước bước verify của B4, theo `e2e-spec.md`: mỗi nhóm tính năng một `<nhóm>.scenario.md` (case, "Cách chạy", bảng kết quả ID/Kết quả/Bằng chứng/Ghi chú + dòng ngày chạy) và `<nhóm>.spec.mts`; branch một nhóm: `scenario.md` + `verify.spec.mts`; case `auto-desktop`: `<nhóm>.desktop.spec.mts` hoặc `verify.desktop.spec.mts`.
- Ảnh bước (trừ `-zoom<n>.png`) rộng 2380 (màn hình 1920x1080 + cột chú thích 460px), cao ít nhất 1080; ảnh sai cỡ ngoài case hẹp có chủ ý, hoặc số trên ảnh không khớp cột chú thích → "agent nên sửa: e2e-writer".
- **Chạy case `auto-desktop`** (bản desktop thật qua WebView2), ở gốc repo: `bun run --cwd frontend e2e:desktop-build`, rồi `tools/s3b-check/target/release/s3b-check.exe desktop --exe <exe portable> --with <dll> --e2e-dir sprints/sprint-NN/verify/<slug>` (vòng sửa: thêm `--grep <mã case>`). `<exe portable>`, `<dll>` lấy ở mục "Desktop e2e" của `test-env/README.txt`; thiếu mục → case `BLOCKED`, "Cần hỏi người dùng". Kết quả ghi vào bảng của scenario chứa case đó. App cùng tên exe đang chạy → tool dừng, case `BLOCKED`. Kéo thả thật lỗi vì máy khoá màn hình → `BLOCKED`.
- `verifier` chỉ chạy khi `s3b-check` và checklist **không có FAIL** (ngược lại `BỎ QUA`, chạy ở lần verify sau): khởi động Docker test-env nếu cần (`s3b-check env up --profile <profile>`: đã healthy thì bỏ qua, tự chờ healthy), `bun run e2e:build` trong `frontend/`, rồi `s3b-check e2e --e2e-dir sprints/sprint-NN/verify/<slug>` (§Chạy Playwright). Chấm mỗi case `ĐẠT`, `KHÔNG ĐẠT`, `BLOCKED` (do môi trường, kèm lý do), `MANUAL`.
- `KHÔNG ĐẠT` là lỗi của branch như một FAIL của verifier. Code đúng hợp đồng nhưng spec sai → "agent nên sửa: e2e-writer" (chỉ sửa case đó). `BLOCKED` được báo người dùng và không tính là đạt.
- Cả `verify/` commit cùng PR của branch, gồm mọi ảnh `out/*.png` (kể cả `-zoom<n>` và ảnh cũ); phần còn lại commit trên `SP-NN/sprint_docs`. Ảnh lộ tên user hay đường dẫn máy thì không commit.

## Test case và evidence QA
- `qa-tester` chạy **chỉ khi người dùng yêu cầu rõ**. Case ở mức người dùng; không thay unit test.
- Case trong `sprints/sprint-NN/testcases.md`, mã `TC-<requirement>-<NN>`, chế độ chạy `auto-ui` (Playwright Test ở chế độ server, fixture `frontend/e2e`), `auto-cli` (trích kết quả test/lệnh) hoặc `manual` (kèm lý do).
- Evidence trong `sprints/sprint-NN/evidence/<branch-slug>/`: `<TC-ID>-NN.png`, `<TC-ID>.console.log`, `evidence.spec.mts` chạy lại được (`s3b-check e2e --e2e-dir sprints/sprint-NN/evidence/<branch-slug>`). Sản phẩm giao: `sprints/sprint-NN/evidence/sprint-NN_evidence.xlsx` từ `bun run --cwd docs evidence ../sprints/sprint-NN` (`docs/scripts/evidence-xlsx.mjs`, `exceljs`); không sửa tay file Excel. Kết quả chỉ `PASS`, `FAIL`, `BLOCKED`, `MANUAL`; không PASS khi chưa chạy.
- Ảnh/log không lộ secret, key, token hay endpoint thật (làm mờ ô secret trước).
- `testcases.md` và `evidence/` commit cùng PR của branch nếu đã có lúc ship; phần còn lại commit trên `SP-NN/sprint_docs`.
