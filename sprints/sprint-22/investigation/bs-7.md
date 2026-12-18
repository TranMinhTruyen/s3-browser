# Điều tra bổ sung #7 — H1: warning act trong HistoryModal — 2026-12-18

## Kết luận cho planner
- Nguồn phù hợp với bằng chứng là test teardown cập nhật Zustand ngoài `act` khi `HistoryModal` vẫn mount; chưa có stack trace. Không thấy bằng chứng lỗi update production.
- Root cause không nằm trong các diff F4: `HistoryModal` chỉ đổi header/footer; store subscription và measurement hooks giữ nguyên so với `HEAD`.
- Plan hiện chỉ cho sửa nhãn Cancel → Close ở `HistoryModal.test.tsx` (plan `design_base.md:158`), chưa cho sửa teardown. Cần cập nhật whitelist nếu giao tester xử lý.

## Bằng chứng
| Vị trí | Điều đã kiểm |
|---|---|
| `frontend/src/test/pages/s3/modals/history/HistoryModal.test.tsx:93-95` | `afterEach` gọi `useSettingStore.setState({draft: DEFAULT_SETTINGS})` trực tiếp, ngoài `act`. |
| `frontend/src/test/pages/s3/modals/history/HistoryModal.test.tsx:343-350,353-365,368-379` | Cảnh báo ở small/large (không phải medium), list offset và measure. Hai test size change bọc `setState('large')` trong `act`; tất cả xong rồi teardown reset về mặc định. |
| `frontend/src/pages/s3/modals/history/HistoryModal.tsx:89,142-159`; `frontend/src/common/hooks/useUiScale.ts:10,13-20` | Modal subscribe `draft.size`; scale đổi thì `useLayoutEffect` cập nhật `scrollMargin`, `useRemeasureOnScale` gọi `measure`. `useUiScale.ts` và các hook này giống `HEAD`. |
| `frontend/src/test/pages/s3/modals/history/HistoryModal.test.tsx:17-46` | Virtualizer mock lưu `measure` thành `vi.fn()` thường; `measure()` không tự cập nhật React state. |
| `frontend/src/test/setup.ts:2-3,99-100`; `frontend/node_modules/@testing-library/react/dist/index.js:18-29` | Setup import RTL, module đăng ký auto-cleanup, rồi setup đăng ký `afterEach(cleanup)`. |
| `frontend/node_modules/vitest/dist/chunks/run.zBhXlcZQ.js:2063-2066`; `frontend/vite.config.ts:21-36` | Vitest ghi rõ hook `afterEach` chạy ngược thứ tự đăng ký; config không đặt `sequence.hooks`. Hook reset của file test đăng ký sau setup cleanup nên chạy trước cleanup, khi modal còn mount. |
| `frontend/src/components/modals/header/ModalHeader.tsx:23-32`; `frontend/src/components/display/TruncatedText.tsx:13-29` | F4 thay header cũ bằng `ModalHeader`; `TruncatedText` chỉ set state khi mouse enter/leave, không có mount/resize effect. `CloseButton` render `ActionIcon`, không sửa logic ở đây. |
| `git diff HEAD -- frontend/src/pages/s3/modals/history/HistoryModal.tsx frontend/src/test/pages/s3/modals/history/HistoryModal.test.tsx frontend/src/common/hooks/useUiScale.ts` | Diff HistoryModal chỉ thay header/footer; test chỉ đổi nút Cancel thành Close và helper chọn footer/header. Không đổi scale hook, mock virtualizer, hay cleanup. |

## Phân loại và sửa tối thiểu để planner cân nhắc
- Test harness: khi size không còn `medium`, teardown reset store trong lúc component vẫn subscribe; React in `An update to null inside a test was not wrapped in act(...)`. Warning không có stack frame trong output `004-react-tester.md`.
- Các case small/large đặt size trước khi mở; hai case còn lại đổi sang `large` bên trong `act`. Sau mỗi case, `afterEach` reset về mặc định ngoài `act`; vì hook đảo thứ tự, chính lần reset teardown phát update ngoài `act`.
- Hướng test-only nhỏ nhất: bọc lệnh reset ở `afterEach` bằng `act(() => useSettingStore.setState(...))`; giữ nguyên tất cả assertion. Có thể cân nhắc chuyển reset sang `beforeEach` để state mặc định trước khi mount, nếu bảo đảm teardown trước đó đã cleanup.
- Không có căn cứ sửa `HistoryModal.tsx`, `useUiScale.ts`, timer, `ResizeObserver` hay virtualizer production.
- Tester đã ghi warning tái hiện ở 4 case trên, không có stack (`logs/design_base/004-react-tester.md:12-16`). Chưa chạy test baseline trước F4; việc warning đã tồn tại ở baseline là suy luận từ hook và teardown không đổi, chưa được đo trực tiếp.

## Graph và lệnh
- `graphify update .`: thành công; 14.861 node, 36.384 cạnh; cảnh báo thiếu `tree_sitter_sql` không liên quan FE.
- `graphify query` cho `HistoryModal`, `HistoryModal.test.tsx`, `useUiScale`, `ModalHeader`/`TruncatedText`, `vite.config.ts`, `setup.ts`; `graphify explain` cho `useRemeasureOnScale`, `TruncatedText`, `ModalHeader`, `CloseButton`.
- `rg` xác nhận hook, test case, cleanup và không có override `sequence.hooks`; `git diff` so F4 với base; chỉ đọc source/test, không chạy test hoặc sửa app.
