# 019 verifier — design_workspaces (vòng 3)
Trạng thái: FAIL (spec verify)
s3b-check không chạy lại (code FE không đổi từ 016, kết quả 016 giữ nguyên).
Playwright: 3 ĐẠT (01, 02, 03), 3 KHÔNG ĐẠT do spec (04, 05, 06). B1, Q2 (VF-DSW-04) chưa kiểm được.
- 04: createDbProfile, tên profile trùng profile PostgreSQL của VF-DSW-01 ("Profile name already exists").
- 05: openOrders mở nhầm bảng orders của PostgreSQL, không có radio Grid.
- 06: key i18n sai, dùng `profile.empty` thay `empty` (verify.spec.mts:473).
Chưa dọn profile/bucket zz-vf-dsw-*.
