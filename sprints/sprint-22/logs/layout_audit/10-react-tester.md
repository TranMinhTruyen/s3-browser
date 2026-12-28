# react-tester — SP-22/layout_audit — F2 (SP1, ND1–ND4) — vòng 2 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/09-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (4 test đang fail = 2 lỗi x 2 workspace; test ở `frontend/src/test/_helpers/navbarSplit.ts`):

- RT10-01 (trung bình, lỗi mới do bản sửa SP1): [S3Workspace.tsx:8](frontend/src/pages/s3/S3Workspace.tsx#L8), [SqlWorkspace.tsx:78](frontend/src/pages/sql/SqlWorkspace.tsx#L78). `getNavbarSize()` tính lại mỗi lần render, còn Splitter giữ cỡ từ lúc mount.
  - Kịch bản: mở ở 1024px, nới navbar (342px), phóng to 1920px, chuyển S3/SQL (MainLayout render lại cả hai workspace).
  - Mong đợi: navbar giữ 342px. Thực tế: cỡ rem `21.4rem` bị đọc thành `21.4%` (suy từ flex-basis: 411px; co flex thật khoảng 386px). Kéo càng rộng thì nhảy càng xa (25rem thành 25%).
  - Test: `keeps the width chosen by the user when the window is maximised and the workspace re-renders`.
  - Gợi ý: chốt một lần `const [navbarSize] = useState(getNavbarSize)`.
- RT10-02 (trung bình, SP1 chưa hết): cùng hai file. 
  - Kịch bản: mở ở 1920px (mặc định app mở phóng to), thu cửa sổ còn 1024px, bấm mũi tên trên thanh chia.
  - Mong đợi: navbar đổi ngay từ bước đầu (tiêu chí SP1). Thực tế: state vẫn `18%` (184px) dưới `miw` 240px nên bề rộng đứng yên 240px.
  - Test: `moves from the first key press after the window shrinks from 1920px to 1024px`.
  - Gợi ý: `useState` của RT10-01 không sửa được ca này; cần đổi đơn vị khi cửa sổ qua ngưỡng (không remount workspace).

Cần orchestrator xác nhận: tôi đã đổi assert một test cũ theo yêu cầu ND4 (mục "Test cũ đã đổi").

## Kết quả
- Chế độ: Sprint bổ sung (F2: SP1, ND1–ND4)
- vitest: FAIL (4 test fail / 6420; 275/277 file pass) — chỉ 4 test của RT10-01, RT10-02
- Console: SẠCH

### Test mới
| File / tên test | Mã | Kết quả |
|---|---|---|
| `test/common/utils/navbarSize.test.ts` — `window $width px with a $font px root font: $size` (6 ca, gồm ngưỡng 1411/1412) | SP1 | PASS |
| `test/_helpers/navbarSplit.ts` (chạy trong `S3Workspace.test.tsx`, `SqlWorkspace.test.tsx`): miw 15rem; 1024px đổi ngay và dừng ở 15rem; 1920px bắt đầu 18% và không hẹp hơn; render lại cùng cỡ giữ bề rộng | SP1 | PASS |
| cùng helper: phóng to rồi render lại giữ bề rộng | RT10-01 | FAIL |
| cùng helper: thu 1920 còn 1024 vẫn đổi từ lần bấm đầu | RT10-02 | FAIL |
| `TabScroller.test.tsx` — `scroll layer and hidden-tab marker` (không tràn thì không là lớp cuộn; `data-more` theo vị trí cuộn) | ND1, ND3 | PASS |
| `TabFrame.endGap.test.tsx` — `a tab cut on the right stays one tab gap away from the "<" button` (3 cỡ; cuối dải không cắt thêm) | ND3 | PASS |

Dải tab S3, SQL, ERD dùng chung `TabFrame`/`TabScroller`/`chromeTab.module.css` nên các test trên áp cho cả ba; toàn bộ test S3, SQL, ERD cũ pass.

### Test cũ đã đổi
- `TabFrame.endGap.test.tsx`, ca `no overflow: the + button is clear of the foot and no further` (3 cỡ) đổi thành `the + button is one tab gap after the last tab`. Cũ: khe `+` >= chân cong - 1 (14/15/17px). Mới: khe = `--ds-tab-gap` (4/4/5px).
- Lý do: ND4 do người dùng yêu cầu (checkpoint.md: "khoảng cách như giữa các tab"). Plan ghi "Test cũ được phép sửa: không có" vì viết trước ND4; `s3b-check` báo CẢNH BÁO dòng này.

### Coverage
| File | Branches (C1) | Lines/Statements | Đạt ≥ 95% (dòng đổi) |
|---|---|---|---|
| common/utils/navbarSize.ts | 2/2 | 2/2 | Đạt |
| components/tabs/TabScroller.tsx | 70/73 | 130/134 | Đạt |
| pages/s3/S3Workspace.tsx | không có nhánh | 3/3 | Đạt |
| pages/sql/SqlWorkspace.tsx | 27/27 | 43/43 | Đạt |

### File test sửa / tạo mới
- Mới: `frontend/src/test/common/utils/navbarSize.test.ts`, `frontend/src/test/_helpers/navbarSplit.ts`
- Sửa: `frontend/src/test/pages/s3/S3Workspace.test.tsx`, `frontend/src/test/pages/sql/SqlWorkspace.test.tsx`, `frontend/src/test/components/tabs/TabScroller.test.tsx`, `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx`

### Không test được (jsdom không dựng layout; verifier đo)
- ND1 (gờ lồi ở tỉ lệ 125-175%): chỉ kiểm được `overflowX`.
- ND2 (chân trái cong khi đã cuộn): phụ thuộc view-timeline.
- ND4 phần "không đè chân cong": nút `+` nằm trên đệm cuối, cần nhìn thật.
- ND5: react-frontend không dựng lại được, không có hành vi để viết test.

### Bảng s3b-check verify
`--only fe --include` 4 file phạm vi.

| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, knip | PASS |
| biome | FAIL: chỉ `frontend/tsconfig.json` (thay đổi của người dùng) |
| vitest | FAIL: 4 test của RT10-01, RT10-02 |
| console sạch khi chạy test | PASS |
| FE coverage (dòng đổi) | PASS, 11 file |
| File FE đổi có test; không console.* | PASS |
| Test cũ không bị sửa | CẢNH BÁO: `TabFrame.endGap.test.tsx` (ND4) |
