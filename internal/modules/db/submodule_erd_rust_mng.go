package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/models"
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"path/filepath"
)

// erdRustExe là exe ERD viết bằng Rust, được đặt cạnh exe của app; không nằm trong bản cài.
const erdRustExe = "erd-gpui-trial.exe"

// submoduleErdRustMng mở ERD Rust thành process riêng: không giữ danh sách process và process không theo vòng đời app.
type submoduleErdRustMng struct {
	logger  *slog.Logger
	connMng *submoduleConnMng

	// Thay được trong test.
	exePath func() (string, error)
	start   func(exe string, args []string, stdin []byte) error
}

func newSubmoduleErdRustMng(logger *slog.Logger, connMng *submoduleConnMng) *submoduleErdRustMng {
	log := logger.With("submodules", "erd_rust")
	return &submoduleErdRustMng{
		logger:  log,
		connMng: connMng,
		exePath: func() (string, error) {
			exe, err := os.Executable()
			if err != nil {
				return "", err
			}
			return filepath.Join(filepath.Dir(exe), erdRustExe), nil
		},
		start: func(exe string, args []string, stdin []byte) error {
			return startErdRust(log, exe, args, stdin)
		},
	}
}

// findExe trả đường dẫn exe ERD Rust; false nếu đường dẫn đó không phải file thường.
func (m *submoduleErdRustMng) findExe() (string, bool) {
	path, err := m.exePath()
	if err != nil {
		return "", false
	}
	info, err := os.Stat(path)
	return path, err == nil && info.Mode().IsRegular()
}

func (m *submoduleErdRustMng) hasErdRust() models.Output[bool] {
	output := models.NewOutput[bool]()
	_, output.Body = m.findExe()
	return output
}

// openErdRust đọc metadata của schema rồi chuyển nguyên JSON qua stdin cho một process ERD Rust mới.
func (m *submoduleErdRustMng) openErdRust(ctx context.Context, input models.OpenErdInput) models.Output[bool] {
	output := models.NewOutput[bool]()
	failed := models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE034, "")

	exe, ok := m.findExe()
	if !ok {
		return output.ThrowError(failed)
	}

	request := input.Request
	metadata := m.connMng.schemaMetadata(ctx, models.SchemaMetadataInput{
		ProfileId: request.ProfileId,
		Database:  request.Database,
		Schema:    request.Schema,
	})
	if !metadata.Result {
		return output.ThrowError(metadata.MessageList...)
	}

	theme := "light"
	if input.Dark {
		theme = "dark"
	}

	stdin, err := json.Marshal(metadata.Body)
	if err == nil {
		err = m.start(exe, []string{"--schema-stdin", request.Schema, "--theme", theme, "--size", "medium"}, stdin)
	}
	if err != nil {
		m.logger.Error("open rust erd failed", "error", err, "profileId", request.ProfileId)
		return output.ThrowError(failed)
	}

	output.Body = true
	return output
}
