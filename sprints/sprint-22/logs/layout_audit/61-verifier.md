# verifier — SP-22/layout_audit — V3(b,c) — vòng 18 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/58-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
### V61-1 — khe tab cuối tới nút "<" lệch khe tab khi cuộn tới cuối dải (dưới 1px)
- Agent nhận: react-frontend (`frontend/src/components/tabs/chromeTab.module.css`); test: react-tester.
- Mức độ: nhỏ (tối đa 0,5px). "Hụt 0,25px" ở log 58 là do số đo hit-test làm tròn bậc 0,25px; theo rect thật là 0,5px.
- Số đo tại 1024px, DPR 2, `tabCuối.right -> "<".left` so với khe tab:

| Dải | small (khe 4) | medium (khe 4) | large (khe 5) |
|---|---|---|---|
| ERD | 3,50 (hụt 0,5) | 4,00 | 4,50 (hụt 0,5) |
| S3, SQL | 3,63 (hụt 0,375) | 4,00 | 5,38 (thừa 0,375) |

- Nguyên nhân: không riêng ERD. Strip `Tabs.List` (class `chrome.strip`) có bề rộng lẻ (ERD 1014,5; S3 796,625), nên viewport cuộn (con đầu của strip, `TabScroller.tsx`, `flex: 0 1 auto`) cũng lẻ (ví dụ ERD 942,5 / 919,5; S3 724,625 / 639,375). `clientWidth` bị làm tròn nguyên, `scrollWidth` nguyên (2532 / 2884 / 3251), nên ở cuối dải `viewport.right - tabCuối.right - --chrome-foot = viewport.width - clientWidth` (từ -0,5 tới +0,391). Khe tới "<" = khe tab + sai số đó.
- Đã loại trừ: bề rộng tab (175/200/225), wrapper (177/179), padding row, margin, nhãn tab giống nhau giữa ERD và S3; ép row width nguyên không đổi gì. Cùng kết quả ở DPR 1, 1,25, 1,5, 2 và rộng 1024/1280. ERD khác S3/SQL ở log 58 chỉ do phần lẻ khác nhau.
- Cách sửa đề xuất: thêm vào rule `.strip` của `chromeTab.module.css`: `width: round(down, 100%, 1px);`.
  - Đã thử bằng CSS chèn vào app đang chạy (`addStyleTag` cho `[role=tablist]`, không sửa file nguồn): strip và viewport thành số nguyên, sai số = 0 với ERD, S3, SQL, cỡ small và large, rộng 1024, 1100, 1181, 1280.
- Giá trị cần đạt (để viết test): ở cuối dải `viewport.right - tabCuối.right = --chrome-foot` (±0,1), tức khe `tabCuối -> "<"` = khe tab (small 4, medium 4, large 5). jsdom không có layout nên unit test chỉ kiểm được khai báo CSS của `.strip`.

## Kết quả
Chỉ đo trong app thật (chế độ server, `s3b-check e2e`); không chạy lại verify, không sửa code, test, scenario. Bản build server mới hơn thay đổi nguồn cuối của dải tab.

- Lần 1 `s3b-check e2e --e2e-dir frontend/e2e/.run/v61`: 17/17 spec đạt, console sạch.
- Lần 2 `s3b-check e2e --e2e-dir frontend/e2e/.run/v61/fix` (thử cách sửa): 3/3 đạt.

### Phần 1: cửa sổ hẹp nhất (S3/SQL 1024x768, ERD 1024x640, DPR 2)
Ảnh: `frontend/e2e/.run/v61/out/<s3|sql|erd>-<small|medium|large>-<ca>.png` (kèm `-strip.png`); số đo: `out/<mode>-<size>.json`. Ca: fit-first, fit-last, fit3, start, mid-selected, mid-free, end-last, end-prev, after-add. Ảnh chỉ xem mẫu 5 tấm, còn lại chấm bằng số đo.

| Ca | Kết quả | Số đo |
|---|---|---|
| Trang không lăn ngang, không phần tử ngoài khung nhìn (9 tổ hợp) | ĐẠT | scrollWidth/clientWidth 1024/1024, scrollX 0 |
| "+" bấm được, thêm tab (vừa và tràn) | ĐẠT | hit-test 9/9 |
| "<" ">" bấm được, cuộn đúng, disabled ở đầu/cuối | ĐẠT | hit 9/9; ví dụ erd-small 1589 -> 714 -> 1589, s3-large 2612 -> 2068 -> 2528 |
| Tab chọn hiện trọn, chân cong không bị cắt | ĐẠT | phần chừa -1px chỉ ở mép không vẽ gì; cuối dải tràn lệch -0,5..+0,38, nét vẽ lùi 1px nên không bị cắt |
| Góc nối khung khi tab đầu được chọn | ĐẠT | radius góc trên trái 0px, dx = 0; chọn tab khác: 9,625 / 11 / 12,375px |
| Khe tới "+" khi vừa | ĐẠT | 4 / 4 / 5 (đúng khe tab) |
| Khe tới "<" khi tràn, đầu và giữa dải | ĐẠT | 4,13 / 4,13 / 5,13 (bậc đo 0,125) |
| Khe cuối dải, medium (S3, SQL, ERD) | ĐẠT | 4,00 |
| Khe cuối dải, small (S3, SQL, ERD) | KHÔNG ĐẠT | 3,63 / 3,63 / 3,50 (cần 4), V61-1 |
| Khe cuối dải, large (S3, SQL, ERD) | KHÔNG ĐẠT | 5,38 / 5,38 / 4,50 (cần 5), V61-1 |

### Phần 2
Xem V61-1.
