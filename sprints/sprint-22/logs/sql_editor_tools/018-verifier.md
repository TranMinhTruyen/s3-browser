# verifier — SP-22/sql_editor_tools — ANN-1, VF-SET-01..05 — vòng 3 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: logs/sql_editor_tools/017-e2e-writer.md
- Tiếp tục từ: logs/sql_editor_tools/014-verifier.md

## Cần xử lý
- V1 (e2e-writer): VF-SET-03 KHÔNG ĐẠT theo tiêu chí ảnh. Ở `VF-SET-03-01..04.png` viền của dòng mã (đích `lineText`) che phần trái chữ S của `SELECT` (vài px, thấy rõ khi phóng to; `03-05` cùng dòng không bị). Nguyên nhân: số dòng "1" và chữ mã chỉ cách nhau khoảng 10px (ước lượng từ ảnh), nên `annotate.ts` thu cạnh viền lấn vào chữ; khe này không đủ cho hai viền rời mà không che chữ. Sửa đề xuất ở spec: gộp số dòng và dòng mã vào một khung, một ghi chú nêu cả hai cỡ chữ (verify.spec.mts khoảng dòng 383-416). Nếu muốn xử lý ở hàm chung thì là `annotate.ts` (react-frontend): khe quá hẹp thì gộp hai viền.
- V2 (orchestrator): xoá trước khi commit 3 ảnh cũ `out/VF-SET-02-01-zoom2.png`, `-02-02-zoom2.png`, `-02-03-zoom2.png` (không được sinh lại).
- V3 (e2e-writer, không chặn): assert "một hàng" của VF-SET-05 (verify.spec.mts khoảng dòng 566) từng chập chờn, chưa sửa; lượt này đạt 1/1.

## Kết quả

### Kiểm tra tự động
| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| FFI an toàn | BỎ QUA | không đổi Rust |
| File Go đổi có test | PASS | |
| alias.go | PASS | |
| Message code đủ 7 ngôn ngữ | PASS | không có message code mới |
| Test cũ không bị sửa | CẢNH BÁO -> PASS | 5 file, đều trong danh sách plan cho phép: SqlTabActionBar, SqlTabDetail, sqlEditorTheme, useSqlRunner, editorCompletions (test) |
| i18n đủ 7 ngôn ngữ | PASS | |
| File FE đổi có test | PASS | |
| Không console.* trong production | PASS | |
| tsc, oxlint, biome, knip | PASS | |
| vitest | PASS | 255 file, 5784 test; console sạch |
| FE coverage dòng đổi >= 95% | PASS | 8 file đạt |
| go vet, go build, go test, golangci-lint | PASS | 5 package test đạt |
| bindings mới nhất | PASS | không có snapshot; import `@wails/` đủ; không file Go nào mới hơn bindings |
| Kịch bản RG của plan | PASS | RG-B1-01/02, RG-F1-01/02, RG-F2-01, RG-F3-01/02/03 (theo log tester) |
| Checklist verifier của plan | PASS | `sql.spec.ts` 6 passed |
| Verify Playwright | FAIL | 5 passed (36.3s); theo tiêu chí ảnh: ĐẠT 4, KHÔNG ĐẠT 1 |

Tool `s3b-check verify --base origin/SP-22/release --require-db`: exit 0, "Kết luận tool: ĐẠT". Không bật hay tắt container nào (đã chạy sẵn).

### Ảnh ghi chú (27 ảnh, đều được chụp lại ở lượt này)
Tiêu chí: (a) khung không đè nhau; (b) chữ ghi chú không đè chữ/khung khác, mũi tên không cắt khung khác; (c) khung không che chữ được khoanh.

| Ảnh | a | b | c | Kết quả / ghi chú |
|---|---|---|---|---|
| VF-SET-01-01 | đạt | đạt | đạt | ĐẠT; nay đọc được, ghi chú 4 không còn chạm thanh tiêu đề |
| VF-SET-01-02 | đạt | đạt | đạt | ĐẠT |
| VF-SET-02-01 | đạt | đạt | đạt | ĐẠT |
| VF-SET-02-02 | đạt | đạt | đạt | ĐẠT |
| VF-SET-02-03 | đạt | đạt | đạt | ĐẠT; nay đọc được, `find (filter?, projection?)` thấy đủ (mục `aggregate` khuất một nửa do popup cuộn) |
| VF-SET-02-04 | đạt | đạt | đạt | ĐẠT; chữ ghi chú đè lên đường viền panel trái, không đè chữ |
| VF-SET-03-01 | đạt | đạt | KHÔNG | KHÔNG ĐẠT: che phần trái chữ S của `SELECT` (V1) |
| VF-SET-03-02 | đạt | đạt | KHÔNG | KHÔNG ĐẠT: như 03-01 |
| VF-SET-03-03 | đạt | đạt | KHÔNG | KHÔNG ĐẠT: như 03-01 |
| VF-SET-03-04 | đạt | đạt | KHÔNG | KHÔNG ĐẠT: như 03-01 |
| VF-SET-03-05 | đạt | đạt | đạt | ĐẠT |
| VF-SET-04-01 | đạt | đạt | đạt | ĐẠT; phóng to: hai khung tách nhau, `SEL` và `select` đủ nét; đỉnh icon khoá trong popup bị viền cắt nhẹ (không phải chữ) |
| VF-SET-04-02 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-01 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-02 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-03 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-04 | đạt | đạt | đạt | ĐẠT (dark) |
| VF-SET-05-05 | đạt | đạt | đạt | ĐẠT (dark) |
| VF-SET-05-06 | đạt | đạt | đạt | ĐẠT (dark) |
| VF-SET-05-07 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-08 | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-01-narrow | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-02-narrow | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-03-narrow | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-04-narrow | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-05-narrow | đạt | đạt | đạt | ĐẠT |
| VF-SET-05-06-narrow | đạt | đạt | đạt | ĐẠT |

Thẩm mỹ, không tính lỗi (react-frontend nếu muốn chỉnh): ở ảnh dark, viền trắng của chữ ghi chú có gai nhọn (rõ ở chữ `x` trong "30px") và trông nặng.
