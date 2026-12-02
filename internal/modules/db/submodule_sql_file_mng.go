package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"errors"
	"log/slog"
	"path/filepath"
	"slices"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Mã lỗi của s3b_file.dll.
const (
	codeFileNotFound = "fileNotFound"
	codeAccessDenied = "accessDenied"
	codeFileTooLarge = "fileTooLarge"
)

// dropKindSql là data-drop-kind của vùng nhận file .sql ở chế độ SQL.
const dropKindSql = "sql"

// submoduleSqlFileMng mở, lưu file .sql qua s3b_file.dll và nhận file thả vào cửa sổ.
type submoduleSqlFileMng struct {
	logger *slog.Logger
	app    *application.App
	native *submoduleNativeMng
}

func newSubmoduleSqlFileMng(
	app *application.App,
	logger *slog.Logger,
	native *submoduleNativeMng,
) *submoduleSqlFileMng {
	return &submoduleSqlFileMng{logger: logger.With("submodules", "sql_file"), app: app, native: native}
}

// sqlDropContext là phần context sự kiện cửa sổ Wails được dùng cho thao tác thả file.
type sqlDropContext interface {
	DropTargetDetails() *application.DropTargetDetails
	DroppedFiles() []string
}

// chooseFiles mở hộp thoại chọn nhiều file .sql; hộp thoại chặn cho đến khi đóng nên không đặt timeout.
func (m *submoduleSqlFileMng) chooseFiles() models.Output[[]string] {
	output := models.NewOutput[[]string]()

	dialog := m.app.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false)
	dialog.AddFilter("SQL files", "*.sql")
	if window := m.app.Window.Current(); window != nil {
		dialog.AttachToWindow(window)
	}

	paths, err := dialog.PromptForMultipleSelection()
	if utils.IsDialogCancelled(err) {
		return output
	}
	if err != nil {
		m.logger.Error("choose sql files error", "error", err)
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE013, err.Error()))
	}

	sortPaths(paths)
	output.Body = paths
	return output
}

// chooseSavePath mở hộp thoại lưu file .sql; Body rỗng nếu người dùng hủy.
func (m *submoduleSqlFileMng) chooseSavePath(input models.ChooseSqlSavePathInput) models.Output[string] {
	output := models.NewOutput[string]()

	dialog := m.app.Dialog.SaveFile().SetFilename(input.FileName)
	dialog.AddFilter("SQL files", "*.sql")
	if window := m.app.Window.Current(); window != nil {
		dialog.AttachToWindow(window)
	}

	path, err := dialog.PromptForSingleSelection()
	if utils.IsDialogCancelled(err) {
		return output
	}
	if err != nil {
		m.logger.Error("choose sql save path error", "error", err)
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE013, err.Error()))
	}
	if path != "" && filepath.Ext(path) == "" {
		path += ".sql"
	}

	output.Body = path
	return output
}

// readFile đọc file bằng s3b_file.dll và chuyển nguyên JSON kết quả, không giải mã lại nội dung file.
func (m *submoduleSqlFileMng) readFile(input models.ReadSqlFileInput) models.Output[models.ReadSqlFileOutput] {
	output := models.NewOutput[models.ReadSqlFileOutput]()

	raw, err := callNativeRaw(context.Background(), m.native, "readFile", input)
	if err != nil {
		return fileFail(m.logger, output, err, input.Path)
	}

	output.Body = models.ReadSqlFileOutput{}.WithRaw(raw)
	return output
}

// saveFile ghi file; conflict và unmappable là kết quả hợp lệ (Result=true), frontend xử lý theo Status.
func (m *submoduleSqlFileMng) saveFile(input models.SaveSqlFileInput) models.Output[models.SaveSqlFileOutput] {
	output := models.NewOutput[models.SaveSqlFileOutput]()

	res, err := callNative[models.SaveSqlFileOutput](context.Background(), m.native, "writeFile", input)
	if err != nil {
		return fileFail(m.logger, output, err, input.Path)
	}

	output.Body = res
	return output
}

