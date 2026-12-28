# react-tester — SP-22/layout_audit — F2 (ND2; RG-F2-01) — vòng 9 — 2026-12-27
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/31-verifier.md (ESC-SAU-AUTOSCROLL)
- Tiếp tục từ: không có

## Cần xử lý
Lỗi cho react-frontend (ESC-SAU-AUTOSCROLL, `frontend/src/components/tabs/TabScroller.tsx:204-211`):
- Kịch bản: dải 20 tab, kéo tab đang chọn vào vùng autoscroll, dải tự cuộn 600 / 1100px, bấm Esc, đợi hết chuyển động.
- Mong đợi: tab đang chọn hiện đủ, chân trái (khoảng trái > 32px) và chân phải (khoảng phải >= 16px).
- Thực tế:

| Ca | Khoảng trái/phải đo được |
|---|---|
| cuộn trái 600px | phải 6.3px (cụt chân phải) |
| cuộn trái 1100px | phải -13.4px (tab bị khuất) |
| cuộn phải 1100px | trái -13.4px (tab bị khuất) |

- Nguyên nhân (đã tái hiện): lúc hẹn giờ 150ms chạy `scrollActiveIntoView`, ô tab còn đang trượt về (`transform 200ms ease`) nên đích cuộn lệch đúng bằng phần chưa trượt xong; `transitionend` sau đó chỉ gọi `settle`, mà `keepFoot` chỉ chỉnh khi `0 <= gap <= 32`.
- Test: `frontend/src/test/components/tabs/TabScroller.autoscroll.test.tsx`, khối "Escape after the strip has autoscrolled".

Lưu ý khi sửa:
- Chỉ chỉnh lúc kết thúc kéo. Test "still lets the user scroll past the selected tab after the cancelled drag" (cùng khối) và `TabScroller.test.tsx` "does not pull the selected tab back once it is scrolled past" giữ hành vi này; đừng cho mọi `transitionend` kéo dải về.
- Esc khi không ô nào dịch thì không có `transitionend` (đường hiện tại bằng hẹn giờ phải còn).
- Đừng chỉ nới hẹn giờ lên đúng 200ms: trình duyệt có thể bắt đầu transition trễ một khung hình so với test.

## Kết quả
- Chế độ: Sprint viết trước (vòng sửa 9), task F2 / RG-F2-01. Tái hiện được bằng vitest.
- vitest `src/test/components/tabs`: 303 pass / 3 fail (306), cả 3 là test mới, fail ở assert vị trí.
- Kiểm kỳ vọng đạt được: bản sao tạm của file test gọi thêm `scrollIntoView` trên tab đang chọn sau khi trượt xong: 10/10 PASS; đã xoá bản sao.
- Console: không thấy warning. `tsc --noEmit`: PASS. `biome check --write`: đã format file test.
- Không chạy `s3b-check verify`, không đo coverage (bước viết trước).
- Giới hạn mô phỏng: jsdom không chạy CSS transition; test đọc `transform` dnd-kit đặt trước khi Esc, kiểm ô còn `transition: transform 200ms`, rồi cho hộp đi về theo đường cong `ease` bắt đầu ngay lúc Esc (mức nhẹ nhất) và phát `transitionend` ở 200ms. Autoscroll và `transform` là của dnd-kit thật. Số px khác app (tab giả 100px); verifier đo lại Esc hai chiều, 500ms và 1500ms.

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| TabScroller.autoscroll.test.tsx: shows the whole selected tab and both feet once it has slid back (600 px to the left; 1100 px to the left; 1100 px to the right) | ND2 | FAIL mới (3) |
| như trên (600 px to the right) | ND2 | PASS (`keepFoot` cứu được) |
| still lets the user scroll past the selected tab after the cancelled drag | ND2 (đối chứng) | PASS |

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F2-01 | toàn bộ `src/test/components/tabs` (test cũ giữ nguyên) | PASS |

### File test sửa / tạo mới
- `frontend/src/test/components/tabs/TabScroller.autoscroll.test.tsx` (file mới của branch; chỉ thêm case, case cũ giữ nguyên).
