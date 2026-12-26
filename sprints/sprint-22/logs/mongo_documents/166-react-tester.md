# react-tester — SP-22/mongo_documents — test chập chờn `DbProfileModal.test.tsx` — vòng 1 — 2026-12-26
- Trạng thái: XONG
- Phản hồi log: logs/mongo_documents/162-verifier.md
- Tiếp tục từ: không có

## Cần xử lý
Không có. `s3b-check verify` còn một FAIL `biome` chỉ do `frontend/tsconfig.json` (thay đổi của người dùng, không đụng).

## Kết quả
- Chế độ: Sprint bổ sung (chỉ sửa test).
- File sửa: `frontend/src/test/pages/sql/modals/dbProfile/DbProfileModal.test.tsx`, thêm `vi.setConfig({ testTimeout: 30_000 })` kèm comment (cùng cách với `src/test/main.test.tsx`). Không đổi test hay assert nào; không sửa code production.

### Nguyên nhân
- Test "saves a PostgreSQL profile ..." chạy riêng mất 982 ms; nhiều test khác trong file cũng 900–990 ms. Khi chạy cả bộ có coverage trên máy bận thì chậm khoảng 5 lần (5057 ms), vượt timeout mặc định 5000 ms.
- Đo từng bước (bản sao tạm, đã xoá): mở modal ~310 ms, điền form ~280 ms, click `getByRole` ~175 ms, chờ modal đóng ~240 ms. Không bước nào treo hay chờ sai; `waitFor`/`findBy*` còn xa hạn 2000 ms.
- Đặt cho cả file vì các test còn lại có cùng rủi ro.

### Kiểm tra
- Bản thử tạm với `testTimeout: 50` báo `Test timed out in 50ms` (cài đặt có tác dụng); đã xoá.
- Chạy riêng file: 108/108 PASS, console sạch.
- `s3b-check verify --only fe --base origin/SP-22/release` (225 s):

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| vitest | PASS | 276/276 file, 6382/6382 test |
| console sạch khi chạy test | PASS | |
| FE coverage ≥ 95% (dòng đổi) | PASS | 80 file |
| tsc, oxlint, knip, i18n, console.*, file FE đổi có test | PASS | |
| biome | FAIL | chỉ `frontend/tsconfig.json` |
| Test cũ không bị sửa | CẢNH BÁO | danh sách có từ trước; không gồm file sửa lần này |

- Một lần chạy cả bộ đạt không chứng minh hết chập chờn khi máy tải nặng hơn; hạn 30 s cho khoảng 30 lần thời gian chạy riêng.