// statFiles kiểm tra mọi đường dẫn trong một lời gọi; không có đường dẫn thì không nạp DLL.
func (m *submoduleSqlFileMng) statFiles(input models.StatSqlFilesInput) models.Output[models.StatSqlFilesOutput] {
	output := models.NewOutput[models.StatSqlFilesOutput]()
	if len(input.Paths) == 0 {
		output.Body = models.StatSqlFilesOutput{Files: []models.SqlFileStat{}}
		return output
	}

	res, err := callNative[models.StatSqlFilesOutput](context.Background(), m.native, "statFiles", input)
	if err != nil {
		return fileFail(m.logger, output, err, "")
	}

	output.Body = res
	return output
}

// fileFail kết thúc lời gọi s3b_file.dll thất bại: ánh xạ mã lỗi native sang DBE018-DBE022.
func fileFail[T any](logger *slog.Logger, output models.Output[T], err error, path string) models.Output[T] {
	logger.Error("sql file call failed", "error", err)

	var load *loadError
	var native *nativeError
	if errors.As(err, &load) {
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE022, err.Error()))
	}

	name := ""
	if path != "" {
		name = filepath.Base(path)
	}
	params := map[string]any{"name": name}
	if !errors.As(err, &native) {
		return output.ThrowError(models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, DBE021, err.Error(), params))
	}

	code := DBE021
	switch native.Code {
	case codeFileNotFound:
		code = DBE018
	case codeAccessDenied:
		code = DBE019
	case codeFileTooLarge:
		code = DBE020
	}
	return output.ThrowError(models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, code, native.Message, params))
}

// sortPaths sắp đường dẫn theo tên file không phân biệt hoa thường rồi theo đường dẫn để danh sách luôn ổn định.
func sortPaths(paths []string) {
	slices.SortFunc(paths, func(a, b string) int {
		byName := strings.Compare(strings.ToLower(filepath.Base(a)), strings.ToLower(filepath.Base(b)))
		if byName != 0 {
			return byName
		}
		return strings.Compare(a, b)
	})
}

// buildSqlFilesDropped giữ các đường dẫn đuôi .sql và đếm phần còn lại; không đọc đĩa.
func buildSqlFilesDropped(dropped []string) models.SqlFilesDroppedOutput {
	out := models.SqlFilesDroppedOutput{Paths: []string{}}
	for _, p := range dropped {
		if strings.EqualFold(filepath.Ext(p), ".sql") {
			out.Paths = append(out.Paths, p)
		} else {
			out.Skipped++
		}
	}
	sortPaths(out.Paths)
	return out
}

// dropOutput trả về payload nếu vùng nhận là vùng SQL và có ít nhất một mục được thả.
func (m *submoduleSqlFileMng) dropOutput(ctx sqlDropContext) (models.SqlFilesDroppedOutput, bool) {
	target := ctx.DropTargetDetails()
	if target == nil || target.Attributes["data-drop-kind"] != dropKindSql {
		return models.SqlFilesDroppedOutput{}, false
	}
	out := buildSqlFilesDropped(ctx.DroppedFiles())
	if len(out.Paths) == 0 && out.Skipped == 0 {
		return models.SqlFilesDroppedOutput{}, false
	}
	return out, true
}

// handleFilesDropped phát EventSqlFilesDropped khi file được thả vào vùng SQL; bỏ qua vùng khác.
func (m *submoduleSqlFileMng) handleFilesDropped(event *application.WindowEvent) {
	// Context là nil nếu sự kiện không xuất phát từ thao tác thả file thật.
	ctx := event.Context()
	if ctx == nil {
		return
	}
	if out, ok := m.dropOutput(ctx); ok {
		m.app.Event.Emit(EventSqlFilesDropped, out)
	}
}
