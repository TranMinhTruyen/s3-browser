# 55 — investigator — bổ sung #10 (2026-12-30)

- Đầu vào: người dùng, mục (c) header thò góc bo và (d) sơ đồ 1031 bảng thành một cột. Đầu ra: `sprints/sprint-23/investigation/bs-10.md`.
- Đã làm: `graphify update .` một lần (thành công); đọc source trial, crate `gpui`, `jellyflow-layout`, `dugong`, `erdLayout.ts`, ảnh `out/u13-fit.png`, `out/positions-2000.json`. Không sửa code, không build, không test.
- Kết luận (c): header không bo góc, gpui chỉ cắt theo chữ nhật.
- Kết luận (d): menu app không truyền `--positions`; Dagre không đóng gói thành phần rời nên bảng dồn vào ít tầng. Tỉ lệ bảng không có khoá ngoại của schema thật: chưa xác minh.
- Cần nhớ (cho orchestrator): `[rust]` gpui `overflow_hidden` không cắt theo góc bo, con có nền phải tự bo; `[rust]` `jellyflow-layout` Dagre không tách/đóng gói thành phần liên thông, `check_layout` không bắt được sơ đồ thành một cột.
