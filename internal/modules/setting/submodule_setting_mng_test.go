package setting

import (
	"S3Browser/models"
	"bytes"
	"os"
	"testing"
)

func TestSqlEditorFontSizeRange(t *testing.T) {
	cases := []struct {
		size  int
		valid bool
	}{
		{0, true}, {8, true}, {20, true}, {32, true},
		{-1, false}, {1, false}, {7, false}, {33, false}, {99, false},
	}
	if minSqlEditorFontSize != 8 || maxSqlEditorFontSize != 32 {
		t.Fatalf("khoảng = %d..%d, muốn 8..32", minSqlEditorFontSize, maxSqlEditorFontSize)
	}
	for _, tc := range cases {
		s := defaultSettings()
		s.SqlEditorFontSize = tc.size
		want := tc.size
		if !tc.valid {
			want = 0
		}
		if got := sanitize(s).SqlEditorFontSize; got != want {
			t.Errorf("sanitize(%d) = %d, muốn %d", tc.size, got, want)
		}
		if err := validate(s); (err == nil) != tc.valid {
			t.Errorf("validate(%d) = %v, muốn hợp lệ = %v", tc.size, err, tc.valid)
		}
	}
}

func TestSetSqlEditorFontSizeAction(t *testing.T) {
	t.Run("chỉ đổi một trường", func(t *testing.T) {
		m, path := newTestModule(t)
		writeSettingsFile(t, path, `{"theme":"dark","font":"nunito","language":"ja","size":"small",`+
			`"launchOnStartup":true,"autoUpdate":false,"betaUpdate":true}`)

		if err := m.setting.setSqlEditorFontSize(20); err != nil {
			t.Fatal(err)
		}

		want := models.AppSettings{
			Theme: "dark", Font: "nunito", Language: "ja", Size: "small",
			LaunchOnStartup: true, BetaUpdate: true, SqlEditorFontSize: 20,
		}
		if got := readSettingsFile(t, path); got != want {
			t.Fatalf("file = %+v, muốn %+v", got, want)
		}
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Contains(data, []byte(`"sqlEditorFontSize": 20`)) {
			t.Fatalf("thiếu key sqlEditorFontSize: %s", data)
		}
	})

	t.Run("0 bỏ khỏi file", func(t *testing.T) {
		m, path := newTestModule(t)
		for _, size := range []int{20, 0} {
			if err := m.setting.setSqlEditorFontSize(size); err != nil {
				t.Fatal(err)
			}
		}
		data, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if bytes.Contains(data, []byte("sqlEditorFontSize")) {
			t.Fatalf("file còn sqlEditorFontSize: %s", data)
		}
	})

	for name, content := range map[string]string{"chưa có file": "", "file hỏng": `{"theme":`} {
		t.Run(name, func(t *testing.T) {
			m, path := newTestModule(t)
			if content != "" {
				writeSettingsFile(t, path, content)
			}

			if err := m.setting.setSqlEditorFontSize(20); err != nil {
				t.Fatal(err)
			}

			want := defaultSettings()
			want.SqlEditorFontSize = 20
			if got := readSettingsFile(t, path); got != want {
				t.Fatalf("file = %+v, muốn %+v", got, want)
			}
		})
	}

	t.Run("lỗi đọc", func(t *testing.T) {
		m, path := newTestModule(t)
		if err := os.Mkdir(path, 0o700); err != nil {
			t.Fatal(err)
		}
		if err := m.setting.setSqlEditorFontSize(20); err == nil {
			t.Fatal("muốn lỗi")
		}
	})

	// Lưu Settings chạy xen kẽ không được làm mất cỡ chữ vừa ghi.
	t.Run("song song với save", func(t *testing.T) {
		m, _ := newTestModule(t)
		done := make(chan struct{})
		stop := make(chan struct{})
		go func() {
			defer close(done)
			for {
				select {
				case <-stop:
					return
				default:
				}
				if _, _, err := m.setting.save(defaultSettings()); err != nil {
					t.Error(err)
					return
				}
			}
		}()
		defer func() {
			close(stop)
			<-done
		}()

		for size := 8; size <= 32; size++ {
			if err := m.setting.setSqlEditorFontSize(size); err != nil {
				t.Fatal(err)
			}
			got, err := m.setting.get()
			if err != nil {
				t.Fatal(err)
			}
			if got.SqlEditorFontSize != size {
				t.Fatalf("cỡ = %d, muốn %d", got.SqlEditorFontSize, size)
			}
		}
	})
}
