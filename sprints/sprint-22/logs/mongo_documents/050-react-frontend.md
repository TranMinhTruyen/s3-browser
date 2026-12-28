# react-frontend — SP-22/mongo_documents — UI-9 — vòng 3 — 2026-12-23

- Trạng thái: XONG
- Phản hồi log: `048-react-frontend.md`
- Tiếp tục từ: không có

## Cần xử lý

**Báo cho planner** — UI-9: Mantine 9.9.1 **đã sẵn** `text-box-trim: trim-both; text-box-edge: cap alphabetic` trên `.mantine-Button-label`. Khai báo `text-box` theo yêu cầu cho ra hình **y hệt HEAD** (32.326/32.340 nút trùng số đo; 14 nút còn lại lệch 0 px, chỉ nhiễu khử răng cưa), trừ `xs` cỡ nhỏ (bỏ `top: 1px`). Vì vậy chữ Latin/Cyrillic vẫn thấp hơn giữa như trước; CJK không lệch đáng kể. Không tự chế cách riêng.

**Cần hỏi người dùng**

Nhãn nút đã cắt đúng theo đường chữ hoa (`text-box: trim-both cap alphabetic`), nhưng chữ thường Latin/Cyrillic vẫn nhìn thấp khoảng 0.4–1.1 px (chữ Nhật/Trung lệch không quá 0.4 px). Chọn cách nào?

1. (Recommended) Giữ bản hiện tại: `cap alphabetic` + padding đối xứng, không quy tắc riêng theo cỡ hay ngôn ngữ. Latin/Cyrillic trọng tâm thấp 0.8–1.1 px (như trước khi sửa), CJK trong ±0.3 px.
2. Thêm padding lệch `0.35em 0.42em` chỉ cho ngôn ngữ không phải CJK (`:lang()`). Latin/Cyrillic còn thấp 0.4–0.65 px, CJK giữ nguyên; nhưng tiếng Việt cỡ lớn sẽ y hệt bản 047 bạn đã thấy lệch lên.
3. Đổi sang `ex alphabetic` (canh theo chiều cao chữ x). Latin/Cyrillic hơi cao (0.1–0.4 px), nhưng Nhật/Trung lên cao 1.1–1.5 px.

**Ngoài phạm vi UI-9**
- `s3b-check verify` FAIL oxlint ở `frontend/src/test/components/tabs/TabScroller.consumers.test.tsx:68` (`no-useless-spread`), và CẢNH BÁO `TabScroller.test.tsx` sửa 11 dòng cũ: file test của UI-10, không đụng.
- Comment ở `frontend/src/common/utils/settingUtils.ts:93` còn ví dụ "small nudges xs labels" nay đã cũ (ngoài phạm vi file, chưa sửa).

## Thiết kế
UI-9: `frontend/src/components/buttons/button.module.css` `.label` — `padding-block: 0.35em 0.42em` → `text-box: trim-both cap alphabetic; padding-block: 0.35em`; giữ việc xoá `top: 1px`. Vì sao: khai báo rõ kiểu cắt trong wrapper chung (như `badge.module.css`), không quy tắc theo cỡ/ngôn ngữ; fallback = thuộc tính bị bỏ qua → canh cả line box với padding đối xứng. Ước lượng: -3 +3 dòng.

## Kết quả

### File đã đổi
- `frontend/src/components/buttons/button.module.css` (thêm `text-box`, padding đối xứng, bỏ quy tắc `top: 1px` của `xs` cỡ nhỏ).

### Số đo (px; dương = chữ thấp hơn giữa nút)
Ghi `tâm hộp mực / trọng tâm mực`. Font mặc định SF Pro (Inter), DPR 1, nút `sm`; nút có icon lệch không quá 0.07 px so với bảng này. "Trước" (HEAD) = "Sau".

| Ngôn ngữ | nhỏ | vừa | lớn | Bản chưa commit 0.42em (tâm hộp: nhỏ/vừa/lớn) |
|---|---|---|---|---|
| en | +0.45/+0.72 | +0.41/+0.89 | +0.55/+1.02 | -0.05/-0.09/+0.05 |
| vi | +0.30/+0.61 | +0.55/+0.78 | +0.48/+0.89 | -0.20/+0.05/-0.02 |
| ja | -0.20/-0.07 | -0.52/-0.27 | -0.52/-0.37 | -0.70/-1.02/-1.02 |
| zh-CN | -0.13/-0.11 | +0.05/+0.21 | +0.13/+0.19 | -0.63/-0.45/-0.38 |
| zh-TW | -0.27/-0.13 | +0.13/+0.16 | -0.38/-0.49 | -0.77/-0.38/-0.88 |
| ru | +1.16/+0.86 | +0.98/+1.06 | +1.34/+1.22 | +0.66/+0.48/+0.84 |
| de | +0.52/+0.65 | +0.20/+0.82 | +0.34/+0.94 | +0.02/-0.30/-0.16 |

