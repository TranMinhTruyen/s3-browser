# react-frontend — SP-21/sql_mode_docs — D5 — vòng 1 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: không có

## Cần xử lý
- Không có lỗi hay vướng mắc chặn. Điểm chưa chắc (cho orchestrator/người dùng):
  - Bỏ khỏi Fixed "nút bị cắt chân chữ g, y, p" (#74): có thể do nâng Mantine/đổi font trong sprint-21, không chắc có ở beta.20.
  - Bỏ khỏi Fixed "tên bảng/cột đích khoá ngoại SQLite" (#74): đoạn sửa nằm ở `schema_metadata` (mới trong sprint-21), `table_info` ở beta.20 không đổi.
  - "ERD mượt với hàng nghìn bảng" dựa trên số đo trong PR #74 (trình duyệt, dữ liệu giả), chưa đo trong WebView2 thật.
  - Bản dịch 6 ngôn ngữ do agent viết, chưa người bản ngữ duyệt (đã ghi ở Known issues).
  - Chưa chạy `s3b-check verify` (task chỉ đổi 7 file CHANGELOG).

## Kết quả
- Sửa: `CHANGELOG.md`, `CHANGELOG.{vi,ja,zh-CN,zh-TW,ru,de}.md`: thêm mục `## [Unreleased]` trên `## [1.1.0-beta.20]`, không sửa mục cũ (`git diff` chỉ có dòng thêm), LF.
- Số gạch mỗi bản: Added 12, Changed 2, Fixed 3, Known issues 5 (7 bản bằng nhau). Mỗi gạch 2-3 câu; danh sách method mongosh, helper, trường hợp bị từ chối rút còn ý chính.
- Kiểm `release-notes.sh` (`GITHUB_REPOSITORY=owner/repo`): `Unreleased` in đúng mục; `1.1.0-beta.20` vẫn in mục cũ.
- Nhãn UI lấy nguyên văn từ `frontend/src/locales/<mã>/**` (dump bằng script tạm).
- Kiểm từng dòng Fixed so với `v1.1.0-beta.20`:
  1. Tab Data SQLite giữ read transaction giữa các trang: CÓ ở beta.20 (`rust/src/drivers/sqlite/actor.rs` có `Held`, `Cmd::TableRows` giữ cursor; HEAD thêm `PagedTable` đọc lại theo OFFSET). Giữ.
  2. Cây lỗi tải lại mỗi lần chuyển tab: CÓ ở beta.20 (`dbTreeStore.ts`: `needsLoad = !current || current.status === 'error'`; HEAD thêm `retryOnError`). Giữ.
  3. Lỗi SQLite trích câu dài cắt giữa ký tự UTF-8: CÓ ở beta.20 (`split.rs` `first_statement` cắt `rest[..i.min(MAX_ERROR_SQL)]` không lùi về ranh giới ký tự). Giữ, diễn đạt lại cho đúng (chỉ câu lệnh trích trong lỗi, không phải mọi thông báo lỗi).
  4. Bỏ: tên khoá ngoại SQLite (xem trên) và cắt chân chữ nút (xem trên).
  5. Bỏ thêm: B2 (`tabConnOf` tab đóng), Q6 (SQLite không lưu secret), làm tròn chiều cao danh sách S3: không thấy rõ với người dùng.

## Tiến độ
- D5 làm xong lần đầu, bị ngắt do hạn mức; lần này rà lại: rút ngắn gạch, kiểm Fixed, đồng bộ 6 bản dịch, chạy `release-notes.sh`.
<!-- end -->
