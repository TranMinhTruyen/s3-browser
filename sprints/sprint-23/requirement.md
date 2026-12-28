# Sprint 23: Thử ERD bằng Rust + GPUI, Objects, Filter & Sort, chi tiết bản cập nhật

## Mục tiêu
Trả lời bằng số đo thật câu hỏi: chuyển màn hình ERD sang Rust + GPUI có giảm RAM mà vẫn mượt và đủ chức năng không. Cùng sprint, làm các mục người dùng đã yêu cầu ở sprint-22 nhưng chuyển sang đây: tìm bảng nhanh hơn, xem thông tin bảng, lọc và sắp xếp dữ liệu, xem nội dung bản cập nhật.

R10, R11, R12, R14, R15 giữ số của sprint-22 để khớp với ba file plan đã viết. Tham chiếu tới sprint-22 được ghi rõ "sprint-22".

## Yêu cầu

### R1: Bản thử ERD bằng Rust + GPUI
- **Mô tả:** Dựng một chương trình thử chạy riêng, vẽ sơ đồ ERD bằng GPUI, rồi đo và so với cửa sổ ERD hiện tại (React, WebView2). Kết quả là báo cáo có số đo và kết luận ĐẠT hoặc KHÔNG ĐẠT, để người dùng quyết định sprint sau có chuyển ERD thật hay không (thêm 2026-12-28). Mục đích lâu dài của người dùng: giảm RAM và có thể dần bỏ WebView2.
- **Nền tảng:** Windows (msvc). Dữ liệu thử là schema giả sinh sẵn, không cần kết nối DB
- **Màn hình liên quan:** cửa sổ ERD (`frontend/src/pages/erd/`) chỉ dùng để so sánh, không sửa
- **Tiêu chí chấp nhận:**
  - Bản thử
    - [ ] Dùng `gpui-kit` (Longbridge) 1.1 và `jellyflow-gpui-kit` 0.21.0; ghim đúng phiên bản. Build được bằng toolchain của repo; cần đổi toolchain hay thêm thư viện hệ thống thì ghi rõ.
    - [ ] Là process riêng, không nạp vào process Go: `run()` của GPUI chiếm thread và GPUI có thể tự thoát process khi Windows kết thúc phiên.
    - [ ] Mở được cả hai bộ dữ liệu 1000 bảng (khoảng 36.500 cột) và 2000 bảng (khoảng 75.000 cột), cùng quy mô với số đo của sprint-21.
    - [ ] Vẽ node bảng có header và các hàng cột; đường FK neo đúng hàng cột, có mũi tên và nhãn; tự sắp xếp sơ đồ.
    - [ ] Pan, zoom, fit view, minimap, lưới nền, kéo bảng, chọn bảng và chọn FK. Chỉ vẽ phần trong khung nhìn; thu nhỏ thì rút gọn node như bản hiện tại (zoom dưới 0,3).
    - [ ] Có một ô tìm kiếm để thử gõ chữ, và đổi được sáng/tối.
    - [ ] Mọi phần bản thử có vẽ phải giống hoàn toàn ERD hiện tại: bố cục, kích thước, khoảng cách, màu, font, icon, viền, trạng thái hover/chọn, và cách thao tác (chuột, con lăn, phím, con trỏ). Dùng cùng giá trị với `design.css` và code ERD hiện tại, không dùng giao diện mặc định của `gpui-kit` hay `jellyflow`.
    - [ ] Phần giao diện viết thành component chung, tách khỏi màn hình ERD: màn hình chỉ gọi component và truyền dữ liệu, không tự đặt màu, cỡ hay khoảng cách. Màu, cỡ chữ, khoảng cách nằm ở một chỗ (theme sáng/tối, 3 cỡ), khớp `design.css`.
    - [ ] Component chung không biết gì về ERD hay database, để màn hình GPUI khác dùng lại được. Chỉ viết component mà bản thử cần; bọc lại thành phần của `gpui-kit` khi chỉnh được cho giống ERD cũ, không được mới tự viết.
  - Đo, cùng máy và cùng dữ liệu với bản hiện tại
    - [ ] Thời gian mỗi khung hình khi pan, zoom và kéo bảng: trung bình và chậm nhất. Mốc so sánh của sprint-21: 1000 bảng 16,7 ms, chậm nhất 17 ms; 2000 bảng 16,7–17,1 ms, chậm nhất 33 ms.
    - [ ] RAM của app hiện tại, tính cả các process WebView2 con: lúc chỉ mở cửa sổ chính, và sau khi mở thêm ERD với từng bộ dữ liệu. Ghi rõ phần của WebView2 và phần của Go/DLL.
    - [ ] RAM và bộ nhớ GPU của bản thử với từng bộ dữ liệu.
    - [ ] Thời gian từ lúc chạy tới khi thấy sơ đồ, thời gian sắp xếp sơ đồ, kích thước file exe bản release, thời gian build sạch.
  - Kiểm bằng mắt, có ảnh chụp
    - [ ] Chữ rõ và đường nối vẫn bám đúng hàng cột ở zoom 0,1, 0,3, 1 và mức lớn nhất. Zoom nhỏ nhất đạt được là bao nhiêu (bản hiện tại là 0,1).
    - [ ] Gõ được tiếng Việt và tiếng Nhật bằng bộ gõ trong ô tìm kiếm; hiện đúng chữ Việt, Nhật, Trung, Nga, Đức.
    - [ ] Hiện đúng ở DPI 100%, 125% và 150%, và khi kéo cửa sổ giữa hai màn hình khác DPI (nếu máy có).
    - [ ] Ảnh chụp cặp đôi ERD hiện tại và bản thử, cùng dữ liệu, kích thước cửa sổ, zoom và DPI, ở theme sáng và tối, 3 cỡ small/medium/large. Liệt kê mọi điểm khác nhau, kể cả nhỏ, và nói rõ sửa được hay không.
  - Kết luận
    - [ ] Với phần bản thử chưa vẽ (tab, panel, modal...), báo cáo nêu từng phần có làm giống hoàn toàn được bằng `gpui-kit` không và phải tự viết những gì.
    - [ ] Báo cáo đối chiếu từng chức năng của ERD hiện tại với thư viện: có sẵn, phải tự viết, hoặc không làm được. Gồm: nhiều tab kéo đổi thứ tự, chọn profile/database/schema, bảng ghost, danh sách đối tượng có tìm kiếm, panel thuộc tính, chọn cột tạo FK, modal Create FK, cỡ giao diện small/medium/large, 7 ngôn ngữ, thanh tiêu đề tự vẽ, trạng thái mất kết nối.
    - [ ] Chấm theo cổng dưới đây và ghi rõ ĐẠT hay KHÔNG ĐẠT, kèm ước lượng khối lượng nếu chuyển thật.
    - [ ] Bản thử không nằm trong bản cài, bản portable hay CI phát hành; app, ERD hiện tại và các DLL không đổi hành vi, không thêm dependency.
