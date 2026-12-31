# Plan SP-NN/<slug> (R1)

- Câu trả lời liên quan: Q1=A, Q3=B
- Hợp đồng dùng chung cần đọc thêm: `plan.md` mục 4 (<phần nào>) | không có

## Thứ tự chạy
- Tuần tự toàn bộ: N → rust-tester → B → sinh bindings (và sqlc nếu có) → go-tester → F → react-tester
- Hoặc theo nhóm:
  - Nhóm 1 (song song): N1 (rust-native → rust-tester) ‖ F1 (react-frontend → react-tester) — không đụng nhau vì: ...
  - Nhóm 2 (tuần tự): B1 → sinh bindings → go-tester → F2 → react-tester

## Hiện trạng và bảng tác động
- [file.go:42](internal/...) ...

| Symbol bị sửa | Vị trí | Loại thay đổi | Rủi ro | RG | Nơi gọi / test (mục của investigation) |
|---|---|---|---|---|---|

(hoặc: Không chạm chức năng cũ — căn cứ: ...)

## Quyết định kỹ thuật
- <quyết định> — căn cứ: ...

## Hợp đồng giữa các lớp
### Rust ↔ Go
### Go ↔ Frontend (binding, model, event)
### Message code mới
| Mã | Loại | Nội dung en | Params |
|---|---|---|---|
### Key i18n mới
| Namespace | Key | en | Placeholder |
|---|---|---|---|
### Migration / query

## Task
(Chỉ khi plan sắp vượt 25 KB, `planning.md` §Plan lớn: bỏ các mục "Task ..." và "Case mới" bên dưới, phần riêng của mỗi task sang `plan/<slug>/<mã>.md` theo `plan-task.md`; "Hợp đồng giữa các lớp" ở trên chỉ giữ phần ≥ 2 task dùng.)

| Mã | Tên | File task | Tester | Phụ thuộc |
|---|---|---|---|---|
| N1 | ... | [plan/<slug>/N1.md](<slug>/N1.md) | rust-tester | không |

## Task native (rust-native)
### N1: <tên> (R1)
- Mục tiêu / File / Bước thực hiện / Dùng lại / Hiệu năng / Hành vi cũ phải giữ / Không được làm / Phụ thuộc / Tiêu chí xong

## Task backend (go-backend)
### B1: <tên> (R1)
- ...
- Cần sinh lại bindings: có/không | sqlc: có/không

## Task frontend (react-frontend)
### F1: <tên> (R1)
- ...

## Task UI Rust (rust-ui)
### U1: <tên> (R1)
- Thư viện: egui | GPUI Kit. Crate: <thư mục ngoài rust/>
- ... (Tester: rust-tester)

## Test
### Case mới
| Task | Tester | File / hàm cần test | Case cần phủ (input → mong đợi) |
|---|---|---|---|

### Test hồi quy
| Mã | Tester | Đối tượng (qua nơi gọi) | Chuẩn bị | Thao tác (hành vi cũ) | Mong đợi cũ |
|---|---|---|---|---|---|
| RG-B1-01 | go-tester | ... | ... | ... | ... |

- Test cũ phải pass nguyên trạng: ...
- Test cũ được phép sửa theo plan: <file>: <case> cũ → mới (theo Rx/Qx) | không có

## Checklist verifier
- [ ] coverage include: ...

## Verify Playwright
| Case | Yêu cầu | Thao tác chính → kết quả phải thấy | Cách chạy | Docker profile |
|---|---|---|---|---|
| VF-<MÃ>-01 | R1 | ... | auto-ui | `db` / không cần |

## Checklist review
- [ ] bất biến: ...
- [ ] không được đổi: ...

## Tiêu chí xong của branch
- [ ] <thao tác → kết quả>
