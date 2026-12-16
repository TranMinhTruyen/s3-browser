# Plan SP-21/sql_mode_docs (R4)

- Thứ tự: branch 9/9 (cuối, Q1: R4 làm sau cùng). Tách từ `origin/SP-21/release` sau khi PR `SP-21/erd_view` đã merge (Q2) — tài liệu mô tả đúng UI đã có của R1–R3, R5–R7.
- Hợp đồng dùng: không có (tài liệu). Nhãn UI lấy nguyên văn từ `frontend/src/locales/<mã>/**` của chính branch này.
- Agent: `react-frontend` viết tài liệu và kịch bản chụp (như sprint-15 R1–R4); không có tester unit; `verifier` kiểm.

## Task native (rust-native)
không có.

## Task backend (go-backend)
không có.

## Task frontend (react-frontend)

### D1: Kịch bản chụp ảnh chế độ SQL trong `shots.mjs` (R4)
- Mục tiêu: chụp 5 ảnh chế độ SQL có ghi chú cho 7 ngôn ngữ, dữ liệu demo tự tạo, không cần DB mạng.
- File:
  - `docs/scripts/sql-demo.mjs` (tạo: tạo file SQLite demo)
  - `docs/scripts/shots.mjs` (sửa), `docs/scripts/annotations.json` (sửa)
  - `docs/user-guide/<7 mã>/images/sql-*.png` (tạo, do script sinh)
- Bước thực hiện:
  1. `sql-demo.mjs` (chạy bằng `bun`, dùng `bun:sqlite`): nhận đường dẫn đích, tạo file SQLite có `customers(id PK, name, email, created_at)`, `orders(id PK, customer_id FK→customers, total, status)`, `order_items(order_id FK→orders, line_no, product, qty, PRIMARY KEY(order_id, line_no))`, view `order_totals`; 50 customer, 200 order, 600 item, dữ liệu cố định (không ngẫu nhiên) để ảnh giống nhau mỗi lần chạy.
  2. `shots.mjs`: thêm kịch bản `sql` chạy sau kịch bản S3 hiện có, cho mỗi ngôn ngữ: tạo file demo vào thư mục tạm (gọi `sql-demo.mjs`); chuyển sang chế độ SQL; tạo profile SQLite trỏ file demo (hộp thoại chọn file giả bằng `page.route` theo method id đọc từ bindings, đúng cách `shots.mjs` đang giả `ChooseImportFile`); Connect; mở cây. Chụp:
     - `sql-workspace`: navbar profile + cây (Tables, Views mở rộng) + tab SQL trống.
     - `sql-profile-modal`: modal tạo profile, ô loại DB mở danh sách 7 loại.
     - `sql-editor`: tab SQL có câu `SELECT` 3 dòng, popup gợi ý cột kèm kiểu đang mở (gõ `o.` sau alias), kết quả lưới bên dưới sau Ctrl+E.
     - `sql-table-data`: tab TableStructure `orders`, tab Data có 1 ô đã sửa và 1 dòng thêm (chưa Commit), thấy nút Commit/Rollback và "Changed rows".
     - `sql-erd`: cửa sổ ERD của schema `main` sau khi fit view (chụp ở trang `/?window=erd` sau khi bấm "View ERD" ở trang chính).
  3. `annotations.json`: khoá cho 5 ảnh, mỗi khoá đủ 7 ngôn ngữ (`en`, `vi`, `ja`, `zh-CN`, `zh-TW`, `ru`, `de`), chữ ghi chú dùng đúng nhãn UI của locale tương ứng; vị trí ghi chú theo selector như các khoá S3 hiện có.
- Dùng lại: hạ tầng `shots.mjs` (server mode, `page.route` giả hộp thoại, đọc method id từ bindings, cắt ảnh + ghi chú), `annotations.json` (thiếu khoá thì script thoát — memory 2026-11-08).
- Hiệu năng: không chạm app.
- Hành vi cũ phải giữ: ảnh S3 hiện có sinh lại giống nội dung cũ (RG-D1-01).
- Không được làm: không sửa code app để chụp ảnh; không dùng DB mạng/Docker trong `shots.mjs`; không ghi endpoint/đường dẫn máy cá nhân vào ảnh hay tài liệu.
- Phụ thuộc: không có.
- Tiêu chí xong: chạy `shots.mjs` (lệnh như hướng dẫn đầu file) → 35 ảnh `sql-*.png` (5 × 7) + ảnh S3 cũ, không lỗi khoá thiếu.

