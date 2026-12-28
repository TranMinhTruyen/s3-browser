# Nhật ký thay đổi

[English](CHANGELOG.md) | **Tiếng Việt** | [日本語](CHANGELOG.ja.md) | [简体中文](CHANGELOG.zh-CN.md) | [繁體中文](CHANGELOG.zh-TW.md) | [Русский](CHANGELOG.ru.md) | [Deutsch](CHANGELOG.de.md)

Mọi thay đổi đáng chú ý của dự án được ghi trong file này.
Định dạng dựa theo [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.1.0-beta.22] - 2026-12-28

### Thêm mới

- **Xuất** trong menu chuột phải của hồ sơ cơ sở dữ liệu và **Nhập hồ sơ cơ sở dữ liệu** phía trên danh sách giờ chạy được với cả 7 loại cơ sở dữ liệu. Mật khẩu đã lưu chỉ được ghi khi chọn **Kèm secret**, mã hoá bằng mật khẩu bạn đặt, và file hồ sơ S3 với file hồ sơ cơ sở dữ liệu không nhập lẫn được.
- Ô **Cỡ chữ trình soạn thảo** ở cuối phải thanh công cụ tab SQL (8–32 px), kèm **Ctrl++**, **Ctrl+-**, **Ctrl+0** và **Ctrl**+lăn chuột. Cỡ chữ áp dụng cho mọi tab SQL, được ghi nhớ, và đi theo **Cỡ giao diện** cho tới khi bạn đổi.
- **Mở rộng tất cả** và **Thu gọn tất cả** mở hoặc đóng mọi document MongoDB cùng lúc ở dạng **Lưới** và **Cây**, trong tab **Dữ liệu** và trong kết quả truy vấn.
- Kéo được tab của cửa sổ ERD để đổi vị trí.

### Thay đổi

- Cửa sổ chính giờ dùng chung thiết kế với cửa sổ ERD: cùng màu, bo góc và thanh tiêu đề, nút có màu theo ý nghĩa, icon màu cho bucket, thư mục và mục trên cây, và một kiểu dải tab cho S3, SQL, ERD với tab giống tab trình duyệt, trượt vào chỗ khi kéo.
- **Chạy SQL** và ô chọn cơ sở dữ liệu bị khoá tới khi hồ sơ kết nối xong, còn **Ctrl+E** chỉ nhắc bạn kết nối trước; cả hai không còn tự kết nối.
- Huỷ giờ chờ máy chủ (tối đa 5 giây) và báo đúng điều đã xảy ra: nút hiện **Đang huỷ...**, và mỗi câu lệnh trong script hiện là đã xong, **Đã huỷ** hoặc **Chưa chạy**. Script hết thời gian chờ hoặc mất kết nối vẫn giữ kết quả của các câu đã xong. Nếu tab đã đóng mà thay đổi vẫn được lưu, ứng dụng báo cho bạn.
- Thanh công cụ tab **Dữ liệu** dùng nút icon, và nút encoding của file trong tab SQL nằm cạnh **Chạy SQL**.
- Ở dạng **Cây**, nhấp lại vào document MongoDB đang được chọn duy nhất sẽ bỏ chọn.
- Máy chủ cơ sở dữ liệu không cần mật khẩu chỉ hỏi một lần: để trống ô mật khẩu, các lần sau kết nối thẳng.
- Nút lịch sử tải lên và tải xuống được ẩn ở chế độ SQL.
- Lệnh `insertMany` lớn tốn ít bộ nhớ hơn khi được đọc.

### Sửa lỗi

