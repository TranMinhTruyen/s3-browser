# code-reviewer — SP-21/erd_view — F29 — vòng 3 — 2026-12-15
- Trạng thái: XONG, kết luận CHƯA ĐẠT (B6, B7, P1)
- Phản hồi log: 020-verifier.md, 007-main-session.md

## Cần xử lý
Mã cũ (012, 015): B1–B4, Q1 đã đóng; B5 chủ ý không sửa. Mã mới đánh số tiếp.

### B6 [medium] Chọn lại đúng hồ sơ hoặc database đang chọn làm tab nhảy sang schema mặc định và mất vị trí bảng
- Vị trí: `frontend/src/pages/erd/components/ErdPickers.tsx:59-77` (`onPick`, `onChangeProfile`, `onChangeDatabase`).
- Vấn đề: option của Mantine gọi `onOptionSubmit` cả khi giá trị không đổi (`useSelectCombobox.onSubmitOption` không so sánh), còn `onPick` luôn đặt `schema: ''`. `pickTarget` vì vậy lấy `public`/`dbo`, id tab khác id cũ nên tab bị thay bằng `createTab` mới (`positions` rỗng, `viewport` null).
- Kịch bản (đã chạy bằng vitest tạm ngoài repo, store và `Combobox` thật, IPC giả): tab `["p1","app","audit"]`, mở ô database, bấm `app` → tab thành `["p1","app","public"]`. Ô hồ sơ, bấm lại hồ sơ đang chọn: kết quả giống vậy; hồ sơ đang xem database khác thì còn nhảy về database đăng nhập. Mở danh sách bằng bàn phím chọn sẵn mục hiện tại, nên Enter hai lần cũng gây lỗi. Bố cục người dùng đã kéo bị mất.
- Phương án sửa:
  ```ts
  // onChangeProfile: thêm điều kiện và thêm `profileId` vào deps
  if (!profile || profile.id === profileId) return;

  // onChangeDatabase: chọn lại database hiện tại thì giữ schema
  const onChangeDatabase = useCallback(
    (value: string | null) => value && onPick({ database: value, schema: value === database ? schema : '' }),
    [onPick, database, schema]
  );
  ```
  Không bỏ qua hẳn khi chọn lại cùng database: đường này gọi `OpenDatabase`, giúp mở lại database đã đóng; `nextId === id` nên sơ đồ và vị trí giữ nguyên. MySQL/MariaDB không ảnh hưởng (`pickTarget` tự đặt schema = database). Không sửa `useSelectCombobox` vì ba nơi khác đang dùng.
- Test cần thêm (`ErdPickers.test.tsx`): chọn lại hồ sơ hiện tại → `pickTarget` không được gọi; tab schema `sales` chọn lại `app` → `pickTarget` nhận `schema: 'sales'`. `erdStorePickers.test.ts`: `pickTarget` về đúng đích hiện tại → `order`, `positions`, `viewport` không đổi.
- Tiêu chí xong: chọn lại cùng hồ sơ hoặc database không đổi id tab và không mất vị trí bảng.
- Agent sửa: `react-frontend` (+ `react-tester`)

### B7 [medium] View ERD vào tab đang chọn dở: sơ đồ vừa yêu cầu bị thay, hoặc ô chọn vẫn hiện đích cũ
- Vị trí: `frontend/src/pages/erd/stores/erdStore.ts:143-160` (`openErd`, nhánh tab đã có).
- Vấn đề: `openErd` kích hoạt tab nhưng không huỷ lượt `pickTarget` đang chạy của tab đó và không xoá `pick`.
- Kịch bản:
  - Đã chạy bằng vitest tạm: tab X đang đổi sang database `other` (chờ `OpenDatabase`), `openErd(X)` được gọi, `OpenDatabase` trả về → X biến mất, tab đang mở là `["p1","other","public"]`. Người dùng xin X mà nhận Y. Gặp khi server chậm, hoặc khi tab khác chọn trúng đích X.
  - Theo code: ở tab X chọn hồ sơ không có database đăng nhập (`pick` chờ database), rồi View ERD X từ cửa sổ chính → sơ đồ X nhưng ô chọn vẫn hiện hồ sơ kia.
- Phương án sửa:
  ```ts
  const existing = get().tabs[id];
  dropLoad(pickKey(id)); // yêu cầu mở mới hơn lượt chọn dở của tab này
  ...
  if (state.tabs[id]) {
    state.tabs[id].connected = true;
    state.tabs[id].pick = null;
    return;
  }
  ```
  `pickTarget` gọi `openErd` ở bước cuối rồi `return` ngay nên việc huỷ không ảnh hưởng nó. Lượt nạp sơ đồ (`controllers` khoá `id`) không bị đụng tới.
- Test cần thêm (`erdStorePickers.test.ts`, nhóm `races`): `openErd` cùng tab khi `OpenDatabase` đang chờ → sau khi resolve, `order` và `activeTab` vẫn là tab X, `pick` null, `loadSchemas` không được gọi; `pick` đang chờ database → `openErd` xoá `pick`.
- Tiêu chí xong: sau `openErd(X)`, tab X còn nguyên và ô chọn hiện đích của X.
- Agent sửa: `react-frontend` (+ `react-tester`)