Nút `xs` (tâm hộp mực):

| Ngôn ngữ | nhỏ: trước → sau | vừa (trước = sau) | lớn (trước = sau) |
|---|---|---|---|
| en | +1.18 → +0.18 | +0.45 | +0.29 |
| vi | +1.11 → +0.11 | +0.30 | +0.43 |
| ja | +1.11 → +0.11 | -0.20 | -0.64 |
| zh-CN | +1.11 → +0.11 | -0.13 | -0.07 |
| zh-TW | +1.11 → +0.11 | -0.27 | +0.00 |
| ru | +1.61 → +0.61 | +1.09 | +0.86 |
| de | +0.89 → -0.11 | +0.52 | +0.07 |

So các phương án (trung bình SF Pro + Segoe UI, DPR 1/1.25/1.5, 3 cỡ, `sm`/`xs`/icon):

| Ngôn ngữ | Sau (đang chọn) | 0.35em/0.42em | `ex alphabetic` | Không hỗ trợ `text-box` |
|---|---|---|---|---|
| en | +0.36/+0.91 | -0.09/+0.46 | -0.85/-0.30 | +0.58/+1.13 |
| vi | +0.44/+0.82 | -0.01/+0.37 | -0.77/-0.39 | +0.66/+1.04 |
| ja | -0.39/-0.26 | -0.85/-0.71 | -1.60/-1.47 | -0.17/-0.04 |
| zh-CN | +0.07/+0.10 | -0.38/-0.35 | -1.14/-1.11 | +0.29/+0.32 |
| zh-TW | -0.27/-0.27 | -0.72/-0.72 | -1.48/-1.48 | -0.05/-0.05 |
| ru | +1.12/+1.10 | +0.67/+0.65 | -0.09/-0.11 | +1.34/+1.32 |
| de | +0.14/+0.84 | -0.31/+0.39 | -1.07/-0.37 | +0.36/+1.06 |

- 11 font của app (DPR 1, trung bình theo font, tâm hộp): ja -0.73..+0.00, zh-CN -0.83..+0.33, zh-TW -0.50..+0.00, ru +0.48..+1.60, en -0.12..+0.51, vi -0.23..+0.49, de -0.54..+0.32.
- Nút loading: nhãn được Mantine đẩy ra ngoài, chỉ còn vòng quay; vòng quay lệch -0.13 / 0.00 / -0.38 px (nhỏ/vừa/lớn), thay đổi này không đụng tới nó.
- Chiều cao nút giữ nguyên: `sm` 31.5/36/40.5, `xs` 26.25/30/33.75. Không đổi cỡ chữ, màu.
- Cắt chữ: mọi chuỗi ≤ 30 ký tự của 7 ngôn ngữ + chuỗi dấu chồng/đuôi (3.573 nhãn, 6 font, 3 cỡ), so `overflow: hidden` với `visible`: **không nhãn nào bị cắt trên/dưới**. Mép trái/phải mất 3–12 điểm ảnh khử răng cưa ở một số nhãn, giống hệt khi tắt `text-box` (có từ trước). Nhãn dài bị giới hạn bề rộng vẫn hiện "…".
- Hỗ trợ: WebView2 runtime cài trên máy đo là 159 (≥ 133). Đo bằng Edge (cùng engine) trên app chế độ server; **chưa đo trong cửa sổ WebView2 thật**.

### Ảnh (`sprints/sprint-22/verify/mongo_documents/out/`)
- `UI-9-settings-{small,medium,large}-before.png` giữ; `-after.png` chụp lại (tiếng Việt; khác "before" chỉ ở nhiễu khử răng cưa).
- Mới: `UI-9-settings-large-{ja,zh-CN,zh-TW,ru}-after.png`, `UI-9-buttons-7lang-after.png` (chân modal: 7 ngôn ngữ × 3 cỡ).
- Console lúc chụp chỉ có lỗi WebSocket do script phục vụ dist qua `page.route`.

### Kiểm tra
- `biome check --write`: sạch. `vitest related`: PASS 1857/1857.
- `s3b-check verify --only fe --skip-tests`: tsc PASS, biome PASS, knip PASS, console PASS, i18n bỏ qua (không đổi locale), oxlint FAIL (file test UI-10, xem trên).
- Đã rà lại: 1/1 file đã đổi; lỗi tự tìm thấy: không có.
- Dòng chưa có test: CSS `.label` (jsdom không dàn trang; kiểm bằng phép đo trên).
