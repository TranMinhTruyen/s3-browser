# 037 verifier, design_workspaces (chạy lại VF-DSW-04 và 07)

FE không đổi (fe=75e320aa9e94). Docker test-env đang healthy, `bun run e2e:build` xong, chạy `playwright test -g "VF-DSW-04|VF-DSW-07"` (2 lần, lần 2 lấy annotation qua reporter json).

## VF-DSW-04: KHÔNG ĐẠT (spec)
B1 hai theme đạt. Q2: separator được chọn là Divider rộng nhất, không phải dải editor/kết quả.
- Sáng: `{"aria":"horizontal","width":1563.48,"height":1,"x":347,"y":137,"bg":"rgba(0, 0, 0, 0)","borderTop":"1px","borderBottom":"0px","borderTopColor":"rgb(224, 224, 224)","hairline":"rgb(224, 224, 224)","editorBg":"rgb(255, 255, 255)","thumbs":0}`
- Tối: cùng kích thước, `borderTopColor` rgb(66, 66, 69) = hairline, `editorBg` rgb(39, 39, 41).
- Dải thật nằm quanh y≈697 (có chấm kéo) nhưng chưa được đo. Sửa: e2e-writer.

## VF-DSW-07: KHÔNG ĐẠT (spec)
Lần đo đầu (sáng, SQL) lỗi "không có separator tall đang hiện": ảnh lỗi còn spinner tải, spec không chờ. Không có số đo Q18 nào (SQL/S3, hai theme). Sửa: e2e-writer (chờ dải sidebar hiện trước `pickSeparator`).

Case 01, 02, 03, 05, 06 giữ nguyên kết quả ở 034. Bảng scenario.md đã cập nhật dòng 04, 07.
