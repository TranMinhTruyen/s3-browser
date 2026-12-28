# Plan SP-22/layout_audit (R8 phần rà soát, R1 tiêu chí 3 cỡ và 7 ngôn ngữ)

- Câu trả lời liên quan: Q3=A
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4

## Thứ tự chạy
- Tuần tự: F1 (e2e-writer) → F2 (react-frontend) → react-tester → chạy lại script của F1. Lặp F2 tối đa 3 vòng; còn lỗi thì báo planner kèm danh sách.

## Hiện trạng và bảng tác động
Căn cứ: `investigation/R1.md` "Ràng buộc kích thước"; `investigation.md` §8.

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test |
|---|---|---|---|---|---|
| Component có lỗi do script tìm ra | `frontend/src/components/**`, `frontend/src/pages/**` | chỉ bố cục, CSS | medium | RG-F2-01 | danh sách trong log của F1 |

## Quyết định kỹ thuật
- Đo bằng DOM, không so ảnh: 231 tổ hợp (11 font × 7 ngôn ngữ × 3 cỡ) nhân khoảng 30 màn thì so ảnh không khả thi.
- Quy tắc lỗi, tính sau `document.fonts.ready`:
  1. Tràn ngang: phần tử có chữ, `scrollWidth > clientWidth + 1`, không cắt bằng `ellipsis` hay `line-clamp`.
  2. Chữ bị cắt bằng `ellipsis` mà rê chuột không có tooltip hay `title`.
  3. Rớt dòng: nút, tab, badge, mục menu, nhãn thanh công cụ, tiêu đề modal có chữ cao hơn 1,5 lần chiều cao dòng.
  4. Chồng lấn: hai phần tử anh em trong thanh tiêu đề, thanh công cụ, header và footer modal giao nhau quá 1px.
  5. Cuộn ngang ở thân modal hay cả trang.
- Ký tự thiếu: vẽ chuỗi mẫu của từng ngôn ngữ lên canvas với font đang chọn, so với hình của một ký tự chắc chắn không có glyph; trùng hình là lỗi.
- Font không có trên máy (bề rộng đo được giống hệt font dự phòng) → ghi "chưa kiểm", không tính là đạt.

## Hợp đồng giữa các lớp
Không đổi hợp đồng nào; không thêm message hay key i18n.

## Task frontend (react-frontend)
### F1: Script đo tràn và danh sách lỗi (R8; người làm: e2e-writer)
- Mục tiêu: danh sách lỗi chạy lại được bằng một lệnh.
- File: trong `sprints/sprint-22/verify/layout_audit/` (tạo)
- Bước thực hiện:
  1. Danh sách màn: thanh tiêu đề S3 và SQL; navbar S3, SQL với profile tên 60 ký tự; danh sách bucket, object; thanh công cụ S3 khi chọn nhiều; drawer; cửa sổ tiến độ; tab SQL (thanh công cụ, tìm/thay, kết quả, lỗi); tab Data (lưới, Mongo Grid/Tree/JSON); cấu trúc bảng; cửa sổ ERD; Settings; menu chuột phải S3 và SQL; mọi modal trong `lazyModals.ts`.
  2. Modal không tới được bằng thao tác thật hay event giả lập → ghi "chưa kiểm" kèm lý do.
  3. Mỗi màn mở rồi đổi font và cỡ tại chỗ; đổi ngôn ngữ thì mở lại màn. Cửa sổ 1920×1080, rồi 1024×700 với cỡ large.
  4. Xuất `audit.json` và bảng Markdown: màn, selector, quy tắc vi phạm, font, ngôn ngữ, cỡ, số px. Gộp dòng cùng selector và quy tắc.
- Tiêu chí xong: thử chèn một nút nhãn quá dài vào trang thì script báo lỗi đó.

### F2: Sửa lỗi tìm thấy (R8, R1)
- Mục tiêu: danh sách lỗi rỗng.
- File (sửa): các file trong danh sách của F1
- Bước thực hiện:
  1. Sửa ở component dùng chung trước, chạy lại script, rồi sửa từng màn còn lỗi.
  2. Thứ tự cách sửa: cho co và cắt kèm tooltip (`TruncatedText`, `min-width: 0`); bỏ chiều rộng cố định; cho xuống dòng ở vùng không phải thanh công cụ, header, footer.
  3. Ký tự thiếu: bổ sung font dự phòng cho ngôn ngữ đó vào stack font, chỉ dùng font có sẵn trong Windows hoặc đã đóng gói.
- Hành vi cũ phải giữ: RG-F2-01.
- Không được làm: giảm cỡ chữ, đổi chiều cao hàng ảo, rút gọn bản dịch.
- 3 cỡ giao diện: là chính nội dung kiểm.
- Tiêu chí xong: chạy lại script → 0 lỗi; mục "chưa kiểm" có lý do.

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|
| F2 | react-tester | component đã sửa | chữ dài → có tooltip đầy đủ |

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-F2-01 | react-tester | mỗi component đã sửa, qua màn đang dùng nó | như test sẵn có | click, phím, đóng/mở | hành vi như cũ |

- Test cũ phải pass nguyên trạng: toàn bộ `frontend/src/test/**`.
- Test cũ được phép sửa theo plan (ngoại lệ của dòng trên), chỉ hai file:
  - `frontend/src/test/components/tabs/TabScroller.test.tsx`: chỉ kiểu của callback trong mock `ResizeObserver`, 2 dòng: `ro.callbacks` và tham số `constructor` của `FakeResizeObserver` đổi từ `() => void` sang `ResizeCallback` (`(entries?: { target: Element }[]) => void`), để ca mới truyền được `entries`. Mọi ca và assert cũ giữ nguyên
  - `frontend/src/test/components/tabs/TabFrame.endGap.test.tsx`, ca `$size, no overflow: the + button is clear of the foot and no further` (3 cỡ) → `... the + button is one tab gap after the last tab`: khe từ tab cuối tới nút "+" đúng bằng `size.gap` thay cho `size.foot - 1`..`size.foot` (ND4: người dùng yêu cầu đưa "+" lại gần tab cuối); dòng import thêm `waitFor`. Ca khác trong file giữ nguyên

## Checklist verifier
- [ ] coverage include: file đã sửa ở F2.
- [ ] `audit.json` lần cuối có 0 lỗi; danh sách "chưa kiểm" có trong log.

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-LAY-01 | R8 | Chạy script trên mọi màn × 11 font × 7 ngôn ngữ × 3 cỡ → 0 lỗi | auto-ui | `s3`, `db` |
| VF-LAY-02 | R8 | Chuỗi mẫu tiếng Việt, Nga, Nhật, Hán giản thể và phồn thể ở từng font → không ô vuông; mỗi font một ảnh | auto-ui | không cần |
| VF-LAY-03 | R1 | 2 theme × 3 cỡ, tiếng Đức và Nga: S3, SQL, Settings, ERD → không tràn, không cuộn ngang | auto-ui | `s3`, `db` |

## Checklist review
- [ ] bất biến: mọi chữ bị cắt có tooltip; không giảm cỡ chữ để vừa khung.
- [ ] không được đổi: bản dịch, chiều cao hàng ảo, thứ tự nút, hành vi.

## Tiêu chí xong của branch
- [ ] Danh sách lỗi của script rỗng; font không có trên máy được ghi rõ "chưa kiểm".
