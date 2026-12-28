# code-reviewer — SP-22/user_docs — F1–F3 (R7) — vòng 1 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
### Danh sách phát hiện
Không có phát hiện từ medium trở lên. Hai mục low, không chặn:
- Q1 [low] [docs/scripts/annotations.json:40](../../../../docs/scripts/annotations.json#L40): bản ru, chú thích `save` của `03-connect-modal` dài 3 dòng nên dòng cuối tràn mép dưới hộp thoại (vẫn đọc được) → rút gọn chuỗi ru thành `Нажмите «{{pages/s3/modals/connectModal:form.button.createProfile}}»` để còn tối đa 2 dòng, chụp lại ảnh ru đó và dựng lại PDF ru. Agent: `react-frontend`.
- Q2 [low] [docs/scripts/shots.mjs:1170](../../../../docs/scripts/shots.mjs#L1170): chú thích "Nested fields and arrays are open" của `sql-mongo-expanded` chỉ đóng khung dòng `author.city`, không gồm mảng `tags` → bỏ phần "and arrays" ở khoá `nested` của cả 7 ngôn ngữ trong `annotations.json` (dòng 616 trở đi), chụp lại 7 ảnh và dựng lại 7 PDF. Agent: `react-frontend`.

### Kế hoạch sửa
Không có mục bắt buộc. Nếu làm Q1, Q2 thì gộp một lượt `react-frontend`: sửa `annotations.json` → chụp lại 2 cảnh → dựng lại PDF → `check-pdf.py`.

## Kết quả
### Đối chiếu plan
- F1: ĐẠT. 7 guide cùng cấu trúc (39 heading, 46 ảnh, 114 dòng bảng, 120 mục danh sách); README cùng 35 mục; không có anchor hỏng, ảnh thiếu hay ảnh thừa. Nhãn khớp locale. Các điểm nội dung đã đối chiếu với code (thanh công cụ SQL, cỡ chữ editor, xuất/nhập profile, tab Data) đều đúng.
- F2: ĐẠT. Hai cảnh mới có đủ ở 7 ngôn ngữ. Đã xem ảnh ghép thu nhỏ cả 46 ảnh en, 12 ảnh đầu ru, 10 ảnh cuối zh-TW; xem đủ cỡ 7 ảnh của en, de, ru, vi, ja. Không xem từng ảnh còn lại của vi, ja, de, zh-CN, ru, zh-TW.
- F3: CHANGELOG ĐẠT (7 bản cùng số mục, đúng `1.1.0-beta.22`, 2026-12-28). PDF: chỉ xác nhận được là dựng sau ảnh và guide; **chưa tự kiểm nội dung** vì `check-pdf.py` thoát mã 2 (máy chạy thiếu `pdfplumber`, không cài). Cần verifier kiểm.
- Checklist: không đổi code app hay locale; không thấy đường dẫn máy, endpoint hay tài khoản thật trong chữ, script và các ảnh đã xem.
- Ghi chú plan: plan và requirement nói minimap ERD đã bỏ, nhưng app vẫn có (`frontend/src/pages/erd/components/ErdCanvas.tsx:194`). Guide và ảnh khớp app, không phải sửa.

### Vấn đề có sẵn (ngoài diff)
- `docs/user-guide/zh-CN/user-guide.md` và `docs/user-guide/zh-TW/user-guide.md`, dòng 232, 244, 360, 374: `**` đóng ngay sau dấu câu và liền chữ Hán nên không hiện đậm. Sửa: đưa dấu câu ra ngoài `**`, dựng lại PDF.
- 7 `user-guide.md` còn ghi version 0.0.1-beta.1; PDF không có bookmark; PDF vi có ký tự không map Unicode (bên gọi đã biết).

### Cần cập nhật CLAUDE.md
Không có.

### Kết luận
ĐẠT (phần review tĩnh). Nội dung PDF chờ verifier.
