# verifier — SP-22/mongo_documents — verify N1-N4, F1-F3 — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
- Lỗi cho e2e-writer: `verify/mongo_documents/verify.spec.mts:160` — `openDb` chờ icon database có `stroke` `var(--mantine-color-violet-6)`. UI hiện dùng `color="var(--ds-muted)"` + `opacity` 0.5 khi chưa sẵn sàng (`frontend/src/pages/sql/navbar/DbTreeRow.tsx:86-91`, có từ trước branch). Làm VF-MGD-01, 02, 03, 04, 06 KHÔNG ĐẠT.
- Lỗi cho e2e-writer: `verify/mongo_documents/verify.spec.mts:486` — `keyboard.insertText('\ndb.runCommand({})')` sau Ctrl+A mất dòng trống đầu (editor chỉ còn 1 dòng), nên app báo đúng `line 1`. Gõ Enter rồi mới chèn thì editor 2 dòng và app báo `line 2 column 1`. VF-MGD-05 KHÔNG ĐẠT.
- Lỗi cho react-tester (hình thức): `frontend/src/test/components/display/dataGrid/DataGridEdit.test.tsx` thêm 12 dòng (describe mới, không sửa/xoá test cũ) nhưng plan dòng 176 xếp `DataGrid*.test.tsx` vào "Test cũ phải pass nguyên trạng". Chuyển case sang file mới, hoặc planner sửa dòng đó.
- Báo cho planner: (1) dòng trên. (2) Plan xếp `MongoGrid.test.tsx` vào cả "nguyên trạng" lẫn diện đổi `expanded` Set → Expansion (chỉ đổi harness). (3) F3 "cuộn không có khung quá 50 ms": Tree chưa đạt hoàn toàn khi cuộn nhảy 4000px mỗi khung, xem số đo.

## Kết quả

### s3b-check verify --require-db (7 file FE)
| Kiểm tra | Kết quả | Thời gian | Ghi chú |
|---|---|---|---|
| FFI an toàn (catch_unwind, không unwrap) | PASS | | |
| File Rust đổi có test | CẢNH BÁO | | bench_alloc.rs, lib.rs: lý do ở log 011 (feature đo), chấp nhận |
| Go (vet, build, test, lint, alias, message code) | BỎ QUA | | không đổi Go |
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO | | xem "Test cũ" |
| i18n đủ 7 ngôn ngữ (key + placeholder) | PASS | | |
| File FE đổi có test | PASS | | |
| Không console.* trong code production | PASS | | |
| tsc | PASS | 6s | |
| oxlint | PASS | 1s | |
| biome | PASS | 2s | |
| knip | PASS | 12s | |
| vitest | PASS | 250s | 258 file, 5852 test passed |
| console sạch khi chạy test | PASS | | |
| FE coverage Branches/Lines ≥ 95% (dòng đổi) | PASS | | 7 file đạt |
| cargo fmt | PASS | 1s | |
| cargo clippy | PASS | 1s | |
| cargo build (DLL) | PASS | 1s | |
| cargo test | PASS | 242s | |

Không lỗi nào đến từ `tools/s3b-check` đang sửa dở.

### Đối chiếu `rust/tests/mysql.rs`
Chỉ đổi test `close_inside_a_transaction_with_a_big_cursor_is_fast` (8+/12-): nguồn hàng dùng `endless_rows`, chờ thread của connection đã close biến mất. Ngưỡng `< 3 s` giữ nguyên, không đổi code production MySQL hay helper chung. Đúng quyết định đã chốt.

### Test cũ
- `MongoDocumentView.test.tsx`, `MongoTree.test.tsx`, `MongoGrid.test.tsx`: chỉ đổi harness `expanded` Set → Expansion (plan cho phép).
- Unit mongodb `shell.rs`, `command.rs`: plan cho phép. `mongo_commit.rs`: chỉ thêm, theo plan.
- `DataGridEdit.test.tsx`: chỉ thêm, trái câu chữ plan (xem Cần xử lý).
- RG: RG-N2..N4, RG-F1..F3 đủ và pass. Bản build release mặc định không có feature đo `bench-alloc`. Bảng RAM P1 ở log 007, 010.

### Verify Playwright (chế độ server, Docker profile db)
Vẫn chạy dù checklist còn 1 dòng hình thức, vì bên gọi yêu cầu.

Bản chính thức: VF-MGD-01..06 đều KHÔNG ĐẠT (01: lượt chạy cả file; 02..06: chạy riêng `-g`).

Chạy thử không chính thức (bản sao trong `frontend/e2e/.run/mgd-try/`, chỉ sửa `openDb` và cách gõ dòng trống): VF-MGD-01..04, 05, 06 đều pass (05, 06 chạy riêng). Chưa thấy lỗi code.

### Hiệu năng F3 (10.000 document × 20 field, bản build server, Chromium headless, 1920x1080)
Thời gian từ click tới sau khung vẽ kế tiếp; 4 lượt đủ, mỗi lượt Expand/Collapse 5 lần.

| Chỉ số | Tree | Grid | Ngưỡng |
|---|---|---|---|
| Expand All lần đầu (4 lượt) | 252 / 274 / 200 / 272 ms | 33 / 15 / 15 / 17 ms | ≤ 500 ms |
| Expand All các lần sau | 127–181 ms | 4–18 ms | ≤ 500 ms |
| Collapse All (lượt đầu) | 10–20 ms | 9–20 ms | |
| Bật/tắt một node sau Expand All | 19–34 ms | không đo | ≤ 50 ms |
| Cuộn 120px/khung: số khung > 50 ms | 2 / 0 / 0 / 0 (max 67) | 0 (max 50) | 0 |
| Cuộn 4000px/khung: số khung > 50 ms | 20 / 1 / 2 / 1 (max 67–117) | 0 | 0 |

Grid: Expand All làm bề rộng bảng từ 3256 lên 3896px. Đo trên Chromium headless, không phải WebView2; lượt đầu trong 4 lượt nhiễu hơn hẳn các lượt khác.

### 3 cỡ giao diện (small/medium/large; rộng cửa sổ 1920, 900, 776; panel khoảng 1560, 720, 620px; Tree và Grid)
| Cỡ | Nút Expand/Collapse | Cao footer |
|---|---|---|
| small | 20x20 | 34px |
| medium | 22x22 | 39,6px |
| large | 24x24 | 45,5px |

Mọi tổ hợp: nút không co, icon lệch tâm 0px, footer không tràn, toolbar một hàng và nằm trong panel. Ở panel khoảng 620px chữ phụ bị cắt, nút không bị đẩy. Không đo footer của bản trước branch để so chiều cao.

Ảnh: `verify/mongo_documents/out/extra/size-<cỡ>-<rộng>-<tree|grid>.png`.
Script đo tạm: `frontend/e2e/.run/mgd-perf/perf.spec.ts` (đã drop database đo sau khi chạy).
