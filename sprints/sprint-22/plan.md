# Plan sprint-22

- Trạng thái: SẴN SÀNG
- Cập nhật: 2026-12-21 (lịch sử: `plan/history.md`)

## 0. Tóm tắt yêu cầu
- R1: cửa sổ chính theo `design.css` như ERD, chỉ đổi giao diện.
- R2: Import/Export profile SQL chạy thật.
- R3: 5 lỗi người dùng gặp (giới hạn tab S3, server không mật khẩu, `1024.00 KiB`, toast đôi ERD, issuer URL có `\`); thêm lỗi mất yêu cầu huỷ PostgreSQL (người dùng chốt 2026-12-17).
- R4: 4 lỗi nội bộ MongoDB (Q10, Q11, C1, P1 của sprint-21).
- R5: test chập chờn FE, Rust (thêm `postgres.rs`, người dùng chốt 2026-12-17), Playwright.
- R6: dọn code chết và config.
- R7: README, hướng dẫn, ảnh, PDF, CHANGELOG.
- R8: 7 lỗi bổ sung và rà soát tràn chữ 11 font × 7 ngôn ngữ × 3 cỡ.
- R9: cỡ chữ editor, nút encoding sang trái.
- R13: Expand All, Collapse All cho document MongoDB.

Chuyển sang sprint-23 (người dùng chốt 2026-12-17), không làm ở sprint này:
- R12: Filter & Sort ở tab Data ([plan/data_filter_sort.md](plan/data_filter_sort.md)).
- R10: ô lọc bảng trên cây; R11: màn hình Objects ([plan/db_objects.md](plan/db_objects.md)).
- R14: modal chi tiết bản cập nhật; R15: nút tiến độ trên thanh tiêu đề ([plan/app_update.md](plan/app_update.md)).

## 1. Hiện trạng dùng chung
- Nhiều yêu cầu cùng sửa `TableDataView.tsx`, `MongoDocumentView.tsx`, `SqlTabActionBar.tsx`, `DbProfiles.tsx`, `MainLayout.tsx` (`investigation.md` §15), nên các branch chạy nối tiếp.
- Số dòng trong plan tính theo commit `31a8f362`. Branch trước làm lệch dòng: tìm theo tên symbol.

### Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|
| RAM `insertMany`, lỗi kèm vị trí (R4) | Rust | parser đang ở Rust |
| Gửi lại yêu cầu huỷ PostgreSQL (R3) | Rust | driver ở Rust |
| Export/Import profile SQL (R2), cờ không mật khẩu (R3), cỡ chữ editor (R9) | Go | cấu hình nhẹ, dùng lại module có sẵn |

## 2. Câu hỏi
Không còn câu mở. Người dùng trả lời Q1–Q16 ngày 2026-12-17, Q17, Q18 ngày 2026-12-21. Câu ghi "sprint-23" giữ câu trả lời để dùng khi làm các yêu cầu đã chuyển.

| # | Câu hỏi | Phương án | Đề xuất | Trả lời | Branch |
|---|---|---|---|---|---|
| Q1 | Màu thanh tiêu đề | đen / xám nhạt / xanh | A | A: đen, nút trung tính, nút đóng đỏ khi rê chuột | design_base |
| Q2 | Màu profile trên thẻ | vạch trái / tô cả thẻ | A | A: vạch trái, nền trung tính | design_workspaces |
| Q3 | Nối các branch | chờ merge / tách nối / một branch | A | A: chờ merge từng PR rồi mới làm branch sau | mọi branch |
| Q4 | Server không cần mật khẩu | nhớ / luôn thử / ô chọn | A | A: nhớ sau lần kết nối thành công đầu tiên với mật khẩu trống | user_bugs |
| Q5 | Ctrl+E khi chưa kết nối | toast / im lặng / tự kết nối | A | A: chặn và báo toast | sql_editor_tools |
| Q6 | Click lại hàng đang chọn | bỏ chọn / giữ | A | A: bỏ chọn ở lưới SQL, Mongo Grid, Tree | mongo_documents |
| Q7 | Chỉnh cỡ chữ editor | phím, lăn, nút / phím, lăn / Settings | A | A: phím tắt, Ctrl+lăn chuột, nút; 8–32px, nhớ lại | sql_editor_tools |
| Q8 | Khi nào hiện ô lọc cây | luôn / từ 20 bảng | A | A: luôn hiện khi mở nhóm | sprint-23 (db_objects) |
| Q9 | Vị trí Objects | tab cố định / tự chuyển / mỗi DB một tab | A | A: một tab cố định, không tự chuyển | sprint-23 (db_objects) |
| Q10 | Cột của Objects | thêm dung lượng / 3 cột / thêm engine, ngày | A | A: thêm dung lượng | sprint-23 (db_objects) |
| Q11 | Bảng không có số ước lượng | `—` bấm để đếm / chỉ `—` | A | A: bấm `—` đếm đúng bảng đó, huỷ được | sprint-23 (db_objects) |
| Q12 | Nhập Filter & Sort cho DB SQL | Builder / gõ WHERE / cả hai | A | C: cả hai, có nút chuyển | sprint-23 (data_filter_sort) |
| Q13 | Expand All với document tải sau | cũng mở / chỉ đã tải | A | A: cũng mở tới khi Collapse All | mongo_documents |
| Q14 | Nút View on GitHub | vào Detail / ở Settings | A | A: chuyển vào modal Detail | sprint-23 (app_update) |
| Q15 | Toast cập nhật | bỏ tiến độ / giữ cả / bỏ cả | A | A: bỏ toast tiến độ, giữ toast sẵn sàng | sprint-23 (app_update) |
| Q16 | Huỷ câu PostgreSQL vẫn không được sau khi gửi lại khoảng 10 giây, người dùng chạy lệnh khác | A: lệnh đó báo lỗi, giữ kết nối<br>B: chờ tới khi câu cũ xong<br>C: thay kết nối mới, mất transaction | A | A: báo lỗi, giữ kết nối | user_bugs |
| Q17 | Môi trường đo cuộn lưới 10.000 hàng (F4) | A: WebView2, dự phòng Chromium<br>B: chỉ WebView2<br>C: chỉ Chromium web<br>D: bỏ đo số | A | A | design_workspaces |
| Q18 | Dải chia sidebar/vùng tab SQL 2px trắng, khó thấy (không phải hồi quy) | A: làm rõ trong branch này<br>B: để sprint sau | A | A | design_workspaces |

## 3. Quyết định dùng chung
- Branch sau tách từ `origin/SP-22/release` sau khi PR trước đã merge; orchestrator dừng chờ người dùng merge — căn cứ: Q3.
- Giữ màu mang nghĩa trạng thái (đã kết nối, lỗi, hàng thêm/sửa/xoá) bằng biến Mantine; bỏ gradient, bóng, màu trang trí — căn cứ: `frontend.md` mục thiết kế, R1.
- Rà soát font chạy sau mọi branch đổi UI; tài liệu làm cuối — căn cứ: requirement R7, R8.

## 4. Hợp đồng dùng chung
### Kiểu giao diện (từ design_base, các branch sau dùng)
| Phần tử | Kiểu |
|---|---|
| Nút chính trong modal | `Button className="ds-pill"` `variant="filled"`, bên phải |
| Nút Huỷ, Đóng trong modal | `ds-pill` `variant="outline"`, bên trái, không đỏ |
| Nút xác nhận phá huỷ | `ds-pill` `variant="filled"` `color="red"` |
| Nút phụ trong modal, Settings | `ds-pill` `variant="outline"` |
| Thanh công cụ | `ActionIcon` mặc định (light) + `tooltip`, trong `Group gap="xs"`; nút xoá `color="red"` |
| Nút icon ở chỗ khác (thanh tiêu đề, ô nhập, dải tab, hàng danh sách, nút đóng) | `ds-quiet`; nút bỏ file/xoá trong hàng hoặc ô nhập thêm `data-danger` (màu `--ds-danger`, có từ design_workspaces). Không ghép `ds-quiet` với `color=` của Mantine (bị đè) |
| Footer modal | `<Group p="0.5rem" justify="space-between" wrap="nowrap">` |
| Header modal | `ModalHeader` (`components/modals/header/ModalHeader.tsx`): `title`, `icon?`, `onClose`, `closeDisabled?`, `hideClose?` |
| Trạng thái rỗng, lỗi | `EmptyState` (`components/display/EmptyState.tsx`): `text`, `kind?: 'empty' \| 'error'`; có từ design_workspaces |
| Màu | token `--ds-*`, biến Mantine, class `.ds-*`; chỉ màu profile là dữ liệu |
| Chiều cao hàng ảo | 88, 68, 32, 28 và `TAB_HEIGHT` không đổi |

## 5. Branch (làm lần lượt theo thứ tự này)
| # | Branch | Yêu cầu | Task | RG | File plan |
|---|---|---|---|---|---|
| 1 | SP-22/cleanup_stable_tests | R5, R6 | N1, N2, N3, B1, F1, F2 | RG-N1-*, RG-F1-01 | [plan](plan/cleanup_stable_tests.md) |
| 2 | SP-22/design_base | R1 (nền, modal), R8 (tiêu đề modal, nút lịch sử) | F1–F6 | RG-F1-01 tới RG-F5-01 | [plan](plan/design_base.md) |
| 3 | SP-22/design_workspaces | R1 (S3, SQL, lưới) | F1–F6 | RG-F2-01 tới RG-F6-01 | [plan](plan/design_workspaces.md) |
| 4 | SP-22/user_bugs | R3 | N1, B1, F1, F2 | RG-N1-*, RG-B1-*, RG-F1-01, RG-F2-* | [plan](plan/user_bugs.md) |
| 5 | SP-22/sql_profile_transfer | R2, R6 (`notifyNoBackend`) | B1, B2, F1, F2 | RG-B1-*, RG-B2-01, RG-F1-01 | [plan](plan/sql_profile_transfer.md) |
| 6 | SP-22/sql_editor_tools | R8 (Run, ô chọn DB, Ctrl+Space), R9 | B1, F1–F3 | RG-B1-*, RG-F1-* tới RG-F3-* | [plan](plan/sql_editor_tools.md) |
| 7 | SP-22/mongo_documents | R4, R13, R8 (thanh công cụ Data, bỏ chọn) | N1, N2, F1–F3 | RG-N2-*, RG-F1-01 tới RG-F3-* | [plan](plan/mongo_documents.md) |
| 8 | SP-22/layout_audit | R8 (rà soát), R1 (3 cỡ, 7 ngôn ngữ) | F1, F2 | RG-F2-01 | [plan](plan/layout_audit.md) |
| 9 | SP-22/user_docs | R7 | F1–F3 | không có | [plan](plan/user_docs.md) |

## 6. Rủi ro
| # | Rủi ro | Mức độ (low/medium/high/critical) | Cách giảm thiểu |
|---|---|---|---|
| 1 | Sprint có 39 task, vượt mức 10 | medium | Người dùng đã duyệt 9 branch; mỗi branch merge riêng nên dừng được sau bất kỳ branch nào |
| 2 | `frontend.md` chưa cập nhật khi code R1 | high | Người dùng dán `logs/frontend-md-thay-the.md` trước design_base; chưa dán thì không bắt đầu |
| 3 | Mở hết 10.000 document làm giật | medium | Ngưỡng đo ghi trong plan mongo_documents, số đo vào log |
| 4 | RAM `insertMany` không xuống mức đích 200 MB | medium | Đo mốc trước khi sửa; không đạt thì báo planner kèm số đo |
| 5 | Test ổn định phụ thuộc Docker Desktop (VF-TDC-06, VF-SEH-05) | medium | Khởi động lại Docker trước khi chạy; lỗi hạ tầng ghi riêng |
| 6 | Hộp thoại Open/Save native, bộ gõ Windows giữ Ctrl+Space, font không có trên máy | low | Ghi "chưa kiểm" và đưa vào danh sách test tay |
| 7 | Sprint-23 thêm UI sau khi đã rà soát chữ và chụp ảnh | low | Plan ba branch đã ghi phần rà soát và tài liệu phải bổ sung |
| 8 | Sửa đường huỷ PostgreSQL làm huỷ nhầm câu kế tiếp | high | Chỉ gửi lại khi connection chưa rảnh; test proxy và `postgres_cancel_race` chạy 10 lần |

## 7. Tiêu chí hoàn thành sprint
- [ ] Coverage FE đạt ngưỡng, mọi `RG` pass, test hồi quy Go (tạm) và `cargo test` qua
- [ ] R1: S3, SQL, ERD cùng kiểu ở 2 theme, 3 cỡ; cuộn danh sách lớn không chậm hơn trước
- [ ] R2: xuất profile SQL rồi nhập lại → kết nối được; file S3 và SQL không nhập lẫn
- [ ] R3: 5 lỗi không còn tái hiện; huỷ câu PostgreSQL bị mất thì lệnh kế không treo
- [ ] R4: 4 lỗi đã sửa, có số đo RAM trước và sau
- [ ] R5: mỗi test nêu trong yêu cầu và `postgres.rs` đạt 10 lần liên tiếp khi máy tải nặng
- [ ] R6: `knip` không còn gợi ý, `s3b-check verify` đạt
- [ ] R7: 7 bộ tài liệu khớp app
- [ ] R8: 7 lỗi đã sửa, script rà soát báo 0 lỗi
- [ ] R9: đổi cỡ chữ editor không mất nội dung, mở lại app vẫn nhớ
- [ ] R13: mở và thu gọn toàn bộ 10.000 document không treo

## 8. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `docs/conventions/frontend.md` dòng 34, 46, 48–50, 52, 57–59: thay bằng đoạn trong `logs/frontend-md-thay-the.md` trước branch design_base.
- `docs/conventions/frontend-ui.md` dòng 24: nên thêm biến thể `ds-quiet` + `data-danger` cho nút bỏ/xoá trong hàng hoặc ô nhập (bổ sung, không trái quy ước).
- `docs/conventions/process.md` dòng 10 ("không chờ PR trước merge"): Q3 là ngoại lệ riêng của sprint-22, không sửa file.
