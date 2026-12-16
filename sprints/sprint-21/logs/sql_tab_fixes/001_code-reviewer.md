# code-reviewer — SP-21/release (chưa commit) — sql_tab_fixes — vòng 1 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: không có

## Cần xử lý

Không có phát hiện từ `medium` trở lên. Hai mục `low`, không chặn:

- Q1 [low] [DbProfileModal.tsx](frontend/src/pages/sql/modals/dbProfile/DbProfileModal.tsx) (JSDoc phía trên `createMantineModal`): dòng "Trả về `true` khi chế độ connect kết nối xong..." dài hơn 150 ký tự, comment xung quanh ngắt ở 120 → ngắt lại đoạn JSDoc. Agent: `react-frontend`
- C1 [low] [zh-TW/sqlTab.json:43](frontend/src/locales/zh-TW/pages/sql/sqlTab.json#L43): `toast.tabLimit` dùng "SQL 分頁", còn hướng dẫn 11.4, CHANGELOG zh-TW và nút + (`common.json` `tab.add` = "新增索引標籤") dùng "索引標籤". Các key cũ `tooManyTabs`, `filesMissing` cùng file cũng dùng "分頁" → đổi cả ba key sang "索引標籤" trong một lần, không đổi riêng key mới. Agent: `react-frontend`

### Kế hoạch sửa
```
Bỏ qua được (low, không chặn): Q1, C1 (react-frontend)
```

## Kết quả

### Promise của modal (nút Run kẹt)
| Tình huống | Kết quả |
| --- | --- |
| X, Escape, click ngoài, nút Huỷ | đều qua `guardedClose`: `resolve(false)` rồi `hide()`; `run` dừng, `finally` tắt `running` |
| Đóng khi đang kết nối (X/Escape/click ngoài; nút Huỷ bị khoá khi submit) | resolve `false` ngay; modal unmount thì `useUnmountSignal` huỷ IPC, `busy` được xoá; không chạy SQL |
| Kết nối lỗi rồi thử lại | modal giữ mở, promise vẫn chờ; lần thành công mới `resolve(true)` |
| `show()` hai lần khi modal đang mở | trả cùng một promise; lần Run cũ đã abort nên SQL chỉ chạy một lần |
| Modal bị `remove()` hoặc `hide()` mà không resolve | promise treo mãi (script xác nhận), nhưng chế độ connect không có đường nào như vậy: `remove()` chỉ gọi trong `onExitTransitionEnd`, sau khi đã resolve |

Giới hạn: chưa kiểm trường hợp mở lại modal trong lúc đang chạy hiệu ứng đóng. Không đọc được mã nguồn nice-modal trong `node_modules` (bị chặn); hành vi promise kiểm bằng script tạm chạy ngoài repo, không có DOM.

### Các điểm khác
- `connectDbProfile` chỉ còn được gọi trong `connectProfile.ts`.
- Giới hạn tab: `addTab` và `openFiles` đều chặn ở 100. `closeProfileTables` chỉ thêm tab khi không còn tab SQL nào. `restoreTabs` nạp dữ liệu Go đã giới hạn khi lưu. Tab bảng không được tính, khớp `serializeTabs` và `maxTabs` ở Go.
- Profile của tab đổi khi modal đang mở: `detach` abort lần chạy, `run` kiểm `signal.aborted` sau khi kết nối nên không chạy nhầm. Modal khoá cấu hình, chỉ nhập mật khẩu.
- Toast: mỗi đường kết nối chỉ có một toast (modal tự toast, hoặc `connectProfile` toast).
- Hành vi đổi theo đúng ý định: server mạng không cần mật khẩu (Redis không auth, PostgreSQL trust) giờ cũng mở modal mỗi lần Run khi chưa kết nối, giống danh sách profile (rủi ro R8 đã ghi trong memory).
- Tài liệu: 7 CHANGELOG và 7 hướng dẫn (11.2, 11.4) cùng nội dung, đúng hành vi code; nhãn Connect, Run SQL, Connect to database khớp locale từng ngôn ngữ. Key `tabLimit` có đủ 7 ngôn ngữ, đúng placeholder `{{max}}`.

### Lệnh đã chạy
- `tsc --noEmit`: qua. `biome check src/pages/sql src/locales`: qua. `oxlint src/pages/sql`: 5 warning, không ở dòng thuộc thay đổi này.
- `vitest` `src/test/pages/sql` + `src/test/common/utils`: lần đầu 3 test lỗi, trong lúc `react-tester` đang sửa. Chạy lại `SqlTabDetail.test.tsx` và `useSqlRunner.test.tsx`: 163/163 qua. Chưa chạy lại cả bộ, chưa đo coverage.

### Vấn đề có sẵn
- `frontend/src/pages/s3/stores/tabListStore.ts` `addTab`: tab S3 không chặn ở 100 trong khi Go cũng từ chối lưu quá 100 (`submodule_tab_mng.go:42`), và `SaveTabState` gọi với `showMessage: false` nên mất lưu tab mà không báo.

**Kết luận: ĐẠT** (phạm vi không gồm file test; cần chạy lại bộ test đầy đủ khi `react-tester` xong).
<!-- end -->
