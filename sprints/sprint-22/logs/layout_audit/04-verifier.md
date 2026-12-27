# verifier — SP-22/layout_audit — F1 (VF-LAY-01..03), lấy danh sách lỗi cho F2 — vòng 2 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/03-e2e-writer.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/02-verifier.md

## Cần xử lý

### Lỗi cho react-frontend (bố cục)
Nguồn: `sprints/sprint-22/verify/layout_audit/out/audit.md` (9 dòng). Đường dẫn dưới tính từ `frontend/src/`; file được suy từ selector và grep, chưa sửa thử.

| Mã | Màn | Lỗi | px tối đa | Phạm vi | Chỗ sửa |
|---|---|---|---|---|---|
| L1 | card profile ở mọi màn S3 home, SQL, mongo | R2 badge bị cắt, không tooltip ("Access key", "PostgreSQL", "MongoDB" và bản dịch) | 62 | large@1024x700, 7 ngôn ngữ, 10 font | `pages/s3/navbar/ConnectionProfileItem.tsx:81-85`, `pages/sql/navbar/DbProfileItem.tsx:100` (cả card S3 lẫn DB; badge dùng `components/display/badge.module.css`) |
| L2 | cùng các màn | R6 provider/host co mất ("minio", "127.0.0.1:10032/demo") | 252 | large@1024x700, 7 ngôn ngữ, 10 font | `components/display/ProfileCard.module.css` (`.provider`) và hai card ở L1 |
| L3 | hàng nút đầu navbar | R3 nút Refresh xuống dòng | 49 | large@1024x700, 7 ngôn ngữ, 10 font | `pages/s3/navbar/S3HeaderButtonGroup.tsx:63-78`, `pages/sql/navbar/SqlHeaderButtonGroup.tsx:79` |
| L4 | cây DB (sql-result, sql-error, data-grid, structure-*) | R6 tên bảng co mất | 176 | large@1024x700, 7 ngôn ngữ, 10 font | `pages/sql/navbar/DbTreeRow.tsx:93` |
| L5 | multi-select | R3 nhóm nút thanh công cụ xuống dòng | 52 | large@1024x700, 7 ngôn ngữ, 10 font | `pages/s3/components/TabActionBar.tsx:91-148` |
| L6 | sql-tab-find | R2 nút Find / Replace / Replace all bị cắt | 33 | mọi cỡ; de, en, ru, vi; 10 font | `pages/sql/components/FindReplacePanel.tsx:232` và các nút cạnh đó |
| L7 | settings | R2 nút Cancel "Abbrechen" bị cắt | 46 | mọi cỡ; de; verdana, jetbrains-mono | `components/modals/setting/SettingModal.tsx:246` |
| L8 | bucket-menu | R3 "Access permission" xuống dòng | 22 | mọi cỡ; en; monospace, jetbrains-mono | `pages/s3/bucket/BucketItem.tsx:123` (`Menu width="12.5rem"`) |
| L9 | bucket-menu | R5 trang có thanh cuộn ngang khi menu mở | 22 | mọi cỡ; de; monospace, jetbrains-mono | `pages/s3/bucket/BucketItem.tsx:123` (cùng menu) |

Tiêu chí xong: chạy lại `VF-LAY-01` không còn dòng nào trong `audit.md`, và các màn ở S1..S3 đã được đo.

Các màn chưa đo được (S1..S3) có thể còn lỗi bố cục chưa biết.

### Lỗi cho e2e-writer (spec `verify/layout_audit/verify.spec.mts`)
- S1: `bucket-drawer`, `object-drawer` (`s3Screens`): đợi `getByRole('dialog')` nhưng `BucketDetailDrawer.tsx` và `ObjectDetailDrawer.tsx` là panel bên (`Box w="20rem"` + `CloseButton`, không có role=dialog). Cần locator khác và đóng bằng nút Close của panel (Escape/`dismiss` không đóng). 56 màn chưa đo (2 màn x 4 cỡ x 7 ngôn ngữ).
- S2: `progress-window`: `uploadEvent` dùng đường dẫn `vf-lay/<name>` không tồn tại, upload kết thúc ngay, `finishUpload` (`common/stores/uploaderStore.ts`) xoá item nên `.mantine-Affix-root` biến mất. Lỗi theo thời điểm: 27/28 không mở được, 1 lần mở được. Đề xuất phát sự kiện `uploader:upload-started` như các sự kiện giả khác (payload `UploadStartedOutput`).
- S3: `openErd` (~dòng 1050-1066) ở large@1024x700: click phải tự cuộn phần tử vào khung nhìn, sự kiện scroll đến sau khi menu mở làm `pages/sql/navbar/DbProfiles.tsx:317-327` đóng menu, nên đợi menuitem "View ERD" bị TimeoutError. Đề xuất `scrollIntoViewIfNeeded`, đợi cuộn yên rồi mới click phải. 7 test `*/large@1024x700/erd` không có kết quả (`tests.missing = 7`).
- S4 (không chặn): 49 mục "không rê được để kiểm tooltip" ở large@1024x700 (tên card "vf-lay-mongo", tên DB dài "s3b_test_close_running_..." trong cây mongo). Chưa kiểm, không tính là đạt.

Sau khi sửa spec, chỉ cần chạy lại (part được thay theo từng test):
- `s3b-check e2e --e2e-dir sprints/sprint-22/verify/layout_audit --max-failures 0 --global-timeout 1800 --grep "VF-LAY-01 .*/s3$"`
- cùng lệnh với `--grep "large@1024x700/erd"`

## Kết quả

### Số liệu
- `audit.json`: 128/135 test có kết quả, `tests.missing = 7` (chưa đạt yêu cầu missing = 0, do S3); 9 dòng lỗi.
- `VF-LAY-01`: 53 PASS, 59 FAIL trên 112 test (en 8/8, vi 6/10, de 6/10, ja 9/7, ru 6/10, zh-CN 9/7, zh-TW 9/7). Tự kiểm `selftest`: PASS 1/1.
- `VF-LAY-02`: 10 PASS, 1 SKIP (meiryo-ui không có trên máy; sf-pro đo bằng Inter).
- `VF-LAY-03`: 12/12 PASS (chỉ quy tắc 1 và 5).

### Lượt đã chạy
env s3, db PASS; `bun run --cwd frontend e2e:build` exit 0 (một build cho mọi lượt); xoá `out/audit-parts/` trước lượt đầu; chạy `en` theo cỡ, sau đó mỗi ngôn ngữ một lượt (535-570 s), `VF-LAY-02` 16 s, `VF-LAY-03` 99 s. Không còn lượt nào dở.

### Verify Playwright
| Case | Kết quả | Ghi chú |
|---|---|---|
| VF-LAY-01 | KHÔNG ĐẠT | L1..L9, S1..S3 |
| VF-LAY-02 | ĐẠT | meiryo-ui chưa kiểm |
| VF-LAY-03 | ĐẠT | |

Bảng kết quả cuối `verify/layout_audit/scenario.md` đã cập nhật.