- Yêu cầu huỷ truy vấn PostgreSQL có thể bị mất, khiến truy vấn vẫn chạy và lệnh kế tiếp phải chờ.
- Giờ chỉ mở được tối đa 100 tab S3 và có thông báo; vượt giới hạn này thì các tab không lưu được.
- Dung lượng ngay dưới ngưỡng đơn vị hiện `1024.00 KiB` thay vì `1.00 MiB`.
- Kết nối lỗi hiện hai thông báo khi bạn quay lại một tab ERD.
- **Issuer URL** của OIDC chứa `\` được biểu mẫu chấp nhận rồi mới báo lỗi sau đó.
- Nhấn **Ctrl+Space** trong truy vấn MongoDB không hiện gì ở đầu câu lệnh hoặc chỗ đang chờ giá trị.
- `db.runCommand({})` và `$db` sai kiểu giờ báo dòng và cột của lỗi.
- Tiêu đề cửa sổ hộp thoại có thể rớt dòng và tràn khỏi phần đầu với một số font và ngôn ngữ.

### Vấn đề đã biết

- Nếu máy chủ không trả lời trong 5 giây, lệnh huỷ được báo là xong dù câu lệnh vẫn có thể đã đổi dữ liệu. Khi việc đó làm hỏng phiên (SQL Server, MySQL, MariaDB) và phiên đang có giao dịch hoặc thiết lập, lần chạy kế tiếp không thực thi mà báo kết nối đã được mở lại.
- Các bản dịch mới (tiếng Việt, Nhật, Trung giản thể và phồn thể, Nga, Đức) chưa được người bản ngữ duyệt.

## [1.1.0-beta.21] - 2026-12-16

### Thêm mới

- Hồ sơ **MySQL**, **MariaDB** và **SQL Server** giờ kết nối thật (host, cổng, cơ sở dữ liệu đăng nhập, người dùng, TLS kèm file CA tuỳ chọn). Cây, cấu trúc bảng và dữ liệu lấy từ máy chủ, và cây liệt kê mọi cơ sở dữ liệu (mở bằng nhấp đúp hoặc **Mở cơ sở dữ liệu**).
- Tạo và kết nối được hồ sơ **MongoDB** và **Redis** (**Tên người dùng (tùy chọn)**). MongoDB hiện các cơ sở dữ liệu cùng **Collection** và **View**, nhấp đúp một collection mở tab **Dữ liệu** của nó. Redis hiện các cơ sở dữ liệu đánh số (`db0`, `db1`...), và ô chọn cơ sở dữ liệu của tab SQL chạy lệnh trên cơ sở dữ liệu đã chọn; chưa duyệt được key của Redis.
- Nút Kết nối ở thanh trên của SQL mở **Kết nối tới cơ sở dữ liệu** có **Lưu mật khẩu** và **Kiểm tra kết nối**. Hồ sơ mạng đã lưu không kèm mật khẩu cũng mở cửa sổ này khi nhấp đúp, để bạn nhập mật khẩu trước.
- **Commit** trong tab **Dữ liệu** giờ lưu các thay đổi xuống SQLite, PostgreSQL, MySQL, MariaDB, SQL Server và MongoDB, mỗi bảng một lô. Cơ sở dữ liệu SQL dùng một giao dịch và hoàn tác toàn bộ ở lỗi đầu tiên, nêu rõ dòng bị lỗi. Chỉ hỏi xác nhận khi có dòng sẽ bị xoá, và nút bị khoá với hồ sơ SQLite chỉ đọc.
- Document MongoDB trong tab **Dữ liệu** và trong kết quả truy vấn hiển thị dạng **Lưới**, **Cây** hoặc **JSON** (**Chế độ xem**). Ở tab **Dữ liệu** bạn sửa được (**Thêm trường** và **Xoá trường** ở dạng Cây) và **Commit**; số giữ nguyên kiểu (Int32, Int64, Double) và số nguyên lớn không bị sai.
- Ô của cột ngày, giờ và ngày giờ hiện nút "..." (**Chọn ngày hoặc giờ**) khi đang sửa, mở lịch và đồng hồ, kể cả kiểu `Date` của MongoDB.
- Tab SQL giờ còn mở và lưu `.js`, `.mongodb`, `.redis` và `.txt`, với các bộ lọc **Tất cả file query**, **File SQL**, **File MongoDB** và **File Redis**. **Lưu thành** gợi ý `query.js` cho MongoDB, `query.redis` cho Redis và `query.sql` cho trường hợp còn lại; thả file cũng nhận các phần mở rộng này.
- Tab truy vấn MongoDB nhận cú pháp mongosh như `db.users.find({ age: { $gt: 18 } }).sort({ age: -1 }).limit(10)`, với các method collection thông dụng cùng `ObjectId`, `ISODate`, `NumberLong`. Nhiều lệnh chạy lần lượt, lỗi cú pháp báo dòng và cột. Lệnh sẽ âm thầm thay cả document (`updateOne` hoặc `updateMany` không có toán tử `$`) bị từ chối.
- Gợi ý khi gõ trong tab truy vấn dùng cơ sở dữ liệu đang kết nối: bảng và cột kèm kiểu ở SQL, collection và method ở MongoDB, lệnh kèm cú pháp ở Redis. **Làm mới** trong menu chuột phải của hồ sơ tải lại gợi ý.
- **Xem ERD** trong menu chuột phải của một schema mở sơ đồ thực thể - quan hệ trong cửa sổ riêng (PostgreSQL, MySQL, MariaDB, SQL Server, SQLite), có tab, tìm kiếm, **Danh sách đối tượng**, **Thuộc tính**, **Phóng to**, **Thu nhỏ** và **Vừa khung nhìn**. Dưới 30% thu phóng, bảng chỉ vẽ khung và tiêu đề, nên schema hàng nghìn bảng vẫn mượt.
- Thanh công cụ ERD có các ô chọn **Profile**, **Cơ sở dữ liệu** và **Schema** để chuyển tab đang mở sang sơ đồ khác, và nút **+** thêm tab trống (**Sơ đồ mới**). Chỉ liệt kê hồ sơ đang kết nối ở cửa sổ chính, và cơ sở dữ liệu chưa mở sẽ được mở giúp bạn.
- **Khoá ngoại mới** trong cửa sổ ERD tạo khoá ngoại ngay từ sơ đồ: bấm cột chứa khoá ngoại, rồi cột được tham chiếu, đặt **Tên ràng buộc**, **ON DELETE** và **ON UPDATE**, xem **Xem trước SQL** và bấm **Tạo**. Không dùng được với SQLite, và chỉ chọn được cột khi thu phóng từ 30% trở lên.

### Thay đổi

- Font mặc định giờ là **SF Pro (Inter)**: SF Pro nếu máy đã cài, không thì font Inter đi kèm ứng dụng (trước đây là Nunito). Font bạn đã chọn trong Cài đặt vẫn được giữ.
- File SQLite mở ở chế độ WAL, nên lưu ở một tab không còn phải chờ kết quả đang tải ở tab khác. Khi file đang mở, SQLite giữ các file `-wal` và `-shm` cạnh nó.

### Sửa lỗi

- SQLite: tab **Dữ liệu** giữ một giao dịch đọc mở giữa các trang, nên ghi từ tab hoặc chương trình khác có thể lỗi "database is locked". Giờ giao dịch được nhả sau mỗi trang.
- Cây đối tượng tải lỗi bị tải lại (và lỗi lại) mỗi lần chuyển tab.
- Lỗi SQLite trích một câu lệnh dài có thể cắt giữa một ký tự không phải ASCII.
- **Chạy SQL** giờ chạy phần văn bản đang chọn như **Ctrl+E**; trước đây nút này luôn chạy toàn bộ văn bản dù đang chọn một phần.
- Kết nối từ tab SQL (**Kết nối**, **Chạy SQL** hoặc **Ctrl+E**) với hồ sơ mạng đã lưu không có mật khẩu giờ mở **Kết nối tới cơ sở dữ liệu** để hỏi mật khẩu, thay vì thử kết nối không có mật khẩu.
- Nút **+** dừng ở 100 tab SQL và có thông báo. Trước đây vượt quá số này thì không tab nào được lưu cho lần khởi động sau.

### Vấn đề đã biết

- Redis: chỉ có cơ sở dữ liệu và lệnh; chưa duyệt hay sửa key trong bảng.
- Máy chủ MongoDB không phải replica set không hoàn tác được **Commit**: nếu một thay đổi lỗi, các thay đổi trước đó đã được lưu, một cảnh báo cho biết số lượng và dữ liệu được tải lại. Thay đổi bị lỗi và các thay đổi sau nó bị bỏ, bạn phải nhập lại.
- Cửa sổ ERD không có cho MongoDB và Redis, và SQLite không thêm được khoá ngoại vào bảng đã có.
- Gợi ý khi gõ bỏ qua các bảng PostgreSQL không có cột.
- Các bản dịch mới (tiếng Việt, Nhật, Trung giản thể và phồn thể, Nga, Đức) chưa được người bản ngữ duyệt.

## [1.1.0-beta.20] - 2026-12-02

### Thêm mới

- Tab **Dữ liệu** của bảng giờ sửa được ngay trên lưới: sửa ô (hoặc **Đặt NULL**), **Thêm dòng**, **Xoá dòng** / khôi phục dòng, và **Rollback** để bỏ mọi thay đổi đang chờ. Dòng đã sửa, dòng mới và dòng sẽ xoá được đánh dấu, ô đếm số dòng đã thay đổi cho biết số lượng. Chưa lưu được xuống cơ sở dữ liệu (**Commit** chưa hỗ trợ nên nút bị khoá). Đóng tab bảng, ngắt kết nối hay xoá hồ sơ khi còn thay đổi chưa lưu sẽ hỏi xác nhận.
- **Vừa dữ liệu**, **Sao chép** và **Sao chép kèm tên cột** trong lưới Dữ liệu và lưới kết quả SQL.
- **Lấy toàn bộ dữ liệu** ở tab Dữ liệu đọc hết các dòng còn lại trong một lần; bỏ tick để dừng. Nhãn **Số dòng đã tải** cho biết số dòng đã tải, nút **Làm mới** tải lại trang đầu (và bỏ tick Lấy toàn bộ dữ liệu).
- Hồ sơ **PostgreSQL** giờ kết nối thật: máy chủ, cổng, cơ sở dữ liệu đăng nhập (không bắt buộc, để trống là `postgres`), người dùng và chế độ TLS kèm tệp CA tuỳ chọn. Cây đối tượng, cấu trúc bảng và dữ liệu lấy từ máy chủ; bỏ dữ liệu mẫu.
- Cây của hồ sơ PostgreSQL liệt kê mọi cơ sở dữ liệu trên máy chủ (ẩn template và cơ sở dữ liệu không cho kết nối). Nhấp đúp hoặc **Mở cơ sở dữ liệu** mở cơ sở dữ liệu bằng kết nối riêng và tải các schema; **Đóng cơ sở dữ liệu** đóng lại. Lỗi khi mở một cơ sở dữ liệu không ngắt kết nối cả hồ sơ.
- Thanh công cụ tab SQL có ô chọn cơ sở dữ liệu. Tab SQL và tab bảng chạy trên cơ sở dữ liệu của tab, và workspace ghi nhớ lựa chọn này.
- **Mở**, **Lưu** và **Lưu thành** tệp `.sql` trong tab SQL (**Ctrl+O**, **Ctrl+S**, **Ctrl+Shift+S**). Mỗi tệp mở trong một tab riêng mang tên tệp; tệp lớn hơn 10 MB bị từ chối, tệp đã mở thì chỉ chuyển tới tab đó. Ở chế độ SQL, thả tệp `.sql` vào bất kỳ đâu trong cửa sổ cũng mở được; tệp khác bị bỏ qua.
- Encoding của tệp được tự dò (UTF-8 có hoặc không BOM, UTF-16, Shift_JIS, EUC-JP, GBK, Big5, windows-1252, windows-1258) và hiện trên tab. **Mở lại với encoding** và **Lưu với encoding** đổi encoding, lựa chọn được nhớ theo từng tệp. Ký tự không lưu được trong encoding của tệp không bao giờ bị bỏ: ứng dụng gợi ý lưu thành tệp mới UTF-8.
- Tab có thay đổi chưa lưu ra tệp được đánh dấu, đóng tab sẽ hỏi **Lưu** / **Không lưu** / Huỷ. Khi lưu, ứng dụng kiểm tra tệp có bị chương trình khác sửa hay xoá không và hỏi trước khi ghi đè. Tệp đã mở được nhớ cùng workspace; nếu lúc khởi động tệp không còn, tab giữ nội dung cuối.

### Thay đổi

- Bộ cài và bản portable có thêm `s3b_file.dll`, thư viện native đọc và ghi tệp `.sql`.

### Sửa lỗi

- Secret key, mật khẩu cơ sở dữ liệu và các giá trị khác gửi xuống backend từng bị ghi ra console và `app.log`. Tham số và kết quả của lời gọi không còn được ghi log.
- Mở hai bảng cùng lúc có thể làm một bảng bị huỷ với thông báo "request cancelled".

### Vấn đề đã biết

- Chưa lưu được thay đổi của bảng (nút Commit bị khoá).
- MySQL, MariaDB, SQL Server, MongoDB và Redis chưa được nối với giao diện.
- Các bản dịch mới (tiếng Việt, Nhật, Trung giản thể và phồn thể, Nga, Đức) chưa được người bản ngữ duyệt.

## [1.1.0-beta.19] - 2026-11-22

### Thêm mới

- Chế độ SQL giờ hoạt động với tệp **SQLite**: hồ sơ cơ sở dữ liệu (SQLite và PostgreSQL) được lưu trong cơ sở dữ liệu của ứng dụng và còn nguyên sau khi khởi động lại; với SQLite, chọn tệp `.db` bằng hộp thoại chọn tệp và có thể mở ở chế độ **chỉ đọc**. **Kết nối** mở tệp thật (báo lỗi nếu tệp không tồn tại hoặc không phải cơ sở dữ liệu SQLite).
- **Ctrl+E** và nút Chạy SQL giờ chạy SQL thật (phần đang chọn, hoặc toàn bộ): nhiều câu lệnh phân tách bằng `;` chạy lần lượt và dừng ở lỗi đầu tiên, với tự động commit. Nút **Huỷ thực thi** dừng câu lệnh đang chạy. Mỗi câu lệnh có tab **Kết quả 1, 2…** riêng và tab **Thông báo** hiện các câu lệnh, số dòng bị ảnh hưởng, thời gian và lỗi. Các dòng kết quả được tải từng trang (10.000 dòng mỗi trang) khi bạn cuộn; mỗi câu lệnh chạy tối đa 5 phút.
- Thẻ hồ sơ đã kết nối có **cây đối tượng** (SQLite: Bảng, View, Chỉ mục, Trigger; PostgreSQL: cơ sở dữ liệu, schema, rồi các nhóm tương tự, vẫn là dữ liệu mẫu). Nhấp để chọn; nhấp đúp vào một bảng mở **tab cấu trúc bảng** với các tab con Dữ liệu, Cột, Chỉ mục, Ràng buộc, Khóa ngoại và Mã nguồn (lưới Dữ liệu tải thêm dòng khi bạn cuộn). **Làm mới** trong menu chuột phải của hồ sơ tải lại cây.
- Tự động hoàn thành trong các tab SQL của hồ sơ SQLite giờ gợi ý tên bảng và view trong cây.

### Thay đổi

- Bộ cài và bản portable giờ kèm thư viện cơ sở dữ liệu gốc `s3b_db.dll` cạnh ứng dụng.
- Bên trong, thư viện công cụ cơ sở dữ liệu còn hỗ trợ MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB và Redis (chưa nối vào giao diện).

### Vấn đề đã biết

- Hồ sơ PostgreSQL có thể tạo và lưu, nhưng Kết nối, cây đối tượng và dữ liệu vẫn là dữ liệu mẫu.
- Bản dịch mới của chế độ SQL (tiếng Việt, Nhật, Trung giản thể và phồn thể, Nga, Đức) chưa được người bản ngữ duyệt.
- Chỉ hỗ trợ Windows.

## [1.1.0-beta.18] - 2026-11-16

### Thêm mới

- Chế độ SQL (bản xem trước giao diện): công tắc **S3 / SQL** mới trên thanh tiêu đề chuyển toàn bộ ứng dụng giữa trình duyệt S3 và không gian làm việc SQL có cùng bố cục, danh sách hồ sơ và tab. Khi chuyển, trạng thái của cả hai chế độ được giữ nguyên. Chưa có backend cơ sở dữ liệu nên hồ sơ chỉ lưu trong bộ nhớ (có sẵn vài hồ sơ mẫu), và Kết nối, Nhập, Xuất, Chạy chỉ hiện một thông báo.
- Tạo và sửa hồ sơ cơ sở dữ liệu (PostgreSQL và SQLite) trong hộp thoại giống hộp thoại kết nối S3.
- Tab SQL với trình soạn mã: tô màu cú pháp, số dòng, tự động hoàn thành từ khoá SQL cùng bảng và cột mẫu (Ctrl+Space), mỗi tab có hồ sơ riêng. Trình soạn theo giao diện sáng/tối và cài đặt phông chữ.
- **Ctrl+Q** định dạng SQL (toàn bộ văn bản hoặc chỉ phần đang chọn). **Ctrl+F** mở hộp Tìm và thay thế với các tuỳ chọn Phân biệt chữ hoa chữ thường, Khớp toàn bộ từ và biểu thức chính quy, cùng Tìm, Thay thế và Thay thế tất cả. **Ctrl+E** và nút Chạy SQL hiện câu SQL sẽ chạy (phần đang chọn, hoặc toàn bộ).
- Cỡ giao diện trong Cài đặt: chọn nhỏ, vừa hoặc lớn bằng thanh trượt; toàn bộ ứng dụng, kể cả cửa sổ Downloader và Uploader, đổi cỡ cùng lúc và lựa chọn được lưu cùng các cài đặt khác.

### Vấn đề đã biết

- Bản dịch của chế độ SQL (tiếng Việt, Nhật, Trung giản thể và phồn thể, Nga, Đức) chưa được người bản ngữ duyệt.

## [1.0.1] - 2026-11-10

### Thay đổi

- Cập nhật các thư viện phụ thuộc, gồm AWS SDK for Go, các gói Go `x`, Mantine 9.8 và i18next 27.1.

### Sửa lỗi

- Dung lượng file giờ hiển thị là KiB / MiB / GiB, đúng với đơn vị 1.024 dùng để tính. Giới hạn dung lượng khi nhập file hồ sơ hiển thị là 1 MiB.
- Bucket policy công khai chỉ đọc nhưng các statement theo thứ tự khác giờ được hiển thị là Công khai thay vì Tuỳ chỉnh.
- Ngăn chi tiết bucket hiện quyền mới ngay sau khi lưu bucket policy.
- **Áp dụng** trong Cài đặt giờ áp dụng cả khởi động cùng Windows. Huỷ sau khi **Áp dụng** không hoàn tác thay đổi này.
- Không thể đổi cài đặt khi **Áp dụng** đang chạy, và không thể đóng hộp thoại xuất hồ sơ khi đang xuất file.
- Đổi kênh beta trong lúc đang kiểm tra cập nhật không còn hiện kết quả của kênh cũ; việc kiểm tra chạy lại trên kênh mới.
- Xoá bucket dừng với thông báo lỗi thay vì lặp mãi khi máy chủ trả danh sách version không hợp lệ, hiện thông báo rõ khi bucket vẫn chưa rỗng, và không còn đếm trùng số object đã xoá.
- Hộp thoại kết nối giờ từ chối cùng các URL issuer OpenID Connect như backend (ví dụ `http://127.1`).

