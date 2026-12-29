# Plan sprint-23

- Trạng thái: SẴN SÀNG
- Cập nhật: 2026-12-29 (lịch sử: `plan/history.md`)

## 0. Tóm tắt yêu cầu
- R1: bản thử ERD bằng Rust + GPUI, chạy thành process riêng với dữ liệu giả; đo, chụp ảnh, so với ERD hiện tại và kết luận ĐẠT/KHÔNG ĐẠT theo 5 cổng. Không cổng nào KHÔNG ĐẠT → viết lại bằng GPUI các component dùng chung của `frontend/src/components/`, kèm cửa sổ mẫu và ảnh cặp đôi. Không sửa app.
- R10: ô lọc theo tên trong nhóm Tables/Collections của cây database.
- R11: tab Objects liệt kê mọi bảng của database/schema đang chọn, kèm số dòng ước lượng, dung lượng, comment.
- R12: Filter & Sort ở tab Data, chạy ở DB, cho 5 DB SQL và MongoDB.
- R14: nút Detail ở mục Update, mở modal hiện ghi chú của bản mới.
- R15: nút tiến độ tải bản mới trên thanh tiêu đề.

## 1. Hiện trạng dùng chung
- Lệnh native mới đi qua `rust/src/dispatch.rs`, `protocol/mod.rs`, `drivers/{mod,actor}.rs` và 5 driver, rồi `internal/modules/db/{module,submodule_query_mng}.go`, `db_handler.go`, `dbObjectSource.ts`: R11 và R12 cùng sửa (`investigation.md` §9).
- `tableRows` không có requestId; nó huỷ theo ctx của lời gọi Wails ([submodule_query_mng.go:290](../../internal/modules/db/submodule_query_mng.go)).
- Mỗi kết nối native là một actor chạy tuần tự (`rust.md` §Cấu trúc): lệnh lâu chặn các lệnh sau trên cùng kết nối.
- Sprint không thêm message code; mã kế tiếp vẫn là `DBE034`, `DBW005`, `DBS005` (`investigation.md` §3.6).
- R14 và R15 cùng sửa `appUpdate.json`, `updateStore`; R10 và R11 cùng sửa `sqlNavbar.json` (`investigation.md` §9).
- R1 không chạm symbol nào của app (`investigation/R1.md` §1.3). CI chỉ build `rust/`, không build `tools/` (§1.4).
- Chưa có bộ sinh schema 1000/2000 bảng; RAM của ERD hiện tại chưa từng được đo (`investigation/R1.md` §1.5, §1.7).

### Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| R1 bản thử | Rust, crate riêng | GPUI là thư viện Rust; yêu cầu là process riêng |
| R11 thống kê, đếm dòng | Rust, Go chuyển tiếp | mọi việc trên DB người dùng nằm ở Rust (`rust.md` §Cấu trúc) |
| R12 lọc, sắp xếp | Rust, Go chuyển tiếp | như trên; quote và literal theo từng driver |
| R14 ghi chú bản mới | Go | chỉ thêm một trường có sẵn từ updater vào output |
| R10, R15 | chỉ Frontend | dữ liệu đã có ở FE |

## 2. Câu hỏi
Câu đã chốt ở sprint-22 (Q8–Q12, Q14, Q15 của `sprints/sprint-22/plan/history.md`) không hỏi lại. Các mã Q dưới đây là của sprint-23.

