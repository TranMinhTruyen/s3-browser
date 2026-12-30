# Plan sprint-23

- Trạng thái: SẴN SÀNG
- Cập nhật: 2026-12-30 (lịch sử: `plan/history.md`)

## 0. Tóm tắt yêu cầu
- R1: bản thử ERD bằng Rust + GPUI, chạy thành process riêng với dữ liệu giả; đo, chụp ảnh, so với ERD hiện tại và kết luận ĐẠT/KHÔNG ĐẠT theo 5 cổng. ERD GPUI phải **mượt hơn** ERD React. Đạt → viết lại bằng GPUI các component dùng chung của `frontend/src/components/`, kèm cửa sổ mẫu và ảnh cặp đôi. Giao diện giống frontend, theo `design.css` và SKILL design. App chỉ thêm menu "View ERD (Rust)" mở bản thử với schema thật.
- R10: ô lọc theo tên trong nhóm Tables/Collections của cây database.
- R11: tab Objects liệt kê mọi bảng của database/schema đang chọn, kèm số dòng ước lượng, dung lượng, comment.
- R12: Filter & Sort ở tab Data, chạy ở DB, cho 5 DB SQL và MongoDB.
- R14: nút Detail ở mục Update, mở modal hiện ghi chú của bản mới.
- R15: nút tiến độ tải bản mới trên thanh tiêu đề.

## 1. Hiện trạng dùng chung
- Lệnh native mới đi qua `rust/src/dispatch.rs`, `protocol/mod.rs`, `drivers/{mod,actor}.rs` và 5 driver, rồi `internal/modules/db/{module,submodule_query_mng}.go`, `db_handler.go`, `dbObjectSource.ts`: R11 và R12 cùng sửa (`investigation.md` §9).
- `tableRows` không có requestId; nó huỷ theo ctx của lời gọi Wails ([submodule_query_mng.go:290](../../internal/modules/db/submodule_query_mng.go)).
- Mỗi kết nối native là một actor chạy tuần tự (`rust.md` §Cấu trúc): lệnh lâu chặn các lệnh sau trên cùng kết nối.
- Message code mới duy nhất: `DBE034` (R1). Mã kế tiếp: `DBE035`, `DBW005`, `DBS005`.
- R14 và R15 cùng sửa `appUpdate.json`, `updateStore`; R1, R10, R11 cùng sửa `sqlNavbar.json`.
- R1 chỉ chạm menu, `DbHandler`, `Taskfile.yml` (`investigation/bs-5.md`). CI không build `tools/`.

### Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| R1 bản thử | Rust, crate riêng | GPUI là thư viện Rust; yêu cầu là process riêng |
| R1 menu mở bản thử | Go | tìm exe, mở process; schema lấy bằng lệnh native sẵn có |
| R11 thống kê, đếm dòng | Rust, Go chuyển tiếp | mọi việc trên DB người dùng nằm ở Rust (`rust.md` §Cấu trúc) |
| R12 lọc, sắp xếp | Rust, Go chuyển tiếp | như trên; quote và literal theo từng driver |
| R14 ghi chú bản mới | Go | chỉ thêm một trường có sẵn từ updater vào output |
| R10, R15 | chỉ Frontend | dữ liệu đã có ở FE |

## 2. Câu hỏi
Câu đã chốt ở sprint-22 (Q8–Q12, Q14, Q15 của `sprints/sprint-22/plan/history.md`) không hỏi lại.

