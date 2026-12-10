package db

// ChooseSqlFilesInput là đầu vào của hộp thoại mở file query; nhãn bộ lọc do frontend dịch, rỗng thì dùng tiếng Anh.
type ChooseSqlFilesInput struct {
	AllLabel   string `json:"allLabel"`   // nhãn bộ lọc "tất cả file query"
	SqlLabel   string `json:"sqlLabel"`   // nhãn bộ lọc SQL
	MongoLabel string `json:"mongoLabel"` // nhãn bộ lọc MongoDB
	RedisLabel string `json:"redisLabel"` // nhãn bộ lọc Redis
}

// ChooseSqlSavePathInput là đầu vào của hộp thoại lưu file query.
type ChooseSqlSavePathInput struct {
	FileName    string `json:"fileName"`    // tên file mặc định
	Group       string `json:"group"`       // "sql" | "mongodb" | "redis"; khác thì coi là "sql"
	FilterLabel string `json:"filterLabel"` // nhãn bộ lọc đã dịch, rỗng thì dùng nhãn mặc định của nhóm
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
