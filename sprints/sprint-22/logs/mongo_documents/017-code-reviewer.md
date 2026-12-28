# code-reviewer — SP-22/mongo_documents — N1–N4, F1–F3 — vòng 1 — 2026-12-22

- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý

### 1. Phát hiện
Không thấy lỗi trong code production. Hai mục `medium` dưới đây là tiêu chí của plan chưa có bằng chứng, không phải lỗi đã xác minh.

### P1 [medium] Tiêu chí hiệu năng Expand All của F3 chưa đo
- Vị trí: `sprints/sprint-22/plan/mongo_documents.md:133`; log `013-react-frontend.md:12`; `sprints/sprint-22/verify/mongo_documents/scenario.md` (VF-MGD-01 đến 06).
- Vấn đề: plan đòi đo trên bản build và ghi log: 10.000 document × 20 trường, Expand All ≤ 500 ms, bật/tắt một node sau đó ≤ 50 ms, cuộn không có khung quá 50 ms. Log 013 ghi chưa đo và giao verifier; log 015 ghi kịch bản không có case cho mục này. Hiện không ai đo.
- Kịch bản: Expand All với 10.000 document × 20 trường chậm hơn ngưỡng mà branch vẫn qua mọi bước kiểm. Theo đọc code, cache theo document chỉ dựng lại document đổi, nhưng chưa có số đo.
- Phương án sửa:
  1. Planner thêm case VF-MGD-07 vào bảng "Verify Playwright", ghi đúng ba ngưỡng của dòng 133.
  2. `e2e-writer` viết case: collection 10.000 document × 20 trường, tải hết ở Tree; đo từ lúc bấm Expand all tới khung vẽ sau đó, đo đóng rồi mở một node, đo khoảng cách khung khi cuộn từ đầu tới cuối; in ba số.
  3. `verifier` chạy trên bản build, ghi ba số vào log. Không đạt thì báo planner.
- Phương án khác: verifier đo tay bằng tab Performance và ghi số, không thêm case.
- Test cần thêm/sửa: VF-MGD-07 như trên.
- Tiêu chí xong: log verifier có ba số, đều trong ngưỡng.
- Agent sửa: planner → `e2e-writer` → `verifier`.

### C1 [medium] Chưa kiểm ba cỡ giao diện cho thanh công cụ (F1) và footer (F3)
- Vị trí: `sprints/sprint-22/plan/mongo_documents.md:102` và `:135`; log `013-react-frontend.md`; log `015-e2e-writer.md:9`.
- Vấn đề: log 013 ghi rõ chưa xem tay ba cỡ, kịch bản Playwright cũng không có case. Code dùng `wrap="nowrap"`, `miw={0}`, `TruncatedText` và nút `size="sm"` đúng plan, nhưng kết quả hiển thị chưa ai xem.
- Kịch bản: ở cỡ lớn, vùng rộng 600px, nút bị đẩy ra ngoài hoặc hai nút Expand/Collapse bị co.
- Phương án sửa:
  1. Planner thêm case VF-MGD-08: root 14, 16, 18px, vùng bảng rộng 600px.
  2. `e2e-writer` assert: các nút toolbar cùng một hàng và nằm trong khung; chữ phụ bị cắt trước nút; footer cùng chiều cao với chế độ JSON (không có hai nút); hai nút không co. Chụp ảnh mỗi cỡ.
- Phương án khác: `react-frontend` tự xem ba cỡ và ghi kết quả vào log.
- Test cần thêm/sửa: VF-MGD-08 như trên.
- Tiêu chí xong: có ảnh và kết quả đạt ở cả ba cỡ.
- Agent sửa: planner → `e2e-writer` → `verifier`.

- T1 [low] `rust/tests/unit/drivers/mongodb/shell.rs:1405`: RG-N3-03 trong plan (dòng 164) gồm cả lệnh **JSON** có `create` và `aggregate` + `pipeline`; test chỉ phủ dạng shell và `runCommand`. `command.rs:505-548` có JSON `aggregate` + `pipeline` được nhận nhưng không assert thứ tự khoá; không thấy test JSON `create` trong các test unit đã tìm. Đường JSON không đi qua `translate` nên rủi ro thấp → thêm vào `rust/tests/unit/drivers/mongodb/command.rs` test với `{"create":"c","capped":true,"size":100}` và `{"aggregate":"c","pipeline":[],"cursor":{}}`, assert được nhận và đúng thứ tự khoá. Agent: `rust-tester`.

### 2. Kế hoạch sửa
1. Rust: T1 (`rust-tester`), chỉ thêm test, phải PASS ngay trên code hiện tại.
2. Go: không có.
3. Frontend: không sửa code. P1, C1: thêm case, rồi chạy trên bản build.
- Báo cho planner trước: P1, C1 (bảng "Verify Playwright" thiếu case cho tiêu chí ở dòng 102, 133, 135).
- Cần người dùng quyết trước: không có.
- Bỏ qua được (low): T1.

## Kết quả

### Checklist review
| Dòng | Kết quả |
|---|---|
| Document lệnh sau N2 giống trước, N3 chỉ thêm lỗi đã nêu, lệnh không thẻ không bị duyệt | Đạt theo đọc code; golden đổi bốn ca (dòng 63, 92, 367, 368) do lỗi mới của N3 |
| Timer bỏ chọn huỷ ở mọi đường, `onSelectionChange` khớp vùng xanh | Đạt: huỷ khi click hàng khác, double click, `newCount` đổi, unmount; mọi thay đổi đi qua `select()` |
| Cache Tree không trả node cũ | Đạt: so object document và `stamp` (hàng, trạng thái, all, ngoại lệ); document mới không cache. `stamp` không ghi `hasEdit`, nhưng `TableDataView` luôn truyền `edit` nên không thấy kịch bản lỗi |
| N4 `visit_map` không trả sớm sau khoá thường, `$scope` đọc bằng `JsonDoc` | Đạt |
| Không đổi `to_raw`, `parse_json`, `ejson.rs`, luồng Commit, JSON mode | Đạt về hành vi; `parse_json` có sửa: gọi `to_document` tại chỗ vì N2 đổi tham số của `finish`, lỗi trả về như cũ |

- Mã RG: các mã của branch có test tương ứng, assert cụ thể; riêng RG-N3-03 thiếu một phần (T1).
- N4 có test DB thật trong `rust/tests/mongo_commit.rs` (object con `{a, $code}`).
- RAM `insertMany` 4,4 MB: README ghi 253,2 MB trước, 123,1 MB sau, đạt ≤ 200 MB. Số "trước" khác 491 MB của plan do cách đo khác. Tôi không đo lại.
- Giới hạn đơn giản: `translate` 154 → 157 dòng, trong mức cho phép với hàm cũ dài.

### 3. Kết thúc
- Lệnh đã chạy: chỉ đọc và tìm kiếm. Không tự chạy build, lint, test. Theo log 012: Rust kèm DB 2180 PASS, 0 FAIL, 6 ignored; theo log 014: vitest 5852/5852, coverage dòng đổi ≥ 95%.
- Vấn đề có sẵn: không có.
- Cần cập nhật CLAUDE.md: không có.

**Kết luận:** CHƯA ĐẠT. Chặn: P1, C1 (chưa có số đo và chưa kiểm hiển thị; không có lỗi code nào chặn).
