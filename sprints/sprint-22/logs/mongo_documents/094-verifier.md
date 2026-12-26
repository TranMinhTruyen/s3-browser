# verifier — SP-22/mongo_documents — verify sau F14, F15 (RG-F14-01, RG-F15-01, VF-MGD-01…17) — vòng 8 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/087-react-tester.md, logs/mongo_documents/089-react-tester.md, logs/mongo_documents/092-react-tester.md, logs/mongo_documents/093-e2e-writer.md
- Tiếp tục từ: logs/mongo_documents/080-verifier.md

## Cần xử lý
### E1 — e2e-writer — VF-MGD-16 KHÔNG ĐẠT (0/6 biến thể), lỗi spec
- Vị trí: `verify/mongo_documents/verify.spec.mts:892` (`tabById`), gọi ở lượt 2 của `checkDragStrip` (dòng 1062, `press(page, tabById(page, order[0]))`) trên cửa sổ ERD.
- Nguyên văn: `locator.boundingBox: SyntaxError: Failed to execute 'querySelectorAll' on 'Document': '[id="mantine-us2azj5ft-tab-["01a2a75a-c768-77ea-9440-65253f7bdd18","s3b","e2e_mgd_erd"]"]' is not a valid selector.`
- Nguyên nhân: id của tab ERD theo schema là chuỗi JSON có dấu nháy kép; `[id="${id}"]` không escape. HTML id chứa dấu nháy là hợp lệ, không phải lỗi code.
- Sửa: escape id, ví dụ `page.locator(`[id=${JSON.stringify(id)}]`)`. `tabById` còn dùng ở dòng 959, 988, 1072, 1143, 1144, 1347, 1350.
- Tiêu chí xong: VF-MGD-16 đạt 6/6, gồm lượt 2 và 3 trên ERD (chưa từng được kiểm).

### E2 — e2e-writer — VF-MGD-09 chập chờn (đã chấm ĐẠT, 4/4 ở lượt chạy 2)
- Lượt 1 (cả bộ): `VF-MGD-09 light` lỗi. Lượt 2 (`VF-MGD-09…17`): 4/4 đạt. Lượt 4 (`VF-MGD-01…09`): light đạt, `VF-MGD-09 dark` lỗi (biến thể dark S3 bị bỏ qua do serial).
- Nguyên văn: `expect(locator).toBeVisible() failed` / `Locator: locator('[data-profile-key="…"][data-database="s3b"]').locator('..').locator('xpath=following-sibling::div').filter({ hasText: /^public$/ })…` / `Error: element(s) not found` (dòng 1834; ảnh `verify/mongo_documents/out/results/VF-MGD-09-vong8/test-failed-1.png`: db `s3b` đã mở nhưng đang đóng cây).
- Nguyên nhân (theo đọc code, khớp ảnh; chưa đo bằng instrument): `s3b` là database đăng nhập, app tự mở khi cây tải lần đầu (`frontend/src/pages/sql/stores/dbTreeStore.ts:204`). `openDb` đọc icon còn mờ rồi nhấp đúp; nếu lúc đó db đã `ready` thì nhấp đúp đóng cây (`DbTreeRow.tsx:61-66`). `openPgTable` không mở lại. Hai file này branch không đổi.
- Sửa: trong `openPgTable` gọi `await expandTo(db, 'public')` trước khi dùng `schema`.
- Tiêu chí xong: VF-MGD-09 đạt khi chạy cả bộ.

### Người dùng kiểm tay (app desktop, chưa kiểm)
- Mở cửa sổ chính và ERD; kéo tab S3, SQL, ERD (20 lượt liên tiếp mỗi nơi, Q40; lưu SQL trước); zoom/phóng to hai cửa sổ; đóng app khi còn tab SQL chưa lưu (2 lần); mở/đóng node cây Mongo trên WebView2.

## Kết quả
`s3b-check verify --base origin/SP-22/release --include <file FE production đã đổi> --require-db`: exit 0, "Kết luận tool: ĐẠT", 747s. Phạm vi 799 file (rust 16, go 0, fe 190); các lớp rust, go, fe.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | PASS | |
| File Rust đổi có test | PASS | tool CẢNH BÁO `rust/src/bench_alloc.rs`, `rust/src/lib.rs`: chỉ là allocator sau feature `bench-alloc` (log 016, 037) |
| File Go đổi có test | PASS | |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | không có code mới |
| Test cũ không bị sửa | PASS | tool CẢNH BÁO; file nêu đều thuộc danh sách được phép (`plan/history.md` F11, F12, UI-10, F14, F15; `39bab9dc` N1–F10; log 075 cho thay đổi chỉ thêm import; `rust/tests/mysql.rs` người dùng đồng ý, log 037). File "pass nguyên trạng" chỉ thêm dòng |
| i18n đủ 7 ngôn ngữ | PASS | |
| File FE đổi có test | PASS | |
| Không console.* | PASS | |
| tsc / oxlint / biome / knip | PASS | |
| vitest | PASS | 273 file, 6281/6281 |
| console sạch | PASS | |
| FE coverage ≥ 95% dòng đổi | PASS | 72 file |
| cargo fmt / clippy / build / test | PASS | test 471s, có Docker |
| go vet / build / test, golangci-lint | PASS | 5 package, 0 FAIL |
| bindings mới nhất | PASS | `s3b-check bindings --check`: khớp |
| Kịch bản RG của plan (đủ, PASS) | PASS | RG-F14-01, RG-F15-01 và RG cũ PASS (log 092), bộ test đầy đủ PASS |
| Checklist verifier của plan | PASS | `cargo build --release` không feature đo (qua `e2e:build`); coverage gồm file F14, F15; VF-MGD-07 đo lại đạt ngưỡng |
| B1 desktop (build, mở cửa sổ, kéo, zoom, đóng app) | BỎ QUA | chưa kiểm ở vòng này; chuyển người dùng kiểm tay |
| Verify Playwright (`verify/mongo_documents/`) | FAIL | ĐẠT 16, KHÔNG ĐẠT 1, BLOCKED 0, MANUAL 0 |
| Bảng kết quả `scenario.md` | ĐÃ CẬP NHẬT | 17 dòng và dòng ngày |

### Verify Playwright
Môi trường: `s3b-check env up --profile db,s3` đạt; `bun run --cwd frontend e2e:build` exit 0.
Các lượt chạy: (1) cả bộ, dừng ở VF-09 light; (2) `--grep "VF-MGD-(09|1[0-7])"`, VF-09…15 đạt, dừng ở VF-16 light small; (3) riêng VF-17 và 5 biến thể còn lại của VF-16; (4) `--grep "VF-MGD-0[1-9]"`, dừng ở VF-09 dark.

| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-MGD-01…06 | ĐẠT | |
| VF-MGD-07 | ĐẠT | Expand All ≤ 197 ms, bật/tắt ≤ 45 ms, khung dài nhất 50 ms; Chromium, WebView2 chưa kiểm |
| VF-MGD-08 | ĐẠT | |
| VF-MGD-09 | ĐẠT | chập chờn, xem E2 |
| VF-MGD-10…15 | ĐẠT | VF-14, VF-15 đạt 6/6 |
| VF-MGD-16 | KHÔNG ĐẠT | E1; S3 và SQL đạt mọi lượt ở 6/6 biến thể, ERD đạt lượt 1; ERD lượt 2, 3 chưa kiểm |
| VF-MGD-17 | ĐẠT | |

Không thấy trang sập ở lượt kéo nào (VF-16, VF-17).
