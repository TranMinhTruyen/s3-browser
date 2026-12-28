# Hướng dẫn sử dụng S3 Browser

Phiên bản 0.0.1-beta.1

## 1. Giới thiệu

S3 Browser là ứng dụng máy tính để duyệt và quản lý bucket, object trên **AWS S3** và các máy chủ tương thích S3 như **MinIO**. Với ứng dụng, bạn có thể:

- lưu hồ sơ kết nối và kết nối đồng thời nhiều tài khoản (mỗi kết nối một tab);
- đăng nhập bằng access key, assume role, AWS SSO, MinIO STS, LDAP, OpenID Connect (OIDC) hoặc chứng chỉ client;
- duyệt bucket, thư mục, object và tìm kiếm;
- tạo, xem chi tiết, đổi quyền và xóa bucket;
- xem chi tiết một object;
- tải file và thư mục lên (kéo thả hoặc qua hộp thoại), có cửa sổ tiến độ theo thời gian thực;
- tải object xuống và xem lịch sử tải xuống;
- xóa object và cả thư mục;
- làm việc với cơ sở dữ liệu ở **chế độ SQL**: PostgreSQL, MySQL, MariaDB, SQL Server, SQLite, MongoDB và Redis (xem [Chế độ SQL](#11-chế-độ-sql));
- cập nhật ứng dụng từ GitHub Releases.

Giao diện có tiếng Anh, tiếng Việt, tiếng Nhật, tiếng Trung giản thể, tiếng Trung phồn thể, tiếng Nga và tiếng Đức.

![Cửa sổ chính](images/01-main-window.png)

Cửa sổ gồm ba khu vực: **danh sách hồ sơ** bên trái, **các tab** bên phải (mỗi tab hiển thị bucket và object của một kết nối) và **thanh trên cùng** có công tắc **Chế độ** (**S3** hoặc **SQL**, xem [Chế độ SQL](#11-chế-độ-sql)), nút **Cài đặt** và, ở chế độ S3, nút lịch sử tải xuống.

> Đây là bản beta (0.0.1-beta.1). Hãy sao lưu dữ liệu quan trọng trước khi xóa object: thao tác xóa không thể hoàn tác.

## 2. Cài đặt

Trên Windows có hai cách dùng ứng dụng.

- **Bản cài đặt**: tải `S3Browser-<phiên bản>-windows-amd64-installer.exe` từ trang [GitHub Releases](https://github.com/TranMinhTruyen/s3-browser/releases), chạy file và làm theo các bước. Bản **Latest** là bản ổn định; các bản đánh dấu **Pre-release** là bản beta. Sau đó mở ứng dụng từ menu Start. Hồ sơ và lịch sử tải xuống được lưu trong thư mục người dùng của bạn. Chỉ bản cài đặt mới tự cập nhật được (xem [Cập nhật](#102-cập-nhật)).
- **Bản portable**: sao chép thư mục portable đến nơi bất kỳ (ví dụ USB) rồi chạy `S3Browser.exe`. Ứng dụng dùng WebView2 trong thư mục `webview2` và lưu dữ liệu trong thư mục `data` cạnh chương trình nên không ghi gì ra nơi khác. Đừng tách thư mục `webview2` và `data` khỏi chương trình.

## 3. Kết nối AWS S3 hoặc MinIO

Bấm nút **Tạo hồ sơ kết nối** (nút thứ hai phía trên danh sách hồ sơ). Cửa sổ **Hồ sơ kết nối** mở ra.

### 3.1 Form hồ sơ

![Form hồ sơ kết nối](images/03-connect-modal.png)

| Trường | Mô tả |
| --- | --- |
| AWS / MinIO | Chọn loại máy chủ. Chọn MinIO sẽ tự bật **Path style**. Danh sách phương thức xác thực phụ thuộc vào lựa chọn này. |
| Tên hồ sơ | Tên hiển thị trong danh sách hồ sơ và trên tab. |
| Màu hồ sơ | Màu của hồ sơ trong danh sách. |
| Endpoint | Địa chỉ máy chủ, ví dụ `https://s3.amazonaws.com` hoặc `http://localhost:9000`. |
| Khu vực | Khu vực của tài khoản, ví dụ `North Virginia [us-east-1]`. Bắt buộc, trừ một số phương thức lấy khu vực từ cấu hình AWS. |
| Phương thức xác thực | Cách ứng dụng đăng nhập (xem [Các phương thức xác thực](#32-các-phương-thức-xác-thực)). Các trường bên dưới thay đổi theo phương thức. |
| Access key | Access key của tài khoản. |
| Secret key | Secret key của tài khoản. Bấm biểu tượng con mắt để hiện. |
| Session token (tùy chọn) | Session token của thông tin xác thực tạm thời. |
| File chứng chỉ CA (tuỳ chọn) | Xem [Chứng chỉ CA cho MinIO](#33-chứng-chỉ-ca-cho-minio). |
| Path style | Truy cập bucket dạng `endpoint/bucket` thay vì `bucket.endpoint`. MinIO và hầu hết máy chủ tự dựng cần bật. |
| Lưu bí mật | Lưu các bí mật (đã mã hóa) trong hồ sơ. Nếu không chọn, bạn phải nhập lại mỗi lần kết nối. |
| Tự động kết nối | Tự kết nối hồ sơ khi mở ứng dụng. Chỉ dùng được khi đã chọn **Lưu bí mật**, và không dùng được với phương thức cần nhập thông tin mỗi lần kết nối (ví dụ OIDC hoặc mã MFA). |

Hai nút ở cuối cửa sổ:

- **Kiểm tra kết nối** kiểm tra các giá trị mà không lưu gì. Bí mật đã lưu không bao giờ được hiển thị lại, nên hãy nhập lại khi kiểm tra. Thông báo màu xanh cho biết kết nối thành công; thông báo màu đỏ giải thích vấn đề (xem [Xử lý sự cố](#12-xử-lý-sự-cố)).
- **Tạo hồ sơ** lưu hồ sơ (khi mở cửa sổ từ một hồ sơ có sẵn, nút này là **Cập nhật hồ sơ**).

> Không chia sẻ ảnh chụp có lộ secret key. Các trường khóa trong tài liệu này chỉ chứa giá trị mẫu.

### 3.2 Các phương thức xác thực

Chọn phương thức ở ô **Phương thức xác thực**. Danh sách phụ thuộc vào loại máy chủ.

![Các phương thức xác thực](images/23-auth-types.png)

| Phương thức | Máy chủ | Cần nhập |
| --- | --- | --- |
| Access key | AWS, MinIO | Access key, secret key và session token tùy chọn. |
| AWS CLI profile | AWS | Một profile trong các file của AWS CLI (`~/.aws`), kèm đường dẫn tùy chọn của **Tệp cấu hình AWS** và **Tệp credentials AWS** (mặc định: `~/.aws/config`, `~/.aws/credentials`). |
| Assume role | AWS | **Role ARN**, thông tin xác thực dùng để assume role (**Access key** hoặc **AWS CLI profile**) và tùy chọn **External ID**, **Tên phiên**, **Thời hạn (giây)**, **Serial thiết bị MFA (tùy chọn)**. **Mã MFA** được hỏi khi kết nối và không bao giờ được lưu. |
| AWS SSO | AWS | Một AWS CLI profile đã đăng nhập. Hãy chạy `aws sso login --profile <profile>` trước. |
| Default chain | AWS | Không cần nhập: dùng thông tin xác thực tìm thấy trong môi trường (biến môi trường, file dùng chung hoặc role của instance). |
| Ẩn danh | AWS, MinIO | Chỉ cần tên các bucket công khai cần mở (người dùng ẩn danh không liệt kê được bucket). |
| MinIO STS | MinIO | Access key, secret key và tùy chọn **Role ARN (tuỳ chọn)**, **Thời hạn (giây, tùy chọn)**, **Policy nội tuyến (JSON, tùy chọn)**. |
| LDAP | MinIO | **Tên đăng nhập LDAP** và **Mật khẩu LDAP**, tùy chọn **Thời hạn (giây, tùy chọn)** và **Policy nội tuyến (JSON, tùy chọn)**. |
| OIDC | MinIO | **Client ID**, **Issuer URL**, **Scope (tuỳ chọn)** và **Cổng callback**. |
| Chứng chỉ client | MinIO | **File chứng chỉ client** và **File private key**; chọn **Private key có mật khẩu** nếu cần. Endpoint phải dùng `https://`. |

Các phương thức cần thêm trường được minh họa dưới đây (giá trị chỉ là mẫu).

![Assume role](images/24-auth-assume-role.png)

![MinIO STS](images/25-auth-minio-sts.png)

![LDAP](images/26-auth-ldap.png)

**OIDC.** Sao chép **Redirect URI** hiển thị trong form (nút **Sao chép**) và đăng ký làm redirect URI của client trong nhà cung cấp danh tính. Bấm **Đăng nhập**: trình duyệt web mở ra và bạn đăng nhập ở đó. Form hiển thị **Đang chờ đăng nhập trên trình duyệt...** rồi **Đã đăng nhập, còn hiệu lực đến ...**; **Huỷ đăng nhập** dừng việc chờ. Phiên đăng nhập chỉ dùng một lần và không được lưu. Khi hết hạn, form báo **Phiên đăng nhập đã hết hạn, hãy đăng nhập lại**. Không thể chụp ảnh cửa sổ trình duyệt.

![OIDC](images/27-auth-oidc.png)

**Chứng chỉ client.** Bấm **Chọn file...** cạnh ô file và chọn file trong hộp thoại của hệ thống (không thể chụp ảnh hộp thoại này); **Xoá file** làm trống ô. File chỉ được đọc khi kết nối và nội dung không được lưu.

![Chứng chỉ client](images/28-auth-certificate.png)

Một số thông tin xác thực sẽ hết hạn. Trước đó ít lâu, ứng dụng yêu cầu bạn gia hạn: bằng mã MFA (assume role), bằng cách đăng nhập lại (OIDC, SSO), hoặc ngắt kết nối rồi kết nối lại.

### 3.3 Chứng chỉ CA cho MinIO

Máy chủ MinIO dùng chứng chỉ tự ký hoặc chứng chỉ nội bộ cần thêm một CA tin cậy. Ở ô **File chứng chỉ CA (tuỳ chọn)**, bấm **Chọn file...** và chọn chứng chỉ CA (`.pem` hoặc `.crt`). Để trống để dùng chứng chỉ của hệ điều hành. File này chỉ áp dụng cho kết nối tới MinIO, không áp dụng cho nhà cung cấp danh tính OIDC.

## 4. Quản lý hồ sơ

Sau khi tạo, hồ sơ xuất hiện trong danh sách hồ sơ.

![Hồ sơ đã tạo](images/04-profile-created.png)

Bấm chuột phải vào hồ sơ để mở menu.

![Menu hồ sơ](images/05-profile-menu.png)

- **Kết nối**: mở kết nối. Hồ sơ đang kết nối có biểu tượng màu xanh lá.
- **Ngắt kết nối**: đóng kết nối. Cần ngắt kết nối trước khi chỉnh sửa hoặc xóa hồ sơ.
- **Chỉnh sửa**: sửa hồ sơ (tiêu đề cửa sổ vẫn là **Hồ sơ kết nối**, nút là **Cập nhật hồ sơ**). Bạn được yêu cầu xác nhận việc cập nhật.
- **Xuất**: lưu hồ sơ ra tệp JSON; xem [4.1 Xuất hồ sơ](#41-xuất-hồ-sơ).
- **Xóa**: xóa hồ sơ sau khi bạn xác nhận.

![Xóa hồ sơ](images/18-profile-delete-confirm.png)

Hồ sơ đang có tác vụ tải lên hoặc tải xuống thì không thể xóa. Hãy chờ các tác vụ kết thúc hoặc hủy chúng trước.

Nút đầu tiên phía trên danh sách (**Kết nối**) mở cùng cửa sổ này nhưng có nút **Kết nối**, dùng để kết nối một lần mà không lưu hồ sơ; nút **Làm mới danh sách hồ sơ kết nối** tải lại danh sách.

### 4.1 Xuất hồ sơ

Xuất sao chép hồ sơ ra một tệp, ví dụ để dùng trên máy tính khác. Bấm chuột phải vào hồ sơ rồi chọn **Xuất**.

![Mục Xuất trong menu hồ sơ](images/37-profile-export-menu.png)

Cửa sổ **Xuất hồ sơ** mở ra.

![Cửa sổ Xuất hồ sơ](images/38-profile-export-modal.png)

- Để **Kèm secret** ở trạng thái tắt để xuất hồ sơ không kèm secret (secret key, session token, mật khẩu LDAP, cụm mật khẩu của khóa). Trước khi tiếp tục, ứng dụng cảnh báo nếu hồ sơ có secret đã lưu: "Profile [tên] có secret đã lưu sẽ KHÔNG được xuất. Sau khi nhập, bạn cần nhập lại chúng. Xuất không kèm secret?" Xác nhận để xuất, hoặc hủy để quay lại. Sau khi nhập hồ sơ, hãy chỉnh sửa hồ sơ và nhập lại secret.
- Chọn **Kèm secret** để xuất cả secret đã lưu. Nhập **Mật khẩu** có ít nhất 8 ký tự và nhập lại vào **Xác nhận mật khẩu**. Secret được mã hóa bằng mật khẩu này (PBKDF2 và AES-GCM): chúng không bao giờ được ghi vào tệp dưới dạng văn bản thường. Tùy chọn này bị tắt ("Hồ sơ này không lưu secret nào.") khi hồ sơ không có secret đã lưu.

Bấm **Xuất**. Hộp thoại lưu tệp của Windows mở ra với tên tệp gợi ý lấy từ tên hồ sơ: chỉ gồm chữ thường, chữ số và dấu gạch dưới, ví dụ `minio_demo.json`. Chọn nơi lưu tệp. Khi tệp được ghi xong, một thông báo cho bạn biết. Nếu đóng hộp thoại lưu, không có gì được ghi và cửa sổ **Xuất hồ sơ** vẫn mở.

Tệp chứa các thiết lập kết nối của hồ sơ (tên, màu, nhà cung cấp, endpoint, region, access key, path style, tự động kết nối, phương thức xác thực và các tùy chọn của nó), không chứa dữ liệu nội bộ như ID hay ngày giờ của hồ sơ. Chỉ đường dẫn của tệp chứng chỉ và khóa được xuất, không xuất chính các tệp đó.

Hãy giữ tệp và mật khẩu cẩn thận. Mật khẩu không được lưu ở đâu cả: quên mật khẩu thì không thể nhập tệp. Đừng sửa tay tệp có chứa secret. Nếu nhà cung cấp, endpoint hoặc phương thức xác thực bị đổi, việc nhập tệp sẽ lỗi với thông báo "Sai mật khẩu hoặc tệp bị hỏng."

### 4.2 Nhập hồ sơ

Bấm nút **Nhập hồ sơ kết nối** (cạnh nút **Tạo hồ sơ kết nối**, phía trên danh sách hồ sơ).

![Nút Nhập](images/39-profile-import-button.png)

Hộp thoại mở tệp của Windows xuất hiện: chọn tệp `.json` do S3Browser xuất (tối đa 1 MiB). Ứng dụng kiểm tra tệp trước khi lưu bất cứ thứ gì. Ví dụ, "Tệp không phải là tệp hồ sơ S3Browser hợp lệ." nghĩa là tệp không phải hồ sơ do S3Browser xuất; cũng có thông báo khi phiên bản của tệp không được hỗ trợ hoặc tệp quá lớn.

- Tệp xuất không kèm secret được nhập ngay.
- Tệp xuất kèm secret sẽ mở cửa sổ **Nhập hồ sơ**: nhập mật khẩu đã dùng khi xuất tệp, rồi bấm **Nhập**.

![Cửa sổ Nhập hồ sơ](images/40-profile-import-password.png)

Nếu mật khẩu sai, thông báo "Sai mật khẩu hoặc tệp bị hỏng." xuất hiện và cửa sổ vẫn mở để bạn nhập lại mật khẩu hoặc bấm **Hủy**. Không có gì được lưu cho tới khi mật khẩu đúng.

Hồ sơ được nhập sẽ thêm vào danh sách như một hồ sơ mới:

- Nếu đã có hồ sơ cùng tên, hồ sơ mới được đặt tên kèm số: **tên (2)**, **tên (3)**, v.v.
- Đường dẫn bị để trống khi tệp không tồn tại trên máy tính này, hoặc khi đó là đường dẫn mạng hay thiết bị (như `\\host\share`, `\\?\` hay `\\.\`), kể cả khi đường dẫn đó tồn tại. Điều này áp dụng cho chứng chỉ CA, chứng chỉ và khóa riêng của phương thức **Chứng chỉ client**, cùng tệp config và credentials của AWS. Một cảnh báo liệt kê các trường đó: "Đã nhập hồ sơ [tên]. Các đường dẫn tệp sau không tồn tại trên máy này và đã được xóa trống: {fields}." Hãy chỉnh sửa hồ sơ và chọn lại các tệp trước khi kết nối.
- Việc nhập không tự kết nối hồ sơ, kể cả khi tệp bật tự động kết nối; tự động kết nối có hiệu lực từ lần khởi động ứng dụng sau.
- Hồ sơ xuất không kèm secret thì không có secret: hãy chỉnh sửa và nhập chúng.

Hộp thoại lưu và mở tệp của Windows không thể hiện trong ảnh chụp màn hình. Ảnh của cửa sổ **Nhập hồ sơ** cho thấy cửa sổ mở ra với một tệp mẫu.

## 5. Duyệt bucket và object

Mỗi tab làm việc với một hồ sơ. Để dùng hồ sơ trong tab, chọn nó ở ô chọn phía trên bên trái của tab, rồi bấm nút **Kết nối** bên cạnh (nếu hồ sơ chưa kết nối). Bấm nút **+** (**Thêm tab**) để mở thêm tab, ví dụ cho tài khoản thứ hai. Chỉ mở được tối đa 100 tab; hãy đóng một tab để mở tab mới. Kéo một tab để đổi vị trí (hoặc nhấn Ctrl+Shift+Trái/Phải); các tab đang mở được ghi nhớ cho lần mở ứng dụng sau.

Danh sách bucket được hiển thị:

![Danh sách bucket](images/06-bucket-list.png)

Bấm vào bucket để xem các object. Thư mục hiển thị trước; bấm vào thư mục để mở. Đường dẫn phía trên danh sách (ví dụ `demo-photos / travel / 2026`) có thể bấm được, và nút mũi tên quay lại một cấp (về thư mục cha, hoặc về danh sách bucket khi đang ở gốc của bucket).

![Object của một bucket](images/08-object-list.png)

![Bên trong một thư mục](images/09-object-folder.png)

Bucket lớn được tải theo từng trang; thêm object được tải tự động khi bạn cuộn xuống. Dùng nút làm mới (**Làm mới danh sách object** hoặc **Làm mới danh sách bucket**) để tải lại màn hình hiện tại.

## 6. Tìm kiếm

Nhập vào ô tìm kiếm phía trên danh sách rồi nhấn Enter (hoặc bấm biểu tượng kính lúp).

- Ở danh sách bucket, bạn tìm theo **tên**.
- Bên trong bucket, bạn tìm theo **key** (tên các object và thư mục trong thư mục hiện tại có chứa đoạn văn bản; không phân biệt hoa thường và không tìm vào thư mục con).

![Tìm bucket](images/07-bucket-search.png)

![Tìm object](images/12-object-search.png)

Khi danh sách kết quả kết thúc bằng **Tìm tiếp**, bấm vào để tiếp tục tìm. Dấu **x** trong ô tìm kiếm sẽ xóa tìm kiếm.

## 7. Chi tiết object

Bấm vào một file để mở bảng **Chi tiết đối tượng** bên phải. Bảng hiển thị tên, khóa (key), dung lượng, ngày sửa đổi lần cuối, ETag, loại nội dung, lớp lưu trữ và metadata của object. Các nút sao chép cạnh key và ETag sẽ sao chép giá trị vào clipboard. Nếu không tải được chi tiết, bấm **Thử lại**. Đóng bảng bằng nút **Đóng**.

![Chi tiết object](images/10-object-detail.png)

## 8. Quản lý bucket

### 8.1 Badge policy và menu bucket

Mỗi bucket trong danh sách có một badge cho biết loại policy: **Riêng tư** (không có bucket policy), **Công khai** (ai cũng đọc và liệt kê được object) hoặc **Tuỳ chỉnh** (policy tuỳ chỉnh). Rê chuột vào badge để đọc ý nghĩa. Bucket không truy cập được sẽ được đánh dấu.

Mở menu **Thao tác khác** (ba chấm) ở cuối dòng bucket:

![Menu bucket](images/29-bucket-menu.png)

- **Chi tiết**: mở chi tiết bucket.
- **Quyền truy cập**: đổi người được truy cập bucket.
- **Xoá**: xóa bucket.

**Quyền truy cập** và **Xoá** bị ẩn khi tài khoản không được phép dùng; với phương thức **Ẩn danh** chỉ có **Chi tiết**.

### 8.2 Chi tiết bucket

Chọn **Chi tiết** để mở bảng **Chi tiết bucket** bên phải.

![Chi tiết bucket](images/30-bucket-detail.png)

- **Cơ bản**: **Tên**, **Ngày tạo**, **Region**, **ARN** và **URL endpoint**.
- **Truy cập**: **Policy** (**Riêng tư**, **Công khai (chỉ đọc)** hoặc **Tuỳ chỉnh**) và **Block Public Access** (bật hoặc tắt).
- **Cấu hình**: **Versioning**, **Mã hoá mặc định**, **Object lock**, **Tag** và **Object ở gốc**. Số object ở gốc dừng ở 10.000 rồi hiển thị `10,000+`.

Nếu không tải được chi tiết, bấm **Thử lại**. Đóng bảng bằng nút **Đóng**.

### 8.3 Tạo bucket

Bấm nút **Tạo bucket** phía trên danh sách bucket.

![Tạo bucket](images/31-bucket-create.png)

- **Tên bucket**: 3-63 ký tự: chữ thường, số, dấu chấm và dấu gạch ngang.
- **Quyền truy cập**: **Riêng tư**, **Công khai (chỉ đọc)** hoặc **Tuỳ chỉnh** (rồi nhập policy dạng JSON).
- Trên AWS, bucket mới mặc định chặn truy cập công khai nên policy công khai có thể bị từ chối cho tới khi tắt Block Public Access. Bucket vẫn được tạo và một cảnh báo cho biết quyền chưa được áp dụng.
- Trên AWS còn có ô **Khu vực** để chọn khu vực của bucket mới (mặc định là khu vực của hồ sơ); không thể chụp ảnh phần này vì cần tài khoản AWS thật.

Bấm **Tạo**. Danh sách bucket được làm mới.

### 8.4 Đổi quyền truy cập

Chọn **Quyền truy cập** trong menu bucket.

![Quyền của bucket](images/32-bucket-policy.png)

| Chế độ | Ý nghĩa |
| --- | --- |
| Riêng tư | Không có bucket policy. Chỉ người dùng được cấp quyền mới truy cập được bucket này. |
| Công khai (chỉ đọc) | Bất kỳ ai cũng có thể liệt kê và đọc các object của bucket này. Hãy chắc chắn bucket không chứa dữ liệu riêng tư. |
| Tuỳ chỉnh | Chỉnh sửa bucket policy dạng JSON. |

Cửa sổ cảnh báo khi Block Public Access đang bật cho bucket (policy công khai sẽ bị từ chối) hoặc khi tài khoản không được phép đổi quyền. Bấm **Lưu**.

### 8.5 Xóa bucket

Chọn **Xoá** trong menu bucket.

![Xóa bucket](images/33-bucket-delete.png)

- Nhập tên bucket để xác nhận, rồi bấm **Xoá**.
- Bucket không rỗng sẽ được dọn trước: **toàn bộ object bị xóa** (nếu bật versioning thì mọi version và delete marker cũng bị xóa). Không thể hoàn tác.
- Bucket có Object Lock và không rỗng thì không thể xóa.
- Không thể hủy việc xóa, và không thể đóng cửa sổ cho tới khi xóa xong; với bucket lớn có thể mất nhiều thời gian. Sau đó chỉ tab hiện tại được làm mới.

## 9. Tải lên, tải xuống và xóa object

### 9.1 Tải lên

Có hai cách tải lên thư mục (hoặc bucket) bạn đang xem.

**Kéo thả.** Kéo file và thư mục từ trình quản lý file vào danh sách object. Thả một thư mục sẽ tải toàn bộ file bên trong và giữ nguyên cấu trúc thư mục. Không thể chụp ảnh thao tác kéo thả.

**Hộp thoại tải lên.** Bấm nút **Tải file lên** (mũi tên hướng lên phía trên danh sách). Cửa sổ **Tải file lên** mở ra và hiển thị đích (**Tải lên: ...**).

![Hộp thoại tải lên](images/13-upload-modal.png)

- Bấm **Chọn file** và chọn file trong hộp thoại của hệ thống, hoặc kéo file và thư mục vào cửa sổ.
- Danh sách hiển thị từng file kèm dung lượng. Bỏ chọn một file để không tải file đó, bấm biểu tượng thùng rác để xóa khỏi danh sách, hoặc dùng **Xoá đã chọn**.
- Nếu mở hộp thoại từ danh sách bucket, hãy chọn bucket đích trước.
- Bấm **Tải lên** để bắt đầu.

![File sẵn sàng tải lên](images/14-upload-modal-files.png)

Các giới hạn sau được áp dụng để mỗi lần tải lên dễ kiểm soát:

| Giới hạn | Giá trị |
| --- | --- |
| Số file từ một thư mục trong một lần tải lên | 50 |
| Số file lớn (trên 10 GiB) từ một thư mục | 4 |
| Số file mỗi lần tải lên | 1000 |
| Số lần tải lên cùng lúc | 1 (chờ lần đang chạy kết thúc) |

Khi một thư mục được thả vượt giới hạn, cửa sổ **Chọn file để tải lên** cho phép bạn chọn các file cần tải; thư mục trong giới hạn được tải đầy đủ. Các mục không thể tải lên (file không đọc được, liên kết tượng trưng) bị bỏ qua và bạn được thông báo số lượng.

Cửa sổ **Đang tải lên** xuất hiện ở góc dưới bên phải với tiến độ từng file (vòng phần trăm, **Đã tải lên** và **Còn lại**). Bấm **Hủy** ở một file, hoặc **Huỷ tất cả** ở phía trên để dừng. Có thể đóng cửa sổ và mở lại bằng nút của nó.

![Tiến độ tải lên](images/15-upload-progress.png)

Khi tải lên xong, bấm nút làm mới để thấy object mới.

![Object mới trong danh sách](images/16-object-uploaded.png)

### 9.2 Tải xuống

- Với một object, mở menu **Thao tác khác** (ba chấm) ở cuối dòng và chọn **Tải xuống**. Một hộp thoại hỏi nơi lưu file.
- Với nhiều object, chọn chúng (tối đa 5) rồi bấm **Tải xuống mục đã chọn** trên thanh công cụ. Một hộp thoại hỏi thư mục đích.

Thư mục không thể tải xuống; chúng bị loại khỏi phần đã chọn.

Cửa sổ **Đang tải xuống** hiển thị tiến độ từng file (**Đã tải xuống** và **Còn lại**) cùng các nút **Hủy** và **Huỷ tất cả**. Ảnh dưới đây minh họa cửa sổ này.

![Tiến độ tải xuống](images/19-download-progress.png)

Bấm nút đồng hồ ở góc trên bên phải để mở **Lịch sử tải xuống**: mọi lần tải xuống kèm kích thước, thời gian, trạng thái và đường dẫn lưu.

### 9.3 Chọn nhiều object

Đánh dấu các ô ở đầu dòng. Thanh công cụ sẽ hiển thị **Bỏ chọn**, **Tải xuống mục đã chọn** và **Xoá mục đã chọn**. Mỗi lần chỉ chọn tối đa 5 object để tải xuống hoặc xóa.

![Các object đã chọn](images/11-object-selection.png)

### 9.4 Xóa

Mở menu **Thao tác khác** của object và chọn **Xoá**, hoặc chọn các object rồi bấm **Xoá mục đã chọn**. Cửa sổ xác nhận cho biết những gì sẽ bị xóa; bấm **Xóa (n)** để xác nhận, n là số mục đã chọn.

![Xác nhận xóa](images/17-delete-confirm.png)

Xóa một **thư mục** sẽ xóa thư mục **và toàn bộ nội dung bên trong**. Cửa sổ xác nhận có nói rõ điều này và thao tác không thể hoàn tác. Nếu có object không xóa được, thông báo cho biết bao nhiêu object lỗi và bao nhiêu đã xóa.

## 10. Cài đặt và cập nhật

### 10.1 Cài đặt

Bấm nút **Cài đặt** (biểu tượng bánh răng) ở góc trên bên phải (ở chế độ S3, nút này nằm bên trái nút lịch sử tải xuống).

![Cài đặt](images/02-settings.png)

- **Giao diện**: Sáng, Tối hoặc Theo hệ thống.
- **Phông chữ**: SF Pro (Inter), Nunito, System UI, Segoe UI, Arial, Roboto, Be Vietnam Pro, Verdana, Meiryo UI, Monospace hoặc JetBrains Mono.
- **Cỡ giao diện**: thanh trượt Nhỏ, Vừa hoặc Lớn (mặc định Vừa); đổi cỡ chữ và các thành phần của toàn bộ cửa sổ.
- **Ngôn ngữ**: English, Tiếng Việt, 日本語, 简体中文, 繁體中文, Русский hoặc Deutsch. Toàn bộ giao diện, kể cả thông báo, đổi theo.
- **Khởi động cùng Windows**: mở S3Browser khi đăng nhập Windows. Chỉ hiện ở bản cài đặt trên Windows (không có ở bản portable).
- **Tự động kiểm tra và tải bản cập nhật** và **Nhận bản beta (thử nghiệm)**: xem [Cập nhật](#102-cập-nhật). Hai công tắc này có hiệu lực ngay khi bạn gạt, không cần **Áp dụng** hay **Lưu**; chỉ **Lưu** mới giữ chúng sau khi mở lại app.

Mọi thay đổi được xem trước ngay. Sau đó chọn:

- **Lưu**: giữ cài đặt, kể cả sau khi mở lại app.
- **Áp dụng**: giữ cài đặt đến khi đóng app, gồm cả hai công tắc cập nhật; hộp thoại vẫn mở. Áp dụng ghi tùy chọn Khởi động cùng Windows vào Windows ngay, và Hủy không hoàn tác được.
- **Hủy**: bỏ các thay đổi kể từ lần Áp dụng hoặc Lưu gần nhất, gồm cả hai công tắc cập nhật. Hộp thoại đóng lại.
- **Đặt lại mặc định**: đưa form về mặc định (Sáng, SF Pro (Inter), Vừa, English, **Khởi động cùng Windows** tắt). Hai công tắc cập nhật cũng được đặt lại ngay, như khi bạn gạt tay: **Tự động kiểm tra và tải bản cập nhật** bật và **Nhận bản beta (thử nghiệm)** tắt. Bấm **Lưu** để giữ mặc định; **Hủy** hoàn tác việc đặt lại.

Nếu bạn đóng cửa sổ bằng **X**, phím Esc hoặc nhấp ra ngoài khi còn thay đổi chưa lưu và chưa áp dụng, cảnh báo **Cài đặt chưa được lưu** xuất hiện ("Bạn có thay đổi cài đặt chưa được lưu hoặc áp dụng. Bạn muốn làm gì?"): **Quay lại** giữ cửa sổ mở cùng các thay đổi, **Bỏ thay đổi** hoàn tác chúng và đóng cửa sổ, **Lưu** lưu chúng (cửa sổ vẫn mở nếu lưu lỗi). Không có thay đổi thì cửa sổ đóng ngay.

Cài đặt được nạp khi app khởi động, trước khi nội dung cửa sổ hiện ra.

### 10.2 Cập nhật

Bản cài đặt có thể tự cập nhật từ GitHub Releases. Phần **Cập nhật** của cửa sổ Cài đặt chỉ hiện ở bản này; bản portable không tự cập nhật.

![Phần Cập nhật trong cửa sổ Cài đặt](images/34-settings-update.png)

- **Tự động kiểm tra và tải bản cập nhật**: khi bật, ứng dụng kiểm tra phiên bản mới và tải ngầm.
- **Nhận bản beta (thử nghiệm)**: cũng đề xuất các bản đánh dấu Pre-release.
- **Kiểm tra cập nhật** kiểm tra ngay. Dòng bên dưới **Phiên bản hiện tại** cho biết kết quả (ví dụ **Có phiên bản mới ...** hoặc **Bạn đang dùng phiên bản mới nhất.**).
- **Tải xuống** tải bản mới, **Cập nhật ngay** cài đặt sau khi đã tải xong, và **Xem trên GitHub** mở trang phát hành.

Khi có bản mới, một thông báo ở phía trên cửa sổ đề xuất **Tải xuống**; khi đang tải, thông báo hiển thị tiến độ, và khi tải xong thì đề xuất **Cập nhật**. File đã tải được kiểm tra trước khi cài đặt.

![Đang tải bản cập nhật](images/35-update-downloading.png)

![Bản cập nhật sẵn sàng cài đặt](images/36-update-ready.png)

Không thể chụp ảnh một lần cập nhật thật: các ảnh trên hiển thị thông báo với giá trị mẫu.

## 11. Chế độ SQL

Chế độ SQL kết nối tới cơ sở dữ liệu để bạn duyệt, chạy truy vấn, sửa dữ liệu bảng và xem sơ đồ. Chế độ này hỗ trợ **PostgreSQL**, **MySQL**, **MariaDB**, **SQL Server**, **SQLite**, **MongoDB** và **Redis**. Chế độ S3 không bị ảnh hưởng.

![Chế độ SQL](images/sql-workspace.png)

Cửa sổ gồm **danh sách hồ sơ** kèm cây đối tượng bên trái và **các tab** bên phải: mỗi tab SQL có một thanh công cụ, một trình soạn thảo và bên dưới là kết quả.

### 11.1 Chuyển giữa S3 và SQL

Dùng công tắc **Chế độ** trên thanh trên cùng, cạnh tên ứng dụng: **S3** hoặc **SQL**. Ứng dụng luôn khởi động ở chế độ S3. Khi chuyển, chế độ còn lại giữ nguyên tab, kết nối và văn bản chưa lưu, nên bạn có thể quay lại bất cứ lúc nào.

### 11.2 Tạo hồ sơ cơ sở dữ liệu

Nhấn nút **Tạo hồ sơ cơ sở dữ liệu** (nút thứ hai phía trên danh sách hồ sơ). Cửa sổ **Tạo hồ sơ cơ sở dữ liệu** mở ra.

![Tạo hồ sơ cơ sở dữ liệu](images/sql-profile-modal.png)

Bắt đầu với **Loại cơ sở dữ liệu**; các trường khác thay đổi theo loại. Với mọi loại, **Tên hồ sơ** và **Màu hồ sơ** hoạt động như ở chế độ S3.

| Loại cơ sở dữ liệu | Trường | Cổng mặc định | Khi để trống **Cơ sở dữ liệu** | Tên người dùng |
| --- | --- | --- | --- | --- |
| PostgreSQL | **Máy chủ**, **Cổng**, **Cơ sở dữ liệu**, **Tên người dùng**, **Mật khẩu (không bắt buộc)**, **Chế độ SSL** | 5432 | `postgres` | bắt buộc |
| MySQL | như PostgreSQL | 3306 | `information_schema` | bắt buộc |
| MariaDB | như PostgreSQL | 3306 | `information_schema` | bắt buộc |
| SQL Server | như PostgreSQL | 1433 | `master` | bắt buộc |
| MongoDB | như PostgreSQL | 27017 | `admin` | **Tên người dùng (tùy chọn)** |
| Redis | như PostgreSQL | 6379 | `0` | **Tên người dùng (tùy chọn)** |
| SQLite | **Đường dẫn tệp cơ sở dữ liệu** và **Mở ở chế độ chỉ đọc** | không có | không có | không có |

- **Cơ sở dữ liệu** là cơ sở dữ liệu mà ứng dụng đăng nhập vào và mở khi bạn kết nối. Với MongoDB, việc đăng nhập luôn dùng cơ sở dữ liệu `admin`; **Cơ sở dữ liệu** là cơ sở dữ liệu được mở khi kết nối. Với Redis, đó là số thứ tự cơ sở dữ liệu, từ 0 đến 65535.
- Đổi loại sẽ đổi cổng sang cổng mặc định của loại mới, trừ khi bạn đã gõ một cổng khác.
- **Mật khẩu (không bắt buộc)**: mật khẩu bạn gõ được lưu (đã mã hóa) cùng hồ sơ. Nếu để trống, cửa sổ **Kết nối tới cơ sở dữ liệu** mở ra khi bạn kết nối. Với máy chủ không cần mật khẩu, để trống cả trường trong cửa sổ đó: sau khi kết nối thành công, ứng dụng ghi nhớ và các lần sau kết nối thẳng. Khi chỉnh sửa hồ sơ đã lưu mật khẩu, để trống trường này để giữ mật khẩu cũ.
- **Chế độ SSL** (không có với SQLite) mặc định là **Ưu tiên**:

| Chế độ SSL | Ý nghĩa |
| --- | --- |
| Tắt | Không mã hóa. |
| Cho phép | Thử không mã hóa trước, rồi mới mã hóa. |
| Ưu tiên | Thử mã hóa trước, rồi mới không mã hóa. |
| Bắt buộc | Chỉ kết nối có mã hóa; không kiểm tra chứng chỉ của máy chủ. |
| Xác minh CA | Có mã hóa, và chứng chỉ phải do một tổ chức cấp chứng chỉ (CA) đáng tin cậy cấp. |
| Xác minh đầy đủ | Như **Xác minh CA**, và chứng chỉ còn phải khớp với tên máy chủ. |

- Với **Xác minh CA** hoặc **Xác minh đầy đủ**, trường **Tệp chứng chỉ CA** xuất hiện. Nhấn biểu tượng thư mục (**Chọn tệp**) và chọn chứng chỉ CA của bạn. Để trống để dùng kho chứng chỉ của Windows. MySQL, MariaDB, SQL Server và MongoDB cũng kiểm tra tên máy chủ với **Xác minh CA**.
- **SQLite**: nhấn biểu tượng thư mục để chọn tệp cơ sở dữ liệu, hoặc gõ đường dẫn (ví dụ `C:\data\shop.db`). Bật **Mở ở chế độ chỉ đọc** để từ chối mọi thay đổi, giúp tệp được giữ nguyên. Bạn không đổi được đường dẫn tệp, chế độ chỉ đọc và loại cơ sở dữ liệu khi hồ sơ đang kết nối.

Nhấn **Tạo hồ sơ**. Để đổi hồ sơ sau này, hãy ngắt kết nối, nhấp chuột phải vào hồ sơ và chọn **Chỉnh sửa** (nút khi đó là **Cập nhật hồ sơ**; bạn được yêu cầu xác nhận).

**Kết nối mà không tạo hồ sơ trước.** Nút đầu tiên phía trên danh sách (**Kết nối**) mở cửa sổ **Kết nối tới cơ sở dữ liệu**. Cửa sổ có các trường như trên, thêm **Lưu mật khẩu** và **Kiểm tra kết nối**. **Kiểm tra kết nối** thử kết nối mà không lưu gì. **Kết nối** sẽ kết nối và đồng thời thêm hồ sơ vào danh sách; mật khẩu chỉ được lưu khi đã đánh dấu **Lưu mật khẩu**.

### 11.3 Kết nối và duyệt

- Nhấp đúp vào hồ sơ, hoặc nhấp chuột phải và chọn **Kết nối**. Hồ sơ cơ sở dữ liệu mạng được lưu không có mật khẩu sẽ mở cửa sổ **Kết nối tới cơ sở dữ liệu** để bạn gõ mật khẩu (để trống nếu máy chủ không cần mật khẩu; sau khi kết nối thành công bạn không bị hỏi lại); hồ sơ SQLite không bao giờ hỏi mật khẩu. Hồ sơ đã kết nối có biểu tượng phích cắm màu xanh lá, hồ sơ chưa kết nối có biểu tượng màu đỏ.
- Menu chuột phải của hồ sơ: **Kết nối** hoặc **Ngắt kết nối**, **Làm mới** (tải lại cây đối tượng và các gợi ý, chỉ với hồ sơ đã kết nối), **Chỉnh sửa** (chỉ với hồ sơ chưa kết nối), **Xuất** và **Xóa**. Nếu có bảng còn thay đổi chưa commit, bạn được hỏi trước khi ngắt kết nối hoặc xóa hồ sơ.
- Mũi tên trên thẻ của hồ sơ đã kết nối hiện hoặc ẩn cây đối tượng của hồ sơ đó.
- Bốn nút phía trên danh sách là **Kết nối**, **Tạo hồ sơ cơ sở dữ liệu**, **Nhập hồ sơ cơ sở dữ liệu** và **Làm mới danh sách hồ sơ cơ sở dữ liệu**.

Cây đối tượng phụ thuộc vào loại cơ sở dữ liệu:

| Cơ sở dữ liệu | Cây |
| --- | --- |
| PostgreSQL, SQL Server | các cơ sở dữ liệu, rồi các schema, mỗi schema có **Bảng**, **View**, **Chỉ mục** và **Trigger** |
| MySQL, MariaDB | các cơ sở dữ liệu, mỗi cơ sở dữ liệu có **Bảng**, **View**, **Chỉ mục** và **Trigger** |
| SQLite | schema `main` có **Bảng**, **View**, **Chỉ mục** và **Trigger** |
| MongoDB | các cơ sở dữ liệu, mỗi cơ sở dữ liệu có **Collection** và **View** |
| Redis | các cơ sở dữ liệu đánh số `db0`, `db1`... (theo số lượng máy chủ báo về) |

Với loại có nhiều cơ sở dữ liệu, cây liệt kê mọi cơ sở dữ liệu của máy chủ. Cơ sở dữ liệu đăng nhập tự mở; các cơ sở dữ liệu còn lại có màu xám. Nhấp đúp vào cơ sở dữ liệu màu xám, hoặc nhấp chuột phải và chọn **Mở cơ sở dữ liệu**, để tải các đối tượng của nó. Nhấp chuột phải vào cơ sở dữ liệu đang mở và chọn **Đóng cơ sở dữ liệu** để đóng (nếu các bảng của nó còn thay đổi chưa commit, bạn được hỏi trước). Nhấp đúp vào bảng hoặc collection để mở dữ liệu (xem [Dữ liệu bảng](#118-dữ-liệu-bảng)). Không duyệt được key của Redis.

#### Xuất và nhập hồ sơ cơ sở dữ liệu

**Xuất** sao chép một hồ sơ cơ sở dữ liệu ra file, ví dụ để dùng trên máy khác. Nhấp chuột phải vào hồ sơ và chọn **Xuất**.

![Cửa sổ Xuất hồ sơ](images/sql-export-profile.png)

- Không chọn **Kèm secret** để xuất hồ sơ không có mật khẩu đã lưu. Nếu hồ sơ có lưu mật khẩu, ứng dụng hỏi bạn xác nhận trước.
- Chọn **Kèm secret** để xuất cả mật khẩu. Nhập **Mật khẩu** ít nhất 8 ký tự và gõ lại ở **Xác nhận mật khẩu**; mật khẩu đã lưu được mã hoá bằng mật khẩu này. Tuỳ chọn bị vô hiệu ("Hồ sơ này không lưu secret nào.") khi không có gì để kèm.

Nhấn **Xuất** và chọn nơi lưu file `.json`. Hãy giữ file và mật khẩu cẩn thận: quên mật khẩu thì không thể nhập file.

Để nhập, nhấn **Nhập hồ sơ cơ sở dữ liệu** phía trên danh sách và chọn file (tối đa 1 MiB). File có secret mở cửa sổ **Nhập hồ sơ**: nhập mật khẩu đã dùng khi xuất và nhấn **Nhập**. Hồ sơ được thêm thành hồ sơ mới, chưa kết nối; nếu tên đã có, tên được thêm số, như **tên (2)**.

- File chứa hồ sơ S3 bị từ chối: "File này chứa hồ sơ S3. Hãy nhập ở chế độ S3."
- File loại khác bị từ chối: "File không phải file hồ sơ cơ sở dữ liệu hợp lệ của S3Browser."
- Sai mật khẩu thì báo "Sai mật khẩu hoặc file bị hỏng."
- Nếu file SQLite hoặc chứng chỉ CA ghi trong file không tồn tại trên máy này, hồ sơ vẫn được nhập và một cảnh báo nêu tên mục đó. Hãy sửa hồ sơ và chọn lại file.

### 11.4 Viết và chạy truy vấn

Nhấn **+** (**Thêm tab**) để mở một tab SQL; chỉ mở được tối đa 100 tab SQL. Kéo tab để đổi vị trí. Các tab và nội dung của chúng được khôi phục ở lần khởi động ứng dụng sau.

![Trình soạn thảo SQL](images/sql-editor.png)

Thanh công cụ của tab gồm, từ trái sang: **Mở file SQL (Ctrl+O)**, **Lưu (Ctrl+S)** và **Thêm tuỳ chọn lưu**; ô chọn hồ sơ; với cơ sở dữ liệu mạng là ô chọn cơ sở dữ liệu (cơ sở dữ liệu mà tab làm việc; Redis hiện `db0`, `db1`...); **Kết nối**; **Chạy SQL** (và **Huỷ thực thi** khi truy vấn đang chạy); encoding của file (xem [File query](#117-file-query)); và ô **Cỡ chữ trình soạn thảo**.

1. Chọn hồ sơ ở ô đầu tiên. Nếu trước đó bạn nhấp vào một node của cây, tab lấy cơ sở dữ liệu của node đó. Nếu chưa đúng, chọn cơ sở dữ liệu ở ô thứ hai; cơ sở dữ liệu đó cũng được mở trên cây.
2. Gõ truy vấn vào trình soạn thảo.
3. Nhấn **Kết nối** nếu hồ sơ chưa kết nối (với hồ sơ mạng đã lưu không có mật khẩu, cửa sổ **Kết nối tới cơ sở dữ liệu** mở ra). Sau đó nhấn **Ctrl+E** hoặc nút **Chạy SQL** để chạy phần văn bản đang chọn; nếu không chọn gì thì chạy toàn bộ văn bản. Nút **Chạy SQL** bị vô hiệu khi hồ sơ chưa kết nối, còn **Ctrl+E** chỉ nhắc bạn kết nối trước. **Huỷ thực thi** (nút hình vuông) dừng truy vấn đang chạy; một lần chạy kéo dài quá 5 phút sẽ bị dừng kèm thông báo hết thời gian.

| Phím tắt | Tác dụng |
| --- | --- |
| Ctrl+E | Chạy phần đang chọn, hoặc toàn bộ văn bản |
| Ctrl+Q | Định dạng phần đang chọn, hoặc toàn bộ văn bản (chỉ cơ sở dữ liệu SQL) |
| Ctrl+F | Tìm và thay thế |
| Ctrl+O, Ctrl+S, Ctrl+Shift+S | Mở, lưu, lưu thành |
| Tab hoặc Enter | Chấp nhận gợi ý đang sáng |
| Esc | Đóng danh sách gợi ý |
| Ctrl++ (hoặc Ctrl+=) | Tăng cỡ chữ trình soạn thảo |
| Ctrl+- | Giảm cỡ chữ trình soạn thảo |
| Ctrl+0 | Đưa cỡ chữ trình soạn thảo về mặc định |
| Ctrl+lăn chuột | Đổi cỡ chữ trình soạn thảo |
| Ctrl+Space | Hiện danh sách gợi ý |

**Cỡ chữ trình soạn thảo.** Trong ô ở cuối bên phải thanh công cụ, chọn một cỡ hoặc gõ số (8–32 px) rồi nhấn **Enter**. Cỡ chữ áp dụng cho mọi tab SQL và được ghi nhớ. Khi bạn chưa đổi, nó theo cài đặt **Cỡ giao diện**: 12, 14 hoặc 17 px cho Nhỏ, Vừa và Lớn.

- **Nhiều câu lệnh.** Các câu lệnh chạy lần lượt và dừng ở lỗi đầu tiên. Câu lệnh PostgreSQL, MySQL, MariaDB và SQLite kết thúc bằng `;` (MySQL và MariaDB hiểu `DELIMITER`). Các batch của SQL Server được tách bằng một dòng chỉ chứa `GO`. Câu lệnh làm thay đổi dữ liệu có hiệu lực ngay: tab truy vấn không có nút Commit.
- **Kết quả.** Mỗi câu lệnh trả về dòng có một tab **Kết quả 1**, **Kết quả 2**... riêng, còn tab **Thông báo** liệt kê từng câu lệnh với số dòng trả về hoặc bị ảnh hưởng, thời gian hoặc lỗi. 10.000 dòng đầu được tải; các dòng tiếp theo được tải khi bạn cuộn, và **Lấy toàn bộ dữ liệu** tải tất cả. **Vừa dữ liệu** chỉnh độ rộng cột. Nhấp chuột phải vào vùng chọn để **Sao chép** hoặc **Sao chép kèm tên cột**.
- **Gợi ý.** Khi bạn gõ, một danh sách đề xuất các tên lấy từ cơ sở dữ liệu của tab: schema và bảng, và sau `o.` trong `from orders o` là các cột của `orders` kèm kiểu. Với MongoDB, danh sách đề xuất collection, method và hàm giá trị; với Redis là các lệnh kèm cú pháp. Gợi ý được tải lại sau một câu lệnh làm đổi cấu trúc cơ sở dữ liệu.
- **Định dạng** (**Ctrl+Q**) dùng phương ngữ của cơ sở dữ liệu; không có tác dụng với MongoDB và Redis. Nếu không định dạng được, một thông báo cho biết lý do.
- **Tìm và thay thế.** **Ctrl+F** mở bảng ở góc trên bên phải của trình soạn thảo; một dòng đang chọn sẽ thành văn bản cần tìm. Nhấn **Enter** trong ô **Tìm** để sang kết quả kế tiếp; bộ đếm cho biết số thứ tự và tổng số kết quả. Tùy chọn: **Phân biệt chữ hoa chữ thường**, **Khớp toàn bộ từ**, **Dùng biểu thức chính quy**. Nút: **Tìm**, **Thay thế**, **Thay thế tất cả**. Nhấn **Esc** để đóng bảng.

### 11.5 Lệnh MongoDB

Trong tab của hồ sơ MongoDB bạn viết lệnh, không phải SQL. Một lệnh là một document JSON hoặc một lời gọi theo kiểu MongoDB shell (mongosh); cả hai dùng được trong cùng một tab. Có thể viết nhiều lệnh nối tiếp nhau, cách nhau bằng dấu cách, xuống dòng hoặc `;`; chúng chạy theo thứ tự. Lỗi cú pháp báo dòng và cột; các lệnh trước đó vẫn chạy. Mọi thứ khác ngoài document JSON hoặc lời gọi bắt đầu bằng `db.` (ví dụ `use` hay `show dbs`) đều bị từ chối.

```
db.orders.find({ status: "paid" }).sort({ total: -1 }).limit(10)
{"find": "orders", "filter": {"status": "paid"}, "limit": 10}
```

Lời gọi có thể dùng khóa không có dấu nháy, nháy đơn hoặc nháy kép, dấu phẩy cuối, chú thích `//` và `/* */`, biểu thức chính quy như `/^a/i` và `new` trước hàm giá trị. Các lời gọi được hỗ trợ:

| Lời gọi | Đối số |
| --- | --- |
| `db.<collection>.find(filter?, projection?)` | theo sau có thể là `.sort(doc)`, `.limit(n)`, `.skip(n)`, `.batchSize(n)` và `.projection(doc)`, mỗi cái tối đa một lần |
| `findOne` | `filter?`, `projection?` |
| `aggregate` | `pipeline`, `options?` |
| `countDocuments` | `filter?` |
| `estimatedDocumentCount` | không có |
| `distinct` | `field`, `filter?` |
| `insertOne` | `document` |
| `insertMany` | `documents` (một mảng) |
| `updateOne`, `updateMany` | `filter`, `update`, `options?` (`upsert`, `arrayFilters`, `collation`, `hint`); `update` phải dùng toán tử như `$set` (hoặc là một pipeline) |
| `replaceOne` | `filter`, `replacement` (không có toán tử), `options?` |
| `deleteOne`, `deleteMany` | `filter` |
| `drop` | không có |
| `db.getCollection("name")` | thay cho `db.name`; hữu ích với tên đặc biệt |
| `db.runCommand(command)` | một document lệnh |
| `db.getCollectionNames()` | không có |
| `db.createCollection(name, options?)` | |
| `db.dropDatabase()` | không có |

Hàm giá trị: `ObjectId(hex?)`, `ISODate(text?)` hoặc `Date(text?)` (văn bản RFC 3339 hoặc `YYYY-MM-DD`), `NumberLong(n)`, `NumberInt(n)`, `NumberDecimal("n")`, `Double(n)` và `UUID("...")`. Các method khác bị từ chối kèm thông báo liệt kê những method được hỗ trợ.

- **Số.** Trong lời gọi, số nguyên vừa 32 bit được lưu là Int32 như trong mongosh; mọi số khác là Double. Viết `NumberLong(...)` cho số nguyên 64 bit (đặt trong dấu nháy nếu vượt 9007199254740991). Trong lệnh JSON, số nguyên trơn là Int32 nếu vừa 32 bit, ngược lại là Int64, còn số có dấu thập phân là Double.
- **Lệnh JSON** dùng Extended JSON cho giá trị đặc biệt, ví dụ `{"$oid": "..."}`, `{"$date": "..."}` hoặc `{"$numberLong": "5"}`. Thêm `"$db": "name"` vào lệnh để chạy trên cơ sở dữ liệu khác với cơ sở dữ liệu của tab.
- **Kết quả.** Document được hiển thị dạng **Lưới**, **Cây** hoặc **JSON** (công tắc **Chế độ xem** ở góc dưới bên phải); trong kết quả truy vấn chúng chỉ để xem. Lệnh ghi hiển thị số document bị ảnh hưởng. Ở **Lưới** và **Cây**, các nút **Mở rộng tất cả** và **Thu gọn tất cả** cạnh công tắc mở hoặc đóng mọi document cùng lúc.

### 11.6 Lệnh Redis

Trong tab của hồ sơ Redis, viết mỗi lệnh một dòng như trong `redis-cli`: `GET key`, `HGETALL user:1`, `SET greeting "hello world"`. Các từ cách nhau bằng dấu cách; dùng `"..."` hoặc `'...'` quanh giá trị có dấu cách. Trong dấu nháy kép, `\n`, `\t`, `\"`, `\\` và `\xHH` được hiểu.

- Tab chạy trên cơ sở dữ liệu chọn ở ô chọn cơ sở dữ liệu (`db0`, `db1`...). `SELECT n` trong trình soạn thảo đổi cơ sở dữ liệu cho các lệnh sau đó.
- Phản hồi được hiển thị dạng bảng, mỗi lệnh một kết quả; tab **Thông báo** hiện các lỗi. Các lệnh chạy theo thứ tự và dừng ở lỗi đầu tiên.
- Các lệnh không bao giờ kết thúc bị từ chối: `SUBSCRIBE`, `PSUBSCRIBE`, `SSUBSCRIBE`, `MONITOR`, `SYNC`, `PSYNC` và `CLIENT REPLY OFF` hoặc `SKIP`.
- Gợi ý liệt kê các lệnh của máy chủ (Redis 7 trở lên; nếu không thì dùng danh sách có sẵn) kèm cú pháp.
- Redis không có tab dữ liệu bảng và không có **Commit**: không duyệt hoặc sửa key trong bảng được.

### 11.7 File query

Một tab có thể gắn với một file, để bạn giữ truy vấn trên đĩa.

- **Mở**: **Ctrl+O** hoặc nút thư mục mở hộp thoại Windows cho phép chọn nhiều file; mỗi file mở trong một tab riêng, còn file đã mở rồi thì chỉ được chọn lại. Các bộ lọc là **Tất cả file query**, **File SQL**, **File MongoDB** và **File Redis**. File phải có dung lượng tối đa 10 MB.
- **Kéo thả**: thả file từ trình quản lý file lên cửa sổ SQL. File không phải file query bị bỏ qua, kèm thông báo.
- **Lưu**: **Ctrl+S** hoặc nút đĩa lưu file của tab. Văn bản mới sẽ hỏi tên file trước. **Lưu thành** (**Ctrl+Shift+S**) nằm trong menu cạnh nút đĩa (**Thêm tuỳ chọn lưu**).
- **Đuôi file**: hồ sơ SQL dùng `.sql`; MongoDB dùng `.js` và `.mongodb`; Redis dùng `.redis` và `.txt`. Thao tác thả và hộp thoại Mở nhận cả năm đuôi. **Lưu thành** đề xuất `query.sql`, `query.js` hoặc `query.redis` theo loại hồ sơ của tab, và tự thêm đuôi đó khi bạn gõ tên không có đuôi.
- Tab gắn với file hiện tên file (trỏ chuột vào để xem đường dẫn đầy đủ), và dấu chấm sau tên nghĩa là có thay đổi chưa lưu. Khi đóng tab như vậy, một cửa sổ hỏi bạn **Lưu** hay **Không lưu**.
- Nếu chương trình khác đã đổi file sau khi bạn mở, **Lưu** sẽ hỏi bạn **Ghi đè** hay **Lưu thành**. Nếu file đã bị xóa hoặc di chuyển, bạn có thể **Lưu vào cùng đường dẫn** hoặc **Lưu thành**. Khi khởi động lại ứng dụng, một thông báo liệt kê các file không còn tồn tại; tab của chúng giữ nội dung cuối cùng.

**Encoding.** Ứng dụng tự nhận diện encoding của file khi mở; nút cạnh **Chạy SQL** trên thanh công cụ hiển thị encoding đó (ví dụ `UTF-8`, hoặc `UTF-8 có BOM`). Nếu văn bản hiển thị sai, nhấn nút này và chọn **Mở lại với encoding** (UTF-8, UTF-16LE, UTF-16BE, Shift_JIS, EUC-JP, GBK, Big5, windows-1252 hoặc windows-1258); bạn được hỏi trước khi bỏ các thay đổi chưa lưu. **Lưu với encoding** lưu văn bản theo encoding bạn chọn. Nếu có ký tự không lưu được trong encoding đó, một thông báo đề nghị lưu thành file mới bằng UTF-8. Kiểu xuống dòng và BOM của file có sẵn được giữ nguyên; file mới dùng kiểu xuống dòng của Windows.

### 11.8 Dữ liệu bảng

Nhấp đúp vào bảng hoặc collection trong cây đối tượng. Một tab mở ra với các tab con: **Dữ liệu**, **Cột**, **Chỉ mục**, **Ràng buộc**, **Khóa ngoại** và **Mã nguồn** (collection MongoDB chỉ có **Dữ liệu**). Chỉ tab **Dữ liệu** sửa được.

![Dữ liệu bảng](images/sql-table-data.png)

Thanh công cụ của tab **Dữ liệu** gồm các nút biểu tượng (trỏ vào để xem tên): **Làm mới**, **Thêm dòng**, **Xoá dòng**, **Commit**, **Rollback** và **Vừa dữ liệu** (không có với MongoDB). Tiếp theo là các bộ đếm **Số dòng đã thay đổi** và **Số dòng đã tải**, và **Lấy toàn bộ dữ liệu**. 10.000 dòng đầu được tải ngay; các dòng tiếp theo được tải khi bạn cuộn.

1. **Sửa một ô**: nhấp đúp vào ô, nhấn **F2**, hoặc cứ bắt đầu gõ. **Enter** giữ giá trị, **Esc** hủy, **Tab** giữ giá trị và sang ô kế tiếp. **Delete** làm rỗng các ô đang chọn; **Ctrl+0** (hoặc **Đặt NULL** trong menu chuột phải) đặt chúng thành NULL. Cột ngày và giờ hiện một nút (**Chọn ngày hoặc giờ**) khi bạn đang sửa ô; nút này mở lịch và đồng hồ.
2. **Thêm dòng**: nhấn **Thêm dòng**; một dòng mới xuất hiện ở trên cùng. Điền dòng đó theo cách tương tự.
3. **Xóa dòng**: nhấp vào số thứ tự ở đầu các dòng để chọn, rồi nhấn **Xoá dòng** (hoặc chọn trong menu chuột phải). Các dòng được đánh dấu, chưa bị loại bỏ; với dòng đã đánh dấu, nút chuyển thành **Bỏ xoá dòng**. Dòng mới chưa commit thì bị loại bỏ ngay.
4. Ô đã sửa, dòng mới và dòng sẽ xóa được tô sáng, và **Số dòng đã thay đổi** đếm chúng. Chưa có gì được ghi.
5. Nhấn **Commit** để ghi các thay đổi, hoặc **Rollback** để bỏ tất cả. Sau **Commit**, một thông báo cho biết **Đã ghi N thay đổi.** và lưới được tải lại. Nếu có dòng sẽ bị xóa, bạn được yêu cầu xác nhận trước.

**Commit** hoạt động như sau:

| Cơ sở dữ liệu | Cách hoạt động |
| --- | --- |
| SQLite, PostgreSQL, MySQL, MariaDB, SQL Server | Một transaction cho mỗi bảng: xóa, rồi sửa, rồi thêm. Nếu một thay đổi lỗi, không có gì được ghi, các thay đổi của bạn vẫn nằm trong lưới và thông báo nêu rõ dòng bị lỗi. |
| MongoDB replica set hoặc cụm shard | Như trên, trong một transaction. |
| MongoDB máy chủ đơn lẻ (standalone) | Máy chủ standalone không hoàn tác được: các thay đổi chạy lần lượt và dừng ở lỗi đầu tiên. Các thay đổi trước đó đã được lưu; một cảnh báo cho biết số lượng, và dữ liệu được tải lại. Thay đổi bị lỗi và các thay đổi sau nó bị bỏ, bạn phải nhập lại. |
| Redis | Không có: không có dữ liệu bảng. |

- Một dòng được tìm theo khóa chính; bảng không có khóa chính thì khớp dòng theo mọi giá trị, và thay đổi bị lỗi trừ khi đúng một dòng khớp. Document MongoDB được tìm theo `_id`.
- **Commit** bị tắt khi còn đang tải dòng, và với hồ sơ SQLite mở ở chế độ chỉ đọc (trỏ chuột vào nút: "Profile ở chế độ chỉ đọc.").
- **Làm mới** tải lại các dòng đầu; nếu còn thay đổi chưa commit, bạn được hỏi có bỏ chúng không. Đóng tab, ngắt kết nối hồ sơ hoặc đóng cơ sở dữ liệu của nó cũng hỏi như vậy.
- Với MongoDB, các document hiển thị dạng **Lưới**, **Cây** hoặc **JSON** (công tắc **Chế độ xem**); ở **Cây** bạn còn có thể **Thêm trường** và **Xoá trường**. Các nút **Mở rộng tất cả** và **Thu gọn tất cả** cạnh công tắc mở hoặc đóng mọi document ở **Lưới** và **Cây**.

![Document MongoDB sau khi Mở rộng tất cả](images/sql-mongo-expanded.png)

### 11.9 ERD

Sơ đồ quan hệ thực thể (ERD) cho thấy các bảng của một schema và các khóa ngoại của chúng. Sơ đồ dùng được với PostgreSQL, MySQL, MariaDB, SQL Server và SQLite, không dùng được với MongoDB và Redis.

Nhấp chuột phải vào một schema trong cây đối tượng (với SQLite là `main`) và chọn **Xem ERD**. Với MySQL và MariaDB, nhấp chuột phải vào cơ sở dữ liệu đang mở. Sơ đồ mở trong một cửa sổ riêng, nên bạn có thể đặt nó cạnh cửa sổ chính.

![Cửa sổ ERD](images/sql-erd.png)

- **Tab.** Mỗi sơ đồ là một tab tên **ERD** kèm tên schema; trỏ chuột vào để xem hồ sơ và cơ sở dữ liệu. Nhấn **+** (**Thêm tab**) để có một tab trống (**Sơ đồ mới**), rồi chọn hồ sơ, cơ sở dữ liệu và, với PostgreSQL và SQL Server, một schema. Các ô chọn trên thanh công cụ chuyển tab đang mở sang sơ đồ khác. Chỉ các hồ sơ đang kết nối ở cửa sổ chính mới có trong danh sách (không có MongoDB và Redis). Cơ sở dữ liệu chưa mở sẽ được mở giúp bạn.
- **Sơ đồ.** Kéo nền để di chuyển, cuộn chuột để phóng to hoặc thu nhỏ, kéo một bảng để đặt vị trí. Các nút ở góc dưới bên trái là **Thu nhỏ**, **Phóng to** và **Vừa khung nhìn**. Một bản đồ nhỏ ở góc dưới bên phải cho thấy toàn bộ sơ đồ. Khi thu nhỏ dưới 30%, bảng chỉ còn khung và phần tiêu đề; hãy phóng to để đọc các cột.
- **Hai bảng bên.** Bảng bên trái (**Danh sách đối tượng**) có ô tìm **Tìm bảng và khoá ngoại** và liệt kê **Bảng** và **Khoá ngoại**; nhấp vào một mục để chọn và đưa sơ đồ tới đó. Bảng bên phải (**Thuộc tính**) cho thấy schema, các cột, kiểu và khóa của bảng đang chọn, hoặc các cột, bảng và cột được tham chiếu, **ON DELETE** và **ON UPDATE** của một khóa ngoại. Dùng các nút **Danh sách đối tượng** và **Thuộc tính** trên thanh công cụ để ẩn hoặc hiện chúng.
- **Làm mới** đọc lại schema và giữ nguyên vị trí các bảng.
- Nhấp đúp vào một bảng để mở dữ liệu của nó ở cửa sổ chính.
- **Mất kết nối.** Nếu kết nối bị đóng ở cửa sổ chính, sơ đồ vẫn hiển thị kèm thông báo "Kết nối đã đóng. Hãy mở lại cơ sở dữ liệu này ở cửa sổ chính để làm mới hoặc chỉnh sửa." **Làm mới**, **Khoá ngoại mới** và nhấp đúp không dùng được cho đến khi bạn kết nối lại.

**Tạo khóa ngoại.**

1. Nhấn nút **Khoá ngoại mới** (nút cuối cùng của thanh công cụ). Nút này không dùng được với SQLite vì SQLite không thể thêm khóa ngoại vào bảng đã có.
2. Nhấp vào cột sẽ chứa khóa ngoại, rồi nhấp vào cột được tham chiếu. Một đường nối đi theo con trỏ. Chỉ chọn được cột khi phóng to từ 30% trở lên; thấp hơn, một thông báo nhắc bạn phóng to. **Esc** hủy lần nhấp đầu, và **Esc** lần thứ hai thoát khỏi chế độ này.
3. Trong cửa sổ **Khoá ngoại mới**, kiểm tra **Tên ràng buộc** (đề xuất `fk_<bảng>_<cột>`), chọn **ON DELETE** và **ON UPDATE** (mặc định **NO ACTION**) và đọc **Xem trước SQL**.
4. Nhấn **Tạo**. Sơ đồ được tải lại và hiện khóa ngoại mới. Nếu cơ sở dữ liệu nhận lệnh nhưng không tạo khóa (ví dụ engine của bảng không hỗ trợ khóa ngoại), một cảnh báo sẽ cho bạn biết.

Tính năng này dùng được với PostgreSQL, MySQL, MariaDB và SQL Server, mỗi lần một cột trỏ tới một cột. Hai cột phải có kiểu tương thích; nếu không, cơ sở dữ liệu từ chối và thông báo hiện trong cửa sổ.

## 12. Xử lý sự cố

Thông báo hiện ở phía trên cửa sổ. Dưới đây là những thông báo bạn có thể gặp nhiều nhất.

| Thông báo | Nguyên nhân và cách xử lý |
| --- | --- |
| Access key hoặc secret key không hợp lệ với endpoint này | Khóa sai hoặc thuộc máy chủ khác. Kiểm tra trong hồ sơ và dùng **Kiểm tra kết nối**. |
| Hết thời gian chờ khi kết nối tới endpoint, hãy kiểm tra địa chỉ và máy chủ có đang chạy hay không | Endpoint sai, máy chủ đã dừng, tường lửa hoặc mạng chặn. Kiểm tra địa chỉ (có `http://` hoặc `https://`) và cổng. |
| Endpoint từ chối kết nối / Lỗi khi kết nối tới S3 bucket | Máy chủ phản hồi nhưng từ chối kết nối. Kiểm tra endpoint, khu vực và **Path style** (MinIO cần bật). |
| Hồ sơ: {name} chưa được kết nối | Kết nối đã đóng. Kết nối lại hồ sơ. |
| Lỗi khi lấy danh sách bucket / Lỗi khi lấy danh sách object | Tài khoản có thể không được phép liệt kê bucket hoặc object, hoặc mất kết nối. Kiểm tra quyền của khóa và kết nối lại. |
| Quyền truy cập bucket bị giới hạn | Tài khoản không liệt kê được mọi bucket. Xin cấp thêm quyền, hoặc mở bucket mà bạn được phép dùng. |
| Đang có tiến trình tải lên khác, vui lòng chờ hoàn tất. | Chỉ một lần tải lên chạy tại một thời điểm. Hãy chờ, hoặc hủy từ cửa sổ **Đang tải lên**. |
| Thư mục ... có hơn 50 file cần tải lên. / Chỉ được tải lên tối đa 1000 file mỗi lần. | Xem các giới hạn ở mục 9.1. Chia nhỏ lần tải hoặc chọn ít file hơn. |
| Hồ sơ [{name}] đang có tác vụ tải lên/tải xuống, không thể xóa | Chờ các tác vụ kết thúc hoặc hủy chúng, rồi xóa hồ sơ. |
| Vui lòng ngắt kết nối trước khi thực hiện! | Ngắt kết nối hồ sơ (chuột phải, **Ngắt kết nối**) trước khi chỉnh sửa hoặc xóa. |
| Chỉ được chọn tối đa 5 mục! | Chọn tối đa 5 object để tải xuống hoặc xóa. |
| Thư mục lưu ... không tồn tại | Thư mục đã chọn để tải xuống không dùng được. Hãy chọn nơi khác. |

Nếu thông báo không có trong bảng, nội dung của nó gồm tên thao tác và lý do do máy chủ trả về. Lý do đó (ví dụ `AccessDenied` hoặc `NoSuchBucket`) là thông báo của chính S3 và cho biết cần sửa gì ở phía máy chủ.

Hai ảnh dưới đây là các lỗi kết nối, chụp bằng **Kiểm tra kết nối**.

![Sai thông tin xác thực](images/21-error-invalid-credentials.png)

![Không kết nối được endpoint](images/22-error-endpoint.png)
