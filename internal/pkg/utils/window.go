package utils

import "github.com/wailsapp/wails/v3/pkg/application"

// WindowBackground là màu nền native của cửa sổ theo giao diện tối hoặc sáng, để cửa sổ không nháy sai màu trước khi
// trang hiển thị.
func WindowBackground(dark bool) application.RGBA {
	if dark {
		return application.NewRGBA(36, 36, 36, 255)
	}
	return application.NewRGBA(255, 255, 255, 255)
}
