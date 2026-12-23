# code-reviewer — SP-22/mongo_documents — F4–F8, F10 và mã cũ P1, C1, T1 — vòng 2 — 2026-12-23
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/mongo_documents/017-code-reviewer.md
- Tiếp tục từ: không có

## Cần xử lý

### 0. Kết quả review lại
| Mã | Kết quả | Bằng chứng |
|---|---|---|
| P1 [medium] | **Còn mở**, chỉ thiếu số đo của verifier; phần code đã xong | Log 016 (verifier, trước F10): Expand All 200–274 ms, bật/tắt node 19–34 ms, đều đạt; cuộn 4000px/khung vẫn có khung > 50 ms, trượt. Log 035 (react-frontend, sau F10): 165 ms, 18 ms, cuộn 0/0/0/0/0 ở cả hai đợt. Chưa có log verifier sau F10 |
| C1 [medium] | Đã sửa | Log 016 có bảng đo và ảnh ở 3 cỡ: toolbar một hàng trong khung, footer 34/39,6/45,5 px, nút không co. VF-MGD-08 chạy lại sau F5–F8 là việc của verifier |
| T1 [low] | Đã sửa | `rg_n3_03_json_create_and_aggregate_are_accepted_in_typed_order` assert loại lệnh, thứ tự khoá và giá trị, đúng đề nghị; log 018 ghi PASS |

### 1. Phát hiện
Không có phát hiện mới trong code production hay test của F4–F8, F10.

### P1 [medium] Chưa có số đo của verifier sau F10 (mã cũ)
- Vị trí: `sprints/sprint-22/plan/mongo_documents.md` bảng verify, VF-MGD-07; log `035-react-frontend.md`.
- Vấn đề: tiêu chí xong của vòng 1 là "log verifier có ba số, đều trong ngưỡng". Lần verifier đo gần nhất (log 016) trượt phần cuộn; số đạt hiện nay do chính agent viết code đo. Spec VF-MGD-07 mới chỉ qua lint, tsc (log 036), chưa chạy.
- Kịch bản: cuộn 4000px/khung với 10.000 document đang mở vẫn có khung > 50 ms mà branch được coi là xong. Ở chế độ dọn GC, log 035 còn ghi một khung 83 ms (số chẩn đoán, không tính ngưỡng).
- Phương án sửa: `verifier` chạy VF-MGD-07 trên bản build sau F10 (1 lượt khởi động + 5 lượt, 120 và 4000px/khung), ghi số khung > 50 ms từng lượt, trung vị, max, Expand All, bật/tắt node. Không bỏ lượt, không đổi cách đếm. Trượt thì "Báo cho planner", không thử thêm cách trong code (F10 cấm cách thứ ba).
- Phương án khác: không có.
- Test cần thêm/sửa: không có, spec đã viết.
- Tiêu chí xong: log verifier có các số trên, đạt ngưỡng F9 (cuộn) và F3 (≤ 500 ms, ≤ 50 ms).
- Agent sửa: verifier.

### 2. Kế hoạch sửa
1. Rust, Go: không có.
2. Frontend: không sửa code, không sửa test.
3. `verifier`: chạy VF-MGD-07 (P1) cùng VF-MGD-08 tới 13.
- Báo cho planner trước: không có. Cần người dùng quyết trước: không có.
- Đủ số của VF-MGD-07 thì P1 đóng được bằng recheck, không cần review đầy đủ lần nữa nếu code không đổi.

## Kết quả

### Checklist review
| Dòng | Kết quả |
|---|---|
| Chỉ xem F4–F8, F10; không còn thay đổi tạm của F9 | Đạt: `overscan` của `MongoTree` vẫn 10, không có `contain` |
| Nút đúng màu; hex chỉ ở `design.css`; `ds-quiet` không đi cùng `color`; `danger` ở ba nơi; `<button>` thuần chỉ ở hai nút trên hàng Tree | Đạt. `<button>` ở `ErdObjectList.tsx` là code có sẵn |
| Không đổi `to_raw`, `parse_json`, `ejson.rs`, luồng Commit, JSON mode, Go | Đạt: so với vòng 1, Rust chỉ thêm test; không có diff Go |

### Kiểm theo plan
- F4: rule `top: 1px` cỡ nhỏ ở `segmentedControl.module.css` bị xoá. Khớp plan: log 020 đo `top` cần dùng là 0 ở cả 3 cỡ. Xác nhận bằng VF-MGD-12.
- F5: đúng hợp đồng `setSqlEditorFontSize` và `EditorFontSizeInput`. F6: đủ 7 token cho 7 `NodeKind`; collection dùng `table`, db Redis dùng `database`.
- F7, F8, F10: đúng bảng màu, prop và nhánh trong plan.
- Test cũ bị sửa assert: chỉ ở các chỗ plan cho phép. Các dòng xoá khác là import hoặc harness.
- RG: F4-01, F4-02, F5-01, F6-01, F7-02, F8-02, F8-03, F10-01 có test assert cụ thể. F7-01, F8-01 dựa trên test sẵn có của từng nút.
- Thiết kế: component mới nằm trong giới hạn đơn giản.

### Đã chạy
- Vitest hẹp (`mongoView`, `EditorFontSizeInput`, `s3/bucket`, `s3/object`, `components/inputs`): 27 file, 797/797 PASS.
- Không chạy lại toàn bộ vitest, cargo, tsc, biome, oxlint, Playwright; số của các phần này lấy từ log 018, 035, 036.
- Code trong working tree khớp `review-2.diff` (thêm ba file test chưa track đã có trong diff).
- Sai sót của tôi: một lệnh so diff đã tạo nhầm file tạm `review-2.diff.s` trong thư mục log này; tôi xoá ngay trong cùng lệnh, không file nào khác bị đụng.

### 3. Khác
- Vấn đề có sẵn: không có.
- Cần cập nhật CLAUDE.md: không. Cần cập nhật quy ước: `docs/conventions/frontend-ui.md` theo nội dung đã soạn ở `plan.md` §8.
- Lưu ý cho orchestrator: working tree có `.claude/agents/{qa-tester,react-tester,rust-tester,verifier}.md` đổi `effort: medium` thành `high`, ngoài phạm vi plan. Tôi không thấy ghi nhận người dùng đã đồng ý; xác nhận trước khi đưa vào commit của branch.

**Kết luận:** CHƯA ĐẠT, chặn bởi P1 (chờ số đo của verifier; không có lỗi code phải sửa).
