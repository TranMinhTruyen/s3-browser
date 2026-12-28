package setting

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/portable"
	"S3Browser/models"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"testing"
)

// testAppName khác tên ứng dụng thật để không đụng cài đặt hay mục tự khởi động của máy chạy test.
const testAppName = "S3BrowserSettingTest"

// newTestModule trỏ thư mục dữ liệu vào chỗ tạm (bản portable: cạnh exe test) và trả về đường dẫn settings.json.
func newTestModule(t *testing.T) (*Module, string) {
	t.Helper()
	tmp := t.TempDir()
	t.Setenv("AppData", tmp)
	t.Setenv("XDG_CONFIG_HOME", tmp)
	t.Setenv("HOME", tmp)

	path, err := dataFilePath(testAppName, settingsFileName)
	if err != nil {
		t.Fatal(err)
	}
	if !portable.Enabled {
		configDir, err := os.UserConfigDir()
		if err != nil {
			t.Fatal(err)
		}
		if rel, err := filepath.Rel(tmp, configDir); err != nil || !filepath.IsLocal(rel) {
			t.Fatalf("thư mục cấu hình %q nằm ngoài thư mục tạm", configDir)
		}
	}
	clean := func() {
		if err := os.RemoveAll(path); err != nil {
			t.Error(err)
		}
	}
	clean()
	t.Cleanup(clean)
	return NewModule(slog.New(slog.NewTextHandler(io.Discard, nil)), testAppName), path
}

func writeSettingsFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
}

func readSettingsFile(t *testing.T, path string) models.AppSettings {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var s models.AppSettings
	if err := json.Unmarshal(data, &s); err != nil {
		t.Fatal(err)
	}
	return s
}

func assertNoFile(t *testing.T, path string) {
	t.Helper()
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("settings.json không được tạo, stat err = %v", err)
	}
}

func assertError(t *testing.T, result bool, messages []models.Message, code string) {
	t.Helper()
	if result {
		t.Fatal("Result = true, muốn false")
	}
	if len(messages) != 1 || messages[0].MessageCode != code || messages[0].MessageType != cnst.MessageTypeError ||
		messages[0].ModuleName != cnst.Setting {
		t.Fatalf("MessageList = %+v, muốn một lỗi %s", messages, code)
	}
}

func validInput() models.SaveSettingInput {
	return models.SaveSettingInput{
		Theme: "dark", Font: "jetbrains-mono", Language: "vi", Size: "large",
		// Chỉ bật khi tự khởi động không được hỗ trợ: tránh ghi registry thật.
		LaunchOnStartup: !autostartSupported(),
		AutoUpdate:      false, BetaUpdate: true,
	}
}

// RG-B1-01
func TestSaveSettings_KeepsOldBehaviour(t *testing.T) {
	want := models.AppSettings{
		Theme: "dark", Font: "jetbrains-mono", Language: "vi", Size: "large",
		LaunchOnStartup: false, AutoUpdate: false, BetaUpdate: true,
	}

	t.Run("lưu mọi trường", func(t *testing.T) {
		m, path := newTestModule(t)

		out := m.SaveSettings(validInput())

		if !out.Result || len(out.MessageList) != 0 {
			t.Fatalf("output = %+v", out)
		}
		if out.Body.Settings != want {
			t.Fatalf("Body.Settings = %+v, muốn %+v", out.Body.Settings, want)
		}
		if out.Body.AutostartSupported != autostartSupported() {
			t.Fatalf("AutostartSupported = %v", out.Body.AutostartSupported)
		}
		if got := readSettingsFile(t, path); got != want {
			t.Fatalf("file = %+v, muốn %+v", got, want)
		}
	})

	invalid := []struct {
		name   string
		change func(*models.SaveSettingInput)
	}{
		{"theme sai", func(in *models.SaveSettingInput) { in.Theme = "blue" }},
		{"font sai", func(in *models.SaveSettingInput) { in.Font = "comic" }},
		{"language sai", func(in *models.SaveSettingInput) { in.Language = "fr" }},
		{"size sai", func(in *models.SaveSettingInput) { in.Size = "" }},
	}
	for _, tc := range invalid {
		t.Run(tc.name, func(t *testing.T) {
			m, path := newTestModule(t)
			in := validInput()
			tc.change(&in)

			out := m.SaveSettings(in)

			assertError(t, out.Result, out.MessageList, STE004)
			assertNoFile(t, path)
		})
	}

	t.Run("đường dẫn file không dùng được", func(t *testing.T) {
		m, path := newTestModule(t)
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}

		out := m.SaveSettings(validInput())

		assertError(t, out.Result, out.MessageList, STE002)
	})
}