| # | Câu hỏi | Phương án | Đề xuất | Trả lời | Branch |
|---|---|---|---|---|---|
| Q1 | R1: mã bản thử để ở đâu | A: dưới `tools/`, workspace Cargo riêng<br>B: ngoài repo | A | A | erd_gpui_trial |
| Q2 | R1: test và coverage của bản thử | A: chỉ test phần sinh dữ liệu và tính toán<br>B: đủ TDD như code app<br>C: không test | A | B | erd_gpui_trial |
| Q3 | R1: ngưỡng RAM của cổng 2, so với phần RAM tăng thêm khi mở ERD hiện tại với 2000 bảng | A: ≤ 50%<br>B: ≤ 70%<br>C: chỉ cần thấp hơn | A | A | erd_gpui_trial |
| Q4 | R1: nét chữ lệch nhẹ do hai bộ dựng chữ | A: chấp nhận nếu cỡ, độ đậm, vị trí, chỗ cắt khớp; người dùng xem ảnh cặp đôi<br>B: tính là cổng 5 không đạt | A | A | erd_gpui_trial |
| Q5 | R1: ai đo, ai kiểm bộ gõ và DPI | A: agent đo, người dùng kiểm tay bộ gõ và DPI<br>B: bỏ phần bộ gõ và DPI<br>C: người dùng tự chạy tất cả | A | A | erd_gpui_trial |
| Q6 | Thứ tự R1 so với 5 mục còn lại | A: 5 mục trước, R1 sau<br>B: R1 trước<br>C: tách R1 sang sprint-24 | A | A (thứ tự thay bằng Q12) | tất cả |
| Q7 | R11 và R12 sửa cùng file: tách hay gộp | A: tách hai branch<br>B: gộp một branch | A | A | db_objects, data_filter_sort |
| Q8 | R12: các điều kiện trong Builder nối thế nào | A: luôn AND<br>B: nút chọn AND hoặc OR chung cho cả danh sách | A | B | data_filter_sort |
| Q9 | Tài liệu người dùng | A: chỉ CHANGELOG<br>B: CHANGELOG, hướng dẫn, ảnh, PDF 7 ngôn ngữ ở branch cuối | A | B | user_docs |
| Q10 | `CLAUDE.md` ghi Wails `v3.1.0`, `go.mod` là `v3.2.0` | A: sửa thành `v3.2.0`<br>B: để nguyên | A | A (xem mục 8) | không thuộc branch nào |
| Q11 | Chuyển component frontend sang Rust theo nghĩa nào, ở đâu | viết lại bằng GPUI mọi cái chuyển được, thư mục component xếp như frontend, gộp vào R1 | – | như phương án | erd_gpui_trial |
| Q12 | R1 làm lúc nào | ngay sau `db_objects` | – | như phương án | tất cả |
| Q13 | Có cổng KHÔNG ĐẠT thì phần component thế nào | đo và chấm trước; có cổng KHÔNG ĐẠT → dừng, hỏi lại; không có → làm tiếp | – | như phương án | erd_gpui_trial |
| Q14 | Phạm vi component | chỉ phần dùng chung; phần gắn với app ghi lý do không chuyển | – | như phương án | erd_gpui_trial |
| Q15 | Xem và so component bằng cách nào | cửa sổ mẫu (sáng/tối, 3 cỡ) và ảnh cặp đôi với React ở cỡ medium | – | như phương án | erd_gpui_trial |
| Q16 | File plan của R1 vượt trần 25 KB: tách branch hay không | A: tách N5–N10 sang `SP-23/gpui_components`<br>B: giữ một branch, chấp nhận vượt trần<br>C: giữ một branch, bỏ DataGrid và Mongo | A | B (đủ N1–N10) | erd_gpui_trial |

## 3. Quyết định dùng chung
- R11, R12: huỷ qua AbortSignal → ctx Go → `s3b_cancel` như `tableRows`, không thêm registry requestId — căn cứ: `rust.md` §Hợp đồng FFI, `submodule_query_mng.go:290`.
- Bốn branch đầu tách độc lập từ `staging` theo quy trình `git-flow`; `user_docs` tách từ `SP-23/release` sau khi PR của ba branch tính năng đã merge, vì ảnh cần đủ tính năng — căn cứ: Q9 = B.
- Không branch nào phụ thuộc code của branch khác, trừ `user_docs`.

## 5. Branch (làm lần lượt theo thứ tự này)
| Branch | Yêu cầu | Task | RG | File plan |
|---|---|---|---|---|
| SP-23/db_objects | R10, R11 | N1, B1, F1, F2, F3 | RG-N1-01, RG-B1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02 | [plan/db_objects.md](plan/db_objects.md) |
| SP-23/erd_gpui_trial | R1 | N1–N4, cổng dừng (Q13), N5–N10 | không có (không sửa code app) | [plan/erd_gpui_trial.md](plan/erd_gpui_trial.md) |
| SP-23/data_filter_sort | R12 | N1, N2, B1, F1, F2 | RG-N1-01, RG-N2-01, RG-N2-02, RG-B1-01, RG-F1-01, RG-F2-01 | [plan/data_filter_sort.md](plan/data_filter_sort.md) |
| SP-23/app_update | R14, R15 | B1, F1, F2, F3 | RG-B1-01, RG-F1-01, RG-F2-01, RG-F3-01, RG-F3-02 | [plan/app_update.md](plan/app_update.md) |
| SP-23/user_docs | Q9 | F1, F2, F3 | không có (chỉ tài liệu) | [plan/user_docs.md](plan/user_docs.md) |

