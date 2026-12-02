//go:build !wailsgen

package db

import "encoding/json"

// readSqlFileOutputPlain không có phương thức nên marshal nó không gọi lại MarshalJSON (xem query_output_json.go).
type readSqlFileOutputPlain ReadSqlFileOutput

// MarshalJSON trả về JSON được chuyển tiếp hoặc các trường có kiểu nếu không có JSON đó.
func (o ReadSqlFileOutput) MarshalJSON() ([]byte, error) {
	if o.raw != nil {
		return o.raw, nil
	}
	return json.Marshal(readSqlFileOutputPlain(o))
}
