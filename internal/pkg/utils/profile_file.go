package utils

import (
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	// MinExportPasswordLen là độ dài mật khẩu ngắn nhất được chấp nhận để bảo vệ secret khi xuất hồ sơ (tính bằng ký
	// tự).
	MinExportPasswordLen = 8
	// MaxImportFileSize là kích thước tối đa của file hồ sơ được đọc khi nhập (tính bằng byte).
	MaxImportFileSize = 1 << 20
)

// UniqueName trả name hoặc name + " (n)" với n nhỏ nhất từ 2 không có trong taken. Tên được cắt theo ký tự
// để kết quả không dài quá maxRunes.
func UniqueName(name string, taken map[string]struct{}, maxRunes int) string {
	if _, ok := taken[name]; !ok {
		return name
	}
	runes := []rune(name)
	for n := 2; ; n++ {
		suffix := fmt.Sprintf(" (%d)", n)
		base := runes[:min(len(runes), maxRunes-len(suffix))]
		candidate := string(base) + suffix
		if _, used := taken[candidate]; !used {
			return candidate
		}
	}
}

// ReadLimited đọc file có kích thước tối đa max byte; file lớn hơn trả lỗi.
func ReadLimited(path string, max int64) ([]byte, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer func() { _ = f.Close() }()

	data, err := io.ReadAll(io.LimitReader(f, max+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > max {
		return nil, errors.New("file is larger than 1 MiB")
	}
	return data, nil
}

// WriteJSONFile ghi data vào path với quyền chỉ chủ sở hữu đọc/ghi (0600).
func WriteJSONFile(path string, data []byte) error {
	return os.WriteFile(path, data, 0o600)
}

// ChooseSaveJSON mở hộp thoại lưu của hệ điều hành với tên file gợi ý; đường dẫn rỗng hoặc IsDialogCancelled nếu hủy.
func ChooseSaveJSON(app *application.App, filename string) (string, error) {
	dialog := app.Dialog.SaveFile().SetFilename(filename)
	dialog.AddFilter("JSON files", "*.json")
	// Ứng dụng chỉ có một cửa sổ; gắn hộp thoại vào cửa sổ này để hộp thoại ở chế độ modal (Current có thể là nil).
	if window := app.Window.Current(); window != nil {
		dialog.AttachToWindow(window)
	}
	return dialog.PromptForSingleSelection()
}

// ChooseOpenJSON mở hộp thoại chọn một file JSON; đường dẫn rỗng hoặc IsDialogCancelled nếu hủy.
func ChooseOpenJSON(app *application.App) (string, error) {
	dialog := app.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false)
	dialog.AddFilter("JSON files", "*.json")
	if window := app.Window.Current(); window != nil {
		dialog.AttachToWindow(window)
	}
	return dialog.PromptForSingleSelection()
}
