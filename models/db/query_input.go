package db

// TableInfoInput chỉ định một bảng trong hồ sơ đã kết nối.
type TableInfoInput struct {
	ProfileId string `json:"profileId"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
	// Database là database của postgres; rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
}

// SchemaMetadataInput đọc metadata của database đã mở; Schema rỗng = cả database.
type SchemaMetadataInput struct {
	ProfileId string `json:"profileId"`
	// Database rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
	Schema   string `json:"schema,omitempty"`
}

// ExecuteSqlInput chạy Sql (một hoặc nhiều câu lệnh) trên kết nối của tab TabId.
type ExecuteSqlInput struct {
	ProfileId string `json:"profileId"`
	TabId     string `json:"tabId"`
	Sql       string `json:"sql"`
	// Database là database của postgres; rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
	// RequestId dùng để huỷ bằng CancelDbRequest; rỗng = không huỷ theo id.
	RequestId string `json:"requestId,omitempty"`
}

// OpenTableRowsInput đọc các hàng trong bảng qua kết nối của tab TabId.
type OpenTableRowsInput struct {
	ProfileId string `json:"profileId"`
	TabId     string `json:"tabId"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
	// Database là database của postgres; rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
}

// FetchRowsInput tải trang tiếp theo của cursor kết quả thuộc tab TabId.
type FetchRowsInput struct {
	TabId    string `json:"tabId"`
	CursorId uint64 `json:"cursorId"`
	// All đọc mọi hàng còn lại trong một lần gọi, không giới hạn số trang, cho đến khi hoàn tất hoặc bị hủy.
	All bool `json:"all"`
	// RequestId dùng để huỷ bằng CancelDbRequest; rỗng = không huỷ theo id.
	RequestId string `json:"requestId,omitempty"`
}

// CancelDbRequestInput chỉ định thao tác SQL cần huỷ.
type CancelDbRequestInput struct {
	RequestId string `json:"requestId"`
}

// CloseDbTabInput đóng kết nối của tab TabId.
type CloseDbTabInput struct {
	TabId string `json:"tabId"`
}

// CreateForeignKeyInput tạo khóa ngoại Schema.Table(Column) → RefSchema.RefTable(RefColumn); DryRun chỉ dựng câu lệnh.
type CreateForeignKeyInput struct {
	ProfileId string `json:"profileId"`
	// Database rỗng = database đăng nhập.
	Database  string `json:"database,omitempty"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
	Column    string `json:"column"`
	RefSchema string `json:"refSchema"`
	RefTable  string `json:"refTable"`
	RefColumn string `json:"refColumn"`
	Name      string `json:"name"`
	OnDelete  string `json:"onDelete"`
	OnUpdate  string `json:"onUpdate"`
	DryRun    bool   `json:"dryRun"`
	// RequestId dùng để huỷ bằng CancelDbRequest; rỗng = không huỷ theo id.
	RequestId string `json:"requestId,omitempty"`
}
