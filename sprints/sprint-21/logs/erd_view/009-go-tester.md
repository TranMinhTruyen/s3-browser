# go-tester — SP-21/erd_view — font sf-pro (sửa nhỏ) — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
Không có. Ghi chú: Go không có hàm "Reset"; reset là `defaultSettings()` (Font = "sf-pro"), đã kiểm.
## Kết quả
- go test ./internal/modules/setting: PASS (coverage package 35.1%), go vet sạch.
- Test tạm `font_tmp_test.go` (đã xoá, git status không còn *_test.go), dùng AppData tạm + Module thật:
  - TestFontDefaultNoFile: không file -> Font "sf-pro"; defaultSettings "sf-pro".
  - TestFontFromFile: nunito, roboto, sf-pro giữ nguyên; font lạ/rỗng -> "sf-pro"; theme/language/size giữ nguyên.
  - TestFontSave: mọi font trong `fonts` (11) lưu được và đọc lại đúng; "comic" bị từ chối (STE004), file không đổi; validate trả lỗi.
  - TestFontsMatchFrontend: tập key `fonts` Go == key FONT_STACKS trong settingConst.ts (11 key).
## Tiến độ
- Viết, chạy, xoá test: PASS.
<!-- end -->