### D2: README 7 ngôn ngữ (R4)
- Mục tiêu: README có phần chế độ SQL, bỏ câu "in development".
- File: `README.md`, `README.vi.md`, `README.ja.md`, `README.zh-CN.md`, `README.zh-TW.md`, `README.ru.md`, `README.de.md` (sửa)
- Bước thực hiện:
  1. Viết bản `en` trước: thay dòng README.md:24 ("Other databases ... are in development") bằng mục "SQL mode": 7 DB (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB, Redis), TLS 6 chế độ, cây object nhiều database, tab SQL (chạy, định dạng, tìm/thay, gợi ý theo DB, file `.sql/.js/.mongodb/.redis/.txt`, kéo thả), sửa dữ liệu bảng và Commit, ERD; một ảnh `sql-workspace` (đường dẫn ảnh theo cách README đang dẫn ảnh S3).
  2. Dịch sang 6 ngôn ngữ, cùng cấu trúc heading; nhãn UI chép nguyên văn từ locale.
- Dùng lại: cấu trúc README hiện có.
- Hiệu năng: không chạm app.
- Hành vi cũ phải giữ: phần S3 không đổi nội dung (RG-D2-01).
- Không được làm: không đổi version/badge; không mô tả tính năng chưa có.
- Phụ thuộc: D1 (ảnh).
- Tiêu chí xong: 7 README có mục SQL cùng số heading; không còn "in development" cho DB.

### D3: User guide 7 ngôn ngữ + PDF (R4)
- Mục tiêu: chương "SQL mode" trong user guide và PDF dựng lại.
- File: `docs/user-guide/<7 mã>/user-guide.md` (sửa), `docs/user-guide/<7 mã>/S3Browser-user-guide.<mã>.pdf` (sinh lại bằng `docs/scripts/build-pdf.mjs`)
- Bước thực hiện:
  1. Bản `en`, chương mới sau các chương S3, gồm mục: chuyển chế độ S3/SQL; tạo profile theo từng loại DB (trường, cổng mặc định, database mặc định, TLS và CA file, SQLite read-only); kết nối và cây (database mở/đóng, Redis db số, MongoDB collection); tab SQL (Ctrl+E chạy, Ctrl+Q định dạng, Ctrl+F tìm/thay, gợi ý theo DB, chọn database của tab); MongoDB (lệnh JSON và cú pháp mongosh được hỗ trợ — liệt kê đúng bảng method của plan branch `mongo_shell_syntax`); Redis; file query (Open/Save/Save as, đuôi theo DB, kéo thả, encoding); tab Data (Fetch all, sửa ô, thêm/xoá dòng, Commit, Rollback, xác nhận khi xoá, MongoDB standalone ghi một phần); ERD (mở cửa sổ riêng, tab, hai panel, Refresh, tạo khoá ngoại và giới hạn của SQLite, trạng thái mất kết nối). Chèn 5 ảnh `sql-*`.
  2. Dịch 6 ngôn ngữ, ảnh theo thư mục ngôn ngữ; chạy `build-pdf.mjs` cho 7 bản.
- Dùng lại: cấu trúc chương và cách chèn ảnh của user guide hiện có; `build-pdf.mjs`.
- Hiệu năng: không chạm app.
- Hành vi cũ phải giữ: chương S3 không đổi (RG-D2-01).
- Không được làm: không ghi secret, endpoint thật.
- Phụ thuộc: D1.
- Tiêu chí xong: 7 PDF mới có chương SQL kèm ảnh đúng ngôn ngữ.

### D4: ARCHITECTURE 7 ngôn ngữ (R4)
- Mục tiêu: mục 2.11 (chế độ SQL) mô tả kiến trúc sau sprint-21.
- File: `docs/ARCHITECTURE.md` và 6 bản dịch `docs/ARCHITECTURE.<mã>.md` (sửa)
- Bước thực hiện:
  1. Bản `en`: luồng FE store (`dbProfileStore`, `dbTreeStore`, `sqlTabStore`, `sqlHintStore`) → binding `DbHandler` → Go `internal/modules/db` (kiểm/lưu profile, mã hoá secret, chuyển tiếp, ánh xạ mã lỗi DBE) → `s3b_db.dll` (FFI JSON, actor mỗi connection, cursor trang 10.000 dòng, 7 driver) và `s3b_file.dll`; bảng method Rust (`open`, `close`, `execute`, `fetch`, `schemaTree`, `listDatabases`, `tableInfo`, `tableRows`, `commit`, `schemaMetadata`, `createForeignKey`) với driver hỗ trợ theo `plan.md` §4.1; ERD ở cửa sổ riêng (`/?window=erd`, event giữa hai cửa sổ theo `plan.md` §4.2.7) + elkjs Worker; chọn Go/Rust theo `docs/conventions/go.md`.
  2. Dịch 6 ngôn ngữ cùng cấu trúc.
- Dùng lại: mục 2.11 hiện có.
- Hiệu năng: không chạm app.
- Hành vi cũ phải giữ: các mục khác không đổi (RG-D2-01).
- Không được làm: không sửa `docs/conventions/**`, `docs/S3Browser-architecture.vi.xlsx`.
- Phụ thuộc: không có.
- Tiêu chí xong: 7 bản có mục 2.11 cùng cấu trúc, bảng method khớp `dispatch.rs`.

