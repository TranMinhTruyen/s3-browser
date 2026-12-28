# react-tester — SP-22/mongo_documents — UI-11 (bổ sung) — vòng 1 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/055-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
- `verifier` / bên gọi: CSS tab vẫn đang được sửa trong lúc tôi chạy (`chromeTab.module.css` 15:16:11, `SortableTab.module.css` 15:15:53, `TabScroller.tsx` 15:15:59, đều nằm giữa lần `s3b-check verify` cuối). Cần chạy lại `verify --only fe` một lần khi agent sửa code đã xong.
- Không có "Lỗi cho react-frontend".

## Kết quả
### File test đã sửa (trong `frontend/src/test/`)
- `_helpers/styleRules.ts`: thêm `cascaded(element, property, shorthand?)`, lấy giá trị CSS theo độ ưu tiên selector.
- `components/tabs/SortableTab.test.tsx`: 4 test (đủ class dùng chung và riêng; tab chưa chọn là viên xám có viền; tab chọn mang nền nội dung, chữ xanh; chỉ đổi phần đáy, cùng padding và chiều cao).
- `components/tabs/TabDragPreview.test.tsx`: 2 test (viên rời giống tab đang chọn; cùng padding, chiều cao, rộng với tab thật).
- `components/tabs/TabStrip.test.tsx`: test phần nối với nội dung bên dưới và sắp xếp bằng Ctrl+Shift+mũi tên.
- `pages/erd/components/ErdTabs.test.tsx`: 4 test màu tab trên thanh tiêu đề đen.
- `pages/erd/ErdApp.test.tsx`: 1 test dải tab ERD nằm trong khung cấp màu.

### Đã chạy
- `s3b-check verify --only fe` (15:14 đến 15:18): ĐẠT, vitest 268 file, 6152/6152 PASS.
- Chạy hẹp lại sau lần sửa CSS cuối (15:18): 8 file, 150/150 PASS, không thấy cảnh báo console.
- Lần `verify` trước đó có 3 test đỏ: là test mới của tôi còn kỳ vọng thiết kế vòng 1 (nền `transparent`, lề `0.875rem`), trong khi code đổi sang vòng 2 ngay giữa lúc chạy. Đã sửa theo log 057; không đổi assert của test cũ.

### Coverage (lần chạy hẹp, tính cả file)
| File | Branches | Lines | Đạt >= 95% |
|---|---|---|---|
| `components/tabs/SortableTab.tsx` | 100% | 100% | đạt |
| `components/tabs/TabDragPreview.tsx` | 100% | 100% | đạt |
| `components/tabs/TabStrip.tsx` | 95.83% (dòng 149) | 100% | đạt |
| `components/tabs/TabScroller.tsx` | 96.82% (dòng 94, 171) | 100% | đạt |
| `pages/erd/components/ErdTabs.tsx` | 100% | 100% | đạt |
| `pages/erd/ErdApp.tsx` | 100% | 100% | đạt |

- Số ở log 055 (`TabDragPreview` 0%, `SortableTab` nhánh 86.95%) không tái hiện: chỉ với test sẵn có, hai file đã đạt 100%.

### Không test được
- Hình thật của phần nối và chân cong (pseudo-element, mask, layout): jsdom không tính được. Test chỉ kiểm khai báo CSS; phần nhìn thấy cần kiểm bằng ảnh Playwright.

### Bảng s3b-check verify
| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa | CẢNH BÁO |
| File FE đổi có test | PASS |
| Không console.* trong code production | PASS |
| tsc / oxlint / biome / knip | PASS |
| vitest (268 file, 6152 test) | PASS |
| console sạch khi chạy test | PASS |
| FE coverage >= 95% (dòng đổi), 7 file | PASS |
| FFI, Go, i18n | BỎ QUA |

- CẢNH BÁO: `TabDragPreview.test.tsx` và `TabStrip.test.tsx` mỗi file 1 dòng cũ là dòng import được thêm tên (`vi`, `fireEvent`); `TabScroller.test.tsx` 11 dòng là phần sửa của vòng tester trước, vòng này không đụng.

### Log đã đọc
- sprints/sprint-22/logs/mongo_documents/055-react-frontend.md
- sprints/sprint-22/logs/mongo_documents/057-react-frontend.md