- **Cổng quyết định** (ngưỡng đề xuất, xem "Câu hỏi đã biết"): chỉ ĐẠT khi đủ cả năm điều
  1. Với 2000 bảng, thời gian khung hình trung bình và chậm nhất không kém bản hiện tại.
  2. RAM của bản thử thấp hơn rõ so với phần RAM tăng thêm khi mở ERD hiện tại.
  3. Chữ, bộ gõ và DPI không có lỗi chặn việc sử dụng.
  4. Không có chức năng nào của ERD hiện tại thuộc loại "không làm được".
  5. UI/UX giống hoàn toàn ERD hiện tại: không còn điểm khác nào thuộc loại không sửa được, trừ điểm người dùng đã xem và chấp nhận.

### R10: Ô lọc bảng trên cây database
- **Mô tả:** Thêm ô lọc theo tên trên cây database ở navbar SQL để tìm nhanh khi database có rất nhiều bảng.
- **Nền tảng:** chế độ SQL, các DB có nhóm Tables hoặc Collections (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB); Redis không có
- **Màn hình liên quan:** cây database trong navbar SQL (`DbProfiles`, `DbTreeRow`, `dbTreeStore`)
- **Đã chốt ở sprint-22:** ô lọc luôn hiện khi mở nhóm (Q8=A)
- **Tiêu chí chấp nhận:**
  - [ ] Mở nhóm Tables (Collections với MongoDB) thì có ô lọc ngay dưới tên nhóm, phía trên bảng đầu tiên; đóng nhóm thì ô lọc ẩn theo.
  - [ ] Gõ vào ô thì danh sách chỉ còn bảng có tên chứa chuỗi đã gõ, không phân biệt hoa thường. Lọc trên danh sách đã tải, không gọi lại backend.
  - [ ] Mỗi nhóm lọc riêng: lọc ở một database/schema không ảnh hưởng database/schema hay profile khác.
  - [ ] Có nút xoá nhanh nội dung lọc; xoá thì hiện lại đủ danh sách. Không có bảng khớp thì hiện dòng báo không tìm thấy, ô lọc vẫn còn.
  - [ ] Cuộn ô lọc ra khỏi khung nhìn rồi cuộn lại thì nội dung lọc còn nguyên (cây đang dùng virtualizer nên hàng ngoài khung bị gỡ).
  - [ ] Database có 10.000 bảng: gõ không giật, cây vẫn cuộn mượt.
  - [ ] Phím gõ trong ô lọc không kích hoạt thao tác bàn phím của cây; click, double click và menu chuột phải trên bảng sau khi lọc vẫn như cũ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R11: Màn hình Objects liệt kê bảng của database
