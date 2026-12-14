//go:build !wailsgen

package db

import "encoding/json"

// Bỏ qua khi chạy với tag wailsgen, xem query_output_json.go.
type schemaMetadataOutputPlain SchemaMetadataOutput

// MarshalJSON trả về JSON được chuyển tiếp hoặc các trường có kiểu nếu không có JSON đó.
func (o SchemaMetadataOutput) MarshalJSON() ([]byte, error) {
	if o.raw != nil {
		return o.raw, nil
	}
	return json.Marshal(schemaMetadataOutputPlain(o))
}
