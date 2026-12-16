# code-reviewer — SP-21/erd_view_fixes — yêu cầu người dùng 2026-12-16 — vòng 1 — 2026-12-16
- Trạng thái: XONG
- Phản hồi log: không có

## Cần xử lý

### B1 [medium] Mỗi lần chọn khoá ngoại ở xa, zoom bị hạ và không trở lại (Cần người dùng quyết)
- Vị trí: [ErdObjectList.tsx:94](frontend/src/pages/erd/components/ErdObjectList.tsx#L94) (`onClickRow`)
- Vấn đề: `fitView` với `maxZoom: getZoom()` chỉ giữ hoặc giảm zoom. Lần chọn sau lấy zoom đã bị hạ làm trần mới, nên zoom chỉ đi xuống; click bảng (`setCenter` với `zoom: getZoom()`) cũng dùng zoom đã hạ. Trước thay đổi này, danh sách không bao giờ đổi zoom.
- Kịch bản (chạy `getViewportForBounds` thật của @xyflow/system 1.0.2, khung 1400x900/950, minZoom 0.1, padding 5%):
  - hai bảng gần nhau: zoom 1;
  - hai bảng cách nhau (bao 1384x2500): zoom 0.34;
  - quay lại đúng hai bảng gần ban đầu: vẫn 0.34;
  - hai bảng rất xa (bao cao 60000, có thể gặp ở sơ đồ 2000 bảng): zoom 0.1, cả hai bảng vẫn ngoài khung, chỉ thấy đoạn giữa đường nối;
  - quay lại hai bảng gần: vẫn 0.1, cụm bảng chỉ cao 40px, dưới `DETAIL_MIN_ZOOM` (0.3) nên không vẽ cột. Người dùng phải tự phóng to.
- Phương án:
  - **A (Recommended)**: khoá ngoại được phóng lại tới 100% khi vừa khung; bảng được chọn luôn đủ lớn để thấy cột. Không cần state.
    ```ts
    // trước
    void fitView({ ...move, nodes: ..., includeHiddenNodes: true, maxZoom: zoom });
    void setCenter(x, y, { ...move, zoom });
    // sau
    // Lần chọn trước có thể đã thu nhỏ để vừa hai bảng ở xa: không lấy mức đó làm trần.
    void fitView({ ...move, nodes: ..., includeHiddenNodes: true, maxZoom: Math.max(zoom, 1) });
    void setCenter(x, y, { ...move, zoom: Math.max(zoom, DETAIL_MIN_ZOOM) });
    ```
    Import `DETAIL_MIN_ZOOM` từ `@/pages/erd/utils/erdLayout`. Đánh đổi: người đang xem ở zoom nhỏ hơn 1 sẽ được phóng to khi chọn khoá ngoại. Sửa lại comment "chỉ thu nhỏ khi..." cho khớp.
  - **B**: giữ như hiện tại, người dùng tự phóng to lại.
  - Không chọn: nhớ zoom trước khi tự thu nhỏ bằng ref, vì phải phân biệt zoom do người dùng với zoom do animation đang chạy.
- Test cần thêm/sửa (A), `ErdObjectList.test.tsx`: `getZoom` 0.1, click FK → `maxZoom: 1`; `getZoom` 1.7 → `maxZoom: 1.7`; `getZoom` 0.1, click bảng → `zoom: 0.3`; 1.7 → giữ 1.7.
- Tiêu chí xong: chọn khoá ngoại xa rồi khoá ngoại gần thì hai bảng gần hiện ở zoom 1 nếu vừa khung.
- Agent sửa: `react-frontend` (+ `react-tester`)

### T1 [medium] Chưa chạy test hồi quy Go cho `submoduleErdMng.open`
- Vị trí: [submodule_erd_mng.go:52](internal/modules/db/submodule_erd_mng.go#L52)
- Vấn đề: hàm đã sửa nhưng danh sách đã chạy chỉ có Playwright (server mode, không mở cửa sổ native) và vitest. `CLAUDE.md` luật 8 yêu cầu test hồi quy cho mọi function đã sửa. Đọc code không thấy lỗi.
- Phương án sửa: viết lại test tạm theo `TestErdOpen` (kịch bản ở `logs/erd_view/005-go-tester.md`): mở 2 lần = 1 cửa sổ + 2 event, đóng rồi mở lại = cửa sổ mới; thêm assert cửa sổ tạo ra có `StartState == WindowStateMaximised` (`options` không export, đọc bằng reflect trong test tạm). Xoá file `*_test.go` sau khi chạy.
- Phần chỉ kiểm được trên app thật (người dùng, VF-ERD-11): mở ERD thì phóng to, nút là "khôi phục"; thu nhỏ rồi View ERD lại thì vẫn phóng to; khôi phục thì về cỡ thường.
- Tiêu chí xong: test tạm PASS, `git status` không còn `*_test.go`.
- Agent: `go-tester`

### Low
- C1 [low] [ErdCanvas.module.css:11](frontend/src/pages/erd/components/ErdCanvas.module.css#L11): comment ghi "Phủ tối nhẹ" nhưng `--ds-ink` ở theme tối là `#fff`, nên phần ngoài khung sáng lên (nền `#272729` thành khoảng `#414143`), khung nhìn là vùng tối hơn. Khung vẫn thấy rõ nhờ viền accent → sửa comment thành "Phủ nhẹ màu chữ lên phần ngoài khung nhìn (theme sáng tối đi, theme tối sáng lên)". Nếu muốn tối ở cả hai theme thì dùng màu đen cho theme tối. Agent: `react-frontend`
- C2 [low] `docs/user-guide/*/user-guide.md` mục 11.9 (en, vi dòng 572): câu "mở trong cửa sổ riêng, nên bạn có thể đặt nó cạnh cửa sổ chính" không còn khớp lúc mới mở vì cửa sổ phóng to → thêm ý "mở ở trạng thái phóng to, khôi phục cỡ để đặt cạnh", đủ 7 ngôn ngữ. Agent: `react-frontend`

### Kế hoạch sửa
1. Cần người dùng quyết trước: B1 (A hoặc B)
2. react-frontend: B1 (nếu chọn A), C1
3. go-tester: T1
4. react-tester: test cho B1
- Bỏ qua được (low, không chặn): C1, C2

## Kết quả
- Khoá ngoại vào giữa: đúng với @xyflow/react 13.1.0. `fitView` xếp hàng rồi chạy ở lượt `setNodes` kế tiếp dù node là controlled và không đổi; `nodes` lọc theo id bằng `Set` (id trùng ở khoá tự tham chiếu không sao); `includeHiddenNodes` cho phép dùng bảng ngoài khung nhìn; `interpolate`, `duration`, `maxZoom` được truyền tới `panZoom.setViewport`.
- Hiệu năng 2000 bảng: thêm một lượt duyệt O(n) `nodeLookup` mỗi click, không theo frame; node giữ nguyên tham chiếu. Không có phát hiện.
- Bản đồ thu nhỏ: `maskStrokeWidth` được thư viện nhân với tỉ lệ thu nhỏ nên luôn là 2px trên màn hình; `maskStrokeColor` nhận `var()`. Đúng khi truyền bằng prop thay vì CSS.
- Wails v3.1.0: `StartState` được xử lý trong `run()` khi cửa sổ cho đổi cỡ, cùng cấu hình cửa sổ chính. `UnMinimise()` chỉ chạy khi cửa sổ đang thu nhỏ nên View ERD lần hai không làm mất trạng thái phóng to. Cửa sổ đang mở ở cỡ thường thì View ERD chỉ đưa lên trước, không phóng to lại.
- Lệnh đã chạy: `go vet ./internal/modules/db/` qua; vitest `pages/erd/components` 194/194; `biome check` (pages/erd, test) qua; `oxlint src/pages/erd` và `tsc --noEmit` không báo lỗi. Không build app, không chạy Playwright.
- Kết luận: CHƯA ĐẠT, chặn bởi B1 (cần người dùng quyết), T1.
