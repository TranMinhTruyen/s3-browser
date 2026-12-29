package db

import "encoding/json"

// TableStatsInput đọc thống kê mọi bảng của database đã mở; Schema rỗng = mọi schema.
type TableStatsInput struct {
	ProfileId string `json:"profileId"`
	// Database rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
	Schema   string `json:"schema,omitempty"`
}

// TableStat là thống kê của một bảng (MongoDB: collection); giá trị nil khi server không cung cấp.
type TableStat struct {
	Schema  string  `json:"schema"`
	Name    string  `json:"name"`
	Rows    *int64  `json:"rows"` // ước lượng của server
	Bytes   *int64  `json:"bytes"`
	Comment *string `json:"comment"`
}

// TableStatsOutput là thống kê các bảng, sắp theo schema rồi tên.
type TableStatsOutput struct {
	Tables []TableStat `json:"tables"`

	raw json.RawMessage // see StatementResult.raw
}

// WithRaw hoạt động tương tự StatementResult.WithRaw.
func (o TableStatsOutput) WithRaw(raw json.RawMessage) TableStatsOutput {
	o.raw = raw
	return o
}

// CountTableRowsInput đếm chính xác số dòng của một bảng trên kết nối của tab TabId.
type CountTableRowsInput struct {
	ProfileId string `json:"profileId"`
	TabId     string `json:"tabId"`
	// Database rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
	Schema   string `json:"schema"`
	Table    string `json:"table"`
}
