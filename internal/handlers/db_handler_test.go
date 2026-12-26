package handlers

import (
	"S3Browser/internal/modules/db"
	"S3Browser/models"
	"io"
	"log/slog"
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
