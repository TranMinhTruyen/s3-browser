# 003 react-frontend: D2 README 7 ngôn ngữ

- Task: D2 (`plan/sql_mode_docs.md`), theo mục "Điều chỉnh so với lúc lập plan".
- Sửa: `README.md`, `README.{vi,ja,zh-CN,zh-TW,ru,de}.md`. Không sửa code app, không chạy git thay đổi gì.

## Thay đổi (mỗi file)
- Gạch đầu dòng "SQL mode" (cũ 1 dòng, nói chỉ SQLite, còn lại "in development") thay bằng 3 gạch: (1) 7 DB, SSL mode, cây object, cấu trúc/dữ liệu bảng; (2) tab truy vấn, định dạng, tìm/thay, gợi ý, mongosh/Redis, file `.sql .js .mongodb .redis .txt`, kéo thả; (3) sửa dữ liệu + Commit/Rollback, read-only SQLite, View ERD cửa sổ riêng, New Foreign Key.
- Thêm bảng ảnh 2 cột (`sql-workspace`, `sql-erd`) sau bảng ảnh S3 cuối, trước "System requirements". Đã bỏ câu "native Rust library".
- Bản `en` viết trước, 6 bản dịch cùng cấu trúc: 13 heading, 30 gạch đầu dòng mỗi file; đường dẫn ảnh theo `docs/user-guide/<mã>/images/`, tồn tại đủ; LF; chỉ phần SQL khác.
- Câu mở đầu README (chỉ nói S3) giữ nguyên, không sai (chỉ thiếu SQL); xem "Chưa chắc".

## Tính năng đã kiểm trong code
- 7 loại DB, 6 chế độ SSL (`Disable..Verify full`): `frontend/src/pages/sql/modals/dbProfile/dbProfileSchema.ts` (`PROVIDERS`, `SSL_MODES`), `DbProfileModal.tsx`; nhãn `locales/*/pages/sql/modals/dbProfileModal.json`.
- Đuôi file: `internal/modules/db/submodule_sql_file_mng.go:31-38` (`.sql`; `.js;.mongodb`; `.redis;.txt`), mở bằng `sqlTabStore.openFilesDialog`; kéo thả: `SaveSqlFileInput`/listener thả file (R5f, graph).
- Find/Replace: `locales/*/pages/sql/sqlTab.json` (`find.*`); định dạng: `sqlTab.json` (`formatAll`, `formatError`); gợi ý: `pages/sql/utils/hintMetadata.ts`, `SqlTabDetail.tsx`; mongosh/Redis theo plan branch 6, 7.
- Commit/Rollback: `locales/*/pages/sql/tableStructure.json` (`edit.commit`, `edit.rollback`, `commitReadOnly`); phạm vi theo `sprints/sprint-21/plan.md` Q4 (SQL + MongoDB, Redis không Commit), read-only chỉ SQLite (Q5 A).
- ERD: `pages/sql/navbar/DbProfiles.tsx` (mục "View ERD"), `pages/erd/stores/erdStore.ts` (`NO_ERD = mongodb, redis`), `pages/erd/components/ErdToolbar.tsx` + `ErdWorkspace.tsx` (tạo FK tắt với SQLite, `erd.fk.sqliteUnsupported`).
- Nhãn UI chép từ locale: Commit/Rollback, View ERD, New Foreign Key, SSL mode (và giá trị) của 7 ngôn ngữ (`vi` giữ Commit/Rollback, `de` Commit/Rollback theo locale).

## Chưa chắc
- Câu mở đầu README vẫn chỉ nhắc S3; không sửa vì không sai. Nếu muốn nhắc SQL ở đó thì cần quyết định (RG-D2-01 chỉ cho sửa phần SQL).
- Chưa mở app để xác nhận từng nhãn; chép từ locale. Tạo FK trên SQL Server: code không chặn (chỉ tắt với SQLite), chưa chạy thử thật.
- Câu "SSL mode" áp dụng cho DB mạng: tin theo `dbProfileSchema.ts`; SQLite dùng đường dẫn file, không có SSL.
- Bản dịch 6 ngôn ngữ chưa người bản ngữ duyệt (như các bản trước).
