package utils

import (
	"S3Browser/internal/pkg/cnst"
	"os"
	"path/filepath"
	"strings"
	"unicode"
)

// SafeFileName chuyển tên hồ sơ thành tên file ASCII dạng snake_case (ví dụ "Kết nối thử" -> "ket_noi_thu").
// Chữ không có dạng ASCII bị bỏ qua; tên thiết bị Windows được thêm hậu tố "_". Hàm không bao giờ trả tên rỗng.
func SafeFileName(name string) string {
	var sb strings.Builder
	lastSep := true // true at the start so no leading "_"
	for _, r := range strings.ToLower(name) {
		if base, ok := cnst.ASCIIFolds[r]; ok {
			r = base
		}
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			sb.WriteRune(r)
			lastSep = false
		case r > unicode.MaxASCII && (unicode.IsLetter(r) || unicode.IsMark(r)):
			// Không có dạng ASCII: bỏ qua.
		case !lastSep:
			sb.WriteByte('_')
			lastSep = true
		}
	}
	result := strings.TrimRight(sb.String(), "_")
	if result == "" {
		return "profile"
	}
	if cnst.WindowsReservedNames[result] {
		return result + "_" // e.g. "con" -> "con_"
	}
	return result
}

// IsUnsafePath cho biết path có thể trỏ đến máy khác hoặc thiết bị hay không. Chỉ đường dẫn tương đối và đường dẫn ổ
// đĩa thông thường (X:\...) được xem là an toàn: không bao giờ stat đường dẫn UNC (\\host\share, //host/share), \\?\,
// \\.\ hoặc dạng NT \??\.
func IsUnsafePath(path string) bool {
	isSep := func(c byte) bool { return c == '\\' || c == '/' }
	if len(path) >= 2 && isSep(path[0]) && isSep(path[1]) ||
		strings.HasPrefix(path, `\??\`) || strings.HasPrefix(path, `/??/`) {
		return true
	}
	vol := filepath.VolumeName(path)
	return vol != "" && (len(vol) != 2 || vol[1] != ':')
}

// ExpandHome thay dấu "~" ở đầu bằng thư mục home của người dùng, giống bộ nạp thông tin xác thực AWS.
func ExpandHome(path string) string {
	if path == "~" || strings.HasPrefix(path, "~/") || strings.HasPrefix(path, `~\`) {
		if home, err := os.UserHomeDir(); err == nil {
			return filepath.Join(home, path[1:])
		}
	}
	return path
}
