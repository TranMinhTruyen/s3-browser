# react-tester — SP-22/layout_audit — V5 — vòng 1 — 2026-12-28
- Trạng thái: XONG (bổ sung)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/74-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả

### Test bổ sung
File mới `frontend/src/test/pages/sql/components/sqlEditor/keepTopLine.test.ts` (11 test, `EditorView` thật + layout giả `codemirrorScroll.ts`), đều PASS:

| Nhóm | Nội dung |
|---|---|
| Đổi cỡ | dòng trên cùng được giữ; ở đầu tài liệu không yêu cầu cuộn; editor không có extension không yêu cầu cuộn |
| Đích cuộn khác (tìm kế tiếp, thay rồi nhảy kế, `scrollIntoView` từ nơi khác) | 3 ca sau khi đổi cỡ: CodeMirror cuộn như thường; 3 ca khi editor ẩn đang chờ cuộn: đích mới thắng, lần đổi cỡ sau giữ dòng trên cùng mới |
| Vòng đời | destroy rồi thì không đọc editor nữa; plugin khởi động lỗi thì editor vẫn cuộn như thường |

Test stub `window.scrollBy` (jsdom chưa triển khai, in "Not implemented" khi cuộn mặc định đi tới cửa sổ).

### Coverage (vitest thư mục `sqlEditor/`, tính cả file)
| File | Statements | Branches | Lines | Đạt |
|---|---|---|---|---|
| `keepTopLine.ts` + `SqlEditor.tsx` (tổng, mỗi file 100%) | 100% (111/111) | 100% (45/45) | 100% (92/92) | đạt |

### Kiểm
- `vitest run src/test/pages/sql/components/sqlEditor/`: 136/136 PASS. `vitest related` (hai file đổi): 158/158 PASS (12 file). Console sạch.
- `s3b-check verify --only fe --skip-tests`: ĐẠT ("File FE đổi có test" PASS; tsc, oxlint, biome, knip, console, test cũ PASS).
- Không chạy toàn bộ vitest (theo giao việc).
- Vẫn như log 73: hành vi thật trên WebView2 verifier cần đo trên app.
- `frontend/package.json` đang ở trạng thái đã sửa trong cây; react-tester không đụng.
