# react-tester — SP-22/layout_audit — F2 bổ sung (navbarSize.ts dòng 27) — vòng 3 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/11-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- Cho orchestrator: `s3b-check verify --only fe` còn FAIL một mục, biome, chỉ ở `frontend/tsconfig.json` (format; file của người dùng, đã ghi ở log 11). Tester không sửa.
- Không có lỗi cho react-frontend.

## Kết quả
- Chế độ: Sprint bổ sung (F2, "Dòng chưa có test").
- vitest: PASS, 277/277 file, 6426/6426 test. Console: SẠCH.

### Test thêm
Thêm vào `frontend/src/test/_helpers/navbarSplit.ts`, chạy cho cả `S3Workspace` và `SqlWorkspace` (3 case x 2 = 6 test).

| Tên test (`SP-22 F2 SP1: navbar divider`) | Nội dung | Kết quả |
|---|---|---|
| lets the navbar shrink to 15rem, then widen at once, after the window shrinks to 1024px | Mở 1920px, thu còn 1024px + `resize`: bề rộng giữ nguyên; ArrowLeft 10 lần về 15rem; ArrowRight 1 lần rộng ra ngay | PASS |
| keeps the starting width as the floor when only the height changes | `resize` với bề rộng không đổi: ArrowLeft không xuống dưới bề rộng lúc mở | PASS |
| keeps the starting width as the floor when the window grows | Phóng lên 2560px + `resize`: như trên | PASS |

Test ca thu cửa sổ sẽ FAIL nếu bỏ dòng 27 (suy từ code, không chạy bản bỏ dòng vì tester không sửa code production).

### Coverage
| File | Branches (C1) | Lines | Đạt ≥ 95% (dòng đổi / cả file) |
|---|---|---|---|
| `frontend/src/common/utils/navbarSize.ts` | 100% (6/6) | 100% (9/9) | Đạt, cả file (file mới) |

### s3b-check verify (`--only fe --include frontend/src/common/utils/navbarSize.ts`)
| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, knip, console, File FE đổi có test, không console.* | PASS |
| vitest | PASS 6426/6426 |
| FE coverage (dòng đổi) | PASS, 11 file |
| biome | FAIL: `frontend/tsconfig.json` |
| Test cũ không bị sửa | CẢNH BÁO: `TabFrame.endGap.test.tsx` (có từ vòng trước, lần này không đụng) |

### File đã sửa
- `frontend/src/test/_helpers/navbarSplit.ts`

### Không test được
- Bề rộng thật trên màn hình: jsdom không tính layout, test suy bề rộng từ flex mà Splitter đặt.
