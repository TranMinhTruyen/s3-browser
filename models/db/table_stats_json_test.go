package db

import (
	"encoding/json"
	"testing"
)

// B1 step 1: field names of the contract, unknown values as null; the native JSON wins when it is set.
func TestTableStatsOutputMarshalJSON(t *testing.T) {
	rows, size, comment := int64(120345), int64(18874368), "Đơn hàng"
	const typed = `{"tables":[{"schema":"public","name":"orders","rows":120345,"bytes":18874368,` +
		`"comment":"Đơn hàng"},` +
		`{"schema":"public","name":"tmp","rows":null,"bytes":null,"comment":null}]}`
	output := TableStatsOutput{Tables: []TableStat{
		{Schema: "public", Name: "orders", Rows: &rows, Bytes: &size, Comment: &comment},
		{Schema: "public", Name: "tmp"},
	}}
	cases := []struct {
		name   string
		output TableStatsOutput
		want   string
	}{
		{"typed fields", output, typed},
		{"native JSON", output.WithRaw(json.RawMessage(`{"tables":[]}`)), `{"tables":[]}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got, err := json.Marshal(tc.output); err != nil || string(got) != tc.want {
				t.Errorf("JSON = %s (%v), want %s", got, err, tc.want)
			}
		})
	}
}