- **Mô tả:** Chọn một database (hoặc schema) trên cây thì màn hình Objects ở vùng bên phải có danh sách toàn bộ bảng kèm thông tin, giống tab "Objects" của Navicat.
- **Nền tảng:** chế độ SQL, các DB có bảng hoặc collection (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB); Redis không có
- **Màn hình liên quan:** cây database trong navbar SQL, vùng tab SQL, màn hình mới Objects
- **Đã chốt ở sprint-22:** một tab Objects cố định, không tự chuyển sang khi chọn database (Q9=A); thêm cột dung lượng (Q10=A); bảng không có số ước lượng thì bấm `—` để đếm đúng bảng đó, huỷ được (Q11=A)
- **Tiêu chí chấp nhận:**
  - [ ] Chọn database hoặc schema đã mở trên cây thì nội dung Objects là của đúng database/schema đó; chọn mục khác thì nội dung đổi theo. PostgreSQL và SQL Server: chọn database có nhiều schema thì phân biệt được bảng thuộc schema nào.
  - [ ] Mỗi bảng một hàng, có các cột: tên, số dòng, dung lượng, comment. DB không có comment bảng (SQLite, MongoDB) thì để trống hoặc ẩn cột.
  - [ ] Số dòng là số ước lượng lấy từ thống kê của DB, không tự chạy `COUNT(*)` trên từng bảng; giao diện cho biết đây là số ước lượng. Chưa có thống kê thì hiện `—`, không hiện `-1` như Navicat; chỉ đếm khi người dùng bấm.
  - [ ] Lấy thông tin toàn bộ bảng bằng một lượt gọi backend, không gọi riêng từng bảng (hiện `GetTableInfo` chỉ lấy một bảng). Cần thêm lệnh mới ở Rust và Go.
  - [ ] Sắp xếp được theo từng cột; tìm được theo tên bảng.
  - [ ] Double click một bảng thì mở tab bảng như khi mở từ cây.
  - [ ] Có nút làm mới; có trạng thái đang tải, rỗng và lỗi. Chuyển database khi đang tải thì huỷ lượt cũ, không hiện nhầm dữ liệu.
  - [ ] Mở Objects không làm mất tab truy vấn, nội dung chưa lưu hay truy vấn đang chạy.
  - [ ] Ngắt kết nối hoặc đóng database thì Objects không còn hiện dữ liệu cũ.
  - [ ] Database có 10.000 bảng vẫn cuộn mượt (virtualize).
  - [ ] Theo design của cửa sổ chính (R1 sprint-22), đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R12: Filter & Sort ở tab Data
