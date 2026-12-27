# Checkpoint SP-22/layout_audit
- Cập nhật: 2026-12-27 10:53
- Tách từ: 325b3f34 (dùng làm `--base` khi branch đã có commit)
- Bước hiện tại: 8d — verifier 44 XONG (ca kéo tab không lỗi; FAIL duy nhất: biome frontend/tsconfig.json, file ngoài branch, nằm trong exclude) — log: sprints/sprint-22/logs/layout_audit/44-verifier.md
- Bước tiếp theo: 11 — review vòng 1 (45-code-reviewer.md) CHƯA ĐẠT: C1, Q1 (memory: đã ghi C1, Q1; Q2, C2 low chỉ báo cáo). react-tester 46 XONG (2 ca FAIL mới, hash sau tester fetest=240ebaf0b950) → react-frontend 47 XONG → 9 (review-2.diff): code-reviewer-recheck 49 XONG: CHƯA ĐẠT, B1 [medium] (memory: đã ghi B1); verifier 48 XONG: ĐẠT (FAIL duy nhất biome tsconfig ngoài branch; INFO-1: ERD lăn ngang trong ~55ms sau Esc trên ảnh kéo đang bay về thì dải không cuộn → sửa theo Q6; INFO-2 giới hạn đã biết) → 11: react-tester 50 XONG (7 FAIL mới, hash sau tester fetest=bd23410a295a) → react-frontend 51 XONG (B1, INFO-1; hash fe=489266b8fc49 fetest=bd23410a295a) → 9: snapshot review-3.diff (--base 325b3f34) + verifier 52 (đo lại lăn ngang sau Esc/thả ở ERD trong trình duyệt thật) + code-reviewer-recheck 53 (vòng 3, B1) → 13 → ship
- Chuyển máy (2026-12-27): người dùng chọn gộp một commit WIP (code + file sprint + memory + file người dùng đang sửa song song) lên origin/SP-22/layout_audit, chưa tạo PR; branch đã có commit riêng → dùng `--base 325b3f34`. Danh sách "KHÔNG commit" bên dưới không áp dụng cho commit WIP này, các file đó sẽ nằm trong PR của branch (review-2.diff, verifier + code-reviewer-recheck)
- Q4 (2026-12-27): sửa thêm vòng 8 (thả khi đang autoscroll trái, tab chọn khuất 27..52px) → react-tester 29 XONG (4 FAIL mới, TabScroller.autoscroll.test.tsx) → react-frontend 30 XONG → verifier 31 XONG: thả khi autoscroll ĐẠT; Esc sau autoscroll KHÔNG ĐẠT (TabScroller.tsx:204, khuất tới 58px; không phải hồi quy vòng 8) → hỏi người dùng → 9. Hash sau vòng 8: fe=7040b0a84538 fetest=cd0aae0dd6ae
- Q5 (2026-12-27): sửa thêm vòng 9 (Esc sau autoscroll: chờ tab trượt xong rồi mới cuộn) → react-tester 32 XONG (3 FAIL mới) → react-frontend 33 XONG (DRAG_END_DELAY=300ms) → verifier 34 XONG: Esc sau autoscroll ĐẠT; lỗi mới: cuộn ngang trong 300ms sau thả/Esc bị kéo về (TabScroller.tsx:207-213) → hỏi người dùng → 9. Câu hỏi đang chờ: vòng 10 hay chấp nhận
- Câu hỏi đang chờ: không có
- Bước đã đạt: E
- Mốc (hash lớp): fe=3d9cf242ee20 fetest=240ebaf0b950
- Vòng review: 2/3
- Log mới nhất: code-reviewer:045 (XONG)

## Quyết định của branch
- Q2=A (2026-12-27): sửa thêm F2 vòng 6 (cuối dải d=32, kéo tab xê dịch, coverage)
- Q1=A (2026-12-27): cuối dải, tab chọn cách mép 2..15px → chân cong đủ, tab cuối khuất 2..15px, mũi tên phải khoá
- ND1–ND6: sửa đồng bộ S3/SQL/ERD, ưu tiên component/CSS tab dùng chung
- ND2 được sửa bằng chỉnh vị trí cuộn; navbar phải co giãn 18% khi đổi cỡ cửa sổ, không hẹp hơn 15rem, kéo không đứng yên
- F2 quá 3 vòng: người dùng đồng ý; vòng 5 (ND2 + ND6) đã báo khi dừng, người dùng bảo tiếp tục
- Sau khi verifier đạt: bước 8d (dừng, /clear); branch đã tạo sẵn nên không gọi git-flow `branch` → 9 → review → ship