| # | Câu hỏi | Phương án | Đề xuất | Trả lời | Branch |
|---|---|---|---|---|---|
| Q1 | R1: mã bản thử để ở đâu | A: dưới `tools/`, workspace Cargo riêng<br>B: ngoài repo | A | A | erd_gpui_trial |
| Q2 | R1: test và coverage của bản thử | A: chỉ test phần sinh dữ liệu và tính toán<br>B: đủ TDD như code app<br>C: không test | A | B | erd_gpui_trial |
| Q3 | R1: ngưỡng RAM của cổng 2 so với ERD hiện tại, 2000 bảng | A: ≤ 50%<br>B: ≤ 70%<br>C: thấp hơn | A | A | erd_gpui_trial |
| Q4 | R1: nét chữ lệch nhẹ do hai bộ dựng chữ | A: chấp nhận, người dùng xem ảnh cặp đôi<br>B: cổng 5 không đạt | A | A | erd_gpui_trial |
| Q5 | R1: ai đo, ai kiểm bộ gõ và DPI | A: agent đo, người dùng kiểm tay bộ gõ, DPI<br>B: bỏ bộ gõ, DPI<br>C: người dùng làm hết | A | A | erd_gpui_trial |
| Q6 | Thứ tự R1 so với 5 mục còn lại | A: 5 mục trước, R1 sau<br>B: R1 trước<br>C: tách R1 sang sprint-24 | A | A (thứ tự thay bằng Q12) | tất cả |
| Q7 | R11 và R12 sửa cùng file: tách hay gộp | A: tách hai branch<br>B: gộp một branch | A | A | db_objects, data_filter_sort |
| Q8 | R12: các điều kiện trong Builder nối thế nào | A: luôn AND<br>B: nút chọn AND hoặc OR chung cho cả danh sách | A | B | data_filter_sort |
| Q9 | Tài liệu người dùng | A: chỉ CHANGELOG<br>B: CHANGELOG, hướng dẫn, ảnh, PDF 7 ngôn ngữ ở branch cuối | A | B | user_docs |
| Q10 | `CLAUDE.md` ghi Wails `v3.1.0`, `go.mod` là `v3.2.0` | A: sửa thành `v3.2.0`<br>B: để nguyên | A | A (xem mục 8) | không thuộc branch nào |
| Q11 | Chuyển component sang Rust thế nào | viết lại bằng GPUI mọi cái chuyển được, thư mục xếp như frontend, gộp vào R1 | – | như phương án | erd_gpui_trial |
| Q12 | R1 làm lúc nào | ngay sau `db_objects` | – | như phương án | tất cả |
| Q13 | Có cổng KHÔNG ĐẠT thì phần component thế nào | có cổng KHÔNG ĐẠT → dừng, hỏi lại | – | như phương án | erd_gpui_trial |
| Q14 | Phạm vi component | chỉ phần dùng chung; phần gắn với app ghi lý do không chuyển | – | như phương án | erd_gpui_trial |
| Q15 | Xem và so component bằng cách nào | cửa sổ mẫu (sáng/tối, 3 cỡ) và ảnh cặp đôi với React ở cỡ medium | – | như phương án | erd_gpui_trial |
| Q16 | File plan của R1 vượt trần 25 KB: tách branch hay không | A: tách U5–U10<br>B: giữ, chấp nhận vượt trần<br>C: giữ, bỏ DataGrid và Mongo | A | B (đủ U1–U10) | erd_gpui_trial |
| Q17 | R1, cổng 5: GPUI không làm được blur nền và chữ co khi nhấn | – | – | giao diện không cần giống React 100%; cổng 5 không chặn | erd_gpui_trial |
| Q18 | R1, cổng 1: zoom chậm hơn React | sửa zoom rồi viết component | như phương án | như phương án; đo, làm mượt sau U10 | erd_gpui_trial |
| Q19 | Menu mở ERD Rust: dữ liệu nào | – | – | schema thật của kết nối | erd_gpui_trial |
| Q20 | Menu có vào code app không | – | – | có; chỉ hiện khi thấy exe | erd_gpui_trial |
| Q21 | Nhãn menu | A: "View ERD (Rust)"<br>B: "View ERD (GPUI trial)" | A | A | erd_gpui_trial |
| Q22 | App tìm exe ở đâu | A: cạnh exe app<br>B: thêm thư mục build của crate | A | A | erd_gpui_trial |
| Q23 | Bấm nhiều lần, đóng app | A: cửa sổ mới, độc lập | A | A | erd_gpui_trial |
| Q24 | Theo cài đặt nào của app | A: sáng/tối<br>B: sáng/tối và cỡ | A | A (cỡ medium) | erd_gpui_trial |
| Q25 | Đo độ mượt bằng gì | A: PresentMon cho cả hai | A | A | erd_gpui_trial |
| Q26 | Ngưỡng "mượt hơn" | – | – | thay bằng Q29 | erd_gpui_trial |
| Q27 | Vị trí bảng khi so | A: dùng vị trí của React | A | A | erd_gpui_trial |
| Q28 | Tần số màn hình khi đo | – | – | thay bằng Q29 | erd_gpui_trial |
| Q29 | Mức mượt cần đạt | – | – | 60 Hz (16,7 ms), vẫn so với React | erd_gpui_trial |
| Q30 | Ship khi chưa đo | A: có<br>B: đo xong | A | B | ship R1 |
| Q31 | Giảm RAM ERD GPUI (M3) | – | – | làm cả gói; minimap giữ, vẽ gộp; cột hiện muộn hơn; node bằng quad | erd_gpui_trial |
| Q32 | U23 tăng đỉnh RAM khi zoom | A: chấp nhận<br>B: tìm nguyên nhân<br>C: vẽ như cũ | A | B | erd_gpui_trial |
| Q33 | Chưa rõ nguyên nhân đỉnh ở Q32 | A: chấp nhận<br>B: tìm tiếp<br>C: vẽ như cũ | A | A | erd_gpui_trial |

