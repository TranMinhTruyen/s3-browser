# code-reviewer — SP-21/erd_view — B5, B8, cây cửa sổ chính mở theo ERD — vòng 5 — 2026-12-16
- Trạng thái: XONG, kết luận CHƯA ĐẠT (B9, B10)
- Phản hồi log: 007-main-session.md (dòng cuối), 025-react-tester.md, 026-verifier.md, 027-verifier.md

## Cần xử lý

```
B5: đã sửa đúng ở mức hồ sơ
B8: sửa đúng phần giảm toast, nhưng nuốt lỗi ở trường hợp khác (chi tiết ở B9)
```

### B9 [medium] Lỗi nạp danh sách database hoặc schema bị nuốt khi không có lượt nạp sơ đồ nào chạy cùng
- Vị trí: `frontend/src/pages/erd/stores/erdStore.ts`, `loadDatabases` và `loadSchemaNames`.
- Vấn đề: hai hàm tắt toast với lý do lượt nạp sơ đồ báo lỗi thay. Lý do này không đúng ở hai trường hợp:
  - `ListDatabases` luôn chạy trên kết nối của database đăng nhập (`submodule_conn_mng.go`, `listDatabases` dùng `main.connId`), còn sơ đồ của database khác chạy trên kết nối riêng. Kết nối đăng nhập hỏng thì sơ đồ vẫn đọc được, không có toast nào.
  - Quay lại tab đã `ready` chạy lại `loadDatabases` (và `loadSchemaNames` nếu `schemas` còn null) mà không nạp lại sơ đồ.
- Kịch bản (theo code, chưa chạy thử): MySQL, database đăng nhập `app`, ERD đang xem `shop`; server đóng kết nối của `app` (MySQL actor đánh dấu hỏng và từ chối mọi lệnh sau). Chuyển tab rồi quay lại: ô database chỉ còn `shop`, hoặc giữ danh sách cũ, không có lời giải thích. Trước thay đổi này có toast.
- Phương án sửa: chỉ im lặng khi có lượt khác đang chạy cho đúng tab đó.
  ```ts
  // loadDatabases
  const tab = get().tabs[get().activeTab];
  // Chỉ im lặng khi lượt nạp sơ đồ hoặc lượt chọn database đang chạy: lượt đó sẽ báo lỗi kết nối.
  const isReportedElsewhere = tab?.status === 'loading' || !!tab?.pick?.database;
  ... showMessage: !isReportedElsewhere

  // loadSchemaNames
  const schemas = await fetchSchemaNames(tab.request, new AbortController().signal, tab.status !== 'loading');
  ```
  Nút Refresh gọi `load` trước nên `status` đã là `loading` khi `loadSchemaNames` đọc store; mở tab mới cũng vậy. B8 vẫn giữ một toast khi cả kết nối hỏng lúc mở tab. `loadSchemaNames` phải đọc `status` từ `get()` lúc được gọi như hiện nay.
- Giới hạn còn lại: kết nối đăng nhập hỏng đúng lúc mở tab mới thì lần đầu vẫn im lặng, toast hiện ở lần chuyển tab sau. Muốn báo ngay phải chờ kết quả của `load`; chưa đáng làm phức tạp.
- Test cần sửa/thêm (`erdStorePickers.test.ts`): đổi case "an open diagram already has a database: no toast" thành tab `loading` → không toast; tab `ready` → có toast; `pick` có database → không toast; `loadSchemaNames` với tab `loading` → `showMessage` false, tab `ready` → true.
- Tiêu chí xong: tab `ready` mà `ListDatabases` hoặc `GetSchemaTree` lỗi thì có đúng một toast; mở tab khi cả kết nối hỏng vẫn chỉ một toast.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B10 [medium] ERD mở database tạo sau khi cây đã nạp thì cây không hiện database đó
- Vị trí: `frontend/src/pages/sql/stores/dbTreeStore.ts:109-119` (`loadDbSchemas`), lộ ra qua `SqlWorkspace.tsx:69-72`.
- Vấn đề: `openDatabase` ghi vào `tree.dbs`, nhưng `rebuild` dựng node theo `tree.databases`, là danh sách chụp lúc nạp cây. Danh sách ở ERD mới hơn vì nạp lại mỗi lần mở hoặc chuyển tab.
- Kịch bản (theo code, chưa chạy thử): kết nối PostgreSQL, chạy `CREATE DATABASE moi` ở tab query, sang ERD chọn `moi`. Cửa sổ chính gọi `GetSchemaTree` cho `moi` nhưng cây không có node nào tới khi bấm Refresh. Trái yêu cầu "cây ở cửa sổ chính cũng mở database đó".
- Phương án sửa, trong `set` của nhánh thành công ở `loadDbSchemas`, trước `rebuild`:
  ```ts
  // Database tạo sau khi nạp cây (ví dụ mở từ ERD) chưa có trong danh sách.
  if (tree.status === 'ready' && !tree.databases.includes(database)) {
    tree.databases = [...tree.databases, database].sort();
  }
  ```
  - Phải có điều kiện `status === 'ready'`: lúc đang nạp, `loadTree` dùng `databases.length === 0` để biết lần tải đầu, và tự gộp `dbs` vào danh sách khi xong.
  - Không thêm ở bước đầu của `openDatabase`: tab query khôi phục có thể trỏ tới database đã xoá, mở lỗi sẽ để lại node giả.
