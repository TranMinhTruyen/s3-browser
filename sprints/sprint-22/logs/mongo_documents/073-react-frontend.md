# react-frontend — SP-22/mongo_documents — F12, F13 — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/072-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý
Không có.

## Thiết kế
- F12: `TabFrame(props)` (thêm, `components/tabs/TabFrame.tsx`) — vào: `tabIds`, `activeTab`, `closable`, `renderLabel`, `getTabIds`, `onChangeTab`, `addTab`, `closeTab`, `moveTab`, `children`; ra: dải tab rồi `children`; lỗi: không có (theo plan)
  Vì sao: chuyển nguyên JSX của `TabStrip`, dùng lại `SortableTabRow`, `STRIP_STYLE`; `renderRow` là hằng ngoài component. Ước lượng: 1 file mới ~80 dòng, hai nơi gọi bớt ~70 dòng
- F13: `SortableTab.module.css` (sửa) — thêm quy tắc `.wrapper:last-child .tab[data-active]::after`
  Vì sao: `clip-path` của `chromeTab.module.css` đã đọc `--chrome-cut-right`; không cần JS. Ước lượng: +5 dòng

## Kết quả
F12, F13 xong, đúng Thiết kế.

File (gốc `frontend/src/`):
- Tạo: `components/tabs/TabFrame.tsx`.
- Sửa: `components/tabs/TabStrip.tsx`, `pages/erd/components/ErdTabs.tsx`, `components/tabs/SortableTab.module.css`.
- Không đổi locale, không sửa test. Thay đổi F11 chưa commit giữ nguyên.

Test:
- Đỏ → xanh: `components/tabs` + `ErdTabs` + `ErdApp*` 235/235; `vitest related` 245/245 (19 file).
- Toàn bộ `vitest run`: 6240/6240 (273 file), console sạch.
- Coverage `TabFrame.tsx`, `TabStrip.tsx`, `ErdTabs.tsx`: dòng 34/34, nhánh 18/18.

`s3b-check verify --only fe --skip-tests --base origin/SP-22/release`: ĐẠT.

| Kiểm tra | Kết quả |
|---|---|
| tsc, oxlint, biome, knip | PASS |
| i18n 7 ngôn ngữ, File FE đổi có test, Không console.* | PASS |
| Test cũ không bị sửa | CẢNH BÁO (file test do tester sửa trong sprint; bước này không sửa test) |

Ghi chú:
- `biome check` in mức info: `$schema` của cấu hình là 2.6.11, binary 2.6.12 (bản dependency đã nâng). Không làm FAIL; chưa sửa (ngoài task).

Function đã sửa (cho `react-tester`): `TabFrame` (mới, nhận `renderRow`), `TabStrip` (bỏ `renderRow`, khung dải tab), `ErdTabs` (như trên); CSS `.wrapper:last-child .tab[data-active]::after`.

Đã rà lại: 4/4 file đã đổi; lỗi tự tìm thấy: không có.

Cỡ giao diện: chưa xem tay (nhỏ/vừa/lớn). Khung chuyển nguyên từ `TabStrip` (rem, biến `--ds-*`), CSS mới chỉ dùng biến `--chrome-foot`; cần VF-MGD-15.
