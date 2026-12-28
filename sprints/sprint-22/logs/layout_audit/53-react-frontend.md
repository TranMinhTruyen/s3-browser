# react-frontend — SP-22/layout_audit — ND7, ND8 — vòng 15 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/52-react-tester.md
- Tiếp tục từ: không có

## Cần xử lý

### Dòng chưa có test
- không có (`SortableTabRow.tsx` coverage 100%; CSS không tính coverage).

### Verifier đo trong trình duyệt thật (chưa xem tay)
- ND7: khe px giữa tab cuối và "<" ở cuối dải (mong đợi 4/4/5px, bằng tab cuối tới "+"); nút "<" đè lên đệm cuối nên phải bấm được cả mép trái của nút, chân phải còn nét cong; tab khuất ở mép phải lúc chưa cuộn hết vẫn cách "<" một khe. S3, SQL, ERD, ba cỡ.
- ND8: góc dưới trái liền mạch khi giữ tab ở đầu (dải tràn và không tràn), lúc bay về, sau khi thả.
- Ca hiếm cần nhìn: vùng nhìn hẹp tới mức `keepFoot` khoá mũi tên ">" khi chưa cuộn hết (`data-more` tắt) thì tab cuối khuất một phần chạy xuống dưới nút "<" (trước đây cắt tại mép trái nút).

## Thiết kế
- ND7: chỉ CSS. `.strip > :first-child[data-overflow]` bỏ `margin-right` riêng, dùng lề `-foot` chung như lúc chưa tràn; `[data-more]` đặt `--chrome-clip-gap: var(--chrome-foot)` để tab khuất vẫn bị cắt đúng chỗ cũ (cách "<" một khe).
  Vì sao: cùng cách nút "+" đang dùng, không thêm class hay JS. Ước lượng: -2 dòng.
- ND8: `useStripEnds` thêm `markHeld(atStart)` bật/tắt `data-held-at-start` trên khung cuộn (bật trong `onDragMove`, tắt khi thả/huỷ); một luật CSS làm góc vuông và tắt animation theo cuộn.
  Vì sao: chỉ ref và DOM như `markStart` có sẵn, không thêm state React; không dùng lại `data-at-start` của ảnh kéo vì ảnh nằm ở body và giữ thuộc tính sau khi thả. Ước lượng: +20 dòng, 1 hàm mới.

## Kết quả
- Task: ND7, ND8 đã làm.
- Theo mã lỗi: `ND7: đã sửa`; `ND8: đã sửa`.
- File đã sửa: `frontend/src/components/tabs/chromeTab.module.css`, `frontend/src/components/tabs/SortableTabRow.tsx`. Không đổi locale.
- Phần chênh "khoảng 30px": không tìm thấy phần chênh trong code. Ảnh tràn của người dùng ở cỡ Nhỏ (tab rộng 175px), ước lượng bằng mắt khe chỉ khoảng 16px, khớp 15px tính từ CSS (đệm cuối hàng `--chrome-foot`, còn lề `-gap` của khung bù đúng lề trái của nút). Ảnh chưa tràn khe 4px (cỡ Nhỏ). Không có spacer; ở cuối dải `scrollLeft` kẹp tại max. "8px như ảnh chưa tràn" được hiểu là "bằng khe tab tới nút +", đúng yêu cầu của test.
- Test viết trước: `test/components/tabs` 520/520 PASS (gồm 6 test trước đó FAIL); `vitest related` 549/549 PASS, không có warning; coverage `SortableTabRow.tsx` 100% (dòng, nhánh, hàm).
- Đã rà lại: 2/2 file đã đổi; lỗi tự tìm thấy: không có.
- Function/hook đã sửa: `useStripEnds` (`markHeld` mới, `onDragMove`), `onDragEndTab`, `onDragCancelTab`.
- `s3b-check verify --only fe --skip-tests --base 325b3f34`: CÓ FAIL, không do diff này.

| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa | CẢNH BÁO (`TabFrame.endGap.test.tsx` do tester sửa theo ND7; `TabScroller.test.tsx`, `BucketItem.test.tsx` từ vòng trước) |
| File FE đổi có test, console.*, oxlint, knip | PASS |
| tsc | FAIL: 4 lỗi hai bản `@codemirror/view` (`SqlEditor.tsx`, `SqlEditor.keys.test.tsx`), có từ trước (log 52) |
| biome | FAIL: định dạng `frontend/tsconfig.json` (người dùng đang sửa); thông báo lệch phiên bản schema `biome.json` |

- Cỡ giao diện: chưa xem tay; test tính bố cục ND7 ở ba cỡ (foot 15/16/18, khe 4/4/5px).
- Log đã đọc: sprints/sprint-22/logs/layout_audit/52-react-tester.md.