- Test cần thêm (`dbTreeStore.test.ts`): cây ready không có `moi`, `openDatabase('pg', 'moi')` → có node `moi` ở trạng thái ready, đúng thứ tự; mở lỗi → không thêm node; mở khi cây đang nạp lần đầu → database đăng nhập vẫn tự mở.
- Tiêu chí xong: chọn database mới tạo ở ERD thì cây cửa sổ chính hiện node đó đang mở, không cần Refresh.
- Agent sửa: `react-frontend` (+ `react-tester`)

### Low, không chặn
- B11 [low] `dbTreeStore.ts:96-97`: lượt mở do event mà `GetSchemaTree` lỗi (ví dụ quá 30 s) thì cửa sổ chính gọi `CloseDatabase`, đóng luôn database ERD đang dùng; tab ERD chuyển sang mất kết nối và cửa sổ chính hiện toast. Hiếm, và chọn lại database ở ERD là mở lại được. Nếu sửa: lượt mở từ event không gọi `CloseDatabase` khi đọc schema lỗi, chỉ bỏ entry trên cây. Agent: `react-frontend`.

### Kế hoạch sửa
```
1. react-frontend: B9, B10
2. react-tester: test cho B9, B10
3. verifier: lớp fe, chạy đủ Playwright erd_view
Bỏ qua được (low): B11
```
Báo cho planner: không có. Cần hỏi người dùng: không có.

## Kết quả
- Phạm vi: thay đổi chưa commit so với deacb74. Chỉ đọc code, không chạy test hay script. Kết quả lệnh lấy từ 026 và 027.
- `SqlWorkspace` nghe `DbConnectionChanged`:
  - Không mở lặp: database đã có entry (`loading` hoặc `ready`) thì `openDatabase` trả về ngay. `OpenDatabase` của cửa sổ chính cho database đã mở không phát event nữa nên không có vòng lặp.
  - Không mở lại database vừa đóng ở luồng thường: chỉ xử lý `connected = true`, và event mở được phát trước khi `OpenDatabase` trả lời. Event và trả lời IPC đi hai đường, không có bảo đảm thứ tự; muốn lỗi thì event phải đến sau cả lượt đóng. Không tính là phát hiện.
  - Lần kết nối đầu: event tới trước khi `isConnected` hoặc trước khi có cây thì bỏ qua. Event tới khi cây đang nạp thì mở sớm database đăng nhập; `loadTree` sau đó không mở lần hai, tệ nhất đọc `GetSchemaTree` thêm một lần. Trạng thái cuối đúng.
  - Refresh cây đang chạy: `loadTree` gộp `dbs` vào danh sách và nạp lại các database `ready`, nên không mất database ERD vừa mở.
  - Ngắt kết nối: entry bị `dropProfile` xoá; event đến muộn bị chặn bởi `isConnected`. Nếu ERD mở đúng lúc đang ngắt thì có thể hiện một toast "chưa kết nối".
  - Chế độ S3 không làm mất event: `MainLayout` giữ `SqlWorkspace` mounted sau lần vào đầu tiên.
- `loadProfiles` không tắt nhầm tab đang kết nối: `openErd` và handler event đều gọi `loadProfiles` mới ngay trong cùng lượt đồng bộ, `scope` bỏ kết quả của lượt cũ, kể cả khi nó về sau. Hàm chỉ tắt, không bật lại. Tab trống có `profileId` rỗng vốn đã `connected = false`.
- B5 chỉ xét theo hồ sơ: đóng riêng một database đúng lúc cửa sổ ERD khởi động vẫn có thể lỡ, vì `connectedIds` không có thông tin database. Biên rất hẹp, không tính là phát hiện.
- Test ở 025 assert đúng hành vi hiện tại, nhưng case "an open diagram already has a database: no toast" chốt luôn hành vi sai của B9. Chưa có test mở database không nằm trong danh sách của cây (B10).
- 026 ghi VF-ERD-12 KHÔNG ĐẠT do spec (backend đã mở sẵn database nên không phát event, khớp với code `openDatabase`); 027 chạy lại sau khi sửa spec: 16/16 đạt.
- Kết luận: CHƯA ĐẠT, đang chặn: B9, B10.
<!-- end -->