## 3. Quyết định dùng chung
- R11, R12: huỷ qua AbortSignal → ctx Go → `s3b_cancel` như `tableRows`, không thêm registry requestId — căn cứ: `rust.md` §Hợp đồng FFI, `submodule_query_mng.go:290`.
- Bốn branch đầu tách độc lập từ `staging`; `user_docs` tách từ `SP-23/release` sau khi PR của ba branch tính năng đã merge, vì ảnh cần đủ tính năng — căn cứ: Q9 = B.

## 5. Branch (làm lần lượt theo thứ tự này)
| Branch | Yêu cầu | Task | RG | File plan |
|---|---|---|---|---|
| SP-23/db_objects | R10, R11 | N1, B1, F1, F2, F3 | RG-N1-01, RG-B1-01, RG-F1-01, RG-F1-02, RG-F2-01, RG-F2-02 | [plan/db_objects.md](plan/db_objects.md) |
| SP-23/erd_gpui_trial | R1 | U1–U4, U11–U23, B1, F1, U5–U10 | RG-U19-01, RG-U20-01..02, RG-U21-01, RG-U22-01, RG-U23-01, RG-U11-01..03, RG-U12-01, RG-U13-01..02, RG-U15-01..02, RG-U16-01, RG-U17-01, RG-U18-01, RG-B1-01, RG-F1-01..02, RG-U5-01..03, RG-U6-01..02 | [plan/erd_gpui_trial.md](plan/erd_gpui_trial.md) |
| SP-23/data_filter_sort | R12 | N1, N2, B1, F1, F2 | RG-N1-01, RG-N2-01, RG-N2-02, RG-B1-01, RG-F1-01, RG-F2-01 | [plan/data_filter_sort.md](plan/data_filter_sort.md) |
| SP-23/app_update | R14, R15 | B1, F1, F2, F3 | RG-B1-01, RG-F1-01, RG-F2-01, RG-F3-01, RG-F3-02 | [plan/app_update.md](plan/app_update.md) |
| SP-23/user_docs | Q9 | F1, F2, F3 | không có (chỉ tài liệu) | [plan/user_docs.md](plan/user_docs.md) |

