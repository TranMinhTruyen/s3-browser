---
name: systematic-debugging
description: "Tìm nguyên nhân gốc trước khi sửa lỗi: test FAIL, build lỗi, verifier/Playwright FAIL, bug người dùng báo, test chập chờn. Dùng ở vòng sửa và khi điều tra bug."
---

# Tìm lỗi có hệ thống

Bản dịch rút gọn, đã sửa đổi cho S3Browser, từ skill `systematic-debugging` của `obra/superpowers` (commit 522986d, 2026-12-11), giấy phép MIT (`LICENSE.txt`). Bỏ phần lý lẽ, ví dụ ngoài dự án, `find-polluter.sh`; thêm luật TDD của repo.

**Luật sắt: chưa tìm ra nguyên nhân gốc thì chưa sửa.** Sửa triệu chứng là thất bại, kể cả khi test chuyển sang pass.

Không dùng cho lỗi reviewer đã có **Phương án sửa** (làm đúng phương án đó).

## 1. Tìm nguyên nhân gốc
1. **Đọc hết thông báo lỗi**: stack trace, `file:line`, mã lỗi, cảnh báo. Thường câu trả lời nằm sẵn ở đó.
2. **Tái hiện chắc chắn**: lệnh hẹp nào làm lỗi hiện ra (một test, một `--grep`)? Không tái hiện được → thu thêm dữ liệu, không đoán.
3. **Xem thay đổi gần đây**: `git diff HEAD -- <file>`, log của agent trước, plan đổi gì.
4. **Nhiều lớp** (React → binding → Go → FFI → Rust driver): đo ở từng ranh giới trước khi sửa, xem dữ liệu vào/ra mỗi lớp, tìm lớp đầu tiên sai. Log tạm phải xoá trước khi xong.
5. **Lần ngược luồng dữ liệu**: giá trị sai sinh ra ở đâu, ai gọi với giá trị đó, lần tiếp lên tới nguồn; sửa ở nguồn, không ở chỗ lỗi hiện ra.

## 2. So với chỗ đang chạy đúng
Tìm code tương tự trong repo đang chạy đúng; đọc kỹ toàn bộ, liệt kê mọi khác biệt, kể cả nhỏ; xem nó cần cấu hình, môi trường, giả định gì.

## 3. Giả thuyết và thử
- Viết một câu: "Nguyên nhân là X vì Y", cụ thể.
- Thử bằng thay đổi nhỏ nhất, một biến mỗi lần. Sai → giả thuyết mới, không chồng thêm sửa đổi.
- Không hiểu → nói "chưa hiểu X", ghi vào log; không giả vờ biết.

## 4. Sửa
1. **Cần test viết trước tái hiện lỗi (đang fail)** (`testing.md` §TDD). Agent code không viết test: thiếu test tái hiện → ghi "Test cần tester xem" kèm cách tái hiện.
2. Sửa một chỗ, đúng nguyên nhân gốc; không "tiện tay" sửa thêm, không refactor kèm. Thấy nên chặn thêm ở lớp khác → ghi gợi ý trong log, không tự làm ngoài task.
3. Kiểm: test viết trước đã pass, test liên quan không vỡ, lỗi thật sự hết.
4. Sửa không ăn: đếm số lần đã thử. Dưới 3 → quay lại bước 1 với thông tin mới. **Từ 3 lần → dừng**, ghi vào log: các giả thuyết đã thử, bằng chứng, nghi ngờ thiết kế (mỗi lần sửa lòi ra lỗi mới ở chỗ khác) và "Báo cho planner".

## Dấu hiệu phải quay lại bước 1
"Sửa tạm, điều tra sau"; "thử đổi X xem sao"; sửa nhiều chỗ rồi mới chạy test; "chắc là X" khi chưa lần luồng dữ liệu; "thử thêm lần nữa" sau 2 lần hỏng.

## Test chập chờn
Chờ đúng điều kiện (sự kiện, trạng thái, số phần tử) có hạn giờ, không `sleep` đoán giờ: vitest `waitFor`/`findBy*`, Rust `tokio::time::pause` hoặc channel, Go channel hoặc vòng thử có hạn giờ thay `time.Sleep`. Chỉ đợi theo thời gian khi chính thời gian là thứ cần test (debounce), kèm comment lý do. Agent code không sửa test: ghi "Test cần tester xem".

## Không tìm ra nguyên nhân
Thật sự do môi trường hay bên ngoài: ghi đã kiểm gì, xử lý phù hợp (thông báo lỗi rõ, timeout, thử lại) theo plan, hoặc "Cần hỏi người dùng". Phần lớn trường hợp "không có nguyên nhân" là điều tra chưa đủ.
