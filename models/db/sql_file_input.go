package db

// ChooseSqlSavePathInput là đầu vào của hộp thoại lưu file .sql.
type ChooseSqlSavePathInput struct {
	FileName string `json:"fileName"` // tên file mặc định
}

// ReadSqlFileInput là đầu vào đọc một file .sql.
type ReadSqlFileInput struct {
	Path     string `json:"path"`               // đường dẫn file
	Encoding string `json:"encoding,omitempty"` // rỗng = tự dò encoding
}

// SaveSqlFileInput là đầu vào ghi một file .sql.
type SaveSqlFileInput struct {
	Path          string `json:"path"`                    // đường dẫn file
	Content       string `json:"content"`                 // nội dung, xuống dòng là \n
	Encoding      string `json:"encoding"`                // encoding khi ghi
	Bom           bool   `json:"bom"`                     // ghi BOM ở đầu file
	Eol           string `json:"eol"`                     // kiểu xuống dòng: lf | crlf
	ExpectedStamp string `json:"expectedStamp,omitempty"` // stamp lúc mở/lưu gần nhất, để phát hiện file bị đổi
	Force         bool   `json:"force"`                   // bỏ qua kiểm tra stamp
}

// StatSqlFilesInput là đầu vào kiểm tra file còn tồn tại.
type StatSqlFilesInput struct {
	Paths []string `json:"paths"` // các đường dẫn cần kiểm tra
}