## 6. Rủi ro
| # | Rủi ro | Mức độ (low/medium/high/critical) | Cách giảm thiểu |
|---|---|---|---|
| 1 | Điều kiện lọc gõ tay hoặc literal sai theo dialect làm chạy câu ngoài ý muốn | critical | Kiểm token và quote ở một chỗ trong Rust, test tấn công trên cả 5 DB (`data_filter_sort` N1, N2) |
| 2 | 42 task, vượt mức khoảng 10 task; R12, R14, R15 phải đợi R1 | high | Người dùng chọn làm U5–U10 |
| 3 | `erd_gpui_trial` và `data_filter_sort` xung đột khi merge: `module.go`, `db_handler.go`, bindings | medium | Giữ cả hai phần, bindings sinh lại |
| 4 | GPUI hoặc `jellyflow-gpui-kit` không làm được một phần ERD; crate con tự lên 1.2.0 | high | Ghim phiên bản, commit `Cargo.lock`; phần không làm được ghi KHÔNG ĐẠT vào báo cáo |
| 5 | Bố cục sơ đồ khác ELK làm cổng 5 không so được | medium | `plan/erd_gpui_trial.md` |
| 6 | Đo và chụp cần máy mở khoá, không có S3Browser khác đang chạy | medium | Không tắt tiến trình của người dùng: BLOCKED |
| 7 | Đếm dòng bảng lớn chặn cây hoặc query của người dùng | medium | Kết nối riêng, huỷ được (`db_objects` N1, B1) |
| 8 | `gpui-kit` không chỉnh được một component cho giống React | medium | Tự vẽ, ghi điểm khác |
| 9 | U11 không mượt hơn React: ở zoom 1 React ít lỡ khung | high | Sửa sau U10 |
| 10 | PresentMon phải do người dùng tải, cần quyền xem ETW | medium | Thiếu → BLOCKED, không đổi cách đo |

## 7. Tiêu chí hoàn thành sprint
- [ ] Coverage FE đạt ngưỡng, mọi `RG` pass, test Go và `cargo test` qua ở cả 5 branch
- [ ] R10: gõ chữ trong nhóm Tables → chỉ còn bảng có tên khớp, cây khác không đổi
- [ ] R11: mở tab Objects → thấy mọi bảng của database/schema đang chọn với số dòng, dung lượng, comment
- [ ] R12: Apply điều kiện và sắp xếp → hàng đúng do DB trả; lỗi cú pháp không làm mất hàng đang hiện
- [ ] R14: bấm Detail → modal hiện ghi chú của bản mới
- [ ] R15: đang tải → nút tiến độ trên thanh tiêu đề; tải xong → cài được từ nút đó
- [ ] R1: `tools/erd-gpui-trial/REPORT.md` có số đo, ảnh và kết luận đủ 5 cổng; DLL không đổi vì R1
- [ ] R1: ERD GPUI mượt hơn ERD React ở 2000 bảng, đo hai bên như nhau ở 60 Hz (Q25, Q27, Q29)
- [ ] R1: có exe cạnh app → "View ERD (Rust)" mở cửa sổ với schema thật; không có exe → menu như cũ
- [ ] R1: mọi component dùng chung đã chuyển hoặc có lý do không chuyển trong `COMPONENTS.md`; có cửa sổ mẫu và ảnh cặp đôi
- [ ] R1: giao diện đúng D1–D10 của `plan/erd_gpui_trial.md` ở 2 theme, 3 cỡ; điểm khác frontend có ghi trong báo cáo
- [ ] Mọi case VF `auto-ui` pass; người dùng đã nhận danh sách kiểm tay: VF-APU-05, VF-DOC-02, VF-ERG-02, VF-ERG-03, bộ gõ Việt/Nhật, DPI 100/125/150% và ảnh cặp đôi của R1

## 8. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `CLAUDE.md` §3: Wails `v3.1.0` → `v3.2.0` (Q10 = A). Người dùng tự làm; không agent nào của sprint sửa.