## [1.0.1-beta.17] - 2026-11-10

### Sửa lỗi

- Dung lượng file giờ hiển thị là KiB / MiB / GiB, đúng với đơn vị 1.024 dùng để tính. Giới hạn dung lượng khi nhập file hồ sơ hiển thị là 1 MiB.
- Bucket policy công khai chỉ đọc nhưng các statement theo thứ tự khác giờ được hiển thị là Công khai thay vì Tuỳ chỉnh.
- Ngăn chi tiết bucket hiện quyền mới ngay sau khi lưu bucket policy.
- **Áp dụng** trong Cài đặt giờ áp dụng cả khởi động cùng Windows. Huỷ sau khi **Áp dụng** không hoàn tác thay đổi này.
- Không thể đổi cài đặt khi **Áp dụng** đang chạy, và không thể đóng hộp thoại xuất hồ sơ khi đang xuất file.
- Đổi kênh beta trong lúc đang kiểm tra cập nhật không còn hiện kết quả của kênh cũ; việc kiểm tra chạy lại trên kênh mới.
- Xoá bucket dừng với thông báo lỗi thay vì lặp mãi khi máy chủ trả danh sách version không hợp lệ, hiện thông báo rõ khi bucket vẫn chưa rỗng, và không còn đếm trùng số object đã xoá.
- Hộp thoại kết nối giờ từ chối cùng các URL issuer OpenID Connect như backend (ví dụ `http://127.1`).

