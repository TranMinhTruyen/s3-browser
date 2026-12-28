package handlers

import (
	"S3Browser/internal/modules/setting"
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/portable"
	"bytes"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

const settingTestAppName = "S3BrowserSettingHandlerTest"

// newTestSettingHandler trỏ thư mục dữ liệu vào chỗ tạm (bản portable: cạnh exe test). open tạo handler mới trên cùng
// thư mục, tương đương mở lại app.
func newTestSettingHandler(t *testing.T) (open func() *SettingHandler, path string) {
	t.Helper()
	tmp := t.TempDir()
	t.Setenv("AppData", tmp)
	t.Setenv("XDG_CONFIG_HOME", tmp)
	t.Setenv("HOME", tmp)

	dir, err := portable.DataDir(settingTestAppName)
	if err != nil {
		t.Fatal(err)
	}
	path = filepath.Join(dir, "settings.json")
	clean := func() {
		_ = os.Chmod(path, 0o600)
		if err := os.RemoveAll(path); err != nil {
			t.Error(err)
		}
	}
	clean()
	t.Cleanup(clean)

	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return func() *SettingHandler {
		return NewSettingHandler(setting.NewModule(logger, settingTestAppName), nil)
	}, path
}

func TestSettingHandler_SetSqlEditorFontSize(t *testing.T) {
	for _, size := range []int{0, 8, 20, 32} {
		open, _ := newTestSettingHandler(t)

		out := open().SetSqlEditorFontSize(size)

		if !out.Result || !out.Body || len(out.MessageList) != 0 {
			t.Errorf("SetSqlEditorFontSize(%d) = %+v", size, out)
		}
		if got := open().GetSettings().Body.Settings.SqlEditorFontSize; got != size {
			t.Errorf("mở lại sau %d: GetSettings = %d", size, got)
		}
	}
}

func TestSettingHandler_SetSqlEditorFontSizeErrors(t *testing.T) {
	assertFailed := func(t *testing.T, h *SettingHandler, size int, code string) {
		t.Helper()
		out := h.SetSqlEditorFontSize(size)
		if out.Result || out.Body || len(out.MessageList) != 1 {
			t.Fatalf("SetSqlEditorFontSize(%d) = %+v", size, out)
		}
		msg := out.MessageList[0]
		if msg.MessageCode != code || msg.MessageType != cnst.MessageTypeError || msg.ModuleName != cnst.Setting {
			t.Fatalf("message = %+v, muốn lỗi %s", msg, code)
		}
	}

	t.Run("ngoài khoảng, file không đổi", func(t *testing.T) {
		open, path := newTestSettingHandler(t)
		h := open()
		if out := h.SetSqlEditorFontSize(20); !out.Result {
			t.Fatalf("output = %+v", out)
		}
		before, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		for _, size := range []int{-1, 7, 33} {
			assertFailed(t, h, size, setting.STE004)
			after, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(before, after) {
				t.Fatalf("file đổi sau %d: %s", size, after)
			}
		}
	})

	t.Run("ngoài khoảng, không tạo file", func(t *testing.T) {
		open, path := newTestSettingHandler(t)
		assertFailed(t, open(), 33, setting.STE004)
		if _, err := os.Stat(path); !os.IsNotExist(err) {
			t.Fatalf("stat err = %v", err)
		}
	})

	t.Run("đường dẫn file không dùng được", func(t *testing.T) {
		open, path := newTestSettingHandler(t)
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}
		assertFailed(t, open(), 20, setting.STE002)
	})

	// Chỉ Windows chặn rename đè lên file chỉ đọc: đọc được nhưng ghi lỗi.
	if runtime.GOOS == "windows" {
		t.Run("ghi file lỗi", func(t *testing.T) {
			open, path := newTestSettingHandler(t)
			if err := os.WriteFile(path, []byte(`{"theme":"dark"}`), 0o600); err != nil {
				t.Fatal(err)
			}
			if err := os.Chmod(path, 0o400); err != nil {
				t.Fatal(err)
			}
			assertFailed(t, open(), 20, setting.STE002)
		})
	}
}
