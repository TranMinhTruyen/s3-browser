# react-frontend — SP-22/mongo_documents — UI-10 (điều tra) — vòng 1 — 2026-12-23

- Trạng thái: XONG (chỉ điều tra, không sửa code/test)
- Phản hồi log: yêu cầu người dùng về thanh tab khi cửa sổ hẹp (nút ‹ › + lệch, cuộn giật)
- Tiếp tục từ: -

## Cần xử lý

1. **Báo cho planner** — chọn cách đặt nút ‹ › (mục "Lựa chọn giao diện"). Test đỏ của (b) phụ thuộc lựa chọn này.
2. `react-tester` viết test đỏ theo mục "Test", sau đó `react-frontend` sửa.

## Cách đo

Bản server build với `frontend/dist` hiện tại, Chromium headless của Playwright, viewport 1024x700 (bề rộng tối thiểu của app), cỡ small/medium/large, lấy mẫu từng khung sau paint. Script ở scratchpad `tabm/` (ngoài repo). `pageerrors` rỗng. **Chưa đo trên WebView2 thật.**

## Nguyên nhân và số đo (small / medium / large, px)

### (a) ‹ › không thẳng hàng

`m.div` bọc nút trong `TabScroller.tsx` là block, chứa `span inline-flex` của `ActionIcon` nên sinh line box: wrapper cao 31.69 / 36.34 / 42.55 trong khi nút cao 30 / 34 / 38. `alignSelf:center` canh giữa wrapper, nút nằm sát đỉnh.

- Tâm nút trừ tâm tab: **-0.84 / -1.17 / -2.27** (giống nhau ở DPR 1, 1.25, 1.5; ERD cũng đúng ba số này).
- Nút `+` (không có wrapper): 0. Chiều cao nút so với tab: 30/29.75, 34/34, 38/38.25 (ổn).

### (b) Bấm ‹ › thì giật

- Mũi tên mount/unmount ngay lúc bấm (`animateTo` gọi `measure()` theo đích) và chiếm chỗ trong flex row, nên viewport đổi vị trí giữa chừng (vx 187.8→217.8, 188.9→222.9, 190.1→228.1).
  - Bấm › từ đầu, khung đầu: nội dung đi **ngược chiều** +14 (small), +38 (large); medium đi -39 thay vì khoảng -73.
  - Bấm ‹ về đầu: khi nút ‹ exit xong (150ms) rời layout, nội dung nhảy ngược **19 / 24 / 28** giữa animation.
- Bấm liên tiếp không cộng dồn: `onClickScrollRight/Left` tính từ `el.scrollLeft` đang chạy, không từ `targetRef`. Medium, 24 tab, 3 lần bấm:

| Khoảng cách bấm | › từ 0 | ‹ từ 4138 |
|---|---|---|
| 1000ms | 1834 | 2242 |
| 100ms | 1426 | 2650 |
| 30ms | 1018 | 3058 |

### (c) Lúc ‹ › xuất hiện thì giật

- Nút ‹ vào layout tức thì (tab nhảy phải 30 / 34 / 38) trong khi còn `opacity 0` (khung đầu là khoảng trống); `+` nhảy theo (small 901.8→986).
- Lần tràn đầu, `TabStrip` gọi `scrollIntoView` **trước** khi mũi tên có (đo trễ một khung), tab active mới bị che **68.6 / 77.9 / 86.8**. ERD: 60 / 68 / 76.
- Các lần thêm sau vẫn che **9.1 / 9.9 / 11.3**: lúc `scrollIntoView` tab đang `scale 0.9` (enter) nên rect hẹp hơn thật.
- Thu cửa sổ 1400→1024 (4 tab): tab active bị che 55.9, không ai cuộn lại.
- Đóng tab làm hết tràn: exit 150ms giữ chỗ rồi mới bỏ, `+` và cả hàng tab nhảy 34 (medium) thành từng nấc sau khi tab đã co.

### (d) Animation cuộn không mượt

- Ease-out mũ (`TAU=90`), không ease-in: vận tốc lớn nhất ngay khung đầu (khoảng 100–118 trên quãng 610–710).
- Đuôi dài: khoảng 20 khung cuối chỉ nhích 0/1px không đều (`1 0 1 0 0 1 0 0 0 0 0 1`), tổng 600–700ms mỗi lần bấm.
- `dt` khung đầu = timestamp rAF trừ `performance.now()` **có thể âm**: con lăn luôn âm (nội dung lùi 1–2px trước); CPU 4x khi bấm nút dt -7.2 đến -11.2 (khựng 1–2 khung, ví dụ `140 0 0 89`).
- Không có long frame nào, khung dài nhất 16.8ms ở cả CPU 1x và 4x: giật do hình học và easing, không do tải.

### Nơi khác dùng `TabScroller`