## [1.0.0] - 2026-11-09

### Thêm mới

- Hộp thoại Cài đặt (nút bên trái nút Lịch sử tải xuống): giao diện (sáng / tối / theo hệ thống), phông chữ (Nunito, System UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace, JetBrains Mono), ngôn ngữ và khởi động cùng Windows (chỉ bản cài đặt trên Windows).
- Cài đặt được lưu trong `settings.json` cạnh `data.db` và nạp trước khi hiện giao diện, nên ngôn ngữ giờ đã được ghi nhớ.
- Thay đổi được xem trước ngay. **Áp dụng** giữ thay đổi đến khi đóng app, **Lưu** ghi vào file, **Đặt lại mặc định** đưa form về mặc định.
- Giao diện tối.
- Đóng gói sẵn phông JetBrains Mono, Roboto và Be Vietnam Pro.
- Kéo thả để sắp xếp lại tab. App ghi nhớ số lượng, thứ tự và hồ sơ của các tab đang mở khi đóng app.
- Nhiều phương thức xác thực cho mỗi hồ sơ kết nối, chọn trong hộp thoại kết nối:
  - AWS S3: access key (kèm session token tuỳ chọn), AWS CLI profile, assume role (kèm MFA tuỳ chọn), AWS SSO, default chain và truy cập ẩn danh vào các bucket bạn nhập.
  - MinIO: access key, MinIO STS, LDAP / Active Directory, OpenID Connect (đăng nhập bằng trình duyệt hệ thống, authorization code với PKCE), chứng chỉ client TLS (mTLS) và truy cập ẩn danh.
  - File CA tuỳ chọn cho máy chủ MinIO có chứng chỉ do một tổ chức cấp chứng chỉ riêng cấp.
  - Credential tạm thời được làm mới tự động trước khi hết hạn, và hiện cảnh báo khi sắp hết hạn trong lúc đang truyền file.
  - Secret (gồm mật khẩu LDAP và passphrase của key) được lưu mã hoá. Phiên đăng nhập OIDC chỉ nằm trong bộ nhớ; app không bao giờ lưu token.
