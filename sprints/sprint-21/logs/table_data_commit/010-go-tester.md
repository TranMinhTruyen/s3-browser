# go-tester — SP-21/table_data_commit — B4 — vòng 1 — 2026-12-09
- Trạng thái: XONG
- Phản hồi log: không có
## Cần xử lý
- Không có lỗi cho go-backend.
## Kết quả
- go test PASS (không -race: máy không có cgo/gcc), go vet sạch. Coverage package db 24.5%; commitChanges 100%, Module.CommitTableChanges 100%, errorCodeMessage 100%, failCall 82.4%, tabFail 80%.
- File test tạm submodule_query_mng_regression_test.go đã xoá (git status không còn *_test.go).
- Case: DBE001 x4 (tabId/profileId/table/columns rỗng); DBE014 (có tên profile, và id khi không có trong DB); cancel im lặng; timeout DBE015 {timeout:5m}; readOnly DBE023; thành công DBS001 {count:3}; failure update/insert/delete -> DBE024/025/026 {key,detail} + Body; kind lạ DBE008; DBW001 {applied:2} chỉ khi !Transaction && Applied>0 (không có khi Transaction=true hoặc Applied=0); sqlError -> DBE006 {name}; native cancelled -> DBE004; result sai kiểu -> DBE008; payload nil -> [] cho updates/inserts/deletes, giá trị/NULL chuyển nguyên; tab chưa có kết nối mở qua "open" rồi dùng connId mới; tabFail errTabClosed im lặng; Module.CommitTableChanges uỷ quyền; RG-B4-02 errorCodeMessage; RG-B4-01 execute/openTableRows/fetchRows.
## Tiến độ
- Viết, chạy, xoá test tạm xong.
