# 032 e2e-writer — design_workspaces (sửa VF-DSW-04, 05; thêm VF-DSW-07)

Đầu vào: plan (bảng Verify Playwright), log 027, 029, 030. Trạng thái: XONG. Biome, oxlint: sạch.

## Đã đổi (verify.spec.mts, scenario.md)
- VF-DSW-04: B1 ô đã sửa dùng click rồi Shift+click ô cạnh (vùng 2 ô). Q2 chuyển sau vòng 2 theme: bấm "Add tab" (`common:tab.add`), đo `role=separator` `aria-orientation="vertical"` (use-splitter.mjs:511,520: `aria-orientation` = `orientation`, Splitter ngang của sidebar là "horizontal", Splitter dọc của SqlTabDetail là "vertical"). Đo viền trên/dưới, màu `--ds-hairline` thật (phần tử thử), nền editor (`.cm-editor`); ảnh -03 (sáng), -08 (tối).
- VF-DSW-05: Tree lấy `[role=treeitem] span[class*=key]`, JSON lấy `textarea` (JsonInput), Grid giữ ô dữ liệu; cả ba trong `[data-mongo-view]`.
- VF-DSW-07 (mới): dải `aria-orientation="horizontal"` ở SQL và S3, 2 theme; đo 1px, nền = hairline khác body, không thumb; kéo 100px, thả, kiểm giữ độ rộng. Không cần profile.
- Ghi chú quy trình: dùng python để xoá khối Q2 cũ và đổi CRLF thành LF cho file spec của mình (biome yêu cầu LF); không đụng file khác.

## Chưa xác minh
- Vùng nắm 1px có bắt được chuột của Playwright không (plan đã nêu rủi ro); nếu kéo hụt thì báo lại, không phải lỗi code.
- Selector Tree `span[class*="key"]` dựa tên class CSS module `key`.
