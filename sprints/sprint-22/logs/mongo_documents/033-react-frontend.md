# react-frontend — SP-22/mongo_documents — F9 — vòng 1 — 2026-12-23
- Trạng thái: XONG (F9 đo xong; kết quả không lặp lại được, planner cần xem trước khi làm F10)
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### Báo cho planner — F10 bước 1 (chọn hàng áp dụng)
- **Đợt 1** (đúng quy trình F9, đủ 6 bản, không dọn GC): bản gốc trượt, (d) trượt, (c) trượt, (e) đạt. Theo đúng chữ của F10 là hàng **"(e) đạt → áp (e)"**.
- **Đợt 2** (đo thêm để kiểm, cùng quy trình, chỉ bản gốc, c, d, e): **không bản nào đạt**. (e) trung vị 1 khung > 50 ms, một lượt 3 khung, max 83 ms. Theo đợt này là hàng "Còn lại → dừng".
- Ở đợt 2, bốn bản không khác nhau rõ: mỗi lượt thường 1 khung 50–83 ms. Ngưỡng "trung vị 0" nằm sát độ phân giải của phép đo, nên (e) đạt ở đợt 1 chưa đủ làm bằng chứng; F10 bước 2 nhiều khả năng không đạt.
- **Cách đếm ngưỡng**: `over50 = delta > 50` (`frontend/e2e/.run/mgd-perf/perf.spec.ts:123`, `ab.spec.ts:112`), mà khung trễ 3 vsync dài đúng khoảng 50,0 ms, nên lúc được đếm lúc không (đợt 1, bản gốc r1, r2: max 50, 0 khung; đợt 2, bản gốc r4, r5: max 50, 1 khung). Nếu chỉ đếm khung từ 4 vsync (khoảng 67 ms): đợt 2 bản gốc đạt (0 ở 3/5 lượt, max 67), c, d, e vẫn trượt. Tôi không tự đổi cách đọc ngưỡng.
- Biến thể duy nhất cải thiện lớn và rõ là **(a)** bỏ `ActionIcon` khỏi hàng: Script 2414 → 492 ms, đạt ở đợt 1 kể cả khi có và không dọn GC. F10 xếp (a) vào "dừng, Báo cho planner" vì bỏ nút là mất tính năng. (a) không đo ở đợt 2.
- Đã thử: đo đợt 2 với thứ tự xoay vòng và ghi thêm % CPU cả máy. CPU 7–42%, khung dài vẫn xuất hiện ở lượt CPU 13%.
- Phương án:
  1. Áp (e) theo đợt 1, F10 đo lại — rủi ro cao trượt bước 2.
  2. Chốt lại cách đếm ngưỡng (ví dụ `> 55 ms`) rồi đo lại — theo số đợt 2 thì bản gốc đạt, F10 không phải sửa.
  3. Giữ ngưỡng, đo lại trên máy rảnh hoặc trong WebView2 thật — tốn thêm một đợt đo khoảng 20–30 phút.
  4. Lên thiết kế khác giảm chi phí mount nút (hướng của (a) nhưng vẫn giữ tính năng) — task mới, plan hiện cấm `<button>` thuần và sửa wrapper `ActionIcon`.
- Đã sửa gì cho F10: không.

### Khác
- `docs/conventions/frontend-ui.md` trái bảng màu F7/F8: đã nêu ở log 032, chưa sửa (cần người dùng đồng ý).

## Thiết kế
Không giữ code nên không có.

## Kết quả

### Cách đo
- Chromium headless (Playwright) 1920x1080, bản production server mode (`bun run e2e:build`, mỗi biến thể một exe, chỉ khác đúng một thay đổi), Mongo test, 10.000 document x 20 field, Tree view. **Chưa đo trong WebView2.**
- Mỗi lượt: server mới; mở rộng/thu 5 lần, mở rộng, bật/tắt `info` 6 lần; cuộn 240 khung ở 120px rồi 4000px/khung. Không dọn GC trước, sau đó lặp lại có `HeapProfiler.collectGarbage` + chờ 2 s trước mỗi lần cuộn.
- 6 vòng, vòng r0 bỏ, thứ tự biến thể xoay mỗi vòng. Vị trí cuộn cuối 960000 (4000px) và 28800 (120px) ở mọi lượt, 0 lỗi trang.
- Script: `frontend/e2e/.run/mgd-perf/ab.spec.ts`, `ab.config.ts` (không commit).
- Biến thể: orig = cây hiện tại (có F7, F8); a = bỏ `ActionIcon` khỏi hàng; b = giữ nút, bỏ `Tooltip`; c = `overscan: 5`; d = `.row { contain: layout style; }`; e = c + d.

