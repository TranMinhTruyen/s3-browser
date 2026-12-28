// Package db chứa các model đầu vào/đầu ra của module cơ sở dữ liệu (chế độ SQL).
package db

// DbProfileConfig là cấu hình kết nối của hồ sơ cơ sở dữ liệu, được lưu dưới dạng JSON. Chỉ giữ các trường của provider
// trong hồ sơ: sqlite dùng FilePath và ReadOnly, provider mạng dùng các trường còn lại.
// Mật khẩu không được lưu tại đây.
type DbProfileConfig struct {
	FilePath string `json:"filePath,omitempty"` // sqlite
	ReadOnly bool   `json:"readOnly,omitempty"` // sqlite
	Host     string `json:"host,omitempty"`     // mạng: postgres, mysql, mariadb, sqlserver, mongodb, redis
	Port     int    `json:"port,omitempty"`     // mạng: postgres, mysql, mariadb, sqlserver, mongodb, redis
	Database string `json:"database,omitempty"` // mạng; Redis: số db 0..65535
	Username string `json:"username,omitempty"` // mạng; tuỳ chọn với mongodb, redis
	SslMode  string `json:"sslMode,omitempty"`  // mạng: postgres, mysql, mariadb, sqlserver, mongodb, redis
	CaFile   string `json:"caFile,omitempty"`   // mạng: postgres, mysql, mariadb, sqlserver, mongodb, redis
	// NoPassword: server đã kết nối được mà không cần mật khẩu. Chỉ backend ghi; giá trị client gửi lên bị bỏ qua.
	NoPassword bool `json:"noPassword,omitempty"` // mạng
}

// DbProfileInput là dữ liệu biểu mẫu để tạo hoặc cập nhật hồ sơ cơ sở dữ liệu. Id rỗng khi tạo mới. Secret là mật khẩu
// dạng văn bản thuần; nếu để trống khi cập nhật thì giữ mật khẩu đã lưu nếu provider không đổi.
type DbProfileInput struct {
	Id       string          `json:"id,omitempty"`
	Name     string          `json:"name,omitempty"`
	Color    string          `json:"color,omitempty"`
	Provider string          `json:"provider,omitempty"`
	Config   DbProfileConfig `json:"config"`
	Secret   string          `json:"secret,omitempty"`
}

// ConnectDbInput là dữ liệu của modal Connect trong chế độ SQL.
type ConnectDbInput struct {
	// Profile.Id rỗng: thông tin mới, tạo hồ sơ sau khi kết nối được.
	// Profile.Id có: hồ sơ đã lưu, chỉ dùng Profile.Secret.
	Profile DbProfileInput `json:"profile"`
	// SavePassword lưu Profile.Secret (chỉ provider mạng, Secret khác rỗng). TestDbConnection bỏ qua.
	SavePassword bool `json:"savePassword"`
}

// DbProfileRefInput chỉ định một hồ sơ cơ sở dữ liệu đã lưu.
type DbProfileRefInput struct {
	ProfileId string `json:"profileId"`
	// Database là database của server mạng; rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
}
