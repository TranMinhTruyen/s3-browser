# react-frontend — SP-23/erd_gpui_trial — F1, RG-F1-01, RG-F1-02 — vòng 1 — 2026-12-29
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-23/logs/erd_gpui_trial/28-react-tester.md, 31-go-backend.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Thiết kế
- F1: `DbProfiles` thêm state `hasErdRust`; effect phụ thuộc `menuErd !== null`, gọi `callIPC(HasErdRust, [])`, cleanup bỏ câu trả lời muộn và đặt lại false; `getErdInput()` trả `{request, dark}` hoặc null; `onClickMenuViewErd` và `onClickMenuViewErdRust` dùng chung nó.
  Vì sao: đúng bước 1, 2 của plan, dùng `callIPC` và `menuErd` sẵn có. Ước lượng +30 dòng; vượt mức "+10 dòng" cho component đã dài vì plan chốt đặt trong `DbProfiles.tsx`, tách hook riêng là helper dùng một chỗ.

## Kết quả
### File đã sửa
- `frontend/src/pages/sql/navbar/DbProfiles.tsx`
- `frontend/src/locales/{en,vi,ja,zh-CN,zh-TW,ru,de}/pages/sql/sqlNavbar.json` (`contextMenu.viewErdRust`)

### Test viết trước
- 3 file của react-tester: 60/60 PASS (RG-F1-01, RG-F1-02 PASS). Không sửa file test.
- `vitest related --run`: PASS, 238 file, 5331 test; không có warning/`act(...)`/`stderr |`.
- Coverage `DbProfiles.tsx` (test navbar + locales): lines 99.51%, branch 99.5%; dòng chưa phủ duy nhất (297, `getScrollElement`) là code cũ, không thuộc dòng đổi.

### Function đã sửa (cho react-tester)
- `DbProfiles`: thêm `getErdInput`, `onClickMenuViewErdRust`, effect hỏi `HasErdRust`; sửa `onClickMenuViewErd`.

### Đã rà lại
8/8 file (1 TSX, 7 locale) qua diff; không có lỗi.

### s3b-check verify --only fe --skip-tests
Kết luận tool: ĐẠT. tsc, oxlint, biome, knip, i18n 7 ngôn ngữ, console.* PASS. CẢNH BÁO "Test cũ không bị sửa": `DbProfilesErd.test.tsx`, `DbProfilesFilter.test.tsx` (tester sửa, plan §Test hồi quy cho phép).

### Cỡ giao diện
Chưa xem tay ở 3 cỡ. Mục mới dùng `Menu.Item` và icon `1rem` như "View ERD", trong menu rộng `12.5rem` sẵn có.