Kiểm DOM sau khi mở rộng (giống nhau ở mọi lượt):

| Bản | hàng mount | nút xoá | nút thêm | contain | tooltip khi rê |
|---|---|---|---|---|---|
| orig | 34 | 28 | 3 | none | 1 |
| a | 34 | 0 | 0 | none | không có nút |
| b | 34 | 28 | 3 | none | 0 |
| c | 29 | 23 | 3 | none | 1 |
| d | 34 | 28 | 3 | layout style | 1 |
| e | 29 | 23 | 3 | layout style | 1 |

Cột số: "khung" = số khung > 50 ms của r1..r5; thời gian ms và heap là trung vị r1..r5.

### Đợt 1 — 4000px/khung, không dọn GC (dùng cho F10)
| Bản | khung >50 ms | trung vị | max từng lượt | max | p95 | Script | Layout | Style | heap MB | r0 (bỏ) | Ngưỡng |
|---|---|---|---|---|---|---|---|---|---|---|---|
| orig | 0/0/41/1/1 | 1 | 50/50/133/83/67 | 133 | 17 | 2414 | 259 | 310 | 102 | 11 (max 83) | trượt |
| a | 0/0/0/0/1 | 0 | 33/17/50/17/67 | 67 | 17 | 492 | 337 | 202 | 103 | 0 (max 17) | đạt |
| b | 1/0/17/0/0 | 0 | 67/17/133/17/17 | 133 | 17 | 1063 | 245 | 280 | 80 | 0 (max 33) | trượt |
| c | 1/1/0/1/0 | 1 | 100/67/50/50/50 | 100 | 17 | 1869 | 204 | 237 | 278 | 0 (max 50) | trượt |
| d | 0/0/1/60/0 | 0 | 50/50/83/167/50 | 167 | 33 | 2629 | 290 | 364 | 267 | 3 (max 100) | trượt |
| e | 0/0/0/1/0 | 0 | 50/33/50/67/50 | 67 | 17 | 1715 | 198 | 246 | 279 | 0 (max 50) | đạt |

### Đợt 1 — 4000px/khung, có dọn GC
| Bản | khung >50 ms | trung vị | max từng lượt | max | p95 | Script | Layout | Style | heap MB | r0 (bỏ) | Ngưỡng |
|---|---|---|---|---|---|---|---|---|---|---|---|
| orig | 0/2/35/1/0 | 1 | 50/67/133/50/50 | 133 | 17 | 2575 | 283 | 335 | 78 | 0 (max 50) | trượt |
| a | 0/0/0/0/0 | 0 | 17/17/33/17/17 | 33 | 17 | 428 | 313 | 186 | 74 | 0 (max 17) | đạt |
| b | 1/0/12/0/1 | 1 | 67/33/233/33/67 | 233 | 33 | 1735 | 373 | 435 | 74 | 0 (max 50) | trượt |
| c | 3/0/1/0/0 | 0 | 67/33/67/33/50 | 67 | 17 | 1715 | 203 | 231 | 77 | 1 (max 67) | trượt (một lượt 3 khung) |
| d | 0/0/67/4/0 | 0 | 50/50/133/100/50 | 133 | 33 | 2616 | 304 | 369 | 78 | 2 (max 67) | trượt |
| e | 0/0/0/0/0 | 0 | 33/33/50/50/33 | 50 | 17 | 1564 | 179 | 225 | 77 | 1 (max 67) | đạt |

Dọn GC đưa heap từ khoảng 100–280 MB về khoảng 75 MB nhưng orig, b, d vẫn có khung dài: GC (N3 của bs-16) không phải nguyên nhân chính.

