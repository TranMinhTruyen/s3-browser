package db

// CommitTableChangesOutput là kết quả ghi thay đổi. Applied là số thay đổi đã ghi (khi lỗi và Transaction=false,
// MongoDB standalone không hoàn tác được nên Applied có thể > 0).
type CommitTableChangesOutput struct {
	Applied     int  `json:"applied"`
	Total       int  `json:"total"`
	Transaction bool `json:"transaction"`
}
