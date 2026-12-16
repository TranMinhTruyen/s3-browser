package db

import (
	"S3Browser/models"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Tên sự kiện gửi đến frontend, theo định dạng domain:kebab-name.
const (
	// Phát khi thả file vào cửa sổ ở chế độ SQL; payload là SqlFilesDroppedOutput.
	EventSqlFilesDropped = "db:sql-files-dropped"
	// Phát khi một database mở hoặc đóng (Database rỗng = cả hồ sơ ngắt kết nối); payload là DbConnectionChanged.
	EventConnectionChanged = "db:connection-changed"
	// Do cửa sổ ERD phát sau khi tạo khóa ngoại; payload là DbSchemaChanged. Go chỉ đăng ký kiểu cho frontend.
	EventSchemaChanged = "db:schema-changed"
	// Do cửa sổ ERD phát để cửa sổ chính mở bảng; payload là DbOpenTable. Go chỉ đăng ký kiểu cho frontend.
	EventOpenTable = "db:open-table"
	// Phát khi có yêu cầu mở ERD mới; không có payload, cửa sổ ERD gọi TakeErdRequests để lấy yêu cầu.
	EventErdRequested = "db:erd-requested"
)

// Phải gọi RegisterEvent trực tiếp từ init để bộ sinh binding tạo kiểu payload TypeScript cho frontend.
func init() {
	application.RegisterEvent[models.SqlFilesDroppedOutput](EventSqlFilesDropped)
	application.RegisterEvent[models.DbConnectionChanged](EventConnectionChanged)
	application.RegisterEvent[models.DbSchemaChanged](EventSchemaChanged)
	application.RegisterEvent[models.DbOpenTable](EventOpenTable)
	application.RegisterEvent[application.Void](EventErdRequested)
}