### Đợt 1 — 120px/khung (mọi bản đạt: 0 khung > 50 ms ở mọi lượt)
| Bản | max (không GC / GC) | Script (không GC / GC) | Layout | Style |
|---|---|---|---|---|
| orig | 33 / 50 | 488 / 446 | 82 / 80 | 66 / 63 |
| a | 17 / 17 | 248 / 227 | 105 / 107 | 50 / 50 |
| b | 33 / 33 | 314 / 514 | 80 / 137 | 63 / 106 |
| c | 17 / 17 | 667 / 512 | 103 / 83 | 88 / 70 |
| d | 17 / 33 | 482 / 515 | 72 / 84 | 78 / 93 |
| e | 17 / 17 | 447 / 413 | 69 / 66 | 76 / 76 |

### Nhiễu ở đợt 1
Các lượt xấu bất thường (orig 41/35, b 17/12, d 60/67 khung) nằm trong đoạn lượt chạy thứ 20–25, khi Script/Layout tăng ở orig, a, b, d (Layout 358–992 ms, thường 200–350). c không chạy trong đoạn này; e có một lượt (thứ 21) và lượt đó bình thường. (a) vẫn 0 khung trong đoạn này. Nguyên nhân chưa rõ (đợt 1 không ghi CPU).

### Đợt 2 — kiểm lại (orig, c, d, e)
4000px/khung, không dọn GC:

| Bản | khung >50 ms | trung vị | max từng lượt | max | p95 | Script | Layout | Style | heap MB | r0 (bỏ) | Ngưỡng |
|---|---|---|---|---|---|---|---|---|---|---|---|
| orig | 1/0/1/1/1 | 1 | 67/50/67/50/50 | 67 | 17 | 2200 | 245 | 287 | 101 | 0 (max 33) | trượt |
| c | 1/0/1/1/1 | 1 | 67/33/67/83/67 | 83 | 33 | 2687 | 296 | 337 | 98 | 0 (max 50) | trượt |
| d | 1/1/1/0/2 | 1 | 83/67/83/50/117 | 117 | 33 | 3405 | 377 | 439 | 101 | 1 (max 67) | trượt |
| e | 3/0/1/1/1 | 1 | 67/50/50/83/67 | 83 | 33 | 2738 | 292 | 356 | 98 | 1 (max 67) | trượt |

4000px/khung, có dọn GC:

| Bản | khung >50 ms | trung vị | max từng lượt | max | p95 | Script | Layout | Style | heap MB | r0 (bỏ) | Ngưỡng |
|---|---|---|---|---|---|---|---|---|---|---|---|
| orig | 0/1/0/1/1 | 1 | 50/67/50/67/67 | 67 | 33 | 2790 | 320 | 372 | 78 | 1 (max 100) | trượt |
| c | 1/0/0/1/2 | 1 | 50/33/50/67/67 | 67 | 17 | 2572 | 282 | 332 | 77 | 1 (max 67) | trượt |
| d | 1/0/0/0/2 | 0 | 67/50/50/50/67 | 67 | 17 | 2430 | 275 | 345 | 78 | 1 (max 67) | đạt |
| e | 1/0/0/0/0 | 0 | 67/33/33/50/33 | 67 | 17 | 1594 | 190 | 235 | 77 | 1 (max 67) | đạt |

120px/khung: orig, c, d, e đều 0 khung > 50 ms, max 17 ms ở cả hai chế độ (r1..r5).

### Trạng thái cây sau đo
- Đã gỡ mọi sửa tạm ở `MongoTree.tsx`, `MongoTree.module.css`, `components/buttons/ActionIcon.tsx` bằng Edit. Ba file giống hệt bản lưu trước khi đo; hash của toàn bộ `git diff` và `git status --porcelain` (trước khi ghi log này) giống trước khi đo. Thay đổi F7, F8 còn nguyên.
- `build/bin` và `frontend/dist` đang là bản dựng từ cây không sửa. Đã xoá database test `e2e_mgd_perf`.
- Không có test (F9 không giữ code), không chạy `s3b-check verify`. Function/hook/store action đã sửa: không. Cỡ giao diện: không áp dụng (không đổi UI).
