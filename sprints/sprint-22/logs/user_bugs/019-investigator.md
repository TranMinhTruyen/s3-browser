# 019-investigator (bổ sung, chỉ đọc code)

## (1) VF-UBG-01: 20 lỗi SVG Infinity/NaN khi 100 tab
- Nguồn CHƯA xác định được bằng đọc code; không chạy được trình duyệt. Đã loại:
  - src không có `<rect>/<line>/<polygon>` trừ [ErdConnectLine.tsx](frontend/src/pages/erd/components/ErdConnectLine.tsx) (cửa sổ ERD riêng: `main.tsx:21` chọn `ErdApp` hay `App`, không mount trong cửa sổ chính).
  - Mẫu lỗi (rect x=Infinity, y=Infinity, width/height=-Infinity; line/polygon NaN) giống thuật toán bbox rỗng của `@xyflow/react` (MiniMap/marker). xyflow chỉ dùng trong `pages/erd/**`. Nên nghi nhất: một ReactFlow đang mount với kích thước 0, nhưng chưa thấy đường nào mount nó ở chế độ S3 -> không kết luận.
  - Icon lucide-react ở thanh tab/toolbar (ảnh test-failed-1.png) là SVG tĩnh, không tính toán số.
- Do branch này? KHÔNG có dấu hiệu. Diff FE chạm: `tabListStore.addTab` (thêm `toast.warning` khi >= 100, [tabListStore.ts:119-122](frontend/src/pages/s3/stores/tabListStore.ts)), locale `tabLayout.json`, ErdPickers/erdStore, connectSchema, dbProfileStore, connectProfile, stringUtils. Không file nào render SVG hay tab strip (`TabStrip/TabScroller/SortableTab` không đổi). Toast dùng sonner (`toast.warning`, icon path tĩnh).
- Fixture `fixtures.ts:62-63` gom MỌI `console.warn|error` của cả test; chỉ VF-01 có lỗi (04, 05 không có "Infinity|NaN"), 02/03/06 ĐẠT. Test 01 là test duy nhất thêm 100 tab ở chế độ S3 (`verify.spec.mts:136-148`) -> lỗi liên quan 100 tab/chế độ S3 hoặc trạng thái persisted, chưa tách được.
- Chưa xác minh trên HEAD (gốc không có toast): chưa chạy. Cách xác minh rẻ nhất (giao e2e-writer, không sửa src):
  1. Chạy lại bản spec 01 trên `git stash`-free cách: chạy với MAX_TABS nhỏ (vd 5, 50, 99) để biết ngưỡng xuất hiện lỗi; thêm `msg.location()` vào chuỗi errors trong test riêng (không sửa fixtures chung) để lấy file/dòng bundle gây lỗi.
  2. Chạy spec VF-01 trên worktree HEAD (người dùng/orchestrator làm) để xem lỗi có sẵn không.
- Cách tránh trong spec (nếu xác định là nhiễu có sẵn, không do branch): lọc riêng trong spec 01 các dòng khớp `/^\[error\] Error: <(rect|line|polygon)> attribute .*(Infinity|NaN)/` qua test.use/fixture cục bộ, ghi rõ trong report là lỗi có sẵn, kèm ngưỡng tab. Không nên lọc trong `fixtures.ts` dùng chung.
- Giao: e2e-writer (bước 1 để lấy `location()`/ngưỡng). Nếu stack trỏ vào code app (không phải lib) hoặc lỗi biến mất ở HEAD -> chuyển planner/react-frontend. Chưa đủ bằng chứng để giao react-frontend sửa src.

## (2) VF-UBG-05: lỗi issuer khi blur hay khi bấm Create?
- KHÔNG yêu cầu blur. Căn cứ:
  - requirement.md:43 "Form phải báo lỗi ngay" = form báo trước khi backend báo (thay vì "hợp lệ rồi backend mới lỗi"), không nói blur.
  - plan/user_bugs.md:168 "lỗi ngay dưới ô, nút Connect không gửi" (lỗi hiện dưới ô, không gửi form); F2 mục 4 (dòng 113) chỉ đổi `isSecureIssuerUrl`.
  - scenario.md:19 ghi rõ "bấm Create profile" rồi mới kiểm `aria-invalid`, "Modal không đóng".
- Code: `ConnectModal.tsx:102-110` `useForm({mode:'uncontrolled', validate})`, không có `validateInputOnBlur/Change` -> chỉ validate khi submit. Schema profile `connectSchema.ts:125` `issuerUrl: nonempty.refine(isSecureIssuerUrl,'V000004')`.
- Kết luận: spec sai (kiểm lỗi mà không submit). Giao e2e-writer: nhập issuer có `\`, bấm Create profile (`form.button.createProfile`), rồi kiểm `aria-invalid` + dialog còn mở. Không cần react-frontend.
