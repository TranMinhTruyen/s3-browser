# 017-verifier (dở, cập nhật dần)
- s3b-check verify (--require-db): ĐẠT. vitest 5691 pass, coverage FE 7 file đạt, cargo test 291s PASS, go test/vet/lint PASS. CẢNH BÁO "Test cũ không bị sửa": stringUtils.test.ts, ErdPickers.test.tsx, rust/tests/unit/drivers/actor.rs đều nằm trong "Test cũ được phép sửa" -> PASS.
- go test -tags portable ./internal/modules/db/...: ok. Binding `noPassword` có trong frontend/bindings/S3Browser/models/db/models.ts.
- RG-N1-01..03 (001-rust-tester), RG-B1-01..03 (002-go-tester): có, pass.
- Đang chạy cancel_lost/cancel_race x10 (xong 2 vòng đầu đạt).
- cancel_lost + cancel_race x10 với S3B_REQUIRE_DB=1: 10/10 đạt (7 + 11 test mỗi vòng).
- Playwright (3 đạt, 3 không): 02, 03, 06 ĐẠT. 01 KHÔNG ĐẠT: toast/100 tab chưa kết luận do fixture "console must stay clean" thấy 20 lỗi SVG `<rect>/<line>/<polygon>` Infinity/NaN (không có trong src, từ lib khi 100 tab) -> react-frontend điều tra. 04 KHÔNG ĐẠT: sau bấm tab.add ở cửa sổ ERD chỉ có 1 tab (mong 2) tại verify.spec.mts:218 -> e2e-writer (hoặc planner nếu không tái hiện). 05 KHÔNG ĐẠT: form uncontrolled, không validate khi blur nên issuer không có aria-invalid (ảnh test-failed-1.png) -> e2e-writer: submit rồi mới kiểm lỗi; hoặc react-frontend nếu plan đòi lỗi ngay khi blur.
- scenario.md không có bảng kết quả (`| ID | Kết quả`) nên không Edit được; không tạo mới.
- Đã dừng container s3b-vf-mongo-open (đã chạy sẵn từ trước khi tôi bắt đầu).
Kết luận: KHÔNG ĐẠT.
