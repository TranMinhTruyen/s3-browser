# react-tester — SP-22/mongo_documents — F14, F15 (bổ sung: RF-090-01, RF-090-02) — vòng 5 — 2026-12-24

- Trạng thái: XONG
- Phản hồi log: 090-react-frontend.md, 091-planner.md
- Tiếp tục từ: không có

## Cần xử lý
không có

## Kết quả
- Chế độ: Sprint bổ sung.
- RF-090-01: xong. `TabFrame.test.tsx`: `STRIP_STYLE` được dùng ở đúng `TabDragPreview.tsx` và `TabFrame.tsx`; `SortableTabRow`, `chrome.strip`, `chrome.root` vẫn chỉ ở `TabFrame.tsx`; tên test đổi theo bảng "Còn phải sửa".
- RF-090-02: xong. `SortableTabRow.test.tsx`: bộ đếm render ảnh kéo đổi từ object bị gán trong thân component sang `vi.fn()` gọi mỗi lần render. PERF-F15-01 vẫn kiểm bộ đếm có chạy trước khi kéo và 0 lần render ảnh kéo qua 100 lần di chuyển.
- `SortableTabRow.tsx:213` nhánh `?? ''`: không thêm test, không phải hành vi thật. dnd-kit chỉ gọi `onDragCancel` của `DndContext` khi có `active` (`core.esm.js`, `createHandler`: `if (event)`), mà `active` chỉ có sau `onDragStart`, lúc đó `draggingIdRef` đã có giá trị. Nhấn rồi Esc trước khi đủ 5px không gọi tới handler. Kết luận từ đọc mã thư viện, không chạy thử.
- Production không đổi.

### Kịch bản hồi quy của plan
| Mã RG | File test | Kết quả |
|---|---|---|
| RG-F14-01 | `SortableTabRow.test.tsx`, `TabDragPreview.test.tsx`, `SortableTab.test.tsx` | PASS |
| RG-F15-01 | `ErdApp.tabDrag.test.tsx`, `S3TabPage*`, `SqlTabPage*`, `TabStrip.test.tsx` | PASS |
| RG-F11-01, F12-01, F13-01 và các RG cũ của react-tester | toàn bộ test FE | PASS |

### File test sửa
- `frontend/src/test/components/tabs/TabFrame.test.tsx`
- `frontend/src/test/components/tabs/SortableTabRow.test.tsx`

### Kiểm
- Chạy hẹp (`TabFrame*`, `SortableTabRow*`): 3 file, 72/72 PASS; oxlint hai file đã sửa: exit 0.
- `s3b-check verify --only fe --base origin/SP-22/release`: ĐẠT. Không truyền `--include` vì vòng này không có file production mới trong phạm vi.

| Kiểm tra | Kết quả |
|---|---|
| Test cũ không bị sửa (đối chiếu plan) | CẢNH BÁO |
| i18n 7 ngôn ngữ | PASS |
| File FE đổi có test | PASS |
| Không `console.*` production | PASS |
| tsc, oxlint, biome, knip | PASS |
| vitest | PASS: 273 file, 6281/6281 |
| Console sạch | PASS |
| Coverage dòng đổi ≥ 95% | PASS: 72 file đạt |

- CẢNH BÁO "Test cũ không bị sửa": danh sách tính trên cả branch so với `origin/SP-22/release` (gồm các vòng trước và test Rust); hai file sửa vòng này không nằm trong danh sách. Chưa đối chiếu lại từng dòng của các vòng trước.
- biome in thông báo (không làm FAIL) khi chạy tay: `biome.json` khai schema 2.6.11, CLI là 2.6.12.