// RG-B1-02
func TestGetSettings_KeepsOldBehaviour(t *testing.T) {
	def := models.AppSettings{Theme: "light", Font: "sf-pro", Language: "en", Size: "medium", AutoUpdate: true}
	cases := []struct {
		name    string
		content string // rỗng = không có file
		want    models.AppSettings
	}{
		{"chưa có file", "", def},
		{
			"file cũ không có trường mới",
			`{"theme":"dark","font":"nunito","language":"ja","size":"small","launchOnStartup":true,` +
				`"autoUpdate":false,"betaUpdate":true}`,
			models.AppSettings{
				Theme: "dark", Font: "nunito", Language: "ja", Size: "small",
				LaunchOnStartup: true, BetaUpdate: true,
			},
		},
		{
			"giá trị lạ được thay bằng mặc định",
			`{"theme":"blue","font":"","language":"fr","size":"huge","autoUpdate":true}`,
			def,
		},
		{"file hỏng", `{"theme":"dark",`, def},
		{"sai kiểu", `{"theme":"dark","autoUpdate":"yes"}`, def},
		{"chuỗi null", `null`, def},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			m, path := newTestModule(t)
			if tc.content != "" {
				writeSettingsFile(t, path, tc.content)
			}

			out := m.GetSettings()

			if !out.Result || len(out.MessageList) != 0 {
				t.Fatalf("output = %+v", out)
			}
			if out.Body.Settings != tc.want {
				t.Fatalf("Settings = %+v, muốn %+v", out.Body.Settings, tc.want)
			}
		})
	}

	t.Run("lỗi đọc", func(t *testing.T) {
		m, path := newTestModule(t)
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}

		out := m.GetSettings()

		assertError(t, out.Result, out.MessageList, STE001)
		if out.Body.Settings != def {
			t.Fatalf("Settings = %+v, muốn mặc định", out.Body.Settings)
		}
	})
}

// B1: cỡ chữ editor chỉ đổi qua setSqlEditorFontSize, luồng Settings không ghi đè.
func TestSaveSettings_KeepsSqlEditorFontSize(t *testing.T) {
	cases := []struct {
		name    string
		current int
		input   int
	}{
		{"input gửi 0", 20, 0},
		{"input gửi giá trị khác", 20, 30},
		{"chưa chỉnh, input có giá trị", 0, 30},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			m, path := newTestModule(t)
			if err := m.setting.setSqlEditorFontSize(tc.current); err != nil {
				t.Fatal(err)
			}
			in := validInput()
			in.SqlEditorFontSize = tc.input

			out := m.SaveSettings(in)

			if !out.Result {
				t.Fatalf("output = %+v", out)
			}
			if got := out.Body.Settings.SqlEditorFontSize; got != tc.current {
				t.Errorf("Body.Settings.SqlEditorFontSize = %d, muốn %d", got, tc.current)
			}
			file := readSettingsFile(t, path)
			if file.SqlEditorFontSize != tc.current || file.Theme != in.Theme {
				t.Errorf("file = %+v, muốn cỡ %d và theme %q", file, tc.current, in.Theme)
			}
		})
	}

	t.Run("input ngoài khoảng", func(t *testing.T) {
		m, path := newTestModule(t)
		in := validInput()
		in.SqlEditorFontSize = 99

		out := m.SaveSettings(in)

		assertError(t, out.Result, out.MessageList, STE004)
		assertNoFile(t, path)
	})

	t.Run("SetLaunchOnStartup", func(t *testing.T) {
		m, _ := newTestModule(t)
		if err := m.setting.setSqlEditorFontSize(20); err != nil {
			t.Fatal(err)
		}

		out := m.SetLaunchOnStartup(false)

		if !out.Result || out.Body.Settings.SqlEditorFontSize != 20 {
			t.Fatalf("output = %+v", out)
		}
		if got := m.GetSettings().Body.Settings.SqlEditorFontSize; got != 20 {
			t.Fatalf("đọc lại = %d, muốn 20", got)
		}
	})
}

// B1: giá trị hỏng trong file đọc ra 0.
func TestGetSettings_SqlEditorFontSize(t *testing.T) {
	cases := []struct {
		name    string
		content string
		want    int
	}{
		{"giá trị hợp lệ", `{"theme":"dark","sqlEditorFontSize":20}`, 20},
		{"99", `{"theme":"dark","sqlEditorFontSize":99}`, 0},
		{"7", `{"theme":"dark","sqlEditorFontSize":7}`, 0},
		{"âm", `{"theme":"dark","sqlEditorFontSize":-1}`, 0},
		{"null", `{"theme":"dark","sqlEditorFontSize":null}`, 0},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			m, path := newTestModule(t)
			writeSettingsFile(t, path, tc.content)

			out := m.GetSettings()

			if !out.Result || out.Body.Settings.SqlEditorFontSize != tc.want || out.Body.Settings.Theme != "dark" {
				t.Fatalf("output = %+v, muốn cỡ %d, theme dark", out, tc.want)
			}
		})
	}
}
