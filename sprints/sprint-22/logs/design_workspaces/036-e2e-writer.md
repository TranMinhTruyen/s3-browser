# 036 e2e-writer — sửa spec theo log 034-verifier

Trạng thái: XONG

- Thêm hàm `pickSeparator(page, 'wide' | 'tall')` trong `verify.spec.mts`: chọn separator đang hiện theo hình học, bỏ Divider 1x36 và 325x1.
- VF-DSW-04 (Q2): dùng `pickSeparator(page, 'wide')` (rộng > cao, rộng nhất) thay cho selector `aria-orientation=vertical .first()`.
- VF-DSW-07: dùng `pickSeparator(page, 'tall')` (cao > rộng, cao nhất) thay cho selector `aria-orientation=horizontal .first()`.
- `scenario.md`: thêm dòng VF-DSW-07 vào bảng Kết quả (kết quả để trống).
- biome: sạch; oxlint: sạch. Không sửa code FE.
- Code lệch plan / Báo cho planner: không có.