### P1 [medium] Đổi schema trong cùng database đọc lại toàn bộ cây đối tượng trước khi nạp sơ đồ
- Vị trí: `frontend/src/pages/erd/stores/erdStore.ts:189-191` (`pickTarget`).
- Vấn đề: PostgreSQL và SQL Server luôn gọi `GetSchemaTree` để lấy tên schema, dù tab đã có `schemas` của đúng database đó. Lệnh này trả tên mọi bảng, view, index, trigger của mọi schema và phải xong thì `GetSchemaMetadata` mới bắt đầu.
- Chi phí mỗi lần đổi schema: hiện có `OpenDatabase` + `GetSchemaTree` + `GetSchemaMetadata` + `ListDatabases` (4 lời gọi; đã xác nhận 1 lần `loadSchemas` bằng vitest tạm với `schemas` có sẵn). Sau khi sửa còn 3, bỏ đúng lời gọi có payload tăng theo số đối tượng của cả database. Chưa đo thời gian trên database lớn.
- Phương án sửa: chụp danh sách của tab trước `await` đầu tiên.
  ```ts
  const tab = get().tabs[id];
  if (!tab) return;
  // Cùng database thì dùng lại danh sách schema đã nạp (nút Refresh nạp lại danh sách này).
  const isSameDatabase = tab.request.profileId === target.profileId && tab.request.database === target.database;
  const known = isSameDatabase ? tab.schemas : null;
  ...
  schemas = known ?? (await fetchSchemaNames(target, signal));
  if (signal.aborted) return;
  ```
  Giữ `OpenDatabase` vì database có thể đã đóng (đã mở thì Go trả về ngay).
- Phương án khác: thêm lệnh Go/Rust chỉ trả tên schema; không chọn vì mở rộng phạm vi.
- Test cần thêm (`erdStorePickers.test.ts`): tab có `schemas`, đổi schema cùng database → `loadSchemas` không được gọi, tab mới giữ nguyên `schemas`; `schemas` null → gọi 1 lần; cùng tên database nhưng khác hồ sơ → gọi 1 lần.
- Tiêu chí xong: đổi schema khi đã có danh sách không gọi `GetSchemaTree`.
- Agent sửa: `react-frontend` (+ `react-tester`)

### Low, không chặn
- B8 [low] `frontend/src/pages/erd/stores/erdStore.ts:241-261`: khi kết nối hỏng lúc mở tab từ cửa sổ chính, `load`, `loadSchemaNames` và `loadDatabases` cùng chạy và mỗi lời gọi tự hiện toast, tối đa 3 toast (trước F29 là 1). Cách sửa: thêm tham số `showMessage` cho `loadSchemas` (mặc định true), `loadSchemaNames` truyền false; `loadDatabases` giữ toast vì là nơi duy nhất báo lý do danh sách trống. Agent: `react-frontend`.

### Kế hoạch sửa
```
1. react-frontend: B6, B7, P1
2. react-tester: test cho B6, B7, P1 (mục "Test cần thêm")
3. verifier: lớp fe, chạy lại VF-ERD-12, VF-ERD-13
Bỏ qua được (low): B8
```
Báo cho planner: không có. Cần hỏi người dùng: không có.

## Kết quả
- Phạm vi: diff chưa commit so với 962a4aa, phần F29 và sửa test `CreateForeignKeyModal.test.tsx`. Không chạy lại `s3b-check` và Playwright. Test tạm nằm ở scratchpad, không ghi vào repo.
- `pickTarget`: kiểm `signal.aborted` sau mỗi `await`; chọn lại liên tiếp, đóng tab giữa chừng, đổi tab (không cướp tab đang mở), trùng đích và lỗi mở đều đúng, ngoài B6, B7. Hồ sơ ngắt kết nối giữa chừng: `OpenDatabase` hoặc đọc schema lỗi → giữ sơ đồ cũ, tab trống giữ hồ sơ.
- Effect của `ErdPickers`: không có vòng lặp. `loadDatabases` chỉ phụ thuộc giá trị nguyên thuỷ, chạy 1 lần mỗi lần mount hoặc đổi hồ sơ; `loadSchemaNames` lỗi thì `schemas` vẫn null, deps không đổi nên không gọi lại. Đổi tab gọi lại `ListDatabases` 1 lần, không gọi `GetSchemaTree` nếu đã có danh sách.
- `Combobox`: `placeholder` mặc định là `label`, `clearable` mặc định true; `AwsProfileCombobox`, `TabActionBar`, `SqlTabActionBar` không truyền hai prop này ở nơi gọi nên giữ hành vi cũ.
- Go: `connectedIds` chỉ giữ `RLock` khi chép id, không IO, không gọi lồng khoá; trả slice rỗng thay vì nil. Event phát sau khi nhả khoá, và hồ sơ mới được lưu trước `attach` nên `loadProfiles` không lỡ hồ sơ.
- Secret: chỉ thêm danh sách id; `DbProfileOutput` vẫn chỉ có `hasSecret`, không có mật khẩu.
- i18n: key mới của `erd.json` và các key dùng lại (`sqlTab:search.*`, `common:tab.add`) có đủ 7 ngôn ngữ.
- Test flaky `CreateForeignKeyModal.test.tsx`: chờ lượt xem trước xong rồi mới đổi mock, đúng nguyên nhân ghi ở 007; assert không bị làm yếu. Theo 007, lần chạy đủ sau khi sửa vẫn còn 1 timeout ở `ConnectModal.auth.test.tsx` (ngoài F29), nên chưa có lần chạy đủ nào sạch sau sửa; vòng verifier kế tiếp cần xác nhận.
- Kết luận: CHƯA ĐẠT, đang chặn: B6, B7, P1.
<!-- end -->
