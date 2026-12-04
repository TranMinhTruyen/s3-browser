# react-tester — SP-21/known_issues_low — F2 — vòng sửa 2 (B2, Q3, T2; tiếp tục từ 006/008) — 2026-12-03
- Trạng thái: XONG
- Phản hồi log: 013-react-frontend.md, 010-code-reviewer.md
## Cần xử lý
- Không có lỗi.
## Kết quả
- vitest: pages + components/display 136 file / 3255 test pass; console sạch. tsc, oxlint sạch; biome sạch (đã tự sửa format 3 file).
- B2: UploadFileList.test (rowsHeight có scale: 0.875/1.125), UploadLimitModal.test (px: 180px; trần 280/320/360px; 4 hàng 128/144/164px theo small/medium/large).
- Q3: ConnectionProfileItem.test assert height 100%; ConnectionProfiles.test giữ nguyên (khung cha vẫn 68/77/60px).
- T2: DbProfilesTree.test bọc DbTreeRow bằng memo đếm render; toggle nhóm Tables chỉ render lại đúng 1 hàng.
## Tiến độ
- Sửa test, chạy toàn bộ liên quan: PASS
<!-- end -->
