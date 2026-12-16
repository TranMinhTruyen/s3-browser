# Chuẩn viết plan (Pha 2 của `planner`)

> `CLAUDE.md` (luật chung, mục 1–4) vẫn áp dụng. Chỉ `planner` đọc, khi không còn câu hỏi mở. Mẫu file: `sprints/_template/plan.md` và `sprints/_template/plan-branch.md`.

## Chuẩn chi tiết của task

Mỗi task (`N1`, `B1`, `F1`...) **bắt buộc** có **Mục tiêu**, **File**, **Bước thực hiện** và **Tiêu chí xong**. Các dòng còn lại chỉ ghi khi có nội dung. Giá trị là "không có", "không chạm đường nóng" hay "không phụ thuộc" thì bỏ hẳn dòng đó.

- **Mục tiêu**: một câu, task giải quyết phần nào của yêu cầu nào.
- **File**: đường dẫn đầy đủ, ghi `(sửa)` hoặc `(tạo)`.
- **Bước thực hiện**: đánh số, mỗi bước gồm **file → symbol → thay đổi cụ thể**:
  - Hàm/method: chữ ký trước → sau; mỗi nhánh làm gì (thành công trả gì; từng loại lỗi trả message code nào; ctx huỷ thì `Result=false` im lặng; cảnh báo thì `Warn` + `Result=true`).
  - Model/type/struct: từng field, kiểu, json tag, giá trị mặc định; re-export `alias.go`.
  - Store: tên state, action, `SCOPE`, giá trị đầu, khi nào reset.
  - UI: đặt ở đâu so với component đang có (cha, anh em trước/sau), dùng wrapper nào (`components/buttons/Button`, `ActionIcon` + `tooltip`, `TruncatedText`...), prop chính, trạng thái loading/disabled/rỗng/lỗi, handler `onXxx`, phím tắt, kích thước rem và cách giữ đúng ở small/medium/large (khung cố định, chống tràn).
  - i18n, message code, event: ghi mã/key cụ thể đã chốt ở bước 9.
  - Trình tự bước nếu thứ tự quan trọng (ví dụ kiểm `signal.aborted` sau `await` rồi mới `set`).
- **Dùng lại**: symbol sẵn có kèm đường dẫn.
- **Hiệu năng**: kích thước dữ liệu dự kiến và cách giữ chi phí (phân trang, stream, `errgroup.SetLimit`, gộp lô, virtualize, debounce, throttle event, tránh re-render).
- **Hành vi cũ phải giữ**: liệt kê, kèm mã `RG-...` kiểm nó.
- **Không được làm**: phần dễ bị làm tràn ra ngoài task (file, hành vi không được đổi).
- **Phụ thuộc**: task cùng branch phải xong trước.
- **Tiêu chí xong**: điều kiện kiểm được ở dạng thao tác → kết quả.

Cấm trong task: "tuỳ agent", "nếu cần", "có thể", "hoặc ... hoặc ..." (khi không nói điều kiện chọn), "tương tự X" (không chỉ rõ khác gì), "v.v.", "...". Gặp chỗ mình định viết như vậy là dấu hiệu còn điểm chưa quyết: tự quyết nếu đó là quyết định kỹ thuật có căn cứ, không thì quay về Pha 1 hỏi.

Code mẫu chỉ ghi chữ ký, kiểu, JSON, SQL và đoạn ngắn khi đó là cách duy nhất nói rõ ý; không viết sẵn cả phần thân hàm.

## Chuẩn test hồi quy

Áp dụng khi phân tích tác động (bước 4) có symbol đang có bị sửa. Mục tiêu: tester, verifier, reviewer kiểm được đúng những gì có thể hỏng mà không phải tự đi tìm.

1. **Bảng tác động**: mỗi symbol bị sửa một dòng: vị trí `file:dòng`, loại thay đổi (chữ ký / hành vi / chỉ nội bộ), mức rủi ro, mã `RG`; nơi gọi và test sẵn có trỏ tới dòng của `investigation.md`.
2. **Kịch bản hồi quy** mã `RG-<task>-NN` (ví dụ `RG-B1-01`), mỗi kịch bản ghi:
   - Tester phụ trách: `rust-tester` | `go-tester` | `react-tester`.
   - Đối tượng: symbol được gọi trong test, và nơi gọi đi qua (ví dụ test qua `module.ListObjects` chứ không chỉ submodule).
   - Chuẩn bị: fixture/mock cụ thể (`httptest.Server` trả XML gì, SQLite file tạm có bảng gì, `callIPC` mock trả `body` gì hay `null`, store đặt state gì).
   - Thao tác/input của **hành vi cũ**.
   - Kết quả mong đợi **cũ**, cụ thể: `Result`, message code, `Body`, state store, chữ/phần tử hiển thị, JSON Rust trả về.
   - Nhánh lỗi cũ cần giữ: lỗi nào vẫn phải ra message cũ.
3. **Test cũ phải pass nguyên trạng**: liệt kê file test sẵn có của các nơi gọi (FE trong `frontend/src/test/**`, Rust trong `rust/tests/**`). Tester và agent code không được sửa assert của các file này.
4. **Test cũ được phép sửa theo plan**: chỉ khi plan chủ ý đổi hành vi; ghi file test, case, hành vi cũ → mới, và yêu cầu (`Rx`/`Qx`) cho phép. Ngoài danh sách này, test cũ fail là lỗi hồi quy của code.
5. Test DB mạng (Rust) ghi rõ DB nào cần Docker và chạy với `S3B_REQUIRE_DB=1`; đổi đường đọc dòng thì ghi bài đo `elapsedMs` trước/sau theo mục **Driver** của `docs/conventions/rust.md`.

