# Đợt mở app duy nhất của M4 — SP-23/erd_gpui_trial

- Làm ở U28 bước 1. Ngưỡng, cách đo, cách so ảnh: [kinh.md](kinh.md). Người thực hiện: `rust-ui`.
- Người dùng đã chốt (2026-12-31): không mở app liên tục; sửa xong hết U25–U27 rồi mới mở. Mọi thử tay, chụp ảnh, so ảnh, đo RAM và CPU của U24–U27 nằm ở đây.

## Luật
- Chỉ bắt đầu khi U25, U26, U27 đã đóng theo [dong-task.md](dong-task.md) và `gt/out/glass/` có đủ exe ghi ở đó. Từ lúc bắt đầu, luật cấm của file đó hết hiệu lực.
- Làm §Kiểm tự động trước, ĐẠT rồi mới làm §Kiểm script → A → B → C liền một đợt trên cùng một bản build release. **Không sửa code giữa chừng**: điểm không đạt thì ghi lại rồi làm tiếp điểm sau. Ngoại lệ: `gallery.ps1` tự lỗi thì sửa script rồi chạy tiếp. Mục làm app thoát hay treo: ghi lại, bỏ phần còn lại của mục đó, làm mục khác.
- Mỗi phần xong thì ghi kết quả vào log ngay. Lượt bị ngắt → lượt sau tiếp từ phần chưa có kết quả, không làm lại phần đã có.
- Máy khoá hay không thao tác được cửa sổ → `BLOCKED`. Chỉ dừng process do mình mở. Không đổi cài đặt Windows; ghi vào log "Animation effects" đang bật hay tắt.
- `out/glass/erd-u24b/` và `out/gallery-ram-u24b-*.csv` là kết quả dở của lượt bị ngắt: không dùng.

## Kiểm tự động
Lần đầu chạy lại các test gọi exe kể từ U25: `s3b-check verify --only ui`, phải ĐẠT và có dòng của `tools/erd-gpui-trial`.
- Không đạt vì code → sửa trong file của task gây ra, chạy lại tới khi ĐẠT. Có sửa `gt/src/` → build release, chép lại hai exe bản `u27`.
- Không đạt vì test sai → không sửa test: dừng, ghi "Lỗi cho rust-tester".

## Kiểm script
Làm trước A. Chạy `gallery.ps1` với từng dòng sau; mỗi lần phải báo lỗi đúng tham số, thoát trước khi mở cửa sổ, không tạo CSV hay ảnh:
1. `-Ram -Label x -Exe sai`
2. `-Motion` không có `-Ram`
3. `-Exe u24` không có chế độ nào
4. `-Ram` thiếu `-Label`

Không đạt → sửa script (ngoại lệ ở §Luật), chạy lại cả bốn, rồi mới sang A.

## A. So với trước khi có kính
1. Ảnh ERD (`--tables 200 --seed 1`, sáng, tối) → `gt/out/glass/erd-final/`, chấm theo `kinh.md` §So ảnh ERD. Nhìn thêm `Toolbar`, thanh bên, ô tìm, hàng kết quả đang chọn.
2. `gallery.ps1 -TabDrag`, `-MongoRow`, kính tắt: mọi dòng trùng hai bảng ở log 145.

## B. Thử tay
Mở `erd-gpui-gallery` **không** `--still`, đổi mục, theme, kính ngay trong cửa sổ đang mở; chỉ mở lại khi dòng ghi cờ riêng. Mỗi dòng ghi đạt hay không đạt cho từng theme.

| Mã | Của | Thao tác → kết quả phải thấy |
|---|---|---|
| B1 | U24 | Bật rồi tắt "Kiểu kính": nền mẫu khi bật, nền cũ khi tắt, không vùng đen |
| B2 | U25 | Mở với kính `off`, rồi bật kính: spinner của nút đang tải quay ngay. "Animation effects" đang bật → dòng này không chứng minh được, ghi `chờ người dùng` |
| B3 | U25 | Bật "Giảm chuyển động": spinner đứng yên, nút đổi màu tức thời khi rê và nhấn, icon không co. Tắt lại: tất cả chạy lại |
| B4 | U25 | Công tắc đó đang bật, đổi theme, cỡ, kính: vẫn đứng yên. Đang tắt, đổi như vậy: vẫn chạy |
| B5 | U25 | Mở với `--still`: spinner đứng yên, công tắc vẫn hiện tắt |
| B6 | U25 | Kính bật, mục `buttons`: bấm nhanh 5 lần không giật; giữ rồi kéo ra ngoài thì về trạng thái thường; nút khoá không động; nút đang tải đúng màu; màu đổi mượt khi rê và nhấn, nút không co, chỉ icon của `ActionIcon` co nhẹ. Nút màu đặc phẳng, không viền; nút `Quiet` mỏng, viền sáng ở góc trên trái và dưới phải. Chụp nút lúc thường, rê, nhấn ở hai theme |
| B7 | U26 | Kính bật, `display`, `inputs`, `combobox`, `modals`: chữ đọc được; gõ tiếng Việt vào ô; Tab đi qua mọi điều khiển thấy vòng focus; ô lỗi vẫn viền đỏ; bấm công tắc liên tục không giật; badge đọc rõ như khi kính tắt; viền thẻ kết nối sáng lên khi rê, sáng hơn khi nhấn, thẻ không nổi, không co |
| B8 | U26 | Kính bật, `--open` lần lượt `combobox`, `confirm`, `date_time`, `export_profile`, `import_password`, `toast`: chữ đọc được, không lộ chữ phía sau |
| B9 | U27 | Kính bật, `tabs`: kéo đổi chỗ tab, dải tab đã cuộn; tab đang chọn liền với khung nội dung, không có vạch sáng cắt ngang |
| B10 | U27 | Kính bật, `data_grid`: cuộn 100.000 dòng tới cuối và về, chọn vùng, sửa ô, menu chuột phải; chữ hàng đọc được ở mọi chỗ cuộn, không lộ dưới header; viền sáng cạnh trên và cạnh trái thấy được trên header và cột số; bấm tiêu đề cột, kéo độ rộng cột vẫn được |
| B11 | U27 | Kính bật, `mongo`: Lưới, Tree, JSON; `--open mongo_add`, `mongo_edit`; chữ đọc được ở mọi chỗ cuộn, kể cả số hàng của JSON; Lưới có viền sáng trên header và cột số như B10; JSON thấy nền kính giữa các hộp |
| B12 | U25, U26 | Kính tắt: nhấn nút co tức thời, màu không chuyển dần; công tắc và đoạn chọn trượt như cũ (so với `out/glass/before.exe`, mở một lần) |

