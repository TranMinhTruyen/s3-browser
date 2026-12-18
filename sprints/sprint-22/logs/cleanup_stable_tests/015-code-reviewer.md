# code-reviewer — SP-22/cleanup_stable_tests — T1–T4, Q1, Q2 và spec verify — vòng 2 — 2026-12-17
- Trạng thái: XONG
- Phản hồi log: 010-code-reviewer.md (đọc kèm 011, 012, 013)
## Cần xử lý

Kết luận review: **ĐẠT**. Không còn phát hiện từ `medium` trở lên. Branch chỉ hoàn tất khi `verifier` đang chạy báo đạt, gồm VF-CST-01 và VF-CST-02 với spec mới (log 011 ghi các bước sau cây của VF-CST-02 chưa chạy thật lần nào).

### Trạng thái mã vòng 1
- T1: đã sửa đúng. Câu mới trả dòng dần; mutant không gửi huỷ fail sau 632,7 s với mốc 20 s; 10/10 đạt dưới tải, lệnh kế chậm nhất 10,6 s. Phần còn lại là thời gian fail quá dài, xem T5.
- T2: đã sửa đúng (import tĩnh, đã được duyệt). Test giả lập lỗi vẫn dùng `vi.resetModules` + `vi.doMock` sau đó nên không bị ảnh hưởng.
- T3: đã sửa đúng. Hai phép đo nằm trong cùng vòng lặp của từng mode.
- T4: đã sửa đúng (doc comment).
- Q1: đã sửa đúng ở hàm và cả 6 nơi gọi.
- Q2: đã sửa đúng.

### Phát hiện mới (low, không chặn)
- T5 [low] `rust/tests/postgres.rs:962, 970-972`: nên giảm `BIG_STREAM` từ 500 triệu xuống **200 triệu** dòng. Agent: `rust-tester`
  - Lý do: khi lỗi thật xảy ra, test chỉ fail sau khoảng 10,5 phút, dài hơn giới hạn 10 phút của một lệnh chạy foreground, nên người chạy thấy "treo/timeout" thay vì thông báo của assert.
  - Số đo: 500 triệu dòng / 632,7 s = khoảng 0,79 triệu dòng/giây.

    | Số dòng | Thời gian fail trên máy này (ước tính) | Tốc độ đọc bỏ để lọt mốc 20 s |
    |---|---|---|
    | 100 triệu | khoảng 2 phút | trên 5 triệu dòng/giây (nhanh hơn 6 lần) |
    | 200 triệu | khoảng 4 phút | trên 10 triệu dòng/giây (nhanh hơn 12 lần) |
    | 500 triệu | 10,5 phút (đã đo) | trên 25 triệu dòng/giây |

    Riêng server sinh 1 triệu dòng đã mất 0,36 s (`explain analyze` ở vòng 1, chưa tính gửi và giải mã), tức khoảng 2,7 triệu dòng/giây. 200 triệu vì vậy vẫn bắt được lỗi trên máy nhanh hơn nhiều lần; 100 triệu còn ít dư địa hơn nên không chọn.
  - Sửa: đổi hằng số; sửa comment: thay "đọc bỏ hết mất rất lâu" bằng số đo trên, và "~12 s lúc máy rất bận" bằng 10,6 s (số đo ở log 013).
  - Tiêu chí xong: chạy test này một lần, đạt. Không cần đo lại 10 lần hay chạy lại mutant: khi huỷ được, câu dừng sớm nên số dòng không ảnh hưởng đường đạt.
- C1 [low] `sprints/sprint-22/verify/cleanup_stable_tests/scenario.md`, bảng "Case" (VF-CST-02) và gạch đầu dòng đầu của "Chỗ khác spec gốc": còn ghi "hàng 0 là id 1, hàng 2 là id 10", trong khi spec kiểm tập id. Sửa thành "đúng 3 dòng id 1, 2, 10; id 10 không ở hàng 0". Agent: `e2e-writer`

### Kế hoạch sửa
1. rust-tester: T5 (nên làm trước khi commit, đợi `verifier` chạy xong)
2. e2e-writer: C1
- Báo cho planner: không có
- Cần người dùng quyết: không có
- Bỏ qua được: T5, C1

## Kết quả

### Spec verify: không assert nào yếu đi
- VF-CST-01:
  - Nút Apply tìm theo nhãn ngôn ngữ mới là đúng, vì `onChangeLanguage` đổi ngôn ngữ ngay khi chọn (`SettingModal.tsx`, `setDraft`). Spec vẫn bấm Apply, kiểm ô ngôn ngữ, rồi sau Cancel dùng nhãn mới ở S3, SQL và hộp tạo hồ sơ, nên vẫn chứng minh Apply có tác dụng.
  - Vẫn quét key thô ở 4 màn hình, 7 ngôn ngữ, và assert cuối `problems` bằng rỗng nằm ngoài `finally`. `actionTimeout` 15 s làm chặt hơn. Khối `catch` chỉ bỏ qua lỗi khôi phục cài đặt; fixture ghi lại cài đặt mặc định ở đầu mỗi case.
- VF-CST-02:
  - So với VF-TDC-06 gốc: giữ đủ hộp hỏi 4 thay đổi/1 dòng xoá, toast DBS001, `Changed rows: 0`, `Loaded rows: 3` và so dữ liệu trên server. Thêm kiểm id sau khi nạp lại, spec gốc không có.
  - So với bản trước của chính nó: kiểm vị trí hàng đổi thành kiểm tập id. Hợp lý vì truy vấn không có thứ tự cố định; điều kiện đủ 3 dòng và id 10 không ở hàng 0 vẫn phân biệt được lưới chưa nạp lại. Dữ liệu từng ô do bước so trên server canh.
  - Bỏ double-click database: đúng với `DbTreeRow.tsx` (double-click node đã mở là đóng/mở) và `dbTreeStore.ts` (database đăng nhập tự mở, trạng thái sẵn sàng và bung được đặt trong cùng một lần `set`). Cây không bung thì case vẫn fail.
  - `finally` bỏ qua lỗi xoá hồ sơ, nhưng đầu case vẫn xoá hồ sơ cũ và không bỏ qua lỗi.

### Phần đổi khác
- Không thấy vấn đề mới trong phần đổi giữa `review-1.diff` và `review-2.diff`. Không có file production nào đổi thêm.
- Log 012 đã bổ sung số đo 10/10 dưới tải cho `WarningIcon`, `ExportProfileModal`, `sqlFormat`, `ConnectModal.auth`.
- Không chạy cargo, vitest, Playwright hay truy vấn container; chỉ đọc file và output đo có sẵn.
<!-- end -->