## Checklist cho verifier và code-reviewer

Mỗi branch có hai danh sách, mỗi dòng kiểm được và có kết quả mong đợi:

- **Checklist verifier**: danh sách file production cần đưa vào `--include` của `s3b-check verify` (file FE ngoài file đã đổi mà vẫn cần đo); package Go cần `go test` hồi quy; test Rust cần chạy (kèm Docker hay không); binding phải xuất hiện/đổi/mất; lệnh sinh code phải chạy (`sqlc`, bindings); bài đo hiệu năng nếu có. Không ghi lại những gì tool tự kiểm (danh sách ở mục "Cấu trúc và giới hạn độ dài" của `planner`).
- **Checklist review**: bất biến phải giữ (ví dụ "mọi `callIPC` mới kiểm `signal.aborted` trước khi `set`", "không đóng connection trong lock"); hành vi cũ phải đọc lại (kèm mã `RG`); điểm rủi ro cần nhìn kỹ (đường nóng, race, huỷ, secret); file/khu vực **không được đổi** trong branch.

## Chia branch

Mặc định mỗi yêu cầu một branch, theo thứ tự yêu cầu.
- Tên `SP-NN/<slug>`: `NN` hai chữ số như `sprint-NN`; `<slug>` tiếng Anh, snake_case, chỉ `a-z0-9_`, tối đa 40 ký tự, không trùng trong sprint, không dùng `release`, `sprint_docs`, `history`. Kiểm `git ls-remote --heads origin 'SP-NN/*'` để không trùng branch đã có.
- Mỗi branch tách từ `SP-NN/release` khi tới lượt, không chờ PR trước merge, nên task của một branch **không được phụ thuộc** code của branch khác. Hai yêu cầu phụ thuộc nhau hoặc cùng sửa một đoạn code thì việc gộp branch là câu hỏi ở Pha 1.

## Nhóm chạy

Ghi ở mục **Thứ tự chạy** của `plan/<slug>.md`. Mặc định tuần tự; chỉ đưa các task vào cùng một nhóm song song khi chắc chắn thoả **cả** các điều kiện:
- Không chung file nào, kể cả file dùng chung: locale i18n, message code, `alias.go`, `go.mod`, `Cargo.toml`, `package.json`, lockfile, code sinh (`frontend/bindings/**`, `internal/pkg/db/sqlc/**`).
- Không task nào cần kết quả của task kia: task B dùng "API cho Go" mới hoặc đổi của task N thì chờ N; task F dùng binding, model hay event mới hoặc đổi thì chờ B và bước sinh bindings. Hợp đồng đã chốt chưa đủ để chạy song song khi task sau cần code thật để build hoặc test.
- Task B có sinh lại bindings hoặc sqlc không cùng nhóm với task F nào (lệnh sinh ghi đè `frontend/bindings/**` khi FE đang type-check).
- Mỗi task đi kèm tester của lớp mình; hai task cùng lớp chỉ chung nhóm khi file test của chúng cũng không chung.

Ghi kèm lý do ngắn vì sao các task trong nhóm không đụng nhau. Không chắc thì để tuần tự.

## Tự kiểm plan (trước khi trả về)

- [ ] Không còn câu hỏi mở; mọi câu trả lời đã được áp vào task liên quan.
- [ ] Mọi task có đủ dòng theo **Chuẩn chi tiết của task**, không còn từ bị cấm.
- [ ] Hợp đồng Rust ↔ Go ↔ FE, message code (nội dung `en`), key i18n (chữ `en`), event đã chốt và task các lớp dùng đúng tên đó.
- [ ] Mọi symbol bị sửa trong bảng tác động và mọi file trong "File bị ảnh hưởng" của `investigation.md` có ít nhất một `RG` hoặc ghi rõ vì sao không cần.
- [ ] Mỗi tiêu chí chấp nhận trong `requirement.md` khớp với ít nhất một task và một tiêu chí hoàn thành.
- [ ] Task UI có ghi cách giữ đúng ở 3 cỡ giao diện.
- [ ] Mỗi branch có bảng **Verify Playwright** với ít nhất 1 case `auto-ui`, kết quả mong đợi nhìn thấy được trên UI.
- [ ] Mỗi `plan/<slug>.md` có mục **Thứ tự chạy**; mọi nhóm song song thoả đủ điều kiện ở mục **Nhóm chạy** và có ghi lý do.
- [ ] Các branch độc lập; mỗi task thuộc đúng một branch và nằm trong đúng `plan/<slug>.md` của branch đó; `plan.md` chỉ chứa phần dùng chung, không chứa task, RG, checklist hay hợp đồng chỉ một branch dùng.
- [ ] Mỗi `plan/<slug>.md` tự đủ cho agent của branch: task trỏ tới mục "Hợp đồng giữa các lớp" cùng file (hoặc `plan.md` mục 4 nếu dùng chung), không chép lại; không tham chiếu task của branch khác.
- [ ] Mọi điều ghi trong Hiện trạng lấy từ `investigation.md` (hoặc dòng đã `Read` theo báo cáo), hoặc đánh dấu "chưa xác minh".
- [ ] `wc -c` trong giới hạn cứng (`plan.md` 12 KB, `plan/<slug>.md` 25 KB); không đoạn nào chép lại `investigation.md`, convention hay `plan.md`; không có dòng task chỉ ghi "không có".