- Xuất hồ sơ kết nối ra tệp JSON (bấm chuột phải vào hồ sơ, **Xuất**) và nhập lại bằng nút **Nhập hồ sơ kết nối**. Secret là tuỳ chọn; nếu có kèm theo thì được mã hoá bằng mật khẩu. Khi nhập, tên trùng được thêm số, đường dẫn tệp không tồn tại trên máy tính hoặc là đường dẫn mạng/thiết bị bị xoá trống, và hồ sơ không tự kết nối.
- Tạo bucket (AWS S3 có chọn region, MinIO), có thể đặt chế độ truy cập ngay khi tạo.
- Quyền của bucket: riêng tư (không có bucket policy), công khai chỉ đọc, hoặc policy tuỳ chỉnh sửa dạng JSON, có cảnh báo khi Block Public Access sẽ từ chối policy công khai.
- Ngăn chi tiết bucket.
- Xoá bucket sau khi gõ tên bucket. Bucket không rỗng sẽ được làm rỗng trước, gồm mọi version và delete marker. Bucket không rỗng có Object Lock thì không xoá được.
- Mỗi dòng bucket hiện badge loại policy (Riêng tư / Công khai / Tuỳ chỉnh), chỉ tải lười cho các dòng đang hiển thị.
- Bucket không truy cập được, hoặc chỉ đọc với tài khoản hiện tại, được đánh dấu trong danh sách.
- Hộp thoại kết quả sau khi xoá nhiều object, liệt kê những mục không xoá được.
- Kiểm tra và cài đặt bản cập nhật từ GitHub Releases: có cài đặt tự động kiểm tra và tải bản cập nhật, thanh tiến trình tải, kiểm tra SHA-256 của file đã tải, và xác nhận trước khi app thoát để chạy bộ cài. Công tắc beta cho phép nhận các bản thử nghiệm.
- Công tắc tự động cập nhật và nhận bản beta trong Cài đặt có hiệu lực ngay, không cần bấm **Lưu**. Đóng Cài đặt khi còn thay đổi chưa lưu thì app hỏi **Quay lại**, **Bỏ thay đổi** hay **Lưu**.
- Giao diện tiếng Trung giản thể, tiếng Trung phồn thể, tiếng Nga và tiếng Đức, bên cạnh tiếng Anh, tiếng Việt và tiếng Nhật (tổng cộng 7 ngôn ngữ). Ngôn ngữ được tải khi cần.
- Tài liệu đủ 7 ngôn ngữ: README, hướng dẫn sử dụng (kèm PDF), ghi chú kiến trúc và changelog này.

