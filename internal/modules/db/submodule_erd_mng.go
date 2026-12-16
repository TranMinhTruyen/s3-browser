package db

import (
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"log/slog"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// erdWindowName là tên cửa sổ ERD.
const erdWindowName = "erd"

// submoduleErdMng mở cửa sổ ERD (tối đa một cửa sổ) và giữ hàng chờ yêu cầu mở để trang ERD tự lấy, vì trang mới tạo
// chưa kịp đăng ký event.
type submoduleErdMng struct {
	logger *slog.Logger
	app    *application.App

	// mu bảo vệ pending và window. Giữ mu khi gọi API cửa sổ là an toàn: các API đó chạy đồng bộ trên luồng chính,
	// còn luồng chính và hook đóng cửa sổ không bao giờ chờ goroutine đang giữ mu.
	mu      sync.Mutex
	pending []models.ErdRequest
	window  *application.WebviewWindow // nil khi cửa sổ chưa mở hoặc đã bắt đầu đóng
}

func newSubmoduleErdMng(app *application.App, logger *slog.Logger) *submoduleErdMng {
	return &submoduleErdMng{logger: logger.With("submodules", "erd"), app: app}
}

// open thêm yêu cầu vào hàng chờ rồi mở cửa sổ ERD hoặc đưa cửa sổ đang mở lên trước, sau đó phát EventErdRequested.
func (m *submoduleErdMng) open(input models.OpenErdInput) models.Output[bool] {
	output := models.NewOutput[bool]()

	m.mu.Lock()
	m.pending = append(m.pending, input.Request)
	if m.window != nil {
		m.window.UnMinimise()
		m.window.Focus()
	} else {
		w := m.app.Window.NewWithOptions(application.WebviewWindowOptions{
			Name:             erdWindowName,
			Title:            "ERD",
			URL:              "/?window=erd",
			Width:            1280,
			Height:           800,
			MinWidth:         1024,
			MinHeight:        640,
			Frameless:        true,
			StartState:       application.WindowStateMaximised,
			BackgroundColour: utils.WindowBackground(input.Dark),
		})
		// Hook chạy đồng bộ trước khi Wails huỷ cửa sổ nên OpenErd gọi ngay sau đó tạo cửa sổ mới thay vì focus cửa sổ
		// đang đóng.
		w.RegisterHook(events.Common.WindowClosing, func(*application.WindowEvent) {
			m.mu.Lock()
			if m.window == w {
				m.window = nil
			}
			m.mu.Unlock()
		})
		m.window = w
	}
	m.mu.Unlock()

	m.app.Event.Emit(EventErdRequested)
	output.Body = true
	return output
}

// take trả các yêu cầu đang chờ theo thứ tự rồi làm rỗng hàng chờ.
func (m *submoduleErdMng) take() models.Output[[]models.ErdRequest] {
	output := models.NewOutput[[]models.ErdRequest]()

	m.mu.Lock()
	output.Body = m.pending
	m.pending = nil
	m.mu.Unlock()

	if output.Body == nil {
		output.Body = []models.ErdRequest{}
	}
	return output
}

// close đóng cửa sổ ERD nếu đang mở; gọi khi cửa sổ chính đóng.
func (m *submoduleErdMng) close() {
	m.mu.Lock()
	w := m.window
	m.mu.Unlock()
	if w != nil {
		w.Close()
	}
}
