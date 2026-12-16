package setting

import (
	"S3Browser/models"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Tên sự kiện giữa các cửa sổ, theo định dạng domain:kebab-name. Cả hai do frontend phát; Go chỉ đăng ký kiểu.
const (
	// Cửa sổ chính phát khi cài đặt được áp dụng; payload là AppSettings.
	EventApplied = "setting:applied"
	// Cửa sổ ERD phát khi mở để cửa sổ chính phát lại EventApplied; không có payload.
	EventSyncRequested = "setting:sync-requested"
)

// Phải gọi RegisterEvent trực tiếp từ init để bộ sinh binding tạo kiểu payload TypeScript cho frontend.
func init() {
	application.RegisterEvent[models.AppSettings](EventApplied)
	application.RegisterEvent[application.Void](EventSyncRequested)
}