### Thay đổi

- Nút chuyển EN / VI / JA trên thanh trên cùng được chuyển vào hộp thoại Cài đặt.
- Màu dùng biến theme nên mọi màn hình hiển thị đúng ở cả giao diện sáng và tối. Trạng thái kết nối của hồ sơ dùng xanh nhạt / đỏ nhạt.
- Nút trong hộp thoại: Hủy nằm bên trái, các nút thao tác bên phải (xác nhận, tải lên, lịch sử, cài đặt).
- Màu nền cửa sổ khi khởi động theo giao diện đã lưu.
- Cuộn mượt hơn ở danh sách object dài và danh sách hồ sơ kết nối.
- Sự kiện tiến trình tải lên và tải xuống được gộp theo lô, nên giao diện vẫn mượt khi truyền file lớn.
- Đổi ngôn ngữ hoặc phông chữ không còn làm giao diện bị khựng, và bố cục tab chỉ được lưu khi có thay đổi.
- Thông báo tự ẩn sau 10 giây.
- File cơ sở dữ liệu được sao lưu trước khi chạy migration.
- Dọn dẹp nội bộ backend và frontend (gom hàm dùng chung, xoá code chết), bổ sung thêm unit test.

### Loại bỏ

- Bản build cho macOS và Linux. S3Browser giờ chỉ phát hành cho Windows 10/11 (x64).