### D5: CHANGELOG sprint-21, 7 ngôn ngữ (người dùng yêu cầu 2026-12-16)
- Mục tiêu: trang GitHub Releases nêu rõ từng thay đổi. Workflow lấy mục của version trong `CHANGELOG.md` làm nội dung release (`.github/scripts/release-notes.sh`), thay cho `--generate-notes`.
- File: `CHANGELOG.md` và 6 bản dịch (sửa).
- Bước thực hiện:
  1. Bản `en`: mục `## [Unreleased]` ngay trên `## [1.1.0-beta.20]`, theo Added/Changed/Fixed/Known issues, cùng văn phong mục beta.20. Nguồn: PR #65-#69, #71-#74 (`gh pr view <số>`) và code hiện tại. Chỉ ghi điều người dùng thấy được; bỏ #70, refactor, test, quy trình. Không ghi lỗi phát sinh rồi sửa ngay trong sprint-21.
  2. Dịch 6 ngôn ngữ cùng số mục; nhãn UI lấy nguyên văn từ locale.
- Không được làm: không đặt version (B6 hỏi người dùng rồi đổi tiêu đề), không sửa mục của bản cũ.
- Phụ thuộc: không có. Tiêu chí xong: 7 bản cùng số gạch đầu dòng mỗi mục.

### Điều chỉnh so với lúc lập plan (2026-12-16, ưu tiên hơn mô tả trong task)
- ERD có thêm: ô chọn hồ sơ/database/schema đổi ngay tab đang mở, nút + thêm tab trống; bốn nút toolbar là icon (New Foreign Key chỉ còn icon + tooltip); zoom dưới 30% bảng chỉ còn khung và header, muốn chọn cột khoá ngoại phải phóng to. Chi tiết: `plan/erd_view.md` mục "Điều chỉnh sau khi code". Tài liệu và ảnh theo UI thật.
- D1: `bun:sqlite` hay `node:sqlite` tuỳ lệnh chạy `shots` trong `docs/package.json`.
- D4: phần Rust mô tả theo `rust/README.md` (thay `dispatch::call`, `runtime.rs`, `registry.rs` đã bỏ).
- Branch này có thêm `.github/workflows/{pre-release,release}.yml`, `.github/scripts/release-notes.sh`, `docs/conventions/{release,frontend}.md` (session chính sửa, người dùng yêu cầu).
- Người dùng yêu cầu (2026-12-16): chụp lại cả 39 ảnh S3 trong branch này; ảnh tài liệu dùng chung thiết lập Playwright với frontend (`frontend/e2e/pageOptions.ts`, 1920x1080; docs lên `playwright` 1.66.0).
- D3, D4, D5 chạy song song (không chung file); PDF của D3 dựng sau khi có ảnh mới.

## Test

### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| D1–D4 | verifier | tài liệu, ảnh | khoá `annotations.json` đủ 7 ngôn ngữ; nhãn UI trong tài liệu khớp locale; ảnh tồn tại đúng đường dẫn |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-D1-01 | verifier | `shots.mjs` kịch bản S3 | như sprint-15 | chạy | ảnh S3 sinh đủ, không lỗi khoá |
| RG-D2-01 | verifier | README/user guide/ARCHITECTURE phần S3 | `git diff` | đọc diff | chỉ thêm/sửa phần SQL và dòng README:24 |

- Test cũ phải pass nguyên trạng: không có test code (branch chỉ đổi `docs/**`, `README*`).
- Test cũ được phép sửa theo plan: không có.

## Checklist verifier
- [ ] coverage include: không có file FE production.
- [ ] `shots.mjs` chạy hết, 35 ảnh `sql-*`; `annotations.json` đủ 7 ngôn ngữ cho 5 khoá mới.
- [ ] 7 PDF sinh lại; mở được, có chương SQL.
- [ ] Nhãn UI trong 7 bản khớp nguyên văn locale (đối chiếu các nhãn trong mục tab Data, ERD, menu).

## Checklist review
- [ ] bất biến: `en` viết trước, 6 bản dịch cùng heading; không secret/endpoint/đường dẫn máy.
- [ ] hành vi cũ phải đọc lại: RG-D1-01, RG-D2-01.
- [ ] rủi ro: nhãn UI thay đổi ở các branch trước khi viết (đối chiếu locale cuối cùng).
- [ ] không được đổi: code app (`frontend/src/**`, `internal/**`, `rust/**`), `docs/conventions/**`, `CLAUDE.md`.

## Tiêu chí xong của branch
- [ ] README, user guide (+ PDF), ARCHITECTURE có phần SQL đủ 7 ngôn ngữ, ảnh có ghi chú.
