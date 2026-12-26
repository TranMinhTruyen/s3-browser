# react-tester — SP-22/mongo_documents — UI-17, UI-18 (viết trước) — vòng 1 — 2026-12-24
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Cần hỏi người dùng
- **Ảnh tab đang kéo khi chạm cuối dải** (`chromeTab.module.css:132-134`, `[data-at-end] .picture`): đang cắt chân phải theo lý do "thẳng như tab cuối" (F14), lý do này mất sau UI-17. Chưa đổi test (`TabDragPreview.test.tsx:80-94` vẫn khoá thẳng phải, đang xanh).
  1. Ảnh ở cuối dải cũng có chân phải (Recommended): giống tab sau khi thả. Cần sửa case `data-at-end` của test đó (tester) và VF-MGD-16.
  2. Giữ ảnh thẳng phải khi chạm cuối: không sửa gì, lúc thả chân mới hiện ra.

### Lỗi cho react-frontend (test đỏ đúng dự kiến)
- UI-17: `SortableTab.module.css:34-36` (`.wrapper:last-child .tab[data-active]::after`) còn cắt chân phải tab cuối. Mong đợi: tab cuối (cả khi chỉ còn một tab) không cắt phải; tab đầu vẫn cắt trái. Sửa luôn comment `:9`, `:29`.
- UI-18: khoảng từ mép phải tab cuối tới nút đứng sau phải nằm trong `[chân - 1, chân]` (chân = `--chrome-foot`: 15/16/18px ở Nhỏ/Vừa/Lớn; ô chân thò ra ngoài hộp tab `chân - 1`).

| Trạng thái | Hiện tại (Nhỏ/Vừa/Lớn) | Mong đợi |
|---|---|---|
| Tràn, tới nút "<" | 19 / 20 / 23px | 14–15 / 15–16 / 17–18px |
| Không tràn, tới nút + | 4 / 4 / 5px (chân đè nút) | như trên (nút + dịch ra xa) |

- UI-18, phải giữ (test đang xanh): khung cuộn chừa đủ `chân - 1` cho chân phải (không cắt); tab đầu vẫn sát mép trái; "<", ">", + cách nhau đúng `--ds-tab-gap`.
- Lưu ý khi sửa: `TabScroller.getInset` và `SortableTabRow` đọc `paddingLeft` của hàng và dùng cho cả hai bên, nên giữ đệm hàng đối xứng, đổi ở margin khung cuộn/nút. `view-timeline-inset` (`chromeTab.module.css:88`) tính theo chân: đổi hình học bên phải thì xem lại.

### Báo cho planner
- `plan/history.md` RG-F13-01 và VF-MGD-15 còn ghi "tab cuối thẳng phải", "một tab → thẳng hai bên": nay tab cuối có chân phải, một tab → trái thẳng, phải cong (UI-17).

## Kết quả

### Test viết trước
| File / tên test | Mã | Trên code hiện tại |
|---|---|---|
| `SortableTab.test.tsx` "the last of three tabs: keeps both feet", "the only tab: straight on the left only" (sửa RG-F13-01) | UI-17 | FAIL mới (2) |
| `SortableTab.test.tsx` "the first of three tabs", "a middle tab" | RG-F13-01 (phần giữ) | PASS cũ |
| `TabFrame.test.tsx` "SP-22 UI-17: the selected last tab keeps its right foot..." (sửa F13) | UI-17 | FAIL mới |
| `ErdApp.test.tsx` "SP-22 UI-17: the last tab keeps its right foot..." (sửa F13) | UI-17 | FAIL mới |
| `TabFrame.endGap.test.tsx` "tabs overflow: the \"<\" button is clear of the foot and no further" × 3 cỡ | UI-18 | FAIL mới (3) |
| `TabFrame.endGap.test.tsx` "no overflow: the + button is clear..." × 3 cỡ | UI-18 | FAIL mới (3) |
| `TabFrame.endGap.test.tsx` không cắt chân phải; tab đầu sát mép trái; khoảng giữa các nút (× 3 cỡ) | UI-18 hồi quy | PASS cũ (9) |

- Chạy `src/test/components/tabs` + `ErdApp*`: 10 fail (đúng các test FAIL mới), 262 pass. Không test cũ nào khác đỏ.
- Console: SẠCH. tsc, oxlint, biome trên 4 file: sạch.
- File: `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx` (mới), `SortableTab.test.tsx`, `TabFrame.test.tsx`, `frontend/src/test/pages/erd/ErdApp.test.tsx`.

### Không đo được bằng jsdom, để VF kiểm (S3, SQL, ERD; 2 theme; 3 cỡ)
- Chân phải tab cuối đang chọn trông giống chân trái; không bị dải cắt, không đè "<" hay +, cả khi không tràn và khi tràn đã cuộn hết sang phải (animation theo cuộn không được ẩn chân này).
- Khoảng trống tab cuối → "<" cân mắt so với mép trái (hộp đo được tối đa giảm 4–5px ở trạng thái tràn vì phải chừa chân; nếu vẫn thấy xa là do đệm trong của nút).
- Tab cuối không được chọn: khoảng trống không làm nút "nhảy" khi đổi tab chọn.
- Ảnh kéo chạm cuối dải: chờ câu hỏi ở trên.
- UI-18 tính bằng khai báo CSS (margin, đệm, `--chrome-clip-end`, mặc định 1px theo `clip-path` hiện tại); đổi cấu trúc `clip-path` thì kiểm lại test "không cắt chân".
