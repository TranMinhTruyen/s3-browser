# react-frontend — SP-21/table_data_commit — R12 (ActionIcon trong ô/hàng) — vòng 1 — 2026-12-10
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Báo cho planner: không có. Cần hỏi người dùng: không có.
- Test cũ cần cập nhật: không (chỉ đổi CSS, không đổi TSX).
## Kết quả
Nguyên nhân: `.cell`/`.row` có `border-bottom: 1px` + `box-sizing: border-box` nên vùng nội dung thấp hơn ô 1px; nội dung flex (`align-items:center`) nằm ở tâm vùng nội dung, tức cao hơn tâm ô (và viền focus 2px, chữ line-height 2rem của ô thường) 0.5px ở cả 3 cỡ. Nút/svg tự nó không lệch (dx=0, span inline-flex không bị baseline đẩy).
Sửa (CSS, thêm `padding-top: 1px` bù viền dưới): `.cellPick` (DataGrid.module.css), `.row` (MongoTree.module.css), `.headerContent` và `.summary` (MongoGrid.module.css; `.headerContent` thêm box-sizing).
Đo (Playwright server mode, DPR 1/1.5/4, độ lệch tâm svg so với tâm ô đầy đủ, px; mọi vị trí giống nhau mỗi cỡ):
| Cỡ | ô/nút/svg | trước | sau |
|---|---|---|---|
| small 14px | 28 / 16 / 12 | -0.5 | 0 |
| medium 16px | 32 / 18 / 14 | -0.5 | 0 |
| large 18px | 36 / 20 / 16 | -0.5 | 0 |
Vị trí đo: sql-pick, mgrid-pick, mgrid-cellToggle, mgrid-headerToggle, tree-pick, tree-remove, tree-add, tree-addConfirm; dx svg trong nút = 0 mọi nơi; chiều cao ô không đổi.
Ảnh: sprints/sprint-21/verify/table_data_commit/out/R12-{before,after}-{small,medium,large}-{sql,mgrid,mgrid-toggle,tree,tree-add}.png (before chỉ medium/small/phần large-sql, chụp DPR 4).
Script đo tạm: sprints/sprint-21/verify/table_data_commit/out/r12/measure.spec.mts (không commit).
s3b-check verify --only fe --skip-tests: ĐẠT (tsc, knip, console, file đổi có test).
## Tiến độ
- Đo before, sửa 3 file CSS, rebuild exe server, đo after, verify xong.
<!-- end -->