- `TabStrip` (tab S3 và SQL): đủ (a)–(d).
- `ErdTabs` (cửa sổ ERD): (a) cùng số đo; lần tràn đầu tab active bị che 60 / 68 / 76; cùng component nên (b), (d) cũng áp dụng (không đo từng khung ở ERD). Nút `+` của ERD: 0.

## Lựa chọn giao diện (cho planner)

1. **(Recommended)** Khi tràn luôn giữ cả hai ô ‹ ›, nút ở đầu/cuối `disabled`. Hết giật khi bấm; hàng tab chỉ dịch một lần khi bắt đầu/hết tràn.
2. Gom ‹ › về bên phải, cạnh `+`. Mép trái tab không bao giờ dịch; đổi bố cục.
3. Giữ ẩn ở đầu/cuối nhưng dùng `visibility:hidden` (giữ chỗ). Nhìn gần như cũ, có khoảng trống trước tab đầu khi ở đầu danh sách; test cũ về mũi tên vẫn pass.

## Cách sửa đề xuất

- (a) thêm `display: 'flex'` vào style của hai `m.div`. Đã thử trên trang thật: lệch về **0 / 0 / 0**.
- (b) theo lựa chọn trên; hai hàm bấm lấy gốc `animRef.current ? targetRef.current : el.scrollLeft`.
- (c)
  - `TabScroller`: `useLayoutEffect` theo `state.overflow`, khi thành `true` thì `scrollIntoView({ block: 'nearest', inline: 'nearest' })` phần tử `[data-active]:not([data-exiting])` trong viewport (sửa luôn ERD và ca thu cửa sổ).
  - `SortableTab.module.css`: `.wrapper .tab { scroll-margin-inline: 1rem; }` bù `scale 0.9` (chưa thử trên trang thật).
  - Bỏ `AnimatePresence`/`exit` của mũi tên (vẫn fade vào), để không còn nhảy trễ 150ms.
- (d)
  - Bấm nút: tween thời lượng cố định 300ms, `easeInOutSine`, `p = clamp((now - start) / 300, 0, 1)`.
  - Con lăn: giữ ease mũ (bấm nhiều nấc liên tục mà restart ease-in sẽ ì), chỉ chặn `dt = Math.max(0, ...)`.
  - Đã cân nhắc `scrollTo({ behavior: 'smooth' })`: đo được 445ms cho 700px, vẫn có đuôi 1px, đổi đích giữa chừng khựng 2 khung, phụ thuộc thiết lập trình duyệt; không chọn.

## Test (react-tester, `TabScroller.test.tsx`)

| Điểm | Hành vi mong đợi (đỏ với code hiện tại) |
|---|---|
| (a) | `button.parentElement` của cả hai mũi tên có style `display: flex` (jsdom không đo được hình học). |
| (b) | Khi tràn luôn có cả hai nút; ở đầu ‹ `toBeDisabled()`, ở cuối › `toBeDisabled()` (lựa chọn 1). |
| (b) | `makeItems(10)`, `scrollWidth` 1000, `clientWidth` 250: bấm › hai lần không flush, `runToEnd` → 400 (hiện 200). |
| (b) | Cùng dữ liệu, đang ở 750: bấm ‹ hai lần, `runToEnd` → 300 (hiện 500). |
| (c) | Tràn chuyển `false`→`true`: `scrollIntoView` gọi trên tab `[data-active]` (không phải `[data-exiting]`) với `{ block: 'nearest', inline: 'nearest' }`; cuộn đầu/giữa/cuối sau đó không gọi lại. |
| (c) | Wrapper mũi tên không có `data-exit`. |
| (d) | Bấm ›, `flushFrames(-10)`: `scrollLeft` không nhỏ hơn vị trí đầu (thử cả con lăn). |
| (d) | `makeItems(6)`, `scrollWidth` 600, bấm › (đích 200): `flushFrames(16)` đi dưới 5% quãng đường; tổng 150ms ở khoảng 100; tổng 300ms bằng đúng 200 và `raf.queue.size` = 0. |

`scroll-margin-inline` và độ lệch tâm thật chỉ kiểm được trên trình duyệt (verifier: tâm nút trừ tâm tab = 0 ở 3 cỡ; tab mới thêm hiện trọn).

## Test cũ cần cập nhật theo plan (chỉ khi chọn 1)

`TabScroller.test.tsx`:

- `at the start of overflowing content only the right arrow is shown`: ‹ vắng → ‹ có, `disabled`.
- `at the end of overflowing content only the left arrow is shown`: › vắng → › có, `disabled`.
- `keeps the same state when the measured values do not change`: đang assert ‹ vắng → ‹ `disabled`.

Các test ease mũ (`eases by 1 - exp(-dt / 90) per frame`...) đi qua con lăn nên giữ nguyên.
