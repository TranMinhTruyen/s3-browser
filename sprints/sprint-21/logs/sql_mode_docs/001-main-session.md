# 001 session chính: release notes từ CHANGELOG

- Yêu cầu: "What's Changed" trên GitHub Releases quá chung chung (người dùng, 2026-12-16).
- Sửa: `.github/scripts/release-notes.sh` (mới), `pre-release.yml`, `release.yml` dùng `--notes-file`; `docs/conventions/release.md` bước 17.1b, 17.2, 21; `docs/conventions/frontend.md` (nút thanh công cụ).
- Chạy thử script: 1.1.0-beta.20 và 1.0.1 ra đủ nội dung; 1.1.0-beta.21 và 1.0 (chưa có mục) báo lỗi, exit 1. YAML hợp lệ. Chưa chạy trên GitHub Actions (chỉ chạy khi có push vào staging/master).
- Việc mở: `.claude/agents/git-flow.md` chưa cho add `CHANGELOG*.md` (agent không được sửa).

## Cập nhật: đồng bộ Playwright (người dùng yêu cầu 2026-12-16)
- Nguyên nhân ảnh sai kích thước: `docs/scripts/shots.mjs` đặt cứng 1280x800, `frontend/playwright.config.ts` dùng 1920x1080.
- Tạo `frontend/e2e/pageOptions.ts`, cả hai nơi import; docs nâng `playwright` 1.65.0 → 1.66.0 cho khớp frontend.
- Kiểm: `playwright test --list` nạp config được (16 test), tsc e2e, biome, oxlint đạt; Node 22.22 import được file `.ts`.
- Chụp lại toàn bộ 44 ảnh x 7 ngôn ngữ: giao agent D1.

## Cập nhật: ảnh, ru/de và PDF xong (2026-12-16)
- Ảnh tài liệu và ảnh verify dùng chung cả khung chú thích: `drawAnnotations` export từ `frontend/e2e/annotate.ts`, `shots.mjs` import lại (bỏ bản riêng).
- `shots.mjs` chạy hết 7 ngôn ngữ: 308 ảnh (44 mỗi ngôn ngữ), tất cả 1920x1080, không lỗi (RG-D1-01). File demo upload giảm 1500 → 400 MB vì server mode có WriteTimeout 30 s.
- User guide ru, de viết xong chương 11; 7 bản cùng số mục, bảng, ảnh.
- PDF: dựng lại 7 bản, đã xem trang mẫu en, de, ru, ja. Lỗi tìm được: `**...**` sát chữ CJK không thành in đậm (ja dòng 552, zh-CN và zh-TW dòng 107, 334), đã sửa, quét lại 28 file md không còn, dựng lại PDF.
- Bước tiếp: verifier, code-reviewer.