- **Mô tả:** Thêm chức năng lọc và sắp xếp dữ liệu khi xem một bảng/collection, giống nút "Filter & Sort" của Navicat. Người dùng yêu cầu cho tất cả loại DB.
- **Nền tảng:** chế độ SQL, các DB có tab Data (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, MongoDB). Redis không có tab Data nên không áp dụng
- **Màn hình liên quan:** tab Data (`TableDataView`), lệnh `OpenTableRows` ở Go và Rust
- **Đã chốt ở sprint-22:** DB SQL có cả Builder (chọn cột, toán tử, giá trị) và ô gõ `WHERE`/`ORDER BY`, có nút chuyển (Q12=C)
- **Tiêu chí chấp nhận:**
  - [ ] Thanh công cụ tab Data có nút icon Filter & Sort (cùng kiểu với R8 sprint-22); bấm thì mở/đóng khung Filter và Sort phía trên lưới, đang mở thì nút ở trạng thái bật.
  - [ ] Lọc và sắp xếp chạy ở DB trên toàn bộ bảng, không chỉ trên các hàng đã tải. `OpenTableRows` hiện không nhận điều kiện nào nên phải mở rộng ở Rust, Go và frontend.
  - [ ] MongoDB: nhập Filter và Sort dạng document (`{ <field>: <value> }`, `{ <field>: 1 }`), dùng được cú pháp mongosh mà app đã hỗ trợ (`ObjectId(...)`, `ISODate(...)`).
  - [ ] DB SQL: lọc theo cột và sắp xếp tăng/giảm theo một hoặc nhiều cột. Tên cột và giá trị được quote hoặc truyền tham số đúng theo từng DB.
  - [ ] Nút Apply mới chạy; có nút xoá điều kiện để về dữ liệu ban đầu. Khi đang lọc mà đóng khung thì vẫn thấy được là dữ liệu đang bị lọc.
  - [ ] Điều kiện sai thì báo lỗi rõ ràng, giữ nguyên nội dung đã nhập và dữ liệu đang hiện.
  - [ ] Không có kết quả khớp thì hiện trạng thái rỗng, vẫn thấy tên cột (DB SQL).
  - [ ] Đang có thay đổi chưa Commit mà Apply thì hỏi xác nhận như khi Refresh.
  - [ ] Refresh, tải thêm, Fetch all data và tải lại sau Commit đều giữ điều kiện đang áp dụng; sửa và Commit trên dữ liệu đã lọc ghi đúng hàng.
  - [ ] Truy vấn chậm trên bảng lớn huỷ được.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R14: Xem chi tiết thay đổi của bản cập nhật mới
