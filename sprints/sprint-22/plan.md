# Plan sprint-22

- Trạng thái: SẴN SÀNG
- Cập nhật: 2026-12-25 (lịch sử: `plan/history.md`)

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
- UI-1 tới UI-8 (người dùng chốt 2026-12-22, làm ở mongo_documents): UI-1 khe trắng ở thẻ profile; UI-2 ô cỡ chữ editor; UI-3 chữ S3/SQL lệch tâm; UI-4 icon có màu theo loại; UI-5 đường kẻ sidebar chỉ hiện khi rê chuột; UI-6, 7, 8 mọi nút nền đặc, màu theo ý nghĩa.
- UI-14, UI-15 (người dùng, 2026-12-24, mongo_documents): tab đang kéo ở S3, SQL, ERD luôn liền mép dưới như Chrome, dừng ở mép dải; kéo tab hết giật, thả thì trượt vào chỗ.
- UI-16 (người dùng, 2026-12-24, mongo_documents): mọi góc bo trong app theo góc bo của tab.
- R16 "Huỷ SQL" (người dùng, 2026-12-25, mongo_documents, PR #85): huỷ không báo "đã huỷ" khi server đã ghi. Dữ kiện: `investigation/bs-19.md`, log 120, 127.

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
| Parser MongoDB (R4), huỷ PostgreSQL (R3) | Rust | đang ở Rust |
| Profile SQL (R2, R3), cỡ chữ editor (R9) | Go | cấu hình nhẹ |

## 2. Câu hỏi
Câu của branch đã merge (Q1, Q2, Q4, Q5, Q7, Q16–Q18), của sprint-23 (Q8–Q12, Q14, Q15) và của task đã xong (Q6, Q13, Q19–Q25, Q35–Q44): `plan/history.md`; Q18 đã bị UI-5 thay. Q45–Q57 (R16): `plan/sql_cancel.md`.
| # | Câu hỏi | Phương án | Đề xuất | Trả lời | Branch |
|---|---|---|---|---|---|
| Q3 | Nối các branch | chờ merge / tách nối / một branch | A | A: chờ merge từng PR rồi mới làm branch sau | mọi branch |

## 3. Quyết định dùng chung
- Branch sau tách từ `origin/SP-22/release` sau khi PR trước đã merge; orchestrator dừng chờ người dùng merge — căn cứ: Q3.
- Giữ màu mang nghĩa trạng thái (đã kết nối, lỗi, hàng thêm/sửa/xoá) bằng biến Mantine; bỏ gradient, bóng. Ngoài ra chỉ nút (mục 4) và icon theo loại có màu — căn cứ: R1, UI-4, UI-6.
- Rà soát font chạy sau mọi branch đổi UI; tài liệu làm cuối — căn cứ: requirement R7, R8.

## 4. Hợp đồng dùng chung
### Kiểu giao diện (từ design_base, các branch sau dùng)
| Phần tử | Kiểu |
|---|---|
| Mọi nút (từ mongo_documents F7, F8) | nền đặc `variant="filled"` (mặc định của wrapper `Button`, `ActionIcon`), chữ/icon trắng, chỉ đặt `color` |
| `color="green"` | Lưu, Xác nhận (gồm Upload, Import trong modal), Chạy, Commit |
| `color="red"` | Huỷ (bên trái modal), Xoá, dừng |
| `color="blue"` | Thêm, Mở, Kết nối, Tải lại; Tải lên, Tải xuống, Import/Export trên thanh công cụ, Thử kết nối, Tải thêm, Tải bản cập nhật (Q21); chế độ đang bật (Q23) |
| `color="gray"` (mặc định) | nút còn lại: chế độ đang tắt, Expand/Collapse All, copy, reset |
| Hộp xác nhận xoá | Huỷ `gray`, Xoá `red` (Q20) |
| Nút trong modal, Settings | thêm `ds-pill` |
| Thanh công cụ | `ActionIcon` + `tooltip`, trong `Group gap="xs"` |
| Không nền (Q19, Q22) | `ds-quiet`: X đóng tab, modal, drawer, panel, X xoá ô nhập, mũi tên cây, nút cửa sổ. Không ghép `ds-quiet` với `color=` (bị đè) |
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
| 7 | SP-22/mongo_documents | R4, R13, R8 (thanh công cụ Data, bỏ chọn), UI-1–UI-16, TAB-1, 2, nâng dependency | N1–N4, B1, F1–F16 | RG-N2-*, RG-N3-*, RG-N4-*, RG-B1-01, RG-F1-01–RG-F16-01 | [plan](plan/mongo_documents.md) |
| 7 | SP-22/mongo_documents | R16 | N5–N7, B2, F17, F18 | RG-N5-* tới RG-N7-*, RG-B2-*, RG-F17-*, RG-F18-01 | [hợp đồng, Rust](plan/sql_cancel.md), [Go, FE](plan/sql_cancel_app.md) |
| 8 | SP-22/layout_audit | R8 (rà soát), R1 (3 cỡ, 7 ngôn ngữ) | F1, F2 | RG-F2-01 | [plan](plan/layout_audit.md) |
| 9 | SP-22/user_docs | R7 | F1–F3 | không có | [plan](plan/user_docs.md) |

## 6. Rủi ro
| # | Rủi ro | Mức độ (low/medium/high/critical) | Cách giảm thiểu |
|---|---|---|---|
| 1 | Sprint có 62 task, vượt mức 10 | medium | Người dùng đã duyệt 9 branch, mỗi branch merge riêng |
| 3 | Cuộn Tree 10.000 document chưa đo ở WebView2 | low | F10 đạt ngưỡng ở Chromium |
| 4 | Wails 3.2.0 và dependency mới (Go, Rust, FE) làm hỏng ngầm | medium | mongo_documents B1, verify 3 lớp |
| 5 | Test ổn định phụ thuộc Docker Desktop (VF-TDC-06, VF-SEH-05) | medium | Khởi động lại Docker trước khi chạy; lỗi hạ tầng ghi riêng |
| 6 | Hộp thoại Open/Save native, bộ gõ Windows giữ Ctrl+Space, font không có trên máy | low | Ghi "chưa kiểm" và đưa vào danh sách test tay |
| 7 | Sprint-23 thêm UI sau khi đã rà soát chữ và chụp ảnh | low | Plan ba branch đã ghi phần rà soát và tài liệu phải bổ sung |
| 9 | Đổi màu nút toàn app làm spec Playwright của branch đã merge (VF-DSB-05, 06, 08, VF-DSW-07, VF-SET-05) hỏng nếu chạy lại tay | medium | Không spec nào tự chạy lại; VF-MGD-09, 12 kiểm kiểu mới |
| 10 | Kéo tab giật, và trang sập ở lượt kéo dài thứ 13 (Edge ẩn, log 084), chưa kiểm ở WebView2 | medium | Người dùng kiểm tay app desktop sau F15 (Q40); còn bị thì investigator đo trên WebView2 |
| 11 | R16: ngắt kết nối, thoát app khi câu SQL đang chạy mất tới 5 s; hạn tắt app của Wails chưa xác minh | medium | Hạn chung một lần cho cả request; người dùng kiểm tay thoát app khi `WAITFOR` đang chạy |
| 12 | R16 đổi đường huỷ của cả 6 driver trong một PR đã lớn | high | N5 → N6 → N7 nối tiếp, mỗi task có `RG` "câu kế tiếp chạy được" |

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
- [ ] UI-1 tới UI-16, TAB-1, TAB-2: VF-MGD-09 tới 18 đạt; người dùng kiểm tay UI-14, UI-15, UI-16 trên desktop
- [ ] R16: huỷ ở 6 driver báo khớp dữ liệu trên server (trừ khi quá 5 s không trả lời); VF-MGD-19 tới 23 đạt

## 8. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- `docs/conventions/frontend-ui.md` (người dùng đã đồng ý thêm luật màu; dán được ngay):
  - Dòng 20, thêm cuối câu: "nút nền đặc nhiều màu theo ý nghĩa, icon màu theo loại".
  - Dòng 24: "Màu nhấn `--ds-accent`; màu khác chỉ dùng cho nút, icon theo loại và trạng thái; không đổ bóng, không gradient; độ đậm 400 hoặc 600."
  - Dòng 25: "Mọi nút nền đặc (`variant="filled"`), màu theo ý nghĩa: `green` Lưu/Xác nhận/Chạy; `red` Huỷ/Xoá; `blue` Thêm/Mở/Kết nối/Thử kết nối/Tải lại/Tải thêm/Tải lên/Tải xuống/Import/Export trên thanh công cụ và chế độ đang bật; `gray` (mặc định) nút còn lại, chế độ đang tắt. Hộp xác nhận xoá: Huỷ `gray`, Xoá `red`. Nút trong modal thêm `ds-pill`, Huỷ bên trái. Thanh công cụ: `ActionIcon`, `Group gap="xs"`. Không nền (`ds-quiet`) chỉ cho X đóng (tab, modal, drawer, panel), X xoá ô nhập, mũi tên cây, nút cửa sổ. Chữ/icon trên nền ≥ 4,5:1."
  - Dòng 27, thay vế cuối: "icon cây, bucket, thư mục dùng `--ds-kind-*`, chữ giữ màu thường; không có màu trang trí nào khác."
- `CLAUDE.md` §3: Wails `v3.1.0` → `v3.2.0` (chưa được duyệt).
- `docs/conventions/rust.md` dòng 18, 37 (chưa được duyệt): R16 đổi `execute` bị huỷ từ lỗi `cancelled` sang `ok` với mã từng câu `cancelled`, `notRun`; lỗi `cancelled` chỉ còn cho request khác.
- `.claude/skills/design/SKILL.md` 287, 491, 501 nói khác: không cần sửa.
- `docs/conventions/process.md` dòng 10 ("không chờ PR trước merge"): Q3 là ngoại lệ riêng của sprint-22, không sửa file.
