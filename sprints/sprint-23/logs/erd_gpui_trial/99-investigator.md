# investigator — SP-23/erd_gpui_trial — bổ sung #15 (đỉnh RAM `zoom-through` của U23) — 2026-12-30

- Trạng thái: XONG phần đọc code; nguyên nhân CHƯA chứng minh bằng đo
- Phản hồi log: 97-rust-ui.md, 98-planner.md (Q32: "Tìm nguyên nhân trước")
- File ghi: `sprints/sprint-23/investigation/bs-15.md`; không sửa code

## Cần xử lý

- planner: giao rust-ui làm bs-15 mục 4 (bản thử cách A, đo xen kẽ) trước khi chốt bước sửa.

## Đã làm

- `graphify update .`: thành công.
- Đọc `screen.rs`, `table_node.rs`, `measure-ram.ps1`, source `gpui` 0.3.0 và `gpui_renderer_d3d11` 0.3.0.
- Không build, không chạy đo (ngoài quyền của investigator).

## Kết quả

- Ứng viên: `ShapedLine` ~3 KB nằm trong element arena cho mỗi card (≈ 6 MB ở 2000 bảng). Chưa giải thích được phần đỉnh được trả lại sau khi dừng zoom.
