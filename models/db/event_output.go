package db

// DbConnectionChanged là payload của event db:connection-changed; Database rỗng khi ngắt cả hồ sơ.
type DbConnectionChanged struct {
	ProfileId string `json:"profileId"`
	Database  string `json:"database"`
	Connected bool   `json:"connected"`
}

// DbSchemaChanged là payload của event db:schema-changed, do cửa sổ ERD phát sau khi tạo khóa ngoại.
type DbSchemaChanged struct {
	ProfileId string `json:"profileId"`
	Database  string `json:"database"`
}

// DbOpenTable là payload của event db:open-table, do cửa sổ ERD phát để cửa sổ chính mở bảng.
type DbOpenTable struct {
	ProfileId string `json:"profileId"`
	Database  string `json:"database"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
}
