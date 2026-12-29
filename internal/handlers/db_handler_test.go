package handlers

import (
	"S3Browser/internal/modules/db"
	"S3Browser/internal/pkg/cnst"
	dbpkg "S3Browser/internal/pkg/db"
	"S3Browser/models"
	"context"
	"database/sql"
	"io"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// CancelDbRequest always succeeds without a message, whatever the id.
func TestDbHandlerCancelDbRequest(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := NewDbHandler(db.NewModule(application.New(application.Options{}), logger, nil, nil))

	for _, tc := range []struct{ name, requestId string }{
		{"unknown id", "r1"},
		{"same id again", "r1"},
		{"empty id", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			out := h.CancelDbRequest(models.CancelDbRequestInput{RequestId: tc.requestId})

			if !out.Result || len(out.MessageList) != 0 {
				t.Errorf("output = %+v, want Result true without messages", out)
			}
		})
	}
}

// newUnconnectedDbHandler builds the handler on a temporary application database: no profile is connected, so every
// call on a profile stops before the native library.
func newUnconnectedDbHandler(t *testing.T) *DbHandler {
	t.Helper()
	sqlDB, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "data.db"))
	if err != nil {
		t.Fatal(err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := dbpkg.RunMigrations(context.Background(), sqlDB); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return NewDbHandler(db.NewModule(application.New(application.Options{}), logger, sqlDB, nil))
}

// wantNotConnected checks the answer of a call on the profile "nope" that is not connected.
func wantNotConnected(t *testing.T, result bool, messages []models.Message) {
	t.Helper()
	if result || len(messages) != 1 || messages[0].MessageType != cnst.MessageTypeError ||
		messages[0].MessageCode != db.DBE014 || messages[0].Params["name"] != "nope" {
		t.Errorf("result = %v, messages = %+v, want DBE014 for nope", result, messages)
	}
}

// RG-B1-01: both handlers still answer DBE014 for a profile that is not connected.
func TestRGB101DbHandlerTableCallsNotConnected(t *testing.T) {
	h := newUnconnectedDbHandler(t)

	info := h.GetTableInfo(context.Background(), models.TableInfoInput{ProfileId: "nope", Table: "orders"})
	wantNotConnected(t, info.Result, info.MessageList)

	metadata := h.GetSchemaMetadata(context.Background(), models.SchemaMetadataInput{ProfileId: "nope"})
	wantNotConnected(t, metadata.Result, metadata.MessageList)
}

// B1 step 5: the new handlers forward to the module.
func TestDbHandlerTableStatsNotConnected(t *testing.T) {
	h := newUnconnectedDbHandler(t)

	stats := h.ListTableStats(context.Background(), models.TableStatsInput{ProfileId: "nope"})
	wantNotConnected(t, stats.Result, stats.MessageList)

	count := h.CountTableRows(context.Background(),
		models.CountTableRowsInput{ProfileId: "nope", TabId: "objects", Table: "orders"})
	wantNotConnected(t, count.Result, count.MessageList)
}
