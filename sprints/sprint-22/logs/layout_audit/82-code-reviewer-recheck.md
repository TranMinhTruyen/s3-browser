# code-reviewer-recheck — SP-22/layout_audit — V5 vòng sửa (review-7 → review-8) — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/78-code-reviewer.md, 76-verifier.md, 80-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
**0. Kết quả review lại**
```
Q3: đã sửa đúng
T2: đã sửa đúng
76-verifier (Measure loop): đã sửa đúng theo test jsdom; số đo trên app do verifier xác nhận
```

**1. Danh sách phát hiện** (chỉ `low`, không chặn)
- B3 [low] [keepTopLine.ts:52](frontend/src/pages/sql/components/sqlEditor/keepTopLine.ts#L52): cuộn trong `queueMicrotask` thì vòng đo đã xong với `scrollTop` cũ, DOM đã dựng lại quanh vị trí cũ; CodeMirror chỉ đo tiếp khi nhận sự kiện `scroll`, tức ở khung hình sau. Khi bước nhảy lớn hơn lề viewport (khoảng 1000px: đổi 32 → 14, 14 → 32, 32 → 8) khung hình ngay đó trống, rồi tự đúng lại.
  - Đã xác minh bằng script nháp ngoài repo (jsdom, layout giả của `codemirrorScroll.ts`), đọc ngay sau microtask, 4/4 ca không có dòng nào ở mép trên (vd 32 → 14 dòng 194: DOM dựng dòng 347–400). Cùng script cho cuộn đồng bộ (bản vòng trước): 4/4 đúng dòng. Chưa đo trên trình duyệt thật.
  - Sửa: trong microtask, sau khi đặt `scrollTop`, thêm `this.view.scrollDOM.dispatchEvent(new Event('scroll'));` để CodeMirror đo ngay trong cùng tác vụ (vòng đo mới, bộ đếm lại từ đầu). Đã thử trong script: 4/4 đúng dòng, hai ca Small → Medium khi ẩn (dòng 312, 331) không cảnh báo. `requestMeasure()` + `lineBlockAt()` không đủ (đã thử, vẫn trống).
  - Test hồi quy (`react-tester`): bọc setter `scrollTop`, đọc `topRows(view)` trong một `queueMicrotask` xếp sau lần đặt (trước `setTimeout` phát `scroll`), mong có dòng đang giữ.
  - Agent: `react-tester` → `react-frontend`

**2. Kế hoạch sửa**
```
Bỏ qua được (low, không chặn): B3
Nếu sửa: react-tester: test B3 (đỏ) → react-frontend: B3 → verifier: đo lại Measure loop (Small → Medium khi ẩn, cuộn 90%)
```

## Kết quả
Phạm vi: hunk mới của `SqlEditor.tsx` (`measurer`), `keepTopLine.ts` (`scroll`), `SqlEditor.fontSizeScroll.test.tsx`.

Đã xét cuộn hoãn:
- **View đã huỷ**: `lineBlockAt` → `measure()` thoát sớm khi `destroyed`, đặt `scrollTop` lên phần tử đã gỡ không tác dụng; không ném lỗi.
- **Đổi liên tiếp**: microtask chạy trước mọi sự kiện kế tiếp, nên lần đổi sau đọc `scrollTop` đã đặt; `pending` không kẹt.
- **Thứ tự với vẽ**: `scrollTop` đặt trước khi vẽ; phần DOM dựng theo vị trí mới thì chậm một khung (B3).
- **Cỡ chữ riêng** (Q3): `measurer` chỉ `requestMeasure()`; test assert `scrollTop` không đổi, cả khi editor ẩn.

**Kết luận**: ĐẠT
