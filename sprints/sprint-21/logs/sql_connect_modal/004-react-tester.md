# react-tester — SP-21/sql_connect_modal — F16, F17, F18, RG-F16-01..02, RG-F17-01..02, RG-F18-01..03 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/sql_connect_modal/003-react-frontend.md
## Cần xử lý
- Không có lỗi cho react-frontend. Không cần refactor. Không có câu hỏi.
- Lưu ý: `s3b-check verify` toàn bộ có 1 FAIL `sqlFormat.test.ts > formats the whole document when nothing is selected` (timeout 5000ms khi chạy song song 4692 test, file không thuộc branch; chạy riêng PASS 23/23). Gợi ý cho verifier: chạy lại hoặc coi là flaky.
## Kết quả
- vitest 5 file phạm vi: 344 test PASS; console sạch.
- Coverage (Branches/Lines): dbProfileStore.ts, dbProfileSchema.ts, DbProfileModal.tsx, SqlHeaderButtonGroup.tsx 100%; DbProfiles.tsx 98.83% / 99.41% (dòng 243). Đạt >= 95%.
- RG: RG-F16-01/02 (store, schema test cũ + case `toConnectDbInput`), RG-F17-01 (create: không checkbox/Test connection), RG-F17-02 (test sửa sẵn có), RG-F18-01/02 (SqlHeaderButtonGroup, DbProfiles; fixture PG đặt `hasSecret: true`), RG-F18-03 (SqlTabDetail/useSqlRunner không đổi, không sửa) đều PASS.
- File test: test/pages/sql/stores/dbProfileStore.test.ts, test/pages/sql/modals/dbProfile/{dbProfileSchema,DbProfileModal}.test.ts(x), test/pages/sql/navbar/{DbProfiles,SqlHeaderButtonGroup}.test.tsx.
- s3b-check verify: tsc/oxlint/biome/knip/i18n/console/coverage PASS; vitest 1 FAIL flaky nêu trên.
## Tiến độ
- dbProfileStore, SqlHeaderButtonGroup, DbProfiles (từ lần chạy trước) xong; dbProfileSchema (savePassword, toConnectDbInput) xong; DbProfileModal (connect mới, connect profile đã lưu, Test connection, huỷ) xong; coverage + verify xong.
<!-- end -->
