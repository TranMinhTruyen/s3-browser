# Checkpoint sprint-23
- Cập nhật: 2026-12-29
- Chuyển máy (2026-12-29): người dùng yêu cầu commit WIP trên SP-23/db_objects, gồm cả checkpoint, progress.md, plan.md, investigation và memory (ngoại lệ một lần so với quy tắc chỉ commit phần riêng của branch). Máy mới: fetch, switch sang SP-23/db_objects, chạy doctor, rồi `tiếp tục sprint-23`; branch đã có commit nên hash/snapshot dùng `--base 03088558`
- Giai đoạn: B4
- Branch đang làm: SP-23/db_objects (checkpoint: logs/db_objects/checkpoint.md)
- Bước hiện tại (ngoài B4): xem checkpoint branch
- Bước tiếp theo (ngoài B4): xem checkpoint branch
- Câu hỏi đang chờ (cấp sprint): không có. Người dùng chọn (2026-12-29): merge PR #90 vào SP-23/release rồi mới tách SP-23/erd_gpui_trial từ release (đang chờ người dùng merge; kiểm `gh pr view 90` trước khi gọi git-flow chế độ branch)
- "rust-ui" trong yêu cầu thêm là agent `.claude/agents/rust-ui.md`; prompt agent này đã đòi giống frontend + skill design (lệch thì theo frontend)

## Quyết định đã chốt (cấp sprint)
- Duyệt plan: có (2026-12-28). Thay đổi chưa commit ở frontend/package.json (oxlint 1.100.0) và rust/Cargo.lock (thiserror 2.0.27) đi cùng PR của SP-23/db_objects (không đưa vào exclude)
- Q6=5 mục trước, R1 sau; Q1=workspace Cargo riêng dưới tools/; Q2=đủ TDD cho bản thử; Q3=RAM không quá 50%
- Q4=chấp nhận lệch nét chữ có điều kiện (cỡ, độ đậm, vị trí, chỗ cắt khớp); Q5=agent đo, người dùng kiểm tay bộ gõ và DPI
- Q7=tách hai branch R11, R12; Q8=chọn AND hoặc OR (một nút chung); Q9=CHANGELOG + hướng dẫn, ảnh, PDF 7 ngôn ngữ; Q10=đồng ý sửa CLAUDE.md thành Wails v3.2.0
- s3b-check doctor: ĐẠT, không WARN. Sprint-22 đã vào staging (PR #88, #89 đã merge).
- Q11 (2026-12-29, yêu cầu thêm): viết lại bằng GPUI **mọi** component dùng chung của frontend chuyển được, đặt trong thư mục components sắp xếp giống frontend; gộp vào R1 (branch erd_gpui_trial), giữ thứ tự branch. planner trả CẦN ĐIỀU TRA (chưa sửa plan); investigator đang bổ sung → gọi lại planner với câu trả lời Q13–Q15. Đã chốt: Q13=đo và chấm trước, có cổng KHÔNG ĐẠT thì dừng hỏi lại, đạt thì viết tiếp; Q14=chỉ component dùng chung (phần gắn app liệt kê kèm lý do); Q15=cửa sổ mẫu (sáng/tối, 3 cỡ) + ảnh cặp với React cỡ medium

- Q12 (2026-12-29): ưu tiên R1 — làm ngay sau khi db_objects ship, trước data_filter_sort và app_update (thay phần thứ tự của Q6 và Q11; thứ tự đúng là bảng Branch dưới đây, plan.md §5 chưa đổi)

- planner đã viết N5–N10 vào plan/erd_gpui_trial.md (33,4 KB, vượt trần, chưa giao agent). Đã chốt Q16=giữ một branch (chấp nhận file plan vượt 25 KB); planner đang đổi trạng thái sang SẴN SÀNG

- Yêu cầu thêm (2026-12-29) cho SP-23/erd_gpui_trial: "nếu rust-ui có code thì code lại cho giống frontend và tuân thủ .claude/skills/design/SKILL.md". Hiểu rust-ui = UI Rust của R1 (tools/erd-gpui-trial, chưa có code). Khi vào branch: giao planner thêm vào plan/erd_gpui_trial.md việc theo SKILL.md qua frontend/src/common/theme/design.css (docs/conventions/frontend-ui.md); giống frontend được ưu tiên vì frontend là bản áp dụng của skill

## Việc mở
- (2026-12-29) Đã thêm agent `rust-ui` (egui, GPUI Kit; task `U`), sửa `.claude/agents`, `docs/conventions`, mẫu plan-branch: chưa commit, KHÔNG thuộc PR của SP-23 (đưa vào `exclude` khi ship, trừ khi người dùng bảo gộp)
- Trước khi làm SP-23/erd_gpui_trial: (1) `s3b-check guard` và `hash` chưa biết crate dưới `tools/` → `rust-tester` bị chặn ghi test ở `tools/erd-gpui-trial/`, `rust-ui` không bị chặn sửa test, hash lớp không thấy thay đổi; cần sửa `tools/s3b-check`. (2) plan/erd_gpui_trial.md còn giao UI cho `rust-native` → planner chuyển phần UI sang task `U` (`rust-ui`)

## Branch
| Branch | Trạng thái | Tách từ | Commit | PR |
|---|---|---|---|---|
| SP-23/db_objects | ĐÃ SHIP | 03088558 | f383fe22 | https://github.com/TranMinhTruyen/s3-browser/pull/90 |
| SP-23/erd_gpui_trial | CHƯA LÀM | - | - | - |
| SP-23/data_filter_sort | CHƯA LÀM | - | - | - |
| SP-23/app_update | CHƯA LÀM | - | - | - |
| SP-23/user_docs | CHƯA LÀM | - | - | - |
