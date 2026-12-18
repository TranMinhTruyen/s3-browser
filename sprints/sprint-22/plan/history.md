# Lịch sử plan sprint-22

- 2026-12-17: Pha 1, trạng thái `CHỜ TRẢ LỜI`, 15 câu hỏi Q1–Q15.
- 2026-12-17: người dùng trả lời Q1–Q15 (Q12=C, còn lại A). Pha 2: lập 12 branch, trạng thái `SẴN SÀNG`.
- 2026-12-17: người dùng duyệt phạm vi 9 branch; chuyển data_filter_sort (R12), db_objects (R10, R11), app_update (R14, R15) sang sprint-23. Không mã task, RG, VF nào của 9 branch còn lại bị đổi số. Đổi nội dung: design_workspaces F1 (bỏ prop `action`), layout_audit F1, user_docs F1, F2, F3; `plan.md` §0–§7.
- 2026-12-17: theo hai quyết định của người dùng: thêm cleanup_stable_tests N3 (ngưỡng thời gian trong `postgres.rs`), sửa đường dẫn `biome.json`; thêm user_bugs N1, RG-N1-01..03, VF-UBG-06 (mất yêu cầu huỷ PostgreSQL). Mở Q16, chặn user_bugs N1.
- 2026-12-17: Q16=A, bỏ trạng thái chờ của user_bugs N1; cleanup_stable_tests F2 thêm `sqlFormat.test.ts`.
- 2026-12-18: design_base F4, F5 bổ sung phạm vi badge kết quả và bộ đếm upload theo điều tra bs-6. Thêm RG-F4-05, RG-F5-02..03, cập nhật phạm vi assertion style và cách xác minh cảnh báo `act(...)` ở bước 8b. Giữ điều kiện bằng chứng F6.
- 2026-12-18: design_base F4, bước 8b bổ sung quyền bọc reset store trong `afterEach` của `HistoryModal.test.tsx` bằng `act` để xử lý H1 theo điều tra bs-7. Xác minh lại suite riêng và console.
- 2026-12-18: design_base VF-DSB-02 chuyển sang kiểm cửa sổ desktop theo bs-8. VF-DSB-05 liệt kê 15 modal kiểm tự động, VF-DSB-07..08 kiểm 4 modal cần luồng desktop hoặc AssumeRole sắp hết hạn. Giữ đủ 19 modal.
