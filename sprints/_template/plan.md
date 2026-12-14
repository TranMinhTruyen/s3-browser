# Plan sprint-NN

- Trạng thái: CHỜ TRẢ LỜI | SẴN SÀNG
- Cập nhật: YYYY-MM-DD (lịch sử: `plan/history.md`)

## 0. Tóm tắt yêu cầu
- R1: ...

## 1. Hiện trạng dùng chung
- [file.go:42](internal/...) ... (chỉ điều từ 2 branch trở lên dựa vào; phần riêng nằm ở file branch)

### Chọn Go/Rust
| Chức năng | Lớp | Lý do |
|---|---|---|

## 2. Câu hỏi
| # | Câu hỏi | Phương án | Đề xuất | Trả lời | Branch |
|---|---|---|---|---|---|
| Q1 | ... | A: ...<br>B: ... | A | (chờ người dùng) | <slug> |

## 3. Quyết định dùng chung
- <quyết định> — căn cứ: <CLAUDE.md / docs/conventions/<file> mục / file:dòng / memory>

## 4. Hợp đồng dùng chung
(chỉ phần từ 2 branch trở lên dùng: method, model, message code, key i18n; không có thì bỏ mục)

## 5. Branch (làm lần lượt theo thứ tự này)
| Branch | Yêu cầu | Task | RG | File plan |
|---|---|---|---|---|
| SP-NN/<slug> | R1 | N1, B1, F1 | RG-B1-01 | [plan/<slug>.md](plan/<slug>.md) |

## 6. Rủi ro
| # | Rủi ro | Mức độ (low/medium/high/critical) | Cách giảm thiểu |
|---|---|---|---|

## 7. Tiêu chí hoàn thành sprint
- [ ] Coverage FE đạt ngưỡng, mọi `RG` pass, test hồi quy Go (tạm) và `cargo test` qua
- [ ] R1: <thao tác → kết quả mong đợi>

## 8. Lệch `CLAUDE.md` / `docs/conventions/` cần người dùng cập nhật
- (không có)
