//go:build !wailsgen

package db

import "encoding/json"

// Bỏ qua khi chạy với tag wailsgen, xem query_output_json.go.
type tableStatsOutputPlain TableStatsOutput

// MarshalJSON trả về JSON được chuyển tiếp hoặc các trường có kiểu nếu không có JSON đó.
func (o TableStatsOutput) MarshalJSON() ([]byte, error) {
	if o.raw != nil {
		return o.raw, nil
	}
	return json.Marshal(tableStatsOutputPlain(o))
}
