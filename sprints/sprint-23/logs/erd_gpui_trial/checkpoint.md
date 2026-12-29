# Checkpoint SP-23/erd_gpui_trial
- Cập nhật: 2026-12-29 (chuyển máy)
- Tách từ: bcf8c200 (branch đã có commit WIP: hash/snapshot dùng `--base bcf8c200`)
- Bước hiện tại: 8bb — vòng sửa độ mượt U11; menu "View ERD (Rust)" (U12, B1, F1) đã code xong
- Bước tiếp theo: gọi `planner` sửa ngưỡng theo Q29 (kèm 44, 45) → đo so với React ở màn 60 Hz (8b, rồi 8c hẹn người dùng); chỉ làm vòng sửa 2 nếu không đạt; đạt Quyết định 13 thì U5–U10 (TDD) → 8d → 9/10
- Q29 (người dùng, thay Q26 và Q28): chỉ cần mượt ở 60 Hz (frame 16,7 ms), bỏ mức 120 Hz; **vẫn so với React**, đặt màn hình 60 Hz khi đo. Plan chưa sửa theo Q29. 8a sau vòng 1 (đo trên màn 120 Hz): drawMs lâu nhất 5,6–12,6 ms ở cả 6 ô
- Câu hỏi đang chờ: không có. Q28=đo ở 120 Hz. 6c, 6d XONG (37-rust-ui.md): "Mượt hơn React" KHÔNG ĐẠT 6/6 ô . 6c sửa lần hai + bước 7 XONG (39): tốn nhất là edges, minimap; tắt hết max 4,2 ms planner CẦN ĐIỀU TRA (40) → `investigator` XONG (investigation/bs-7.md) → ý 7 XONG (41: minimap+node+chrome tắt thì max 5,6 ms) planner SẴN SÀNG (42, bước 8 vòng 1) `rust-tester` XONG (43; rusttest=f7eb0e21dcce) `rust-ui` vòng 1 XONG (44; test 9/9, rusttest khớp; 8a qua 2/6 ô; chỉ labels+node hoặc labels+minimap+node qua cả 4 ô đo) → `planner` XONG (45: bước 8 vòng 2 SẴN SÀNG, giữ nguyên hình, **viết theo ngưỡng 8,3 ms cũ**; chưa gọi `rust-tester`, chỉ gọi nếu đo theo Q29 không đạt). Tạm dừng, đã bàn giao sang máy khác. Báo người dùng trước mỗi lần đo PresentMon ở `tools/erd-gpui-trial/out/tools/PresentMon-2.6.1-x64.exe` (truyền `-PresentMon`)
- Tiếp tục trên máy mới: doctor ĐẠT, cây sạch; hash go/fe/ui/test lệch "Mốc sau F1" (chưa rõ nguyên nhân, không có bước đạt nào phải bỏ)

## Việc đã xong
- U1–U4 (log 05, 08, 10, 14, 15); cổng 2, 4 ĐẠT; cổng 1, 5 KHÔNG ĐẠT (Q13 đã trả lời); cổng 3 chờ người dùng
- U11 bước 1–5 (18, 21); U12 + U11 6a–6c (29; verify ui PASS 171/171); B1 (31; 13/13 PASS, bindings THÀNH CÔNG); F1 (33; 5331 test PASS); e2e-writer VF-ERG-01 (34; chưa chạy Playwright)
- Log mới nhất: 34-e2e-writer.md

## Đo U11 (đang chờ môi trường)
- PresentMon 2.6.1 x64 đặt tại `tools/erd-gpui-trial/out/tools/PresentMon.exe` (32; `out/` không commit, máy mới phải tải lại)
- Tài khoản cần thuộc nhóm Performance Log Users (SID S-1-5-32-559), đăng xuất/đăng nhập lại; không thì đo BLOCKED
- Khi đo phải đóng S3Browser và S3Browser-dev; số đo phụ thuộc máy, so Rust với React trên cùng một máy
- Build lại exe: `go tool wails3 task tools:erd-gpui-trial` (chép vào build/bin)
- Chưa kiểm: PresentMon có thấy khung của bản thử và của WebView2 không; tên cột là `CPUStartQPCTime` (plan ghi `CPUStartTime`), báo planner

## Hash
- Hash test U1 (sha256, 12 ký tự): cli=6511abfd66ac perf_generate=f42262e46862 schema_sql=50a49138925a common=15573fb329db
- Mốc sau F1: rust=e69de29bb2d1 go=99faab66d794 fe=2f602f52cf1d ui=cddf2b444308 gotest=8cf9fa7f34fa fetest=8fabcfed4c80 rusttest=f7c2c85137dc

- Mốc khi bàn giao (sau vòng 1, `--base bcf8c200`): rust=e69de29bb2d1 go=9aec05b056ee fe=aebc10daeb34 ui=1b3112cfc4a8 gotest=9c791e95fbc4 fetest=0f490360c5f6 rusttest=f7eb0e21dcce

- Bước đã đạt: (chưa có)
- Vòng review: 0/3

## Quyết định của branch
- Q1=workspace Cargo riêng dưới tools/; Q2=đủ TDD; Q3=RAM không quá 50%; Q4=chấp nhận lệch nét chữ có điều kiện (cỡ, độ đậm, vị trí, chỗ cắt khớp); Q5=agent đo, người dùng kiểm tay bộ gõ và DPI
- Q11=viết lại bằng GPUI mọi component dùng chung chuyển được, thư mục giống frontend; Q13=đo và chấm trước, cổng KHÔNG ĐẠT thì dừng hỏi; Q14=chỉ component dùng chung; Q15=cửa sổ mẫu (sáng/tối, 3 cỡ) + ảnh cặp với React cỡ medium; Q16=giữ một branch, chấp nhận file plan vượt 25 KB
- Yêu cầu thêm: code rust-ui giống frontend và tuân thủ .claude/skills/design/SKILL.md (lệch thì theo frontend); UI không cần giống 100%
- Mục tiêu mới: mượt hơn cả ERD React cũ (plan Quyết định 13); chưa làm U5–U10 tới khi đạt
- Q21–Q24: nhãn "View ERD (Rust)"; exe cạnh exe app; mỗi lần cửa sổ mới, độc lập; chỉ theo sáng/tối, cỡ medium. Schema thật, commit vào branch
- Q25=PresentMon; Q26=thêm mức 120 Hz (draw lâu nhất ≤ 8,3 ms); Q27=bản Rust dùng vị trí bảng của React
- Người dùng đồng ý làm menu trước vòng đo–sửa (đã đổi thứ tự plan)

## Việc mở
- U3-X: ô tìm kiếm ERD thiếu nút xoá (X) như frontend — rust-ui — 10-rust-ui.md
- U3 chưa xem tay (sáng/tối, 3 cỡ, minimap kéo/cuộn) — 10-rust-ui.md
- U3: chưa rà lại hết `src/erd/screen.rs` — code-reviewer xem kỹ
- Menu chưa xem tay ở 3 cỡ; bản Rust chưa vẽ khoá ngoại giữa hai schema
- ERD React 1000 bảng mở ra trống (lỗi có sẵn, không sửa trong branch; nêu trong report)
<!-- end -->
