package db

// ErdRequest là một yêu cầu mở sơ đồ ERD của một database (hoặc một schema) trong cửa sổ ERD.
type ErdRequest struct {
	ProfileId   string `json:"profileId"`
	ProfileName string `json:"profileName"`
	Provider    string `json:"provider"`
	Database    string `json:"database"` // rỗng với SQLite
	Schema      string `json:"schema"`
}

// OpenErdInput là input của OpenErd; Dark chọn màu nền native của cửa sổ ERD nếu cửa sổ chưa tồn tại.
type OpenErdInput struct {
	Request ErdRequest `json:"request"`
	Dark    bool       `json:"dark"`
}