- **Mô tả:** Khi có bản cập nhật mới, mục Update trong Settings có thêm nút Detail để xem các thay đổi của bản đó ngay trong app. Hiện chỉ có nút mở trang release trên GitHub bằng trình duyệt.
- **Nền tảng:** Cả hai và chế độ SQL (bản cài Windows, nơi mục Update được hiện)
- **Màn hình liên quan:** Settings, mục Update (`UpdateSection.tsx`), modal mới hiện nội dung thay đổi
- **Đã chốt ở sprint-22:** nút View on GitHub chuyển vào trong modal Detail (Q14=A)
- **Tiêu chí chấp nhận:**
  - [ ] Nút Detail nằm cùng hàng nút của mục Update, chỉ hiện khi đã tìm thấy bản mới (gồm cả lúc đang tải và đã tải xong); chưa kiểm tra hoặc đang ở bản mới nhất thì không hiện.
  - [ ] Bấm thì mở modal có số phiên bản mới và nội dung thay đổi theo nhóm (Added, Changed, Fixed...), cuộn được khi dài.
  - [ ] Nội dung lấy từ ghi chú của GitHub Release, đã có sẵn trong kết quả kiểm tra cập nhật (`Notes` của `updater.Release`), không gọi mạng thêm. Backend thêm trường này vào `UpdateStateOutput`.
  - [ ] Markdown hiện đúng tiêu đề, danh sách, chữ đậm, code và link; không chạy HTML hay script trong ghi chú. Link mở bằng trình duyệt hệ thống.
  - [ ] Bản không có ghi chú thì báo chưa có nội dung, vẫn mở được trang release.
  - [ ] Đóng modal thì trở lại Settings, các thay đổi chưa Apply trong Settings còn nguyên; tải và cài bản mới hoạt động như cũ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

### R15: Nút tiến độ cập nhật trên thanh tiêu đề
- **Mô tả:** Khi app đang tải bản mới, hiện một nút icon dạng loading trên thanh tiêu đề để người dùng biết; bấm vào thì hiện tiến độ tải. Hiện app báo bằng một toast không tự tắt (`useAppUpdate.tsx`) và trong Settings, thanh tiêu đề không có gì.
- **Nền tảng:** Cả hai và chế độ SQL (bản cài Windows, nơi tính năng cập nhật được hỗ trợ)
- **Màn hình liên quan:** thanh tiêu đề cửa sổ chính (`MainLayout.tsx`), toast cập nhật
- **Đã chốt ở sprint-22:** bỏ toast tiến độ tải, giữ toast sẵn sàng cài đặt (Q15=A)
- **Tiêu chí chấp nhận:**
  - [ ] Nút nằm bên trái nút Settings, cùng kiểu với các nút trên thanh tiêu đề, hiện ở cả chế độ S3 và SQL.
  - [ ] Đang tải thì icon có hiệu ứng loading; tooltip ghi đang tải phiên bản nào. Không có bản mới hoặc chỉ đang kiểm tra thì không hiện nút.
  - [ ] Bấm thì mở khung nhỏ dưới nút, có phiên bản mới và thanh tiến độ (dùng lại `UpdateProgress`), cập nhật trực tiếp; bấm ra ngoài hoặc Esc thì đóng, việc tải vẫn tiếp tục.
  - [ ] Tải xong thì nút đổi sang trạng thái sẵn sàng cài đặt, khung có nút Install dùng luồng xác nhận hiện có.
  - [ ] Tải lỗi thì vẫn báo lỗi như hiện nay, nút không quay mãi.
  - [ ] Người dùng tự bấm Download khi tắt tự động cập nhật thì nút cũng hiện như vậy.
  - [ ] Tiến độ đổi liên tục không làm render lại cả `MainLayout`; nút hiện/ẩn không đè lên nút khác hay làm hỏng vùng kéo cửa sổ.
  - [ ] Đúng ở 3 cỡ small/medium/large, theme sáng và tối; chuỗi mới đủ 7 ngôn ngữ.

## Ngoài phạm vi
- R1: chuyển ERD thật sang GPUI, nối bản thử với backend Go, bỏ bản React, chuyển màn hình khác, bỏ Wails/WebView2. Chỉ xét ở sprint sau, khi R1 ĐẠT và người dùng đồng ý.
- R1: sửa `docs/conventions/` cho code GPUI (test, coverage, verify). Báo cáo chỉ nêu những chỗ phải đổi nếu chuyển thật.
- R11: thanh thao tác của Navicat (New Table, Design Table, Delete Table, Import/Export Wizard) và danh sách View, Function.
- R15: nút huỷ tải bản cập nhật; backend chưa có chức năng này.
- Duyệt key Redis.

