---
name: grilling
description: Chất vấn người dùng tới cùng về một plan, quyết định hay ý tưởng. Dùng khi người dùng muốn thử thách lại suy nghĩ của mình, hoặc dùng bất kỳ cụm từ nào có "grill" (ví dụ "grill me", "grill plan này").
---

# Chất vấn plan, quyết định hoặc ý tưởng

Phỏng vấn người dùng không ngừng cho tới khi hai bên hiểu giống nhau. Hình dung vấn đề như một **cây thiết kế** (design tree): mỗi quyết định rẽ nhánh thành các quyết định phụ thuộc vào nó.

**Không** bắt tay vào thực hiện cho tới khi người dùng xác nhận hai bên đã hiểu giống nhau.

## Khái niệm

- **Vòng** (round): một lượt hỏi, gồm toàn bộ câu hỏi của biên hiện tại.
- **Biên** (frontier): mọi quyết định mà các điều kiện tiên quyết đã chốt, tức là những câu hỏi được _ngay bây giờ_ mà không phải đoán câu trả lời chưa có.

## Các bước

1. Xác định biên của cây thiết kế.
2. Câu hỏi nào ở biên cần một _sự thật_ từ môi trường (filesystem, tool...) thì tự tra, chỉ giao subagent tìm hiểu khi được phép (`planner` thì trả `CẦN ĐIỀU TRA`). Không hỏi người dùng điều có thể tự tra.
3. Hỏi toàn bộ biên trong một vòng: đánh số từng câu và kèm phương án đề xuất, theo định dạng bên dưới.
4. Chờ người dùng trả lời rồi mới sang vòng tiếp theo.
5. Cập nhật cây theo câu trả lời: quyết định đã chốt đẩy biên ra xa hơn và mở khoá các câu hỏi phụ thuộc vào nó. Tính lại biên rồi lặp lại từ bước 2.
6. Khi biên rỗng, đề nghị người dùng xác nhận hai bên đã hiểu giống nhau.

## Quy tắc đặt câu hỏi

- _Sự thật_ là việc của bạn, không bao giờ là việc của người dùng. _Quyết định_ là của người dùng: đưa từng quyết định ra hỏi và chờ trả lời.
- Câu hỏi có đáp án phụ thuộc vào một câu còn mở trong vòng này thì để sang vòng _sau_, không hỏi trong vòng này.
- Diễn đạt mỗi câu hỏi sao cho trả lời "có" nghĩa là chấp nhận phương án đề xuất.

## Định dạng một vòng

Theo luật 3 mục 4 của `CLAUDE.md`:

- Session chính và `orchestrator` hỏi bằng công cụ hỏi lựa chọn của Codex khi có sẵn: mỗi câu 2–4 phương án, phương án đề xuất đặt đầu kèm `(Recommended)`. Tối đa 4 câu mỗi poll; biên nhiều hơn 4 câu thì chia thành nhiều poll liên tiếp trong cùng một vòng.
- Subagent ghi các câu hỏi vào mục "Cần hỏi người dùng" để bên gọi tạo poll. Khi không có công cụ tạo poll, trình bày cùng các lựa chọn trong hội thoại.
- Chỉ khi câu trả lời không thể là lựa chọn mới hỏi bằng văn bản theo mẫu:

```markdown
❓ **Q1** - **<tiêu đề câu hỏi>**: <nội dung câu hỏi, có thể gồm nhiều đoạn, kể cả nhiều lựa chọn>

➡️ <phương án đề xuất>

---

❓ **Q2** - **<tiêu đề câu hỏi>**: <nội dung câu hỏi, có thể gồm nhiều đoạn, kể cả nhiều lựa chọn>

➡️ <phương án đề xuất>
```

## Khi planner áp dụng trong sprint

Dùng kết quả của investigator để xác minh thông tin về code. Trả `CHỜ TRẢ LỜI` cùng các câu hỏi độc lập cho orchestrator. Khi không còn câu hỏi, chuyển sang Pha 2. Người dùng duyệt plan ở B3.

## Điều kiện kết thúc

Phiên chất vấn chỉ xong khi biên rỗng: đã đi hết mọi nhánh của cây thiết kế, đã tra mọi sự thật cần thiết, không còn điều gì bị ngầm giả định.