## C. RAM và CPU
Cách đo, ngưỡng: `kinh.md` §Ngân sách RAM. Không chạm chuột trong lúc đo.
1. `gallery.ps1 -Ram`, 8 mục: `-Exe before -Label final-before`; `-Label final -Glass off`; `-Label final -Glass sample`. Mỗi lần mở lấy cả PWS và CPU 10 giây đứng yên. "Animation effects" đang bật → không chạy `before`, dùng số ở log 145 và ghi rõ.
2. Kính `sample`: bốn trạng thái của `data_grid` theo U8 bước 8; ba trạng thái 10.000 document của `mongo` theo U9 §Ngân sách RAM.
3. Đo cuộn `data_grid` theo U8 bước 8, xen kẽ `off` và `sample`: CPU kính bật ≤ 1,10 lần kính tắt; vượt → chạy lại một lần 5 lượt.
4. Số khi có chuyển động, chỉ ghi: `-Ram -Motion -Label final -Sections buttons,display`, với `off` và `sample`.

## Sau A–C
RAM kính tắt vượt `before`: đo lại mục đó 5 lần cả hai bản (`-Runs 5`), lấy số này. Rồi lập **một bảng** mọi điểm không đạt: mã dòng, số đo, ngưỡng, task gây ra. Bảng rỗng → U28 bước 2.

### Tìm task gây ra
Chỉ chạy cho điểm không đạt, đúng mục và đúng chế độ kính của điểm đó. Các bản theo thứ tự: `before`, `u24`, `u25`, `u26`, `u27`.

| Điểm không đạt | Cách tìm |
|---|---|
| Kính tắt tăng so với `before` | `-Ram -Exe u24`, rồi `u25`, `u26`, kính `off`, nhãn `find-<bản>` |
| Kính bật tăng so với kính tắt; CPU đứng yên hay CPU cuộn | cùng các bản đó, mỗi bản đo cả `off` và `sample`, lấy hiệu (CPU cuộn: tỉ số). `before` không có kính nên bỏ qua |
| Trần tuyệt đối 70 MB của `data_grid`, kính tắt | như dòng đầu |
| Ảnh ERD | chụp bằng `out/glass/erd-u24.exe`, rồi `erd-u25`, `erd-u26` |
| `-TabDrag`, `-MongoRow` | thêm `-Exe u24`, rồi `u25`, `u26` |
| Dòng B | task ở cột "Của"; không rõ dòng code → mở mục đó bằng bản của task ngay trước để so |

Task gây ra là **bản đầu tiên không đạt**. Không bản nào trước `u27` không đạt → U27. Log ghi số của mọi bản đã đo, để thấy phần tăng dồn từ nhiều task. Sau đó đọc diff của riêng task đó để tìm phần cấp phát hay vẽ thừa. `data_grid`, `mongo` vượt RAM **chỉ khi kính bật** thì không cần tìm task: đi thẳng U27 bước 9.

### Xử lý
Sửa hết mọi điểm trong bảng **khi app đang đóng**, `s3b-check verify --only ui` ĐẠT, build release, rồi mới mở lại.

| Điểm | Việc làm |
|---|---|
| `data_grid`, `mongo` vượt RAM chỉ khi kính bật | không hỏi: U27 bước 9 (a); mở lại vẫn vượt → 9 (b); vẫn vượt → 9 (c) |
| RAM kính tắt tăng so với `before`; CPU đứng yên | sửa một lần ở task gây ra; mở lại vẫn vượt → dừng, hỏi |
| RAM kính bật của sáu mục còn lại; CPU cuộn; `data_grid` kính tắt > 70 MB | **dừng, hỏi**, không tự sửa |
| Ảnh ERD, hai bảng, dòng B | sửa một lần ở task gây ra, chỉ trong file của task đó; mở lại vẫn sai → "Báo cho planner" |

- Có điểm phải "dừng, hỏi": vẫn tìm task gây ra và sửa xong các điểm khác, rồi ngừng U28 trước bước 2, ghi "Cần hỏi người dùng" theo `kinh.md` §Ngân sách RAM. Không đo tiếp, không viết báo cáo.
- **Mở lại**, chỉ những phần sau: dòng không đạt; dòng B và số `off`, `sample` của mọi mục dùng file vừa sửa (`theme/glass.rs`, `gc/glass.rs`, `gallery/mod.rs`, `gallery/look.rs` → cả 8 mục); A1 khi sửa file trong `gc/` hay `theme/`; A2 khi sửa `tabs/` hay `mongo_view/`. Cột `before` không đo lại.
- Số mới ghi nhãn `final2`, lần sau nữa `final3`; `data_grid`, `mongo` sau U27 bước 9 dùng nhãn ghi ở bước đó. Bảng cuối lấy số mới nhất của từng mục và ghi nhãn của nó.
