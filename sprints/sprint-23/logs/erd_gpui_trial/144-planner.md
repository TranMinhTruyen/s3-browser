# 144 — planner — erd_gpui_trial
- Trạng thái: SẴN SÀNG
- Phản hồi: người dùng yêu cầu chia nhỏ plan sprint 23

## Cần xử lý
| Thứ tự | Agent nhận | Chi tiết |
|---|---|---|
| 1 | orchestrator | Giao task theo file `plan/erd_gpui_trial/<mã>.md`. Số dòng plan ghi trong `checkpoint.md`, `progress.md` (vd "dòng 1082", "dòng 1799") không còn đúng: phần chuẩn bị đo 8b, 8c ở `U11-buoc8.md`, bài đo ở `bai-do.md` |
| 2 | người dùng | Việc thử tay không đổi: mục `data_grid`, dòng thêm trường (U9 bước 8), kéo tab (U7 bước 6h) |
| 3 | verifier, reviewer | Checklist ở `checklist.md`, `RG` ở `hoi-quy.md` |

## Quyết định
- Chỉ tổ chức lại: không đổi quyết định, hợp đồng, ngưỡng, case, `RG`. Vẫn một branch.
- File chung có bảng task và bảng "Tra mục ở đâu", nên chỗ gọi theo tên mục vẫn tìm được.
- Rút gọn: các bước đã xong của U1–U23, B1, F1 còn một dòng `XONG (log NN)`; mục 5 a–d của §Thứ tự chạy. Giữ nguyên: mọi bảng case, bảng `RG`, checklist, §Bài đo người dùng làm sau, 8a–8c và vòng 2 của U11, U8 8e/8f, U7 6h.
- U8 8e, 8f: `checkpoint.md` có dòng ghi còn lại, nhưng log 143 đã đo đủ và đạt, nên plan ghi U8 bước 8 XONG.
- `plan.md`: chỉ đổi link D1–D10 sang `plan/erd_gpui_trial/thiet-ke.md`; 12284 byte.

## Kiểm sau khi tách
- So bản gốc với các file mới: không thiếu mã task, case, `RG`, `VF`, `PERF`, `Q`, `D1`–`D10`. 111 dòng bảng (case, `RG`, task, `VF`) còn nguyên văn. Link giữa các file đều mở được.
- Vượt trần: không có (file chung 25 KB, file task 12 KB).
- Bản sao gốc: scratchpad của phiên, `erd_gpui_trial.orig.md` (308441 byte), kèm `plan.orig.md`, `history.orig.md`. Thư mục này có thể bị dọn.

## File
| File | Byte |
|---|---|
| `plan/erd_gpui_trial.md` | 23357 |
| `plan/erd_gpui_trial/B1.md` | 4635 |
| `plan/erd_gpui_trial/F1.md` | 2435 |
| `plan/erd_gpui_trial/U1.md` | 5641 |
| `plan/erd_gpui_trial/U10.md` | 2687 |
| `plan/erd_gpui_trial/U11-buoc8.md` | 5785 |
| `plan/erd_gpui_trial/U11-do.md` | 10609 |
| `plan/erd_gpui_trial/U11-hop-dong.md` | 3834 |
| `plan/erd_gpui_trial/U11-vong2.md` | 8315 |
| `plan/erd_gpui_trial/U11.md` | 9125 |
| `plan/erd_gpui_trial/U12.md` | 5105 |
| `plan/erd_gpui_trial/U13.md` | 6415 |
| `plan/erd_gpui_trial/U14.md` | 2117 |
| `plan/erd_gpui_trial/U15.md` | 6422 |
| `plan/erd_gpui_trial/U16.md` | 4211 |
| `plan/erd_gpui_trial/U17.md` | 3295 |
| `plan/erd_gpui_trial/U18.md` | 3138 |
| `plan/erd_gpui_trial/U19.md` | 4948 |
| `plan/erd_gpui_trial/U2.md` | 12070 |
| `plan/erd_gpui_trial/U20.md` | 3784 |
| `plan/erd_gpui_trial/U21.md` | 7282 |
| `plan/erd_gpui_trial/U22.md` | 3530 |
| `plan/erd_gpui_trial/U23.md` | 9828 |
| `plan/erd_gpui_trial/U3-hop-dong.md` | 7421 |
| `plan/erd_gpui_trial/U3.md` | 5876 |
| `plan/erd_gpui_trial/U4.md` | 6030 |
| `plan/erd_gpui_trial/U5.md` | 7938 |
| `plan/erd_gpui_trial/U6.md` | 11610 |
| `plan/erd_gpui_trial/U7-buoc6.md` | 4442 |
| `plan/erd_gpui_trial/U7.md` | 8390 |
| `plan/erd_gpui_trial/U8-buoc8.md` | 4152 |
| `plan/erd_gpui_trial/U8-hop-dong.md` | 8141 |
| `plan/erd_gpui_trial/U8.md` | 9172 |
| `plan/erd_gpui_trial/U9-buoc7-8.md` | 5647 |
| `plan/erd_gpui_trial/U9-hop-dong.md` | 5470 |
| `plan/erd_gpui_trial/U9.md` | 8057 |
| `plan/erd_gpui_trial/api-gpui-kit.md` | 6883 |
| `plan/erd_gpui_trial/api-so-do.md` | 7957 |
| `plan/erd_gpui_trial/bai-do.md` | 9955 |
| `plan/erd_gpui_trial/checklist.md` | 9471 |
| `plan/erd_gpui_trial/hoi-quy.md` | 9463 |
| `plan/erd_gpui_trial/tac-dong.md` | 4775 |
| `plan/erd_gpui_trial/thiet-ke.md` | 6192 |
