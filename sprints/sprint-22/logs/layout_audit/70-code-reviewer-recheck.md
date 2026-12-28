# code-reviewer-recheck — SP-22/layout_audit — V4-1 — vòng 6 — 2026-12-28
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-22/logs/layout_audit/65-code-reviewer-recheck.md, 66-verifier.md, 68-react-frontend.md
- Tiếp tục từ: không có

## Cần xử lý
Không có mục chặn.

### Kết quả review lại
```
V4-1: đã sửa đúng (theo code và test; số đo trong app thật còn chờ verifier)
Q2: chưa sửa (low, không chặn)
C2: chưa sửa (low, không chặn)
```

### Phát hiện mới
- C3 [low] [planner.md:19](.claude/agents/planner.md#L19), [rust-native.md:35](.claude/agents/rust-native.md#L35): hai hướng dẫn GPUI/`gpui-kit` mới không thuộc V4-1 hay SP-22/layout_audit → người dùng quyết có đưa vào PR của branch này không; không agent nào tự hoàn lại. Agent: không giao.

### Kế hoạch sửa
```
Không có việc cho agent code/test.
Bỏ qua được (low, không chặn): Q2, C2, C3
```

## Kết quả
### Đã kiểm
- Phạm vi: diff giữa review-5 và review-6. Hunk mới: `SqlEditor.tsx` (`remeasure`, `REMEASURE_THEME`, `useEditorFontSize`), `SqlEditor.fontSizeMeasure.test.tsx` (mới), 2 hướng dẫn trong `.claude/agents`. `TabFrame.stripWidth.test.tsx` chỉ đổi vị trí trong diff.
- Đường đo lại, đọc trong `@codemirror/view`: đổi facet theme gọi `setMustMeasure()`; `measureContent` đọc chiều cao từng dòng; `mustRefreshForHeights` thấy chiều cao mới thì dựng lại height map. `refresh()` xoá `heightSamples` cũ nên quay lại cỡ đã dùng trước đó (14 → 32 → 14) vẫn đo lại.
- Effect cỡ chữ chạy sau effect tạo view (hook gọi sau), nên `viewRef.current` có sẵn. Lúc mount không dispatch. Cỡ đã lưu nạp muộn (0 → n) vẫn được đo lại.
- Transaction chỉ đổi compartment: không đổi tài liệu, vùng chọn, undo, không gọi `onDocChange`. Không đổi chữ ký public hay nơi gọi.
- Test: assert chiều cao gutter thật do CodeMirror tính trên layout giả, có đối chứng lúc mount, có ca giữ view/undo. Không chờ thật.
- Đơn giản: khớp `## Thiết kế` của log 68, trong giới hạn.
- Không chạy test, tsc, lint (việc của `verifier`). Chưa tự xem trong trình duyệt.

### Còn chờ verifier
- V4-1: đo lại theo log 66 trên bản build mới (14 ↔ 32 và cỡ nhỏ, ô toolbar, Ctrl+lăn, Ctrl+= / Ctrl+- / Ctrl+0), đọc DOM trước mọi lần chụp ảnh.

### Cần cập nhật CLAUDE.md
- Không.

**Kết luận**: ĐẠT.