## 6. Rủi ro
| # | Rủi ro | Mức độ (low/medium/high/critical) | Cách giảm thiểu |
|---|---|---|---|
| 1 | Điều kiện lọc gõ tay hoặc literal sai theo dialect làm chạy câu ngoài ý muốn | critical | Kiểm token và quote ở một chỗ trong Rust, test tấn công trên cả 5 DB (`data_filter_sort` N1, N2) |
| 2 | 27 task, vượt mức khoảng 10 task một sprint; R12, R14, R15 phải đợi R1 | high | Sprint kéo dài thì N5–N10 của R1 là phần tách sang sprint sau, sau khi hỏi người dùng |
| 3 | `db_objects` và `data_filter_sort` xung đột khi merge: file ở mục 1 dòng đầu, `rust/README.md`, `alias.go`, bindings | high | Merge PR `db_objects` trước; giải xung đột bằng cách giữ cả hai phần, bindings sinh lại chứ không sửa tay |
| 4 | GPUI hoặc `jellyflow-gpui-kit` (non trẻ, một người bảo trì) không làm được một phần ERD; crate con tự lên 1.2.0 | high | Ghim phiên bản và commit `Cargo.lock`; phần không làm được ghi vào báo cáo là cổng KHÔNG ĐẠT, đó là kết quả hợp lệ của bản thử |
| 5 | Bố cục sơ đồ khác ELK làm cổng 5 không so được | medium | Theo cách dựng bố cục ở `plan/erd_gpui_trial.md` |
| 6 | Đo và chụp cần máy mở khoá, không có S3Browser khác đang chạy | medium | Agent không tự tắt tiến trình của người dùng: báo BLOCKED |
| 7 | Đếm dòng bảng lớn chặn cây hoặc query của người dùng | medium | Kết nối riêng cho đếm, huỷ được (`db_objects` N1, B1) |
| 8 | `gpui-kit` không chỉnh được một component cho giống React | medium | `erd_gpui_trial` N1 bước 6 kiểm source crate trước; thiếu thì tự vẽ, điểm khác ghi vào báo cáo |

## 7. Tiêu chí hoàn thành sprint
- [ ] Coverage FE đạt ngưỡng, mọi `RG` pass, test Go và `cargo test` qua ở cả 5 branch
- [ ] R10: gõ chữ trong nhóm Tables → chỉ còn bảng có tên khớp, cây khác không đổi
- [ ] R11: mở tab Objects → thấy mọi bảng của database/schema đang chọn với số dòng, dung lượng, comment
- [ ] R12: Apply điều kiện và sắp xếp → hàng đúng do DB trả; lỗi cú pháp không làm mất hàng đang hiện
- [ ] R14: bấm Detail → modal hiện ghi chú của bản mới
- [ ] R15: đang tải → nút tiến độ trên thanh tiêu đề; tải xong → cài được từ nút đó
- [ ] R1: `tools/erd-gpui-trial/REPORT.md` có số đo, ảnh và kết luận đủ 5 cổng; app và DLL không đổi vì R1
- [ ] R1, khi qua cổng dừng: mọi component dùng chung đã chuyển hoặc có lý do không chuyển trong `COMPONENTS.md`; có cửa sổ mẫu và ảnh cặp đôi
- [ ] Mọi case VF `auto-ui` pass; người dùng đã nhận danh sách kiểm tay: VF-APU-05, VF-DOC-02, bộ gõ Việt/Nhật, DPI 100/125/150% và ảnh cặp đôi của R1

## 8. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `CLAUDE.md` §3: Wails `v3.1.0` → `v3.2.0` (Q10 = A). Người dùng tự làm ở phiên chính, ngoài các branch của sprint; không agent nào của sprint sửa file này.
