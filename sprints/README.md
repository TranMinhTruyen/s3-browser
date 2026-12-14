# Thư mục sprint

Mỗi sprint là một thư mục `sprint-NN` (NN là số thứ tự 2 chữ số). Agent `planner` đọc yêu cầu từ đây.

```
sprints/
├── README.md
├── _template/
│   ├── requirement.md      mẫu viết yêu cầu, copy khi tạo sprint mới
│   └── plan.md, plan-branch.md, checkpoint.md, progress.md, report.md   mẫu cho planner và orchestrator
└── sprint-01/
    ├── requirement.md      (người dùng viết) một hoặc nhiều file .md yêu cầu
    ├── upload-folder.md    (tuỳ chọn) có thể tách mỗi tính năng một file
    ├── investigation.md    (investigator sinh ra) file cần sửa, nơi gọi, test sẵn có — tìm bằng graphify; điều tra bổ sung ở investigation/bs-<n>.md
    ├── plan.md             (planner sinh ra từ investigation.md) tóm tắt, câu hỏi, phần dùng chung, bảng branch, rủi ro
    ├── plan/<slug>.md      (planner) hợp đồng giữa các lớp, task, test hồi quy, checklist của từng branch — agent chỉ đọc file branch mình
    ├── plan/history.md     (planner) lịch sử thay đổi plan
    ├── verify/<slug>/      (e2e-writer) kịch bản verify Playwright của từng branch, ảnh bằng chứng trong out/
    ├── logs/checkpoint.md  (orchestrator ghi) trạng thái hiện tại: bước đã đạt từng branch, bước tiếp theo, việc mở — để chạy lại hoặc làm nhiệm vụ con
    ├── logs/progress.md    (orchestrator ghi) nhật ký từng bước, chỉ để tra lịch sử
    ├── logs/<slug>/        (các agent ghi) log từng lần chạy: tiến độ, kết quả, lỗi; review-<n>.diff (snapshot cho review vòng sau)
    └── report.md           (orchestrator sinh ra) kết quả triển khai
```

## Cách dùng

1. Copy `_template/requirement.md` vào `sprints/sprint-NN/` và viết yêu cầu.
2. Mở terminal ở gốc repo, chạy `claude --agent orchestrator`. (Chạy `claude` không kèm `--agent` là session bình thường, dùng cho việc sửa nhỏ.)
3. Gõ: `làm sprint-NN`.
4. Trả lời câu hỏi chưa rõ (nếu có), duyệt plan, rồi chờ báo cáo trong `report.md`.
   Bị dừng giữa chừng (rate limit, tắt máy) thì chạy lại `claude --agent orchestrator` và gõ `tiếp tục sprint-NN`: orchestrator đọc `logs/checkpoint.md` để làm tiếp từ bước dở, không chạy lại bước đã đạt.
5. Merge các PR feature vào `SP-NN/release`, test, rồi báo DONE (`sprint-NN DONE`).

## Lưu ý

- Investigator và planner đọc mọi file `.md` yêu cầu trong thư mục sprint, trừ `plan.md`, `plan/`, `verify/`, `logs/`, `report.md`, `investigation.md`, `investigation/`, `testcases.md`; planner đọc thêm `investigation.md`.
- Có thể sửa `requirement.md` rồi yêu cầu orchestrator lập lại plan.
- Không đặt file cấu hình hay secret (access key, endpoint thật) trong thư mục sprint.
- Môi trường test dùng chung (Docker Compose MinIO, LDAP, Floci, Keycloak, MinIO TLS) và danh sách profile/tài khoản test nằm ở `test-env/` (gốc repo), xem `test-env/README.txt` và `test-env/test-profiles.txt`. Sprint mới cần thêm môi trường thì bổ sung vào đó, không tạo bản riêng trong thư mục sprint.
- Cuối mỗi sprint, orchestrator cập nhật `memory/MEMORY.md` (trạng thái), `memory/decisions.md` (quyết định), `memory/pitfalls.md` (lỗi đã gặp) để session sau tự nhớ. Nên merge PR `SP-NN/release` → `staging` của sprint trước rồi mới chạy sprint mới, nếu không code và memory của sprint trước chưa có trên `origin/staging`.
- Luồng branch: `SP-NN/release` tạo từ `staging` khi bắt đầu sprint; mỗi feature `SP-NN/<slug>` tách từ release và tự PR vào release; test xong gõ `sprint-NN DONE` để orchestrator tạo PR docs vào release và PR release → `staging` (bản beta). Mọi PR do người dùng merge.
