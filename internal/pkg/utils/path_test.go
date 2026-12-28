package utils

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// RG-B1-04: kết quả như hàm cũ trong module profile.
func TestSafeFileName(t *testing.T) {
	tests := []struct{ name, in, want string }{
		{"có dấu tiếng Việt", "Kết nối thử", "ket_noi_thu"},
		{"chữ Đ", "Đường Dẫn", "duong_dan"},
		{"ký tự phân cách gộp lại", "A/B:C  D", "a_b_c_d"},
		{"bỏ _ ở đầu và cuối", "  --x--  ", "x"},
		{"chỉ có chữ không có dạng ASCII", "日本語", "profile"},
		{"rỗng", "", "profile"},
		{"tên thiết bị CON", "CON", "con_"},
		{"tên thiết bị com1", "Com1", "com1_"},
		{"tên thiết bị nul", "nul", "nul_"},
		{"tên chứa con không phải thiết bị", "concert", "concert"},
		{"100 ký tự", strings.Repeat("a", 100), strings.Repeat("a", 100)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := SafeFileName(tt.in); got != tt.want {
				t.Errorf("SafeFileName(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}

func TestIsUnsafePath(t *testing.T) {
	tests := []struct {
		path string
		want bool
	}{
		{`\\host\share\f.pem`, true},
		{`//host/share/f.pem`, true},
		{`\\?\C:\f.pem`, true},
		{`\\.\COM1`, true},
		{`\??\C:\f.pem`, true},
		{`/??/C:/f.pem`, true},
		{`C:\dir\f.pem`, false},
		{`rel/path/f.pem`, false},
		{`~/f.pem`, false},
		{``, false},
	}
	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			if got := IsUnsafePath(tt.path); got != tt.want {
				t.Errorf("IsUnsafePath(%q) = %v, want %v", tt.path, got, tt.want)
			}
		})
	}
}

func TestExpandHome(t *testing.T) {
	home, err := os.UserHomeDir()
	if err != nil {
		t.Skip("không có thư mục home")
	}
	tests := []struct{ in, want string }{
		{"~", home},
		{"~/x/y.pem", filepath.Join(home, "x/y.pem")},
		{`~\x.pem`, filepath.Join(home, "x.pem")},
		{"~user/x", "~user/x"},
		{"a~/x", "a~/x"},
		{"/abs/x", "/abs/x"},
		{"", ""},
	}
	if runtime.GOOS == "windows" {
		tests = append(tests, struct{ in, want string }{`C:\x`, `C:\x`})
	}
	for _, tt := range tests {
		t.Run(tt.in, func(t *testing.T) {
			if got := ExpandHome(tt.in); got != tt.want {
				t.Errorf("ExpandHome(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}
