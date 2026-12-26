package db

// CommitTableChangesInput ghi các thay đổi đang chờ của bảng trên kết nối của tab TabId. Giá trị nil là NULL.
type CommitTableChangesInput struct {
	TabId     string `json:"tabId"`
	ProfileId string `json:"profileId"`
	// Database là database của postgres; rỗng = database đăng nhập. SQLite bỏ qua.
	Database string `json:"database,omitempty"`
	Schema   string `json:"schema"`
	Table    string `json:"table"`
	// Columns là thứ tự cột của Original và Inserts (MongoDB: ["document"]).
	Columns []string          `json:"columns"`
	Updates []CommitRowUpdate `json:"updates"`
	// Inserts theo thứ tự thêm (cũ → mới).
	Inserts [][]*string       `json:"inserts"`
	Deletes []CommitRowDelete `json:"deletes"`
	// RequestId dùng để huỷ bằng CancelDbRequest; rỗng = không huỷ theo id.
	RequestId string `json:"requestId,omitempty"`
}

// CommitRowUpdate sửa một hàng: Original là giá trị gốc để tìm hàng, Changes là các cột mới theo tên.
type CommitRowUpdate struct {
	Original []*string          `json:"original"`
	Changes  map[string]*string `json:"changes"`
}

// CommitRowDelete xoá một hàng theo giá trị gốc.
type CommitRowDelete struct {
	Original []*string `json:"original"`
}
