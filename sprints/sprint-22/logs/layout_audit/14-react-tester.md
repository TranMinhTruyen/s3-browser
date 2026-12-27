# react-tester — SP-22/layout_audit — F2 (SP1, ND2) — vòng 3 — 2026-12-27

- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/13-verifier.md
- Tiếp tục từ: không có

## Cần xử lý

- Lỗi cho react-frontend, SP1 (`navbarSize.ts`, `S3Workspace.tsx`, `SqlWorkspace.tsx`): 14 test fail mỗi workspace. Mong đợi: đổi cỡ cửa sổ thì navbar co giãn theo 18%, sàn 15rem; kéo và mũi tên trên thanh chia đổi bề rộng ngay bước đầu (sau đổi cỡ hai chiều, sau chuyển S3/SQL); bề rộng người dùng đã chọn co giãn cùng tỉ lệ cửa sổ. Thực tế: giữ nguyên px. Gợi ý: bản thử tạm (đã xoá) dùng Splitter chế độ % có điều khiển (`sizes`, `onSizeChange`, sàn `max(18, 240/innerWidth*100)`, cập nhật theo `resize`) pass cả 24 test của helper.
- Lỗi cho react-frontend, ND2 (`TabScroller.tsx`, chung S3, SQL, ERD): 11 test fail. Dải đã cuộn, tab đang chọn cách mép trái 0 tới dưới 32px (2 lần đệm hàng tab) thì vị trí cuộn phải được chỉnh. Test guard buộc: không kéo lại tab đã cuộn khuất; cuộn từng bước nhỏ (wheel, touchpad) không bị giữ lại ở tab đang chọn; mũi tên phải không kẹt khi vùng nhìn chỉ vừa một tab. Chỉnh qua `el.scrollLeft`/`animateTo` hoặc `scrollIntoView` (jsdom không có `scrollTo`); hẹn giờ nếu có phải dưới 500ms.
- Phạm vi ND2 rộng hơn số đo của verifier: task ghi "dưới 32px" nên test gồm cả 8px (verifier chỉ đo 16 tới dưới 32px).
- `navbarSize.test.ts` test `getNavbarSize`: nếu bỏ hoặc đổi hàm này thì báo tester, không tự sửa test.
- verifier đo trên app thật (jsdom không kiểm được):
  - SP1: bề rộng navbar ở 1024, 1920, 2560 và sau đổi cỡ; kéo, mũi tên ngay bước đầu. Trước khi sửa, bề rộng thật khoảng 17,48% (18% và 85% cùng co), test nhận từ 17,48% tới 18%.
  - ND2: chân trái cong (CSS `view-timeline`, `clip-path`) khi tab cách mép 32–40px sau mũi tên, wheel, touchpad, và đường bấm vào tab (34px); đủ S3, SQL, ERD, hai theme.
  - Chưa có test: tab gần cuối, dải cuộn hết cỡ trong vùng nhìn hẹp, tab cách mép 16–32px. Chỉnh về 32px thì không tới được tận cuối (hụt vài px đệm) và mũi tên phải có thể bấm không thấy gì.
  - Tab đầu dải không có chân trái (thiết kế sẵn trong `SortableTab.module.css`).

## Kết quả

Chế độ viết trước. Chạy `components/tabs` + hai file workspace: 39 fail / 276 pass (315), không có cảnh báo console. 39 fail gồm đúng 11 ND2 và 28 SP1. tsc, oxlint, biome trên file test: sạch. Không chạy `s3b-check verify`.

### Test viết trước

| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `_helpers/navbarSplit.ts`: theo 18% sau đổi cỡ (4 ca), mỗi workspace | SP1 | FAIL mới |
| như trên: phím đầu tiên sau chuỗi đổi cỡ và chuyển chế độ (3 ca fail), đổi cỡ khi đang ở chế độ kia (2) | SP1 | FAIL mới |
| như trên: bề rộng đã chọn co giãn theo cửa sổ (2), dưới 15rem sau khi thu nhỏ, sàn 18% khi phóng to / thu nhỏ (2) | SP1 | FAIL mới |
| như trên: `miw` 15rem, phím đầu ở 1024, mở ở 1920, giữ qua rerender, 2 chuỗi đổi cỡ, kéo (3), chỉ đổi chiều cao | SP1 | PASS |
| `TabScroller.test.tsx` "selected tab keeps its curved left foot": mũi tên phải, trái, phải với reduced motion | ND2 | FAIL mới |
| như trên: wheel dừng cách mép 31, 26, 16, 8px và 26px reduced motion | ND2 | FAIL mới |
| như trên: cuộn ngang (touchpad) dừng cách mép 26, 16, 8px | ND2 | FAIL mới |
| như trên: chỗ dừng an toàn giữ nguyên, tab đã khuất, không có tab chọn hoặc tab đang đóng, bước nhỏ đi qua, vùng nhìn hẹp (9 ca) | ND2 guard | PASS |

### File test sửa / tạo mới

- `frontend/src/test/_helpers/navbarSplit.ts`: viết lại theo quyết định mới của người dùng (giữ co giãn 18%); bỏ các assert "giữ nguyên bề rộng" của vòng trước.
- `frontend/src/test/components/tabs/TabScroller.test.tsx`: chỉ thêm khối ND2, test cũ giữ nguyên.
