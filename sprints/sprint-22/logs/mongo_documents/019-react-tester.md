# react-tester — SP-22/mongo_documents — F4, RG-F4-01, RG-F4-02 (đỏ) — vòng 1 — 2026-12-22
- Trạng thái: XONG
- Phản hồi log: không có
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- vitest hẹp (6 file): 213 PASS, 13 FAIL (đúng 13 test mới của F4). Không có warning/`stderr`. `tsc` không báo lỗi ở file test đã đổi. `biome check` sạch.

### Test đỏ
| File / tên test | Mã | Code hiện tại |
|---|---|---|
| `pages/sql/navbar/DbProfileItem.test.tsx` / has the status cell as the first child of a connected, disconnected card | F4 b1 | FAIL mới (2) |
| cùng file / draws the left stripe with the ::before of the card | F4 b1 | FAIL mới |
| `pages/s3/navbar/ConnectionProfileItem.test.tsx` / hai tên trên | F4 b1 | FAIL mới (3) |
| `pages/s3/S3Workspace.test.tsx`, `pages/sql/SqlWorkspace.test.tsx` / styles its separator with ds-split instead of a handle color | F4 b3 | FAIL mới (2) |
| `pages/s3/S3Workspace.test.tsx` / ds-split divider style (F4): transparent, grab area, accent ở 3 trạng thái | F4 b3 | FAIL mới (5) |
| hai file `*ProfileItem.test.tsx` / card interaction (RG-F4-01) | RG-F4-01 | PASS cũ |
| hai file `*Workspace.test.tsx` / keeps a 1px divider ... (RG-F4-02) | RG-F4-02 | PASS cũ |

### RG
| Mã | Test | Kết quả |
|---|---|---|
| RG-F4-01 | "card interaction (RG-F4-01)" ở hai thẻ (đã nối, chưa nối: click, double click, menu chuột phải tìm `data-profile-key`), cộng test menu sẵn có trong `DbProfiles.test.tsx`, `ConnectionProfiles.test.tsx` | PASS. Thẻ profile không có trạng thái "đang chọn" trong code nên không có ca riêng |
| RG-F4-02 | đúng 1 separator, `aria-orientation="horizontal"`, không thumb, dày `0.0625rem` | PASS |

### Cho react-frontend (ràng buộc của test CSS)
- jsdom không tính pseudo-element, nên test đọc luật CSS đã chèn theo `selectorText` (helper `test/_helpers/styleRules.ts`). Viết selector phẳng, không lồng `&`.
- `ProfileCard.module.css`: `.card::before` với `content: ""`, `position: absolute`, `width: 0.25rem`, `background-color: var(--profile-color)`.
- `design.css`: `.ds-split.ds-split` (nền `transparent`); một luật `.ds-split...::before` có `position: absolute`, `inset: 0 -0.25rem`; các selector bắt đầu bằng `.ds-split` có `:hover`, `[data-active]`, `:focus-visible` đặt nền `var(--ds-accent)`.

### Không test được
- F4 bước 2 (`segmentedControl.module.css`, căn chữ S3/SQL): jsdom không có layout, kiểm ở VF-MGD-12.

### File test
- Mới: `frontend/src/test/_helpers/styleRules.ts`.
- Thêm case: `DbProfileItem.test.tsx`, `ConnectionProfileItem.test.tsx`.
- Sửa test cũ theo "được phép sửa" (UI-5): `SqlWorkspace.test.tsx`, `S3Workspace.test.tsx` (bỏ assert `--splitter-handle-color = var(--ds-hairline)`, thêm `aria-orientation` và test `ds-split`).
