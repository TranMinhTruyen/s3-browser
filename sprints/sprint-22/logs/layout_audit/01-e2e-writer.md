# e2e-writer — SP-22/layout_audit — F1 — vòng 1 — 2026-12-26

- Trạng thái: XONG (biome, oxlint sạch; chưa chạy Playwright, việc của verifier)
- Phản hồi log: không có
- Tiếp tục từ: không có (lần trước chưa để lại file nào)

## Cần xử lý

- Báo cho planner: plan ghi đổi font và cỡ tại chỗ. Spec chỉ đổi font tại chỗ; cỡ được lưu rồi tải lại app, vì chiều cao hàng danh sách ảo tính bằng JS theo cỡ đã lưu.
- verifier: spec chưa chạy lần nào nên selector có thể sai. Màn không mở được làm test rớt với lý do "không mở được" (cũng nằm trong `unchecked`): đó là lỗi spec, trả lại e2e-writer, không giao F2.

## Kết quả

### File

- `sprints/sprint-22/verify/layout_audit/scenario.md`
- `sprints/sprint-22/verify/layout_audit/verify.spec.mts`: 136 test (1 tự kiểm, 112 VF-LAY-01, 11 VF-LAY-02, 12 VF-LAY-03).

### Lệnh chạy (từ gốc repo)

```bash
tools/s3b-check/target/release/s3b-check.exe env up --profile s3
tools/s3b-check/target/release/s3b-check.exe env up --profile db
bun run --cwd frontend e2e:build
tools/s3b-check/target/release/s3b-check.exe e2e --e2e-dir sprints/sprint-22/verify/layout_audit
```

Chạy hẹp: thêm `--grep "selftest" --keep`, xong thì `s3b-check e2e --stop`. Chạy đủ mất vài giờ. Đầu ra: `verify/layout_audit/out/audit.json` và `out/audit.md`.

### Chèn nhãn quá dài để thử script

Test `VF-LAY-01 selftest` (không cần Docker) chèn vào trang một khung `data-testid="vf-lay-probe"` gồm nút nhãn dài rộng 90px không xuống dòng (quy tắc 1), nút nhãn dài xuống dòng (quy tắc 3), ô ellipsis không title (quy tắc 2), hai phần tử chồng nhau trong `.ds-bar` (quy tắc 4), thân modal giả rộng hơn khung (quy tắc 5). Test đạt khi script báo đủ 5 lỗi; ảnh `VF-LAY-01-01.png`. Lỗi mẫu không ghi vào `audit.json`.

Thử trên app thật: trong DevTools sửa chữ một nút toolbar thành nhãn rất dài rồi chạy hàm `measure` của spec, hoặc tạm kéo dài một khóa trong `frontend/src/locales/` rồi build lại và chạy `--grep "VF-LAY-01 en/medium/shell"` (nhớ hoàn lại).

### Chưa kiểm

- Modal `modalLoadError` và toast; hộp thoại native chọn file.
- `sql-file-choice`: không hiện hộp hỏi thì chỉ ghi vào `unchecked`, không rớt test.
- Giả lập bằng sự kiện/route: `import-password`, `upload-limit`, `mfa-code`, file trong `upload-picker`.
- Font không có trên máy chạy: script tự ghi vào `unchecked` (dự kiến SF Pro trên Windows, đo bằng Inter).

### Ghi chú kỹ thuật

- Spec import `FONTS`, `getFontFamily`, `LANGUAGES` từ `frontend/src/common/cnst/settingConst.ts` (module thuần), ngoài quy ước "runtime import chỉ qua fixtures", để danh sách font không lệch app.
