# S3Browser — Quyết định đã chốt

> Chỉ `orchestrator` ghi, ở B5 của mỗi sprint (xem `CLAUDE.md` mục 7). Không tự nạp: đọc khi cần (grep theo tag). Tối đa 150 dòng, vượt thì gộp mục cũ vào "Tóm tắt cũ". Không ghi secret, endpoint thật, đường dẫn máy cá nhân. Khi mâu thuẫn với code hoặc quy ước thì code và quy ước đúng.

<!-- Cộng dồn. Mẫu: - YYYY-MM-DD [sprint-NN] quyết định — lý do. Quyết định bị thay thế thì xoá dòng cũ, ghi dòng mới. -->

- 2026-12-26 [quy trình] Mỗi lần bắt đầu branch mới, rút gọn `checkpoint.md`: xoá lịch sử cũ, chỉ giữ trạng thái hiện tại, quyết định còn hiệu lực và việc mở — file phình làm tốn ngữ cảnh mỗi lần tiếp tục.
- 2026-11-06 [quy trình] Mỗi sprint có `SP-NN/release` tạo từ `origin/staging`; mỗi yêu cầu một branch `SP-NN/<slug>` tách từ release ngay khi tới lượt (không chờ merge), tự push + PR vào release không hỏi; feature không PR vào `staging` — gom code sprint, chỉ đưa lên staging khi đã test.
- 2026-11-06 [quy trình] Sprint DONE (người dùng báo sau khi test, `sprint-NN DONE`): branch `SP-NN/sprint_docs` PR docs + memory vào release, rồi PR `SP-NN/release` → `staging` để ra bản beta — cần người dùng đồng ý.
- 2026-10-28 [quy trình] Agent không bao giờ merge PR; người dùng tự merge — giữ quyền kiểm soát master.
- 2026-10-27 [quy trình] Commit message và PR bằng tiếng Anh, Conventional Commits — thống nhất lịch sử git.
- 2026-12-22 [testing] Mọi function đã sửa (FE và Go) phải test hồi quy. Test Go do `go-tester` viết là `<file>_test.go` cạnh file và **được commit** (CLAUDE.md luật 8); FE giữ C1 ≥ 95% và chạy toàn bộ vitest — thay quyết định 2026-11-06 (test Go tạm, không commit).
- 2026-10-27 [testing] Test FE đặt trong `frontend/src/test/` theo cây `src/`, import qua `@/` — tách test khỏi code.
- 2026-10-30 [sprint-11] Giữ SQLite cho profile (cột JSON `auth_config`, `auth_secret` mã hoá), không chuyển sang file JSON.
- 2026-12-22 [quy trình] Chỉ orchestrator ghi memory: trong sprint (pitfalls ngay khi review ra lỗi, bước 10a) và ở B5; memory commit cùng PR của branch đang làm — thay quyết định 2026-11-01 (chỉ commit trên `SP-NN/sprint_docs`).
- 2026-11-02 [quy trình] Harness chặn subagent ghi `report.md`; orchestrator soạn nội dung, session chính ghi `report.md` + `MEMORY.md` khi người dùng đồng ý.
- 2026-11-02 [sprint-11] OIDC chỉ public client + PKCE; phiên đăng nhập chỉ ở RAM, dùng lại tới min(exp, 10 phút), FE chỉ giữ sessionId — không lưu token.
- 2026-11-02 [sprint-11] URL IdP (issuer, endpoint discovery) chỉ https hoặc http loopback (`utils.IsSecureUrl`) — chặn MITM/scheme lạ khi mở trình duyệt.
- 2026-11-02 [sprint-11] File CA tuỳ chọn cho mọi authType MinIO, chỉ áp transport MinIO; IdP dùng CA của OS.
- 2026-11-02 [sprint-11] STS/LDAP MinIO giữ tự gia hạn (secret trong RAM), Close() không xoá cứng credential — tránh hỏng transfer đang chạy khi ReplaceConn.
- 2026-11-02 [sprint-11] madmin đọc credential qua provider từ SwapCreds — Reauth có hiệu lực ngay.
- 2026-11-02 [quy trình] Môi trường test (`test-env/` ở gốc repo, gồm `test-profiles.txt`) dùng chung cho mọi sprint — chuyển ra khỏi `sprints/sprint-11/` để sprint sau dùng lại tài khoản test.
- 2026-11-02 [sprint-11] Badge/Button variant light truyền màu gốc `var(--mantine-color-<c>-6)`; `-light-color` chỉ cho chữ/viền.
- 2026-11-04 [quy trình] `master` chỉ qua PR staging -> master do người dùng tạo — repo tách khỏi monorepo, master là branch release.
- 2026-11-04 [sprint-12] Sprint dừng đo tay theo nhóm: (R5,R6,R1), (R2,R4,R3), (R7a,R7b), (R8c,R8d,R8e) — người dùng kiểm hiệu năng thủ công trước khi sang nhóm sau.
- 2026-11-04 [sprint-12] Key i18n chỉ xoá khi grep toàn FE không còn dùng, kể cả key động (`authType.*`, `form.button.${mode}`, `confirmCode.*`) — tránh hiện key thô.
- 2026-11-04 [sprint-12] Export chỉ test dùng (knip --production báo) không coi là code chết — `docs/conventions/frontend.md` mục Lệnh.
- 2026-11-04 [sprint-12] Tab là page riêng `pages/tab/TabPage.tsx`, bucket/object nằm dưới `pages/tab/` — tab chứa hai view nên không còn là layout; namespace i18n vẫn tên `tabLayout`.
- 2026-11-04 [sprint-12] Padding 4px chỉ cho layout app (pane MainLayout, header navbar, khung TabPage); item và modal giữ padding riêng — người dùng thử padding 4px toàn app rồi bỏ.
- 2026-11-05 [sprint-13] Bỏ đổi tên bucket (Q1); R1–R6 chung 1 branch `SP-13/bucket_create_policy_detail`, mỗi yêu cầu một commit — người dùng chốt, R4–R6 thêm giữa sprint.
- 2026-11-05 [sprint-13] "Quyền" bucket = bucket policy 3 chế độ: private (xoá policy), public chỉ đọc (GetObject, ListBucket, GetBucketLocation cho `*`), custom JSON; không ACL; Block Public Access chỉ hiển thị + cảnh báo.
- 2026-11-05 [sprint-13] Anonymous: ẩn nút tạo, mục "Quyền truy cập" và "Xoá", backend chặn `S3E054`; vẫn có mục "Chi tiết", `GetBucketDetail` cho anonymous (Q4, Q12).
- 2026-11-05 [sprint-13] Tạo bucket: chỉ AWS thật có region; lỗi chỉ hiện modal error, không retry (Q10); tạo xong `onRefresh()` + `Access.Reset()`.
- 2026-11-05 [sprint-13] Menu `BucketItem` theo mẫu `ObjectItem` (mount khi mở); drawer bucket dùng state riêng `detailBucket` trong `tabListStore`; `DetailRow` dùng chung ở `components/display/`.
- 2026-11-05 [sprint-13] Đếm object ở gốc trong drawer tối đa 10 trang (10.000 mục), chạm giới hạn hiện `10,000+` (Q11).
- 2026-11-05 [sprint-13] Xoá bucket: luôn gõ đúng tên; không rỗng thì xoá mọi version + delete marker rồi `DeleteBucket`; không dùng force-delete MinIO (Q13, Q21); dừng ở lô lỗi đầu tiên, không gọi `DeleteBucket` (Q18); chỉ refresh tab hiện tại (Q17).
- 2026-11-05 [sprint-13] Xoá bucket không rỗng có Object Lock thì chặn hẳn `S3E063`, backend kiểm trước khi xoá object nào (Q14); đọc Object Lock lỗi `NotImplemented` = Disabled, lỗi khác + không rỗng → dừng `S3E060`, rỗng vẫn xoá (Q23).
- 2026-11-05 [sprint-13] Xoá bucket không event tiến trình, không nút Huỷ, modal khoá X/Esc/click ngoài; backend timeout 30 phút (Q15).
- 2026-11-05 [sprint-13] Mục Xoá chỉ ẩn khi chắc bị từ chối `s3:DeleteBucket` (MinIO `AccountInfo`, policy đơn giản, cờ `Bucket.deleteDenied` qua `AccessDelete`); không chắc thì hiện, lỗi thì báo (Q19).
- 2026-11-05 [sprint-13] Đặt quyền khi tạo bucket: backend một call, kiểm JSON trước khi tạo; đặt policy lỗi thì giữ bucket, `Result=true` + `S3W012` (BPA chặn policy public) hoặc `S3W011` (lỗi khác), không rollback (Q24, Q26); AWS retry `NoSuchBucket` 3 lần x 1 giây (Q27).
- 2026-11-05 [sprint-13] Get/put bucket policy dùng region của bucket (`readBucketRegion`) với AWS thật — tránh lỗi 301 với bucket khác region profile (Q33).
- 2026-11-05 [frontend] Toast sonner mặc định tự ẩn sau 10 giây (`duration` ở `<Toaster>` trong `App.tsx`); toast credential sắp hết hạn giữ `Infinity` — người dùng chọn.
- 2026-11-06 [docs] Mọi tài liệu (README, CHANGELOG, ARCHITECTURE, user guide + PDF + ảnh) viết đủ 7 ngôn ngữ, tên file theo mã locale app (`README.zh-CN.md`, `docs/user-guide/<mã>/`); viết `en` trước rồi dịch, nhãn UI lấy nguyên văn từ locale app — sprint-15 Q1-B, Q20, Q21. Sprint sau sửa tài liệu phải sửa đủ 7 bản.
- 2026-11-08 [docs] Ảnh docs luôn có ghi chú do `shots.mjs` vẽ (khung theo `boundingBox()`), chuỗi trong `docs/scripts/annotations.json` đủ 7 ngôn ngữ; ảnh mới phải thêm khoá, script tự thoát nếu thiếu; README dùng chung ảnh có ghi chú — sprint-15 Q25–Q27, Q30.
- 2026-11-09 [sprint-16] Export profile: PBKDF2-SHA256 600.000 vòng, salt 16 byte, AES-256-GCM nonce 12 byte (stdlib, không đổi `go.mod`), mật khẩu tối thiểu 8 ký tự (đếm code point), file ghi quyền 0o600, import tối đa 1 MB; định dạng `{"format":"s3browser-profile","version":1,...}` — người dùng chốt, `version` giữ 1 vì chưa phát hành.
- 2026-11-09 [sprint-16] AAD của AES-GCM = JSON `["s3browser-profile", provider, endpoint, authType]`; sửa một trong ba trường thì import báo `PFE014` như sai mật khẩu, sửa name/color vẫn mở được — chặn gắn secret vào profile khác.
- 2026-11-09 [sprint-16] Import không tự kết nối (kể cả `autoConnect`), tên trùng thêm ` (2)`, ` (3)`; đường dẫn file (CA, cert, key, config, credentials) không tồn tại hoặc là đường dẫn mạng/thiết bị bị xoá trống, vẫn nhập và cảnh báo `PFW001` (Q6=A), chỉ một toast `PFW001` thay vì kèm `PFS001`.
- 2026-11-09 [sprint-16] Export không kèm secret mà profile có secret đã lưu thì xác nhận bằng `ConfirmModal` mã `C000011`; tên file gợi ý snake_case ASCII (bảng ở `internal/pkg/cnst/file_name.go`) — người dùng yêu cầu giữa sprint.
- 2026-11-09 [sprint-16] Công tắc `betaUpdate`/`autoUpdate` trong Settings có hiệu lực ngay với updater (không ghi `settings.json`), Apply giữ chúng, Cancel/Bỏ thay đổi revert; đóng modal khi còn thay đổi chưa lưu thì hiện cảnh báo 3 nút; Cancel ở footer không cảnh báo — người dùng chốt.
- 2026-11-09 [quy trình] Người dùng có thể commit thẳng lên `SP-NN/release` (sprint-16: `a372dbe`) và cho `git-flow` ngoại lệ mang `requirement.md` (M) và `plan.md` (??) sang branch mới. Từ 2026-12-22 file sprint commit cùng PR của branch (dòng 2026-12-22 [git]), không còn chỉ vào `sprint_docs`.
- 2026-11-10 [sprint-17] Dung lượng hiển thị nhãn nhị phân KiB/MiB/GiB (giá trị vẫn chia 1024; ru dùng КиБ/МиБ/ГиБ), giới hạn import profile ghi 1 MiB — nhãn KB/MB/GB trước đó sai đơn vị (Q1).
- 2026-11-10 [sprint-17] Apply trong Settings ghi luôn `launchOnStartup` vào registry; Huỷ sau Apply không hoàn tác trường này (Q2=A).
- 2026-11-10 [sprint-17] Đổi kênh beta khi đang check update: để check chạy xong, bỏ kết quả kênh cũ, về `idle` rồi check lại đúng một lần (Q3=B); fallback V2 xoá bucket gặp `BucketNotEmpty` báo `S3E064` (Q5).
- 2026-11-10 [docs] CHANGELOG: mỗi bản beta có mục `## [n.n.n-beta.N] - ngày` riêng (7 bản), mục Known issues của bản cũ giữ nguyên làm lịch sử — người dùng chọn khi đóng sprint-17.
- 2026-11-16 [sprint-18] R8 Find/Replace chốt theo code: ô Replace luôn hiện, 3 nút match case/whole word/regex, không footer Cancel, Ctrl/Cmd+E/Q bị chặn trong ô Find (#39); Q33=A giữ toast 14px ở medium — người dùng chốt khi review bản release, `requirement.md`/`plan.md` đã sửa theo code (#40).
- 2026-11-16 [sprint-18] Cỡ giao diện small/medium/large = font-size `<html>` 14/16/18px (Slider 3 nấc), kích thước viết bằng rem; quy tắc vào `docs/conventions/frontend.md` (`d90cb6c`). Badge căn chữ (D41/F14) là việc phụ của R10: `text-box` + `will-change`, `.snap` chỉ ở DPR 1 và 1.5 vì ở 1.25 xấu hơn.
- 2026-11-17 [sprint-19] Backend DB: Rust sqlx 0.9 + tokio + sqlparser, `libsqlite3-sys = "*"` (Cargo.lock ghim), trang kết quả 10.000 dòng / 16 MiB (Q16 = B, sau khi đo), BLOB hiện hex đầy đủ, timeout truy vấn 5 phút (DBE015), metadata 30 giây — người dùng chốt Q1–Q12.
- 2026-11-17 [sprint-19] Toolchain Rust `stable` + target msvc không ghim số, cho agent cài Rust/VS Build Tools qua winget; DLL link `crt-static` để không cần VCRUNTIME140.
- 2026-11-17 [sprint-19] Bảng `db_profiles` lưu mọi provider (`provider`, `config` JSON, `secret` mã hoá KeyManager), FE dùng `provider` `sqlite`/`postgres` nhưng giữ key i18n `form.dbType.*`; sửa thẳng migration 000003 vì chưa phát hành; sửa profile để trống mật khẩu thì giữ secret cũ nếu cùng provider, đổi provider thì bỏ (Q13, Q14).
- 2026-11-17 [sprint-19] Profile đang kết nối: khoá ô loại DB/filePath/readOnly kèm gợi ý "ngắt kết nối để sửa", không tự đóng connection (B2=B). Đổi profile của tab thì `CloseDbTab` và `detach` runner.
- 2026-11-21 [sprint-19] SQL Server chỉ báo "connection was reset" khi phiên bẩn (USE, SET, #temp, EXECUTE AS, sp_*, BEGIN TRAN/DISTRIBUTED), phiên sạch nối lại im lặng; lần thử không TLS dùng EncryptionLevel::Off + trust_cert() (đăng nhập mã hoá) — người dùng chốt (B5, B6, Q-B vòng 3); nếu đo thấy packet ~16 KiB ở `disable` thì giữ `Off`, sửa range test.
- 2026-11-21 [sprint-19] Test Rust cần DB tự skip bằng `skip_or_fail`; `S3B_REQUIRE_DB=1` biến skip thành fail; chạy với Docker bật — người dùng chốt T1. test-env bind 127.0.0.1 (B7).
- 2026-11-22 [sprint-19] Cây object: trạng thái expanded/selected ở `dbTreeStore` (không dùng `useTree`), "Làm mới" ở menu chuột phải profile đang Connect, double click node có con để mở/đóng, `closeProfileTables` tạo tab SQL mới nếu đóng hết — người dùng chấp nhận.
- 2026-11-22 [sprint-19] R3 vào release không qua PR rồi sửa review ở PR riêng #44 (4 vòng review + 1 sửa test, người dùng đồng ý vượt ngưỡng 3) — người dùng đẩy trực tiếp, orchestrator review sau.
- 2026-11-22 [sprint-19] Người dùng chốt sửa C1 (`estimateSize` làm tròn nguyên px ở DbProfiles) và vấn đề có sẵn race `CloseDbTab` + `SqlResultPanel` display-none ngay trong sprint, mỗi việc một branch/PR (#45, #46) — tách PR để người dùng merge độc lập.
- 2026-11-22 [sprint-19] Unit test Rust (cần hàm private) đặt ở `rust/tests/unit/<cây src>.rs`, nối vào cuối file nguồn bằng `#[cfg(test)] #[path = "<tương đối thư mục chứa file src>/tests/unit/…"] mod tests;`; không tạo `tests/unit/main.rs`; chuyển nguyên văn, không đổi hành vi — người dùng yêu cầu tách code test khỏi file production (PR #48).
- 2026-11-23 [quy trình] Việc làm thêm sau khi sprint đã promote: người dùng cho commit thẳng lên `SP-NN/release` không PR, rồi PR release → `staging` giữ version cũ (tag đã có, workflow bỏ qua), ra cùng beta sprint sau, CHANGELOG ghi Unreleased — tránh lệch quy ước `beta.<số sprint>`.
- 2026-11-23 [sql] Refresh tab Data còn thay đổi chưa commit thì hỏi `C000014` rồi bỏ thay đổi (không khoá nút); `refresh()` của `useTableRows` không đổi `resetKey` (bỏ thay đổi bằng `rollback()`) — người dùng chọn.
- 2026-12-02 [sprint-20] Hoãn mọi phép đo hiệu năng (`sprints/sprint-20/measurements.md`: đo lại R1 sau #54/#55, R2, R3) — còn nhiều chức năng chưa làm xong; khi hoàn thiện các chức năng sẽ đo toàn bộ một lần. Sprint-20 chốt DONE một phần (R4, R5 xong).
- 2026-12-02 [sprint-20] R5 (nhập/xuất `.sql`) và R4 (PostgreSQL thật, cây mọi database) làm trong sprint-20 độc lập với R1–R3; R6 (tách `s3b_db.dll` theo driver) bỏ — mỗi DLL một runtime tokio/heap/kho chứng chỉ nên tốn RAM hơn, `connId` trùng giữa DLL làm `s3b_cancel` dễ sai.
- 2026-12-16 [quy trình] [sprint-21] Hết task trong plan thì sửa thêm thẳng trên `SP-NN/release`, không tách branch — người dùng chốt; việc commit/push vẫn cần người dùng cho phép tới khi `git-flow.md` được cập nhật.
- 2026-12-16 [docs] [sprint-21] CHANGELOG nêu từng thay đổi người dùng thấy được; GitHub Release lấy nội dung từ mục của `CHANGELOG.md` — release notes cũ quá chung chung.
- 2026-12-16 [frontend] [sprint-21] ERD: chọn khoá ngoại thì phóng vừa cả hai bảng (tối đa max(zoom, 1)), chọn bảng thì tối thiểu 30% — ưu tiên đọc được; cửa sổ ERD mở phóng to.
- 2026-12-15 [frontend] [wails] [sprint-21] ERD là một cửa sổ riêng nhiều tab; ngắt kết nối thì giữ sơ đồ và khoá thao tác; đóng cửa sổ chính thì thoát app.
- 2026-12-10 [frontend] [sprint-21] Ô ngày không đọc được (infinity, 0000-00-00, số unix) vẫn có nút chọn ngày, OK ghi đè giá trị chuẩn; Mongo dùng UTC — người dùng chọn khác đề xuất.
- 2026-12-09 [rust] [sprint-21] Commit SQL: PostgreSQL CAST theo kiểu cột nhưng bỏ độ dài (tránh cắt chuỗi im lặng); SQL Server chuẩn hoá số nguyên, NULL dùng literal; huỷ Commit SQLite trả về ngay, không chờ busy_timeout.
- 2026-12-08 [rust] [frontend] [sprint-21] MongoDB trả canonical EJSON, FE tự rút gọn khi hiển thị — giữ đúng kiểu BSON khi sửa và Commit.
- 2026-12-08 [rust] [sprint-21] SQLite bật WAL khi mở, trừ read-only và đường dẫn UNC; không bật được thì im lặng giữ như cũ.
- 2026-12-04 [frontend] [go] [sprint-21] Kết nối nhập tay luôn lưu thành profile, mật khẩu chỉ lưu khi tick Save password (mặc định bỏ tick); profile mạng chưa lưu mật khẩu thì hỏi qua modal Connect ở mọi nơi kết nối.
- 2026-12-22 [sprint-22] [git] Xong branch nào thì commit luôn file sprint của branch đó (log, plan, verify) vào PR của branch, không dồn tới sprint_docs; phần đang tồn đi cùng PR của SP-22/sql_editor_tools; không commit ảnh lộ tên user máy (verify/sql_profile_transfer/out/VF-SPT-02-03.png) — người dùng chốt, áp dụng cả về sau. Branch kế chỉ tạo sau khi PR trước đã merge (đã ghi vào quy ước 2026-12-22).
- 2026-12-24 [frontend] [sprint-22] UI-16: mọi hộp chữ nhật trong app (nút, ô nhập, khung, bảng, modal, menu, tooltip, thông báo) bo góc theo góc của tab S3/SQL/ERD; hình tròn và viên thuốc giữ nguyên — người dùng chốt, yêu cầu ghi thành quy ước trong docs/conventions (đồng ý cho sửa). Ngoại lệ (Q41, Q42): nút trong hộp thoại, Settings và ô tìm kiếm giữ dạng viên thuốc; ô rất nhỏ (cao ≲22px, vd checkbox) giữ như cũ. Ngưỡng 22px xét ở cỡ giao diện Vừa (Q43); nút trong modal đang là hộp thì chuyển thành viên thuốc (Q44).
- 2026-12-24 [frontend] [sprint-22] Dải tab (UI-17, UI-18): tab cuối đang chọn có chân cong phải như bên trái, kể cả tab đang kéo (đảo "tab cuối thẳng phải" trước đó; tab đầu vẫn thẳng trái); khoảng tới nút cuộn/+ chỉ thu vừa đủ chỗ chân đầy đủ (~15–18px), không cho chân chạy dưới nút.
- 2026-12-25 [rust] [go] [frontend] [sprint-22] Huỷ SQL (R16): lệnh người dùng chạy chờ server tối đa 5 s rồi mới báo kết quả thật (câu đã xong giữ nguyên, có cờ `wrote`); app tự đọc vẫn huỷ ngay. SQL Server: huỷ làm mất kết nối khi phiên có transaction/USE/#temp/SET thì lần Run kế báo một lần, kể cả câu hiện "Canceled" (Q56, thay quyết định sprint-19 Q23=A "nối lại im lặng").
- 2026-12-26 [rust] [sprint-22] Huỷ SQL (R16), Q57: MySQL/MariaDB hết hạn 5 s khi huỷ thì lần Run kế tự nối lại; phiên có transaction/trạng thái thì báo một lần và không chạy câu đó (như SQL Server Q56).
- 2026-12-28 [quy trình] Branch tài liệu người dùng (sửa `docs/user-guide/**`, vd `SP-NN/user_docs`) đứng cuối, tách từ `origin/SP-NN/release` sau khi người dùng merge mọi PR tính năng (orchestrator dừng chờ merge riêng trước branch này) — người dùng chốt.

- 2026-12-28 [quy trình] [sprint-22] R10, R11, R12, R14, R15 chuyển sang sprint-23 (người dùng chốt 2026-12-17); `sprints/sprint-23/requirement.md` thêm bản thử ERD bằng GPUI có cổng dừng làm R1.
- 2026-12-29 [quy trình] Mọi bug của một sprint gộp một branch `SP-NN/bug_fixes` (mỗi bug vẫn có task, test, `RG` riêng), đứng trước các branch tính năng; tính năng vẫn mỗi yêu cầu một branch — người dùng chốt (`planning.md` §Branch).
- 2026-12-30 [rust] [sprint-23] Bản thử ERD GPUI: chỉ ship sau khi đã đo độ mượt (Q30); ngưỡng RAM 50% chấm lúc đứng yên, chấp nhận đỉnh khi zoom sát/vượt ngưỡng (~108–110 MB so 109,2), giữ card vẽ bằng quad (Q33) — người dùng chốt.

## Tóm tắt cũ

- (chưa có)
