# e2e-writer — SP-22/layout_audit — sửa spec theo 04-verifier — 2026-12-26
- Trạng thái: XONG (biome, oxlint sạch; chưa chạy Playwright)
- Phản hồi log: sprints/sprint-22/logs/layout_audit/04-verifier.md
- Tiếp tục từ: sprints/sprint-22/logs/layout_audit/03-e2e-writer.md
- File: sprints/sprint-22/verify/layout_audit/{verify.spec.mts,scenario.md}

## Đã sửa
| Mã | Sửa |
| --- | --- |
| S1 | `bucket-drawer`, `object-drawer`: tìm panel theo `div[style*="border-left"]` chứa tiêu đề drawer, đợi loader biến mất, đóng bằng nút Close của panel (hàm `drawerStep`) |
| S2 | `progress-window`: sau khi bấm Upload, phát `uploader:upload-started` giả (`uploadId: vf-lay`); tìm Affix theo tiêu đề cửa sổ upload |
| S3 | `openErd`: bọc click phải và chọn "View ERD" trong `toPass`, lần thử sau hàng schema đã nằm trong khung nhìn nên menu không bị sự kiện scroll đóng |

## Ghi chú
- S4 chưa sửa: chưa rõ nguyên nhân "không rê được", cần đo lại sau F2 (navbar đã rộng hơn) rồi mới quyết.
- Selector sau F2 (đọc `git diff`): các thay đổi của F2 (`title` cho badge và ngày tạo, `miw`, độ rộng menu bucket, Settings, Find) không đụng selector nào của spec.
- F2 đổi code app nên cần build lại `e2e:build` và chạy đủ vòng (xoá `out/audit-parts/` trước) theo "Cách chạy" của `scenario.md`; chạy hẹp trước: `--grep "VF-LAY-01 .*/s3$"` và `--grep "large@1024x700/erd"`.