- Q6 (2026-12-27, nguyên văn: "sửa đến khi nào không cần lỗi nữa thì thôi"): lặp vòng sửa tới khi hết lỗi, không hỏi lại mỗi vòng; chỉ hỏi khi cần chọn hành vi. Đang vòng 10: react-tester 35 XONG (21 FAIL mới, TabScroller.dragEnd.test.tsx) → react-frontend 36 XONG (346 PASS) → react-tester 37 XONG (6 FAIL: đóng tab trong 300ms) → react-frontend 38 XONG (372 PASS) → verifier 39 XONG: KHÔNG ĐẠT ESC-MAT-TAB + DOI-CO-KHI-KEO (cuộn dư của autoscroll huỷ hẹn giờ) → vòng 11 (Q6): react-tester 40 XONG (38 FAIL mới) → react-frontend 41 XONG (38/38; 6 ca cũ FAIL đúng dự kiến) → react-tester 42 XONG (12 FAIL PRESS-SAU-CUON-DU-MUON) → react-frontend 43 XONG (500 PASS, tsc PASS; biome FAIL chỉ tsconfig) → verifier 44 XONG (không lỗi kéo tab) → 9. Q7: nhấn giữ tab trong 300ms thì dải KHÔNG dịch (giữ test)

## Việc mở
- ND2 — react-frontend — 18-verifier "Cần xử lý": tab chọn cách mép đúng 32px; cuối dải cách mép 2..15px; đóng tab bên trái còn cách 8/20px
- ND6 — react-frontend — vạch dọc mờ 1px dưới chân trái cong của tab đang chọn (kiểm cả chân phải) và vạch ngang rất nhạt ngang đáy tab đang chọn (chỗ nối khung nội dung); S3/SQL/ERD, sáng + tối, 100% + 150%, kiểm bằng ảnh phóng to (ảnh verify/layout_audit/nd/ND2-s3-dark.png, ô 8px, 16px)
- Verifier sau sửa: ND2, ND6, VF-LAY-01..03 đủ (SP1 đã đạt; chỉ đo lại nếu sửa đụng thanh chia)
- Gốc các mã: ND1 gờ lồi góc dưới trái tab đầu; ND2 chân trái tab chọn phải cong khi dải đã cuộn; ND3 khoảng cách dải tab với nút cuộn; ND4 nút "+" gần tab cuối; ND5 vạch đen đáy tab ERD (không dựng lại được)
- Ghi báo cáo: 14 mục không rê được tooltip ở progress-window large@1024x700; navbar min 15rem thu hẹp nội dung cửa sổ nhỏ; kéo thanh chia ở sàn 15rem thì % sàn thành cỡ đã chọn; ND2 chỉnh vị trí cuộn nên nảy tối đa 33px; spec đổi cỡ bằng tải lại app; assert TabFrame.endGap đổi theo ND4; F2 quá 3 vòng
- Cần review: Splitter 18% so miw 15rem (06-react-tester); component TabScroller > 150 dòng (41-react-frontend)
- Ghi báo cáo (kéo tab): chưa đo đủ — ERD 1/68 lượt cuộn ngang 34ms sau Esc dải không nhúc nhích (chưa phân loại); đóng tab từ ngoài dải SQL/ERD và một phần ca nhấn giữ ERD; chưa đo trên WebView2. Giới hạn đã biết: cuộn dư tới sau 1000ms không được đưa về; đóng tab bên trái trong 300–1000ms sau thả thì chân tab chỉnh ở mốc 1000ms

## KHÔNG commit (`exclude` khi ship)
- .claude/settings.json, .claude/agents/rust-{native,tester}.md, frontend/tsconfig.json, tools/s3b-check/{src/main.rs,src/recheck.rs}, tools/vscode-ra-recheck/
- Người dùng đang sửa song song (không phải của branch): .claude/agents/{git-flow,orchestrator}.md, docs/**, frontend/e2e/annotate.ts, sprints/_template/**
<!-- end -->
