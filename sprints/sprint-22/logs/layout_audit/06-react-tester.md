# react-tester — SP-22/layout_audit — F2, RG-F2-01 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/05-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- orchestrator: `s3b-check verify --only fe` chỉ còn FAIL ở biome, 1 lỗi format `frontend/tsconfig.json` (thay đổi của người dùng, không sửa theo prompt).
- react-frontend / code-reviewer (nghi vấn, suy từ code, chưa đo): `frontend/src/pages/s3/S3Workspace.tsx:10` và `frontend/src/pages/sql/SqlWorkspace.tsx:80` thêm `miw="15rem"` bằng CSS, còn state của Splitter vẫn là 18% (Mantine chế độ %: `flexBasis` theo state). Kịch bản: cửa sổ 1024px, kéo thanh chia sang phải. Mong đợi: navbar rộng theo con trỏ ngay như trước. Suy ra thực tế: khoảng 55-60px đầu không có gì xảy ra (18% nhỏ hơn 15rem), phím mũi tên trên thanh chia cũng vậy vài lần bấm. jsdom không có layout nên không viết được test bắt lỗi; cần kiểm bằng Playwright.

## Kết quả
- Chế độ: Sprint bổ sung (F2). Log code không ghi "Dòng chưa có test", "Test cần tester xem", "Test cũ cần cập nhật"; phần thêm là case F2 của plan (chữ bị cắt có tooltip đầy đủ) và RG-F2-01.
- vitest: PASS, 276 file, 6394/6394. Console: SẠCH.

### Case F2 thêm mới
| File test (dưới `frontend/src/test/`) | Case | Kết quả |
|---|---|---|
| `pages/s3/navbar/ConnectionProfileItem.test.tsx` | tooltip đủ tên và provider khi bị cắt; badge auth có `title` đủ nhãn (2 loại) | PASS |
| `pages/sql/navbar/DbProfileItem.test.tsx` | tooltip đủ tên và vị trí khi bị cắt; badge loại DB có `title` (PostgreSQL, SQLite) | PASS |
| `pages/s3/bucket/BucketItem.test.tsx` | tooltip đủ tên bucket; dòng ngày có `title` đủ nhãn và ngày; bấm dòng ngày vẫn mở bucket | PASS |
| `pages/s3/components/TabActionBar.test.tsx` | tooltip đủ tên profile đang chọn trong ô chọn | PASS |

### RG-F2-01
| Component | Test giữ hành vi cũ (assert không đổi) | Kết quả |
|---|---|---|
| `S3Workspace` | `pages/s3/S3Workspace.test.tsx` | PASS |
| `SqlWorkspace` | `pages/sql/SqlWorkspace*.test.tsx` | PASS |
| `ConnectionProfileItem`, `DbProfileItem` | test cùng tên (double click, không nối khi click đơn, menu chung, mũi tên cây) | PASS |
| `SearchInput` | `components/inputs/SearchInput.test.tsx` | PASS |
| `TabActionBar` | `pages/s3/components/TabActionBar.test.tsx` | PASS |
| `FindReplacePanel` | `pages/sql/components/FindReplacePanel.test.tsx` (phím, đóng/mở) | PASS |
| `SettingModal` | `components/modals/setting/SettingModal*.test.tsx` | PASS |
| `BucketItem` | `pages/s3/bucket/BucketItem*.test.tsx` (click, menu) | PASS |

### Coverage (s3b-check verify, cả file)
| File | Branches | Lines |
|---|---|---|
| `components/inputs/SearchInput.tsx` | 11/11 | 15/15 |
| `components/modals/setting/SettingModal.tsx` | 30/30 | 71/71 |
| `pages/s3/S3Workspace.tsx` | 0/0 | 2/2 |
| `pages/s3/bucket/BucketItem.tsx` | 22/22 | 24/24 |
| `pages/s3/components/TabActionBar.tsx` | 20/20 | 21/21 |
| `pages/s3/navbar/ConnectionProfileItem.tsx` | 12/12 | 8/8 |
| `pages/sql/SqlWorkspace.tsx` | 27/27 | 32/32 |
| `pages/sql/components/FindReplacePanel.tsx` | 47/47 | 70/70 |
| `pages/sql/navbar/DbProfileItem.tsx` | 23/24 (dòng 24, không đổi) | 14/14 |

Đạt ≥ 95% trên dòng đổi: cả 9 file.

### File test sửa / tạo (chỉ thêm, không sửa dòng cũ)
- Mới: `frontend/src/test/_helpers/cutText.ts` (`hoverCutText`).
- Thêm case: 4 file trong bảng "Case F2 thêm mới".

### Không test được
- Phần bố cục (`miw`, `min-width: 3ch`, `wrap="nowrap"`, `size="40rem"`, `max-content`, `.provider` trong `ProfileCard.module.css`): jsdom không có layout; kiểm bằng script đo `sprints/sprint-22/verify/layout_audit/`. Không thêm assert chép lại giá trị CSS.

### s3b-check verify
tsc, oxlint, knip, console, "Test cũ không bị sửa", "File FE đổi có test", vitest, coverage: PASS. biome: FAIL (chỉ `tsconfig.json`).

### Ghi chú cho memory
- [test] `findByRole('tooltip')` timeout khi chạy cả bộ lúc máy tải; dùng `hoverCutText` (querySelector, chờ 3 s).
