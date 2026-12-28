package utils

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestProfileFileConstants(t *testing.T) {
	if MinExportPasswordLen != 8 || MaxImportFileSize != 1<<20 {
		t.Errorf("MinExportPasswordLen=%d MaxImportFileSize=%d", MinExportPasswordLen, MaxImportFileSize)
	}
}

// RG-B1-04: kết quả như uniqueName cũ (maxRunes = 100 của tên hồ sơ).
func TestUniqueName(t *testing.T) {
	set := func(names ...string) map[string]struct{} {
		m := map[string]struct{}{}
		for _, n := range names {
			m[n] = struct{}{}
		}
		return m
	}
	long := strings.Repeat("a", 100)
	longMulti := strings.Repeat("ế", 100)
	tests := []struct {
		name  string
		in    string
		taken map[string]struct{}
		want  string
	}{
		{"chưa dùng", "Orders", set("Other"), "Orders"},
		{"taken nil", "Orders", nil, "Orders"},
		{"trùng", "Orders", set("Orders"), "Orders (2)"},
		{"trùng và (2) đã dùng", "Orders", set("Orders", "Orders (2)"), "Orders (3)"},
		{"bỏ qua khoảng trống", "Orders", set("Orders", "Orders (2)", "Orders (4)"), "Orders (3)"},
		{"100 ký tự bị cắt cho vừa", long, set(long), strings.Repeat("a", 96) + " (2)"},
		{"100 ký tự, (2) đã dùng", long, set(long, strings.Repeat("a", 96)+" (2)"), strings.Repeat("a", 96) + " (3)"},
		{"cắt theo ký tự, không cắt byte", longMulti, set(longMulti), strings.Repeat("ế", 96) + " (2)"},
		{"tên rỗng", "", set(""), " (2)"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := UniqueName(tt.in, tt.taken, 100)
			if got != tt.want {
				t.Errorf("UniqueName = %q, want %q", got, tt.want)
			}
			if n := len([]rune(got)); n > 100 {
				t.Errorf("dài %d ký tự, giới hạn 100", n)
			}
		})
	}
}

func TestUniqueNameMaxRunes(t *testing.T) {
	taken := map[string]struct{}{"abcdefghij": {}}
	if got := UniqueName("abcdefghij", taken, 10); got != "abcdef (2)" {
		t.Errorf("UniqueName = %q", got)
	}
}

func TestReadLimited(t *testing.T) {
	dir := t.TempDir()
	write := func(name string, size int) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, []byte(strings.Repeat("x", size)), 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	tests := []struct {
		name    string
		path    string
		max     int64
		wantLen int
		wantErr bool
	}{
		{"nhỏ hơn giới hạn", write("small", 5), 10, 5, false},
		{"đúng giới hạn", write("exact", 10), 10, 10, false},
		{"vượt giới hạn 1 byte", write("over", 11), 10, 0, true},
		{"file rỗng", write("empty", 0), 10, 0, false},
		{"không tồn tại", filepath.Join(dir, "none"), 10, 0, true},
		{"đúng 1 MiB", write("mib", MaxImportFileSize), MaxImportFileSize, MaxImportFileSize, false},
		{"hơn 1 MiB", write("mib1", MaxImportFileSize+1), MaxImportFileSize, 0, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			data, err := ReadLimited(tt.path, tt.max)
			if (err != nil) != tt.wantErr || len(data) != tt.wantLen {
				t.Errorf("len=%d err=%v, want len=%d err=%v", len(data), err, tt.wantLen, tt.wantErr)
			}
		})
	}
}

func TestWriteJSONFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "p.json")
	for _, content := range []string{`{"a":1}`, `{"b":2}`} { // lần hai ghi đè
		if err := WriteJSONFile(path, []byte(content)); err != nil {
			t.Fatal(err)
		}
		got, err := os.ReadFile(path)
		if err != nil || string(got) != content {
			t.Fatalf("got %q err=%v", got, err)
		}
	}
	if runtime.GOOS != "windows" {
		if st, _ := os.Stat(path); st.Mode().Perm() != 0o600 {
			t.Errorf("mode = %v, want 0600", st.Mode().Perm())
		}
	}
	if err := WriteJSONFile(filepath.Join(t.TempDir(), "no", "dir", "p.json"), []byte("{}")); err == nil {
		t.Error("thư mục không tồn tại phải trả lỗi")
	}
}