### Vấn đề đã biết

- Xoá file hoặc folder trong bucket bật versioning chỉ thêm delete marker; các phiên bản cũ vẫn còn trong bucket. Xoá chính bucket thì mọi phiên bản đều bị xoá.
- Bucket policy công khai chỉ đọc nhưng các statement theo thứ tự khác (ví dụ do công cụ khác ghi) được hiển thị là Tuỳ chỉnh.
- Mỗi lần upload chỉ tự chọn tối đa 50 file mỗi folder (4 file lớn, tổng 1.000 file); các file chọn qua hộp thoại chọn file được tính là một folder.
- Dung lượng file được tính theo đơn vị 1.024 nhưng hiển thị là KB / MB / GB.

## [0.0.1-beta.1] - 2026-10-28

Bản beta đầu tiên.

### Thêm mới

- Hồ sơ kết nối: tạo, sửa, xoá, tự động kết nối, secret được mã hoá.
- Kết nối AWS S3 và MinIO (endpoint, region, path style), nhiều kết nối cùng lúc trong các tab.
- Duyệt bucket, thư mục và object với danh sách phân trang.
- Tìm kiếm bucket và object, kết quả phân trang.
- Ngăn chi tiết object.
- Tải lên file và thư mục bằng hộp thoại chọn hoặc kéo thả, có giới hạn tải lên và cửa sổ tiến độ.
- Tải xuống một hoặc nhiều object theo từng đoạn song song, có cửa sổ tiến độ, huỷ và lịch sử tải xuống được lưu lại.
- Xoá object và thư mục, có bước xác nhận.
- Giao diện tiếng Anh, tiếng Việt và tiếng Nhật.
- Bản portable cho Windows, lưu dữ liệu cạnh file exe và kèm WebView2 riêng.
- Tài liệu: tài liệu kiến trúc và hướng dẫn sử dụng (PDF) bằng ba ngôn ngữ.

### Thay đổi

- Khởi động nhanh hơn: các hộp thoại nặng chỉ được tải khi cần, mã tải lúc khởi động nhẹ hơn khoảng 24%.
- Danh sách tải 20 mục mỗi trang thay vì 10, ít lượt gọi hơn khi duyệt bucket lớn.
- Chọn object không còn vẽ lại toàn bộ tab.
- Dọn dẹp nội bộ backend và frontend (gom hàm dùng chung, xoá code chết và dependency không dùng), bổ sung thêm unit test.