## Ràng buộc / ghi chú
- Đã chốt 2026-12-28: R1 chỉ là bản thử có cổng dừng; làm cùng sprint với năm mục cũ. Điều tra và lập plan sau khi sprint-22 xong.
- Người dùng yêu cầu 2026-12-28: UI/UX của ERD mới phải giống hoàn toàn ERD cũ. Áp dụng cho bản thử và cho cả việc chuyển thật sau này.
- Người dùng yêu cầu 2026-12-28: giao diện GPUI viết thành component chung, chỗ nào cần thì gọi ra. Báo cáo R1 kèm danh sách component chung đã có và còn phải viết nếu chuyển ERD thật, đối chiếu với component React tương ứng.
- Plan đã viết ở sprint-22, phải kiểm lại vị trí, symbol và kiểu giao diện với code mới trước khi dùng: `sprints/sprint-22/plan/db_objects.md` (R10, R11), `sprints/sprint-22/plan/data_filter_sort.md` (R12), `sprints/sprint-22/plan/app_update.md` (R14, R15). Câu trả lời gốc Q8–Q12, Q14, Q15: `sprints/sprint-22/plan/history.md`.
- R1 độc lập với các mục còn lại; R1 KHÔNG ĐẠT không ảnh hưởng tới chúng.
- R1, điều đã biết khi đánh giá ngày 2026-12-28 (đọc mã và tài liệu, chưa build thử):
  - Không dùng `gpui-ui-kit`: canvas của nó không nhận nội dung node tuỳ biến và không ghép được với `gpui-kit`.
  - `jellyflow` có node tuỳ biến, cổng nối đo theo vị trí thật, chỉ vẽ trong khung nhìn, minimap, fit view, layout phân lớp. Thư viện còn mới (repo tạo 2026-05-30) và gần như do một người viết: rủi ro bảo trì phải nêu trong báo cáo.
  - `gpui-kit` chỉ có sẵn bản dịch en, ja, ko, zh-CN; thiếu vi, de, ru, zh-TW.
  - ERD viết bằng GPUI sẽ không chạy được ở chế độ server và Playwright. Các spec verify đang dùng ERD: `sprints/sprint-21/verify/erd_view`, `sprints/sprint-22/verify/{layout_audit,mongo_documents,user_bugs}`.
- Chi tiết kỹ thuật (cú pháp literal theo từng DB, số ước lượng theo từng DB...) theo ba file plan trên.

## Câu hỏi đã biết
- R1: ngưỡng RAM của cổng quyết định là bao nhiêu? Đề xuất: bản thử dùng không quá 50% phần RAM tăng thêm khi mở ERD hiện tại với 2000 bảng.
- R1: GPUI và WebView2 vẽ chữ bằng hai bộ dựng khác nhau nên nét chữ có thể lệch rất nhẹ dù cùng font và cỡ. Có chấp nhận riêng điểm này không? Đề xuất: chấp nhận nếu cỡ chữ, độ đậm, vị trí và chỗ cắt chữ vẫn khớp; người dùng quyết khi xem ảnh cặp đôi.
- R1: mã bản thử để ở đâu? Đề xuất: thư mục riêng trong repo, là workspace Cargo tách khỏi `rust/`, để không đổi `rust/Cargo.lock` và thời gian build DLL. Lựa chọn khác: để ngoài repo, chỉ commit báo cáo.
- R1: bản thử là code tạm, có cần theo TDD và coverage như code app không? Đề xuất: chỉ test phần sinh dữ liệu và tính toán; phần vẽ kiểm bằng số đo và ảnh. Trái với quy ước hiện tại nên cần người dùng đồng ý.
- R1: RAM và bộ nhớ GPU đo trên máy nào, và người dùng có tự chạy phần bộ gõ, DPI không?
