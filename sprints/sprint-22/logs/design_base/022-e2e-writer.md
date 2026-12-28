# e2e-writer — SP-22/design_base — VF-DSB-05 — vòng 7 — 2026-12-18
- Trạng thái: XONG
- Phản hồi log: `sprints/sprint-22/logs/design_base/021-verifier.md`
- Tiếp tục từ: `sprints/sprint-22/logs/design_base/021-verifier.md`

## Cần xử lý
không có

## Kết quả
- VF-DSB-05: Access key được định vị bằng role textbox và nhãn i18n với `exact: false`, khớp dấu bắt buộc `*`.
- Đã kiểm tra các trường helper điền trong `ConnectModal`: Endpoint có dấu bắt buộc khi chọn MinIO và đã dùng selector role/nhãn không exact; Access key luôn có dấu bắt buộc; profile name không đánh dấu bắt buộc. Secret key dùng `withAsterisk={secretRequired}`; ở flow tạo profile của helper, trường này không bắt buộc nên giữ locator hiện tại.
- Không ghi giá trị credential/endpoint; không sửa production code hoặc `scenario.md`.
- `bunx biome check sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- `bunx oxlint sprints/sprint-22/verify/design_base/verify.spec.mts`: thoát 0, sạch.
- Không chạy Playwright hoặc verifier theo yêu cầu.
