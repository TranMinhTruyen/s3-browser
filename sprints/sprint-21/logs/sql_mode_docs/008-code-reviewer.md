# code-reviewer — SP-21/sql_mode_docs — D1-D5 — vòng 1 — 2026-12-16

- Trạng thái: XONG
- Phản hồi log: không có

## Cần xử lý

Số dòng guide: en/vi/ja dùng số đầu, de/ru/zh-CN/zh-TW dùng số sau dấu `/`. Mọi lỗi dưới đây có ở cả 7 ngôn ngữ (các bản dịch bám sát bản en).

### B1 [high] Guide nói nút Run SQL chạy phần đang chọn, thực tế nút luôn chạy toàn bộ văn bản
- Vị trí: `docs/user-guide/<lang>/user-guide.md:463/465` (mục 11.4 bước 3); code [SqlTabDetail.tsx:195](frontend/src/pages/sql/components/SqlTabDetail.tsx#L195).
- Vấn đề: `onClickExecute` luôn gửi `state.doc.toString()`; chỉ `onExecuteShortcut` (Ctrl+E, dòng 201-205) xét vùng chọn. Câu "Press Ctrl+E or click Run SQL. The selected text runs; ..." sai với nút.
- Kịch bản: editor có `select ...; delete from orders;`, bôi đen câu `select`, bấm **Run SQL** theo guide → cả `delete` cũng chạy và có hiệu lực ngay (tab truy vấn không có Commit) → mất dữ liệu.
- Phương án sửa: thay hai câu đầu của bước 3, giữ phần còn lại của bước:
  - en: `Press **Ctrl+E** to run the selected text; without a selection the whole text runs. The **Run SQL** button always runs the whole text, even if a part is selected.`
  - vi: `Nhấn **Ctrl+E** để chạy phần văn bản đang chọn; nếu không chọn gì thì chạy toàn bộ văn bản. Nút **Chạy SQL** luôn chạy toàn bộ văn bản, kể cả khi đang chọn một phần.`
  - ja: `**Ctrl+E** を押すと選択したテキストが実行され、選択がなければテキスト全体が実行されます。**SQLを実行**ボタンは、一部を選択していても常にテキスト全体を実行します。`
  - de: `Drücken Sie **Ctrl+E**, um den markierten Text auszuführen; ohne Markierung wird der gesamte Text ausgeführt. Die Schaltfläche **SQL ausführen** führt immer den gesamten Text aus, auch wenn ein Teil markiert ist.`
  - ru: `Нажмите **Ctrl+E**, чтобы выполнить выделенный текст; без выделения выполняется весь текст. Кнопка **Выполнить SQL** всегда выполняет весь текст, даже если выделена его часть.`
  - zh-CN: `按 **Ctrl+E** 运行选中的文本；没有选中内容时运行全部文本。**运行 SQL** 按钮始终运行全部文本，即使选中了其中一部分。`
  - zh-TW: `按 **Ctrl+E** 執行選取的文字；沒有選取內容時執行全部文字。**執行 SQL** 按鈕一律執行全部文字，即使選取了其中一部分。`
  - Bảng phím tắt (dòng Ctrl+E) đã đúng, giữ nguyên. Dựng lại 7 PDF.
- Phương án khác: sửa app để nút cũng chạy vùng chọn. Không chọn: plan cấm đổi code app ở branch này; người dùng muốn thì mở task sau.
- Test cần thêm/sửa: không có.
- Tiêu chí xong: 7 guide phân biệt Ctrl+E và nút; 7 PDF mới hơn guide.
- Agent sửa: `react-frontend`

### B2 [medium] Chú thích trên ảnh `sql-workspace` bảo nhấp đúp view để mở dữ liệu, thực tế không có gì xảy ra
- Vị trí: [annotations.json:468](docs/scripts/annotations.json#L468) (`sql-workspace.tree`), [shots.mjs:974](docs/scripts/shots.mjs#L974); code [DbTreeRow.tsx:63](frontend/src/pages/sql/navbar/DbTreeRow.tsx#L63) chỉ mở khi `meta.kind === 'table'`.
- Vấn đề: chữ sai nằm sẵn trong 7 ảnh `sql-workspace.png` (dùng ở guide, PDF và README); khung đỏ cũng bao cả **Views** / `order_totals`. Câu chữ trong guide 11.3 (bảng hoặc collection) thì đúng.
- Kịch bản: làm theo ảnh, nhấp đúp `order_totals` → không mở gì.
- Phương án sửa:
  1. `annotations.json` `sql-workspace.tree`: en `Double-click a table to open its data`; vi `Nhấp đúp vào bảng để mở dữ liệu`; ja `テーブルをダブルクリックしてデータを開きます`; zh-CN `双击表即可打开其数据`; zh-TW `按兩下資料表即可開啟其資料`; ru `Дважды щёлкните таблицу, чтобы открыть её данные`; de `Tabelle doppelt anklicken, um ihre Daten zu öffnen`.
  2. `shots.mjs` `treeNames`: bỏ `L(NAV, 'tree.views')` và `'order_totals'` để khung chỉ bao phần bảng.
  3. Chụp lại với `SHOTS_ONLY=sql` cho 7 ngôn ngữ, dựng lại 7 PDF.
- Test cần thêm/sửa: không có.
- Tiêu chí xong: 7 ảnh `sql-workspace.png` không còn chữ "view" trong chú thích, khung không bao `Views`.
- Agent sửa: `react-frontend`

### B3 [medium] "MongoDB also checks the host name with Verify CA" thiếu MySQL, MariaDB và SQL Server
- Vị trí: `docs/user-guide/<lang>/user-guide.md:427/429`; code `rust/src/drivers/mysql/mod.rs` (doc của `ssl_opts`), `rust/src/drivers/sqlserver/mod.rs` (doc của `attempts`).
- Vấn đề: comment code ghi rõ `verify-ca` của hai driver này thực tế nghiêm ngặt như `verify-full`. Guide làm người đọc hiểu chỉ MongoDB như vậy.
- Kịch bản: MySQL nối bằng IP, chứng chỉ chỉ có tên máy, chọn **Verify CA** → bị từ chối dù guide nói chỉ kiểm CA. (Chưa chạy với server thật, kết luận từ code và comment.)
- Phương án sửa: thay câu cuối của gạch đầu dòng, en: `MySQL, MariaDB, SQL Server and MongoDB also check the host name with **Verify CA**.`; vi: `MySQL, MariaDB, SQL Server và MongoDB cũng kiểm tra tên máy chủ với **Xác minh CA**.`; 5 bản còn lại chỉ thêm ba tên vào chủ ngữ và sửa động từ số nhiều (de `prüfen`, ru `проверяют`). Dựng lại PDF.
- Test cần thêm/sửa: không có.
- Tiêu chí xong: cả 7 guide nêu đủ 4 loại.
- Agent sửa: `react-frontend`

### B4 [medium] Guide hứa luôn hỏi mật khẩu khi kết nối, nhưng Connect và Run trong tab không hỏi
- Vị trí: `docs/user-guide/<lang>/user-guide.md:415/417` ("Leave it empty to be asked every time you connect") và `:463/465` ("If the profile is not connected, it is connected first"); code [SqlTabDetail.tsx:190](frontend/src/pages/sql/components/SqlTabDetail.tsx#L190), [useSqlRunner.ts:82](frontend/src/pages/sql/hooks/useSqlRunner.ts#L82), [dbProfileStore.ts:204](frontend/src/pages/sql/stores/dbProfileStore.ts#L204).
- Vấn đề: chỉ `DbProfiles` (nhấp đúp hoặc menu chuột phải) mở cửa sổ nhập mật khẩu. Nút **Connect** và **Run SQL**/Ctrl+E của tab gọi thẳng `ConnectDb` không kèm mật khẩu.
- Kịch bản: profile PostgreSQL lưu không mật khẩu, chọn ở tab, bấm Run → lỗi đăng nhập, không có cửa sổ hỏi.
- Phương án sửa:
  1. Mục 11.2, en: `Leave it empty to be asked each time you connect from the profile list.`
  2. Mục 11.4 bước 3, sau "it is connected first", en: `, but you are not asked for a password there: connect a profile saved without a password from the profile list first.`
  3. Dịch cùng nghĩa ở 6 bản còn lại, dựng lại PDF.
- Phương án khác: sửa app để tab cũng hỏi mật khẩu: ngoài phạm vi branch, ghi ở "Vấn đề có sẵn".
- Test cần thêm/sửa: không có.
- Tiêu chí xong: 7 guide nêu việc hỏi mật khẩu chỉ ở danh sách profile.
- Agent sửa: `react-frontend`

### B5 [medium] Không cảnh báo các sửa đổi còn lại bị bỏ khi Commit lỗi giữa chừng trên MongoDB standalone
- Vị trí: `docs/user-guide/<lang>/user-guide.md:560/562`; `CHANGELOG*.md`, mục Known issues, dòng MongoDB (dòng 39); code [TableDataView.tsx:154](frontend/src/pages/sql/components/tableStructure/TableDataView.tsx#L154).
- Vấn đề: khi `isMongo && applied > 0`, code gọi `rollback()` rồi tải lại, nên thay đổi bị lỗi và các thay đổi sau nó biến mất khỏi lưới. Tài liệu chỉ nói phần trước đã lưu và dữ liệu được tải lại.
- Kịch bản: sửa 10 document, document thứ 4 lỗi → 3 đã lưu, 7 sửa đổi còn lại mất, phải nhập lại.
- Phương án sửa: thêm vào cuối ô bảng guide và cuối dòng Known issues, en: `The failed change and the ones after it are discarded, so you must enter them again.`; vi: `Thay đổi bị lỗi và các thay đổi sau nó bị bỏ, bạn phải nhập lại.`; dịch cùng nghĩa ở 5 bản còn lại. Dựng lại PDF.
- Test cần thêm/sửa: không có.
- Tiêu chí xong: 7 guide và 7 CHANGELOG có câu này.
- Agent sửa: `react-frontend`

### C1 [medium] `git-flow` chưa được phép commit `CHANGELOG*.md`, trong khi release.md và workflow mới bắt buộc có — Cần người dùng quyết
- Vị trí: `.claude/agents/git-flow.md:56` và `:77` (chế độ docs chỉ add `sprints/`, `memory/`, `build/config.yml`), `:179` (stable chỉ `git add -- build/config.yml`); `docs/conventions/release.md:19-20`, `:29`; `.github/scripts/release-notes.sh`.
- Vấn đề: `release-notes.sh` dừng với exit 1 khi CHANGELOG thiếu mục của version. Theo đúng `git-flow.md` hiện tại, mục CHANGELOG không được commit hoặc git-flow dừng vì thấy file lạ.
- Kịch bản: sprint-21 DONE, orchestrator đổi tên `[Unreleased]` thành version → git-flow từ chối hoặc bỏ sót → workflow phát hành lỗi.
- Phương án sửa (người dùng tự sửa, `.claude/**` bị chặn ghi với agent): thêm `CHANGELOG*.md` vào danh sách ` M` cho phép ở dòng 56; thêm `':(top)CHANGELOG*.md'` vào lệnh add ở dòng 77; dòng 179 thành `git add -- build/config.yml ':(top)CHANGELOG*.md'`, và nới các bước kiểm diff đi kèm.
- Phương án khác: đưa CHANGELOG của version vào một feature PR trước DONE. Không đề xuất: lệch quy trình vừa viết trong release.md.
- Test cần thêm/sửa: không có.
- Tiêu chí xong: ba chỗ trên cho phép CHANGELOG. Không chặn nội dung tài liệu của branch, nhưng phải xong trước bước B6.
- Agent sửa: không có (người dùng)

### Phát hiện low

- B6 [low] `CHANGELOG*.md:13`: "Redis shows `db0` to `db15`" chỉ đúng với cấu hình mặc định; `rust/src/drivers/redis/actor.rs` hỏi `CONFIG GET databases`, guide đã ghi đúng → en `Redis shows its numbered databases (db0, db1...)`, sửa 7 bản. Agent: `react-frontend`
- B7 [low] `user-guide.md:455/457`: "at most 100 tabs can be open" không đúng: giới hạn chỉ có ở `sqlTabStore.openFiles`, nút **+** (`addTab`) không chặn; quá 100 tab thì Go từ chối lưu bố cục và không báo → en `keep at most 100 tabs open, because with more the tabs are not saved for the next start`, sửa 7 bản. Agent: `react-frontend`
- B8 [low] `user-guide.md:548/550` và `CHANGELOG*.md`: nút chọn ngày giờ chỉ hiện khi ô đang được sửa → thêm "while you edit the cell" (7 bản). Agent: `react-frontend`
- Q1 [low] `README.{vi,ja,de,ru,zh-CN,zh-TW}.md`: tên SSL mode để tiếng Anh (`Disable, Allow...`) trong khi giao diện và guide đã dịch → dùng nhãn như bảng SSL ở guide 11.2 của từng ngôn ngữ. Agent: `react-frontend`
- Q2 [low] `CHANGELOG.zh-CN.md`, `CHANGELOG.zh-TW.md`: gọi tab là "选项卡" / "分頁", giao diện và guide dùng "标签页" / "索引標籤" → thay cho khớp. Agent: `react-frontend`
- Q3 [low] `docs/ARCHITECTURE.{vi,ja,de,ru,zh-CN,zh-TW}.md`, mục "Bên trong Rust": thiếu ý "đường đi của một request vẽ trong `rust/README.md`" mà bản en có; dòng `rust/` trong cây thư mục ở cả 6 bản chỉ nêu `s3b_db.dll`, thiếu `s3b_file.dll` → bổ sung. Agent: `react-frontend`

### Kế hoạch sửa

```
1. react-frontend (một lượt, vì phải dựng lại PDF):
   a. Guide 7 ngôn ngữ: B1, B3, B4, B5, B7, B8
   b. CHANGELOG 7 ngôn ngữ: B5, B6, B8, Q2
   c. annotations.json + shots.mjs: B2, chụp lại sql-workspace x7
   d. README, ARCHITECTURE bản dịch: Q1, Q3
   e. Dựng lại 7 PDF sau cùng
2. Test: không có (không đổi code app)
Báo cho planner trước: không có
Cần người dùng quyết trước: C1 (sửa .claude/agents/git-flow.md, cần xong trước B6 của quy trình)
Bỏ qua được (low, không chặn): B6, B7, B8, Q1, Q2, Q3
```

## Kết quả

Đã kiểm:
- Bản en (guide chương 11, CHANGELOG, README, ARCHITECTURE 2.11) đối chiếu với code frontend, Go, Rust. Ngoài các mã trên, các điểm đã đối chiếu đều khớp: cổng và database mặc định, thứ tự SSL, bảng method mongosh, luật số, lệnh Redis bị chặn, 10.000 dòng, 5 phút, 10 MB, encoding, thứ tự commit, ERD 30%, bảng method Rust so với `METHODS`, luồng event ERD.
- 6 bản dịch: đọc chương 11 và CHANGELOG `[Unreleased]` của cả 6; so bằng script số, chuỗi trong backtick và số dòng của guide, CHANGELOG, ARCHITECTURE 2.11 (lệch còn lại chỉ là chữ được dịch hoặc Q3); so nhãn in đậm với file locale, các nhãn không khớp là tiêu đề, phím hoặc chuỗi có tham số. ARCHITECTURE 2.11: đọc đủ bản vi, đọc phần thay đổi của de và ja, còn ru, zh-CN, zh-TW chỉ đọc các đoạn commit, ERD, hàng chờ.
- `release-notes.sh` chạy thử với `1.1.0-beta.20`, cả bản LF và CRLF: đúng mục. Thiếu mục thì dừng trước khi build; tham số được quote; quyền workflow không đổi. Không có phát hiện.
- `shots.mjs`, `sql-demo.mjs`, `annotate.ts`, `pageOptions.ts`, `playwright.config.ts`: không thấy secret hay đường dẫn cá nhân; `annotations.json` đủ 7 ngôn ngữ ở mọi mục.
- `docs/conventions/{release,frontend}.md` khớp workflow và `ErdToolbar.tsx`; phần lệch nằm ở `git-flow.md` (C1).

Chưa kiểm: bảng kết quả của verifier (007 chưa có khi viết log này); nội dung bên trong PDF; các ảnh khác ngoài `sql-workspace.png` bản en.

### Vấn đề có sẵn

- `SqlTabDetail.tsx:195`: nút Run SQL bỏ qua vùng chọn, khác Ctrl+E.
- `SqlTabDetail.tsx:190`, `useSqlRunner.ts:82`: kết nối từ tab không hỏi mật khẩu với profile không lưu mật khẩu.
- `sqlTabStore.ts:254`: `addTab` không chặn ở `MAX_SQL_TABS`; quá 100 tab thì bố cục không được lưu mà không có thông báo.

### Cần cập nhật CLAUDE.md

- Không có với `CLAUDE.md`. File agent cần sửa: `.claude/agents/git-flow.md` (C1).

**Kết luận: CHƯA ĐẠT**, đang chặn: B1, B2, B3, B4, B5, C1 (chờ người dùng); còn phải đối chiếu kết quả verifier 007.

<!-- end -->
