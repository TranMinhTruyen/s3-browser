# react-tester — SP-21/erd_view — ErdToolbar ActionIcon (ngoài plan) — 2026-12-16
- Trạng thái: XONG

## Test đã thêm / sửa (chỉ `frontend/src/test/pages/erd/components/ErdToolbar.test.tsx`)
- New Foreign Key `data-variant`: `filled` khi `active`, `light` khi không (it.each, 2 case).
- Provider khác SQLite: rê chuột hiện tooltip "New Foreign Key" (thay test "has no tooltip" cũ, vốn khẳng định hành vi trước đó).
- SQLite: gộp assert nút vẫn có accessible name "New Foreign Key" (truy vấn theo name) và disabled vào test tooltip giải thích.

## Kết quả
- vitest file này: 16 test PASS. Coverage ErdToolbar.tsx: Branches 100%, Lines 100%.
- biome check --write: không còn lỗi (chỉ cảnh báo schema 2.6.6 vs CLI 2.6.11 ở biome.json). oxlint: sạch.
- Không có lỗi production.
