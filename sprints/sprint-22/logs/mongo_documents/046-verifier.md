# verifier — SP-22/mongo_documents — verify Playwright sau khi che đường dẫn + soát ảnh — vòng 5 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/045-e2e-writer.md
- Tiếp tục từ: không có

## Cần xử lý
- VF-06-FLAKY, e2e-writer: trong 1/3 lượt cả spec, VF-MGD-06 lỗi `toBeVisible` không thấy schema `public` dưới database PostgreSQL (`verify.spec.mts:204`, qua `openPgTable` :239, test :833). Ảnh lỗi cho thấy dòng database được chọn nhưng đang đóng. Nghi do `openDb` không bảo đảm node đã mở (chưa chứng minh).
- VF-07-THRESHOLD, e2e-writer: trong 2/3 lượt cả spec, VF-MGD-07 vượt ngưỡng thời gian (`verify.spec.mts:896`, `:900` và các soft assert cạnh đó); chạy riêng thì đạt. Code app không đổi. Nghi ngưỡng nhạy với tải máy (suy đoán, không đo CPU lúc chạy).

## Kết quả
- Build `bun run e2e:build`: exit 0. Không chạy lại `s3b-check verify` (theo yêu cầu). Container test đã chạy sẵn và `healthy`, không bật/tắt.
- Các lượt Playwright:

| Lượt | Phạm vi | Kết quả |
|---|---|---|
| 1 | cả spec | 6 đạt (01–06), 07 lỗi, 15 test không chạy |
| 2 | cả spec | 5 đạt (01–05), 06 lỗi, 16 test không chạy |
| 3 | cả spec | 6 đạt (01–06), 07 lỗi, 15 test không chạy |
| 4 | `-g` 08–13 | 15/15 đạt |
| 5 | `-g` 07 | 1/1 đạt |

- Mỗi case 01–13 đều đạt ít nhất một lần, nhưng **chưa có lượt nào chạy cả spec đạt 22/22**.
- VF-MGD-07 (ms):

| Lượt | Expand All | Khung dài nhất khi cuộn nhanh | Kết luận |
|---|---|---|---|
| 1 | 168–257 | tới 83 | lỗi |
| 3 | 165 (vòng đầu), 338–375 (các vòng sau) | 67–117 (các vòng sau) | lỗi |
| 5 (chạy riêng) | 106–113 | 17–33, không khung nào > 50 | đạt |

- Bảng kết quả `scenario.md`: cập nhật 13 dòng và dòng ngày/log (2 lần `Edit`, vì dòng ngày nằm phía trên bảng).

### Soát ảnh
- Phạm vi: 200 ảnh `.png` sẽ commit (182 ảnh spec vừa chụp, 18 ảnh `out/extra/size-*.png`), không tính `out/results/`.
- Cách soát: OCR toàn bộ 200 ảnh, và xem bằng mắt qua các tấm ghép (không mở riêng từng file).
- Ảnh còn hiện đường dẫn máy hoặc tên user: **không có**.
- OCR báo 2 ảnh (`VF-MGD-09-dark-s3-drawer.png`, `VF-MGD-09-light-s3-drawer.png`): xem lại là phần đuôi URL của máy chủ test cục bộ, không phải đường dẫn máy.
- 17 ảnh có chữ che `[đã che đường dẫn]` (có ảnh bị cắt ngắn) ở thẻ SQLite.
- Không nên commit `out/results/` (ảnh lỗi chưa che, trace) và `out/data/`.
