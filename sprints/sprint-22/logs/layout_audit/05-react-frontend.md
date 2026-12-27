# react-frontend — SP-22/layout_audit — F2 — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/04-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
- e2e-writer: nhóm `s3` vẫn FAIL do S1 (bucket-drawer, object-drawer) và S2 (progress-window); 7 test `large@1024x700/erd` vẫn chưa có kết quả (S3). Các màn này chưa được đo.
- orchestrator: `s3b-check verify --only fe` FAIL ở biome vì `frontend/tsconfig.json` đã bị đổi trước lượt này (không phải tôi sửa, tôi không đụng). Cần quyết định giữ hay bỏ thay đổi đó.
- react-tester (RG-F2-01): `S3Workspace`, `SqlWorkspace`, `ConnectionProfileItem`, `DbProfileItem`, `SearchInput`, `TabActionBar`, `FindReplacePanel`, `SettingModal`, `BucketItem`.

## Thiết kế
- F2: `S3Workspace`, `SqlWorkspace` (sửa) — vào: pane navbar 18%; ra: thêm `miw="15rem"`; lỗi: không có.
  Vì sao: cửa sổ hẹp ở cỡ lớn, 18% không đủ cho thẻ, hàng nút và cây (L1, L3, L4); Ước lượng: +4 dòng, 0 hàm mới.
- F2: `.provider`, `ConnectionProfileItem`, `DbProfileItem` (sửa) — vào: provider + badge một hàng; ra: provider giữ ≥ 3ch, badge chỉ cắt khi hết chỗ và có `title`; lỗi: không có.
  Vì sao: nới pane thêm nữa sẽ lấy chỗ của nội dung, sửa flex đủ cho L2; Ước lượng: +10 dòng, 0 hàm mới.
- F2: `TabActionBar`, `SearchInput` (sửa) — vào: thanh công cụ có 3 nút chọn nhiều; ra: ô tìm và ô chọn profile co lại, nút không xuống dòng; lỗi: không có.
  Vì sao: L5; Ước lượng: +5 dòng, 0 hàm mới.
- F2: `FindReplacePanel`, `SettingModal`, menu của `BucketItem` (sửa) — ra: rộng theo nội dung (`miw`, `size="40rem"`, `max-content`); lỗi: không có.
  Vì sao: L6–L9; Ước lượng: +0 dòng, 0 hàm mới.
- F2: dòng ngày tạo của `BucketItem` (sửa) — ra: một dòng, cắt bằng ba chấm, có `title`; lỗi: không có.
  Vì sao: đo lại thấy pane rộng hơn làm dòng ngày xuống dòng và đẩy tên bucket ra khỏi thẻ (ru, vi); Ước lượng: +3 dòng, 0 hàm mới.

## Kết quả
- L1: đã sửa (`miw` pane + `title` cho badge). L2: đã sửa. L3: đã sửa. L4: đã sửa. L5: đã sửa. L6: đã sửa. L7: đã sửa. L8: đã sửa. L9: đã sửa.
- Tự phát hiện, đã sửa: thẻ bucket xuống dòng khi mở panel chi tiết ở `large@1024x700` (hệ quả của L1–L4).
- File đã sửa (trong `frontend/src/`): `components/display/ProfileCard.module.css`, `components/inputs/SearchInput.tsx`, `components/modals/setting/SettingModal.tsx`, `pages/s3/S3Workspace.tsx`, `pages/s3/bucket/BucketItem.tsx`, `pages/s3/components/TabActionBar.tsx`, `pages/s3/navbar/ConnectionProfileItem.tsx`, `pages/sql/SqlWorkspace.tsx`, `pages/sql/components/FindReplacePanel.tsx`, `pages/sql/navbar/DbProfileItem.tsx`. Không đổi locale.
- Đo lại: `audit.md` còn 0 dòng lỗi, 128/135 test có kết quả.
  - Đo lại sau sửa: `large@1024x700` shell, s3, sql đủ 7 ngôn ngữ; shell small/medium/large de, en, ru, vi; s3 small/medium/large de, en.
  - Còn là số cũ của verifier: shell ja, zh-CN, zh-TW (small/medium/large); s3 ru, vi, ja, zh-CN, zh-TW (small/medium/large); sql small/medium/large; erd.
- Test: `vitest related` 39 file, 1086/1086 PASS. Coverage file đã đổi: lines 100%, branches 99,48% (nhánh thiếu ở `DbProfileItem.tsx:24`, dòng không sửa). Không có test viết trước.
- `tsc` PASS. `s3b-check verify --only fe --skip-tests`: tsc, oxlint, knip, console, "File FE đổi có test" PASS; biome FAIL (chỉ `tsconfig.json`).
- Dòng chưa có test: không có. Test cần tester xem: không có. Test cũ cần cập nhật theo plan: không có.
- Đã rà lại: 10/10 file qua `git diff`.
- Cỡ giao diện: script đo ở nhỏ/vừa/lớn và `large@1024x700`, phạm vi như mục "Đo lại".
- Lưu ý cho reviewer:
  - Ở cửa sổ hẹp, navbar rộng hơn trước (15rem) nên vùng nội dung hẹp lại; mở panel chi tiết 20rem ở `large@1024x700` thì danh sách còn khoảng 320px.
  - `Button` dùng chung không hiện tooltip chữ bị cắt khi nút disabled (React không bắn `mouseenter`). L6 đã tránh bằng cách nới panel, component chưa sửa.
