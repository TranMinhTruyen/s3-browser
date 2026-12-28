# 009 verifier — design_workspaces
Trạng thái: FAIL (Verify Playwright)

## s3b-check verify (lớp fe)
- tsc, oxlint, biome, knip, vitest (243 file, 5661 test), console sạch, coverage 28 file: PASS.
- "Test cũ không bị sửa": CẢNH BÁO 6 file, đều nằm trong "Test cũ được phép sửa theo plan" (tintedColor.test.ts xoá, ConnectionProfileItem, ConnectionProfiles, sqlEditorTheme, DbProfileItem, DbTreeRow) -> PASS.
- Không còn `tintedColor` trong frontend/src. Grep F5 chỉ còn `boxShadow: 'none'`, `box-shadow: none`, `withShadow={false}`, hằng `DEFAULT_PROFILE_COLOR` (đều hợp lệ).
- RG: dùng test sẵn có + RG-F3-03 đã có trong UploadPickerModal.test.tsx; vitest toàn bộ PASS.

## Đo cuộn F4 (Chromium web, KHÔNG phải WebView2)
- Fixture desktop không chạy được: không có script `e2e:desktop-build` trong package.json, README test-env không có mục "Desktop e2e" (exe portable/dll) -> không đo WebView2.
- Bản trước: ef5dfa70 qua `git archive`, build server portable ở thư mục tạm; bản sau: cây làm việc. Cùng Chromium bundled Playwright, 1920x1080, theme sáng, cỡ mặc định.
- Dữ liệu: SQLite 25 cột x 10.000 hàng, `SELECT *`, cuộn 60px mỗi rAF trong 5s, 3 lần mỗi bản.
- Trước: FPS 60.0/60.0/60.0, khung dài nhất 16.8/16.8/16.8 ms. Sau: giống hệt. Trung vị FPS sau = 100% trước, khung dài nhất = 100%: đạt ngưỡng. Lưu ý: Chromium chặn ở 60 FPS (vsync) nên phép đo không phân biệt được chênh lệch nhỏ.
- File: frontend/e2e/.run/perf/result-before.json, result-after.json.

## Verify Playwright
- Build `bun run e2e:build`, MinIO/DB test-env đã chạy.
- VF-DSW-01 KHÔNG ĐẠT: verify.spec.mts:198-203 evaluate `s3Card` sau khi tạo profile SQL (chế độ SQL đã đổi, thẻ S3 không còn trên DOM) -> timeout 120s. Sửa: e2e-writer.
- VF-DSW-02..06 BLOCKED: phụ thuộc profile do 01 tạo; chạy lại bằng `-g` thì profile không còn (app trống mỗi lần chạy). VF-DSW-02 còn thiếu bước mở hai drawer.
