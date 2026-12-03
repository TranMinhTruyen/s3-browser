package setting

// TabItem là một tab đã ghi nhớ; ProfileID là null nếu tab chưa gắn hồ sơ.
type TabItem struct {
	ID        string  `json:"id"`
	ProfileID *string `json:"profileId"`
}

// SqlTabTable là bảng được mở trong một tab cấu trúc.
type SqlTabTable struct {
	Schema string `json:"schema"`
	Name   string `json:"name"`
}

// SqlTabFile là file .sql gắn với tab; Stamp là chuỗi mờ do s3b_file.dll tạo.
type SqlTabFile struct {
	Path     string `json:"path"`
	Encoding string `json:"encoding"`
	Bom      bool   `json:"bom"`
	Eol      string `json:"eol"`
	Stamp    string `json:"stamp"`
	Dirty    bool   `json:"dirty"` // nội dung chưa được lưu xuống file
}

// SqlTabItem là một tab SQL đã ghi nhớ.
type SqlTabItem struct {
	ID        string       `json:"id"`
	ProfileID *string      `json:"profileId"`
	Query     string       `json:"query"`
	Database  string       `json:"database,omitempty"` // database đã chọn (postgres); rỗng = database đăng nhập
	Table     *SqlTabTable `json:"table,omitempty"`
	File      *SqlTabFile  `json:"file,omitempty"` // file đang gắn; nil = tab nháp
}

// TabState là nội dung của tabs.json: bố cục tab S3 và SQL.
type TabState struct {
	Tabs         []TabItem    `json:"tabs"`
	ActiveTab    string       `json:"activeTab"`
	SqlTabs      []SqlTabItem `json:"sqlTabs,omitempty"`
	ActiveSqlTab string       `json:"activeSqlTab,omitempty"`
	// SqlFileEncodings là encoding đã chọn cho từng file .sql, dùng khi file chỉ có ASCII nên không dò được.
	SqlFileEncodings map[string]string `json:"sqlFileEncodings,omitempty"`
}
