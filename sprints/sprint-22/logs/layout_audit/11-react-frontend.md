# react-frontend — SP-22/layout_audit — F2 vòng 3 (RT10-01, RT10-02) — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/10-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Cho react-tester:
- `common/utils/navbarSize.ts` dòng 27 (`setMin('15rem')` khi cửa sổ hẹp hơn lúc mở) chưa có test, coverage cả file B 4/6, L 8/9, `s3b-check` FAIL mục coverage. Ca cần thêm: mở 1920px, đổi `innerWidth` = 1024, bắn event `resize`, bấm ArrowLeft nhiều lần thì pane về `15rem`, bấm ArrowRight thì rộng ra ngay. Đã chạy thử ca này bằng file tạm (PASS, đã xoá).

## Thiết kế
- F2: `useNavbarPane(): { defaultSize, min }` (thêm, `common/utils/navbarSize.ts`), dùng ở `S3Workspace`, `SqlWorkspace`. Cỡ chốt bằng rem lúc mở (`15rem`, hoặc 18% cửa sổ đổi ra rem); `min` = cỡ đó, hạ về `15rem` khi cửa sổ hẹp hơn lúc mở. Lỗi: không có.
  Vì sao: Splitter giữ một đơn vị (hết RT10-01); state cố định không xuống dưới `miw` (hết RT10-02). `useState` cho riêng `navbarSize` không sửa được RT10-02; đổi đơn vị qua `sizes` điều khiển phức tạp hơn và test không bắn `resize`. Dùng `useWindowEvent` có sẵn. Ước lượng +20 dòng, 1 hàm mới.

## Kết quả
- RT10-01: đã sửa. RT10-02: đã sửa.
- vitest: 277/277 file, 6420/6420 test PASS. tsc, oxlint, knip PASS. biome FAIL chỉ `frontend/tsconfig.json` (của người dùng).
- Coverage: chỉ `navbarSize.ts` dưới ngưỡng (xem "Cần xử lý").
- Đã rà lại: 3/3 file; không thấy lỗi thêm.
- Cỡ giao diện: chưa xem tay.

### Đổi hành vi (orchestrator, verifier lưu ý)
- Sau khi mở, đổi cỡ cửa sổ thì navbar giữ bề rộng, không co giãn theo 18% nữa.
- Cỡ tính bằng rem: đổi cỡ giao diện thì bề rộng navbar đổi theo cỡ chữ.
- Cửa sổ từng hẹp hơn lúc mở thì sàn là `15rem` tới khi tải lại.

### File đã sửa
- `frontend/src/common/utils/navbarSize.ts`, `frontend/src/pages/s3/S3Workspace.tsx`, `frontend/src/pages/sql/SqlWorkspace.tsx`

### Function/hook đã sửa
- `useNavbarPane` (mới), `getNavbarSize` (hành vi không đổi), `S3Workspace`, `SqlWorkspace`.

### s3b-check verify (`--only fe --include` 3 file)
| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, knip, console, File FE đổi có test | PASS |
| biome | FAIL: `frontend/tsconfig.json` |
| vitest | PASS 6420/6420 |
| FE coverage (dòng đổi) | FAIL: `navbarSize.ts` dòng 27 |
| Test cũ không bị sửa | CẢNH BÁO: `TabFrame.endGap.test.tsx` (ND4, của react-tester) |

## Log đã đọc
- 10-react-tester.md, 08-verifier.md (mục "Thanh chia navbar")
