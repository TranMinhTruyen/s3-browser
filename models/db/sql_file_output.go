package db

import "encoding/json"

// ReadSqlFileOutput là nội dung file .sql đã giải mã.
type ReadSqlFileOutput struct {
	Content   string `json:"content"`   // nội dung đã bỏ BOM, xuống dòng là \n
	Encoding  string `json:"encoding"`  // encoding đã dùng
	Bom       bool   `json:"bom"`       // file có BOM
	Eol       string `json:"eol"`       // kiểu xuống dòng của file: lf | crlf
	Malformed bool   `json:"malformed"` // có byte không hợp lệ (đã thay bằng U+FFFD)
	Stamp     string `json:"stamp"`     // chuỗi mờ của thư viện native, dùng lại khi lưu

	raw json.RawMessage // JSON của toàn bộ kết quả khi chuyển nguyên byte của thư viện native
}

// WithRaw trả về o được marshal thành JSON thô do thư viện native gửi, không giải mã lại nội dung file lớn.
func (o ReadSqlFileOutput) WithRaw(raw json.RawMessage) ReadSqlFileOutput {
	o.raw = raw
	return o
}

// SaveSqlFileOutput là kết quả ghi file: saved, conflict hoặc unmappable.
type SaveSqlFileOutput struct {
	Status string `json:"status"`           // saved | conflict | unmappable
	Stamp  string `json:"stamp,omitempty"`  // stamp mới (saved)
	Reason string `json:"reason,omitempty"` // modified | deleted (conflict)
	Char   string `json:"char,omitempty"`   // ký tự không mã hoá được (unmappable)
	Line   int    `json:"line,omitempty"`   // dòng của ký tự đó (unmappable)
}

// SqlFileStat cho biết một đường dẫn có còn là file hay không.
type SqlFileStat struct {
	Path   string `json:"path"`
	Exists bool   `json:"exists"`
}

// StatSqlFilesOutput là kết quả kiểm tra, cùng thứ tự đường dẫn đầu vào.
type StatSqlFilesOutput struct {
	Files []SqlFileStat `json:"files"`
}

// SqlFilesDroppedOutput là payload của sự kiện thả file query.
type SqlFilesDroppedOutput struct {
	Paths   []string `json:"paths"`   // file .sql đã sắp theo tên
	Skipped int      `json:"skipped"` // số mục không phải file query
}
