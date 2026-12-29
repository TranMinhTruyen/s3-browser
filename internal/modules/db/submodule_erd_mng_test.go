package db

import (
	"S3Browser/models"
	"io"
	"log/slog"
	"slices"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// RG-B1-01: OpenErd queues the request (opening the window the first time, focusing it the second) and
// TakeErdRequests returns the queue in order once, then an empty list that is not nil.
func TestRGB101OpenErdAndTakeErdRequestsAreUnchanged(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	mod := NewModule(application.New(application.Options{}), logger, nil, nil)
	t.Cleanup(mod.CloseErd)

	empty := mod.TakeErdRequests()
	checkOutput(t, empty, true)
	if empty.Body == nil || len(empty.Body) != 0 {
		t.Fatalf("body = %#v, want an empty list", empty.Body)
	}

	want := []models.ErdRequest{
		{ProfileId: "p1", ProfileName: "pg", Provider: providerPostgres, Database: "app", Schema: "public"},
		{ProfileId: "p2", ProfileName: "lite", Provider: providerSqlite, Schema: "main"},
	}
	for i, request := range want {
		out := mod.OpenErd(models.OpenErdInput{Request: request, Dark: i == 0})
		checkOutput(t, out, true)
		if !out.Body {
			t.Errorf("open %d: body = false", i)
		}
	}

	got := mod.TakeErdRequests()
	checkOutput(t, got, true)
	if !slices.Equal(got.Body, want) {
		t.Errorf("body = %+v, want %+v", got.Body, want)
	}
	if again := mod.TakeErdRequests(); again.Body == nil || len(again.Body) != 0 {
		t.Errorf("second take = %#v, want an empty list", again.Body)
	}
}
