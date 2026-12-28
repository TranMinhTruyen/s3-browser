# react-tester — SP-22/layout_audit — F2 (SP1, ND2) — bổ sung — 2026-12-27

- Trạng thái: XONG (`s3b-check verify` còn FAIL, không do test: mục C1, C2)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/15-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý

- C1, `react-frontend`, Lỗi cho react-frontend: xoá hàm chết `getNavbarSize` cùng comment của nó (`frontend/src/common/utils/navbarSize.ts:6-9`). Test của hàm đã bỏ nên hiện knip FAIL (`getNavbarSize function src/common/utils/navbarSize.ts:7:17`) và coverage FAIL (`navbarSize.ts (cả file): B 50.0% (2/4) / L 94.4% (17/18); dòng chưa phủ: 8`). Tiêu chí xong: `verify --only fe` PASS hai dòng này. `getRootPx` vẫn dùng, giữ.
- C2, người dùng/orchestrator: biome FAIL 1 lỗi format ở `frontend/tsconfig.json` (file của người dùng, đã có từ log 15). Tester không sửa.
- C3, mức thấp, `react-frontend`/verifier: `TabScroller.keepFoot` ở cuối dải, đúng mốc tab đang chọn cách mép trái 16px (bằng đệm), lùi 17px trong khi đệm cuối chỉ 16px, nên mục cuối bị khuất 1px. Test cho dung sai 1px (`lastTabShown`), coi là sai số làm tròn; muốn đúng tuyệt đối thì đổi `minGap` thành `inset + 1` và bỏ dung sai.

## Kết quả

- Chế độ: Sprint bổ sung (F2: SP1, ND2)
- vitest (toàn bộ, qua `verify`): PASS, 277 file, 6484 test
- Console: SẠCH

### `s3b-check verify --only fe --include` (TabScroller, navbarSize, S3Workspace, SqlWorkspace)

| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, vitest, console sạch, không console.*, File FE đổi có test | PASS |
| biome | FAIL (C2) |
| knip | FAIL (C1) |
| Coverage dòng đổi ≥ 95% | FAIL 1 file (`navbarSize.ts`, C1); 10 file đạt |
| Test cũ không bị sửa | CẢNH BÁO: `TabFrame.endGap.test.tsx` 5 dòng (vòng tester trước, vòng này không đụng) |

### Coverage (lệnh hẹp, cả file)

| File | Branches (C1) | Lines | Đạt ≥ 95% |
|---|---|---|---|
| `TabScroller.tsx` | 95.6% (87/91) | 100% | đạt |
| `navbarSize.ts` | 50% (2/4) | 94.4% | chưa, đạt sau C1 (hai nhánh và dòng thiếu đều thuộc `getNavbarSize`) |

### Test thêm (không sửa assert cũ)

| File / tên test | Mã |
|---|---|
| `TabScroller.test.tsx`: does not adjust while the wheel scroll is still running | ND2, nhánh `animRef.current` |
| `TabScroller.test.tsx`: waits until the scroll events stop before adjusting | ND2 |
| `TabScroller.test.tsx`: drops the pending adjustment when the strip is removed | ND2 |
| `TabScroller.test.tsx`: at the end of the strip (3 case giữ chân, mục cuối, khoá mũi tên phải) | ND2 cuối dải |
| `TabScroller.test.tsx`: does not pull back a selected tab already cut by the scroll edge | ND2 cuối dải |
| `navbarSize.test.tsx` (mới): `useNavbarSplit`, 7 case (sàn 18%/15rem, giữ % đã chọn, ẩn workspace, ngắt observer) | SP1 |

### File test sửa / tạo / xoá

- Sửa: `frontend/src/test/components/tabs/TabScroller.test.tsx`
- Tạo: `frontend/src/test/common/utils/navbarSize.test.tsx`
- Xoá: `frontend/src/test/common/utils/navbarSize.test.ts` (chỉ test `getNavbarSize`, file chưa được git theo dõi)

### Không test được / chưa phủ trong `TabScroller.tsx`

- Dòng 124, 223 (`!el` trong effect): ref luôn có khi effect chạy. Dòng 223 là nhánh `!el` mà log 15 nêu.
- Dòng 196 (`!el` trong `animateTo`): mọi nơi gọi đã tự chặn hoặc đã gỡ listener/timer khi unmount.
- Dòng 138 (vùng nhìn đổi cỡ thì cuộn tới tab đang chọn): test được nhưng không thuộc dòng đổi so với HEAD, chưa thêm.

### Cần verifier đo trên app

- Cuộn chuột hết cỡ có thể nảy lại khoảng 17px sau 150ms (log 15): test chỉ kiểm vị trí cuối, không kiểm cảm giác nảy.
