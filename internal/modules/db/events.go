package db

import (
	"S3Browser/models"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Tên sự kiện gửi đến frontend, theo định dạng domain:kebab-name.
const (
	// Phát khi thả file vào cửa sổ ở chế độ SQL; payload là SqlFilesDroppedOutput.
	EventSqlFilesDropped = "db:sql-files-dropped"
)

// Phải gọi RegisterEvent trực tiếp từ init để bộ sinh binding tạo kiểu payload TypeScript cho frontend.
func init() {
	application.RegisterEvent[models.SqlFilesDroppedOutput](EventSqlFilesDropped)
}
