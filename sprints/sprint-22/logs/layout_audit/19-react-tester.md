# react-tester — SP-22/layout_audit — F2 (ND2, ND6; RG-F2-01) — vòng 5 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/18-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (15 test mới đang FAIL trên code hiện tại, đều FAIL ở assert):
- ND2-a [TabScroller.tsx:104](frontend/src/components/tabs/TabScroller.tsx#L104): cuộn (con lăn, lăn ngang) dừng khi tab đang chọn cách mép trái đúng 32px. Mong đợi: chỉnh để > 32px (hoặc mép cuộn cắt vào tab). Thực tế: đứng yên ở 32, CSS cắt chân. 3 test trong `TabScroller.test.tsx` (`stops 32 px from the edge`).
- ND2-b [TabScroller.tsx:103](frontend/src/components/tabs/TabScroller.tsx#L103): cuối dải, tab đang chọn cách mép trái 2, 8, 15px (con lăn, mũi tên phải, lăn ngang). Mong đợi: 32 < cách mép <= 40, mũi tên phải khoá, mũi tên trái bật, vị trí đứng yên. Thực tế: giữ 2/8/15. 9 test `shows the foot after ... reaches the end`.
- ND2-c [TabScroller.tsx:228](frontend/src/components/tabs/TabScroller.tsx#L228): đóng tab bên trái (nút đóng), tab đang chọn còn cách mép 8, 20, 32px, không có sự kiện scroll. Mong đợi: 32 < cách mép <= 40. Thực tế: giữ 8/20/32. 3 test trong `TabScroller.closeTab.test.tsx`.

Cho verifier:
- ND6 (vạch 1px dưới chân trái/phải, ngang đáy tab đang chọn): CSS thuần, jsdom không vẽ nên không viết test; kiểm bằng ảnh phóng to S3/SQL/ERD, sáng + tối, 100% + 150%.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 5). Không chạy `s3b-check verify`, không đo coverage.
- vitest hẹp: `TabScroller*` 4 file, 115 test: 100 PASS, 15 FAIL (mới). Chạy rộng thêm TabStrip, TabFrame, SortableTab, ChromeTab, ERD (10 file, 265 test): 250 PASS, 15 FAIL (chỉ 15 test trên). Console SẠCH. `biome check` 2 file và `tsc --noEmit`: sạch.

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `TabScroller.test.tsx` / wheel 32px (reduced false, true), lăn ngang 32px | ND2-a | FAIL mới (3) |
| `TabScroller.test.tsx` / cuối dải d=2, 8, 15 x con lăn, mũi tên, lăn ngang | ND2-b | FAIL mới (9) |
| `TabScroller.closeTab.test.tsx` / đóng tab trái, còn 8, 20, 32px | ND2-c | FAIL mới (3) |
| `TabScroller.closeTab.test.tsx` / còn 40px thì không chỉnh | ND2-c (chặn biên) | PASS |
| `TabScroller.test.tsx` / wheel dừng ở 33px thì không chỉnh | ND2-a (chặn biên) | PASS |

| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 (phần dải tab) | test sẵn có của `components/tabs`, ERD | PASS |

### File test sửa / tạo mới
- Mới: `frontend/src/test/components/tabs/TabScroller.closeTab.test.tsx` (dùng `TabStrip` và nút đóng thật).
- Sửa: `frontend/src/test/components/tabs/TabScroller.test.tsx`. Chỉ đụng khối test chân tab do sprint này viết (không có ở HEAD): ngưỡng `>= 32` thành `> 32`; thêm mốc 32, 33.
- Thay 1 test của vòng trước: `does not pull back a selected tab already cut by the scroll edge, so the last tab stays whole` (đòi giữ cách mép 8px, trái với yêu cầu chân luôn đủ) thành 9 test cuối dải d=2/8/15.

### Lưu ý cho react-frontend
- Đánh đổi ở cuối dải d=2..15: chân đủ thì mục cuối bị khuất (17-d)px (2..15px), mũi tên phải khoá; bấm mục cuối thì nó cuộn vào. Test mới không đòi mục cuối hiện trọn; test `selected tab 24/16 px in` vẫn đòi (dung sai 1px).
- ND2-c: `ResizeObserver` đã theo dõi hàng tab (`el.firstElementChild`), test báo nó mỗi lần tab đang đóng hẹp lại và không phát `scroll`. Cách sửa dựa vào `onExitComplete` sẽ không được test thấy (mock motion bỏ qua callback này).
- Test giả định sửa bằng vị trí cuộn (như `keepFoot`). Nếu chọn sửa bằng CSS thì báo lại react-tester, không sửa test.
