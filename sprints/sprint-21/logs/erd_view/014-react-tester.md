# react-tester — SP-21/erd_view — vòng sửa sau review 012 (B1, B2 FE, B3, B4, lưới ErdCanvas) — 2026-12-15
- Trạng thái: XONG

## Test đã thêm (chỉ sửa `frontend/src/test/**`)
- B1 `pages/erd/stores/erdStore.test.ts`: case "new table" assert thêm `viewport` null; case mới đổi cỡ gốc 16 sang 18 thì ELK chạy 1 lần, `rootPx` 18, `viewport` null. Case "skips ELK" giữ nguyên.
- B2 `pages/erd/utils/erdGraph.test.ts`: `refColumns: []` trả rỗng; thiếu một cột đích chỉ bỏ cặp đó, nhãn giữ ở cặp đầu.
- B3 `pages/erd/components/ErdPropertyPanel.test.tsx`: `refColumns` rỗng vẫn hiện hành động; hai khoá cùng cột khác bảng đích chọn đúng; so bảng/cột đích không phân biệt hoa thường, cột nguồn có phân biệt; ghost `audit.log` khớp `schema.bảng`, `other.log` không khớp. Helper `dbFk` thêm `refTable: 'users'` (code mới đọc `item.refTable`).
- B4 `utils/foreignKey.test.ts` (`storedFkName`) và `hooks/useFkPicker.test.tsx`: postgres 70 ký tự và ký tự nhiều byte (`é`x40 cắt còn 31 ký tự) không báo nhầm; mysql thiếu khoá ngoại vẫn cảnh báo.
- Lưới `pages/erd/components/ErdCanvas.test.tsx`: zoom 1 có `minor` và `major`; 0.29 chỉ `major`; đúng 0.3 cả hai; `proOptions.hideAttribution` true.
- Q1: không còn test nào dùng key `erd.name`.

## Kết quả
- vitest `src/test/pages/erd`: 16 file, 284 test PASS.
- `s3b-check verify --only fe` (26 file coverage): tsc, oxlint, biome, knip, i18n, console sạch, coverage 26 file ≥ 95%: PASS. vitest toàn bộ 5447/5455: 8 fail đều là timeout 5000ms do máy bận (`ConnectModal.auth.test.tsx` 6, `DbProfileModal.test.tsx` 2), không thuộc phạm vi. Chạy riêng 2 file này: 189/189 PASS.
- Không có lỗi code production mới.
