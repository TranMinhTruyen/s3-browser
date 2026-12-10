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

// dropKindSql là data-drop-kind của vùng nhận file query ở chế độ SQL.
const dropKindSql = "sql"

// queryFileGroup là một nhóm file query: nhãn và mẫu của bộ lọc hộp thoại, đuôi tự thêm khi lưu.
type queryFileGroup struct{ label, pattern, ext string }

var queryFileGroups = map[string]queryFileGroup{
	"sql":     {"SQL files", "*.sql", ".sql"},
	"mongodb": {"MongoDB files", "*.js;*.mongodb", ".js"},
	"redis":   {"Redis files", "*.redis;*.txt", ".redis"},
}

const (
	allQueryLabel   = "All query files"
	allQueryPattern = "*.sql;*.js;*.mongodb;*.redis;*.txt"
)

// queryExts là các đuôi được nhận khi mở và thả file.
var queryExts = []string{".sql", ".js", ".mongodb", ".redis", ".txt"}

// groupOf trả về nhóm theo tên; tên lạ hoặc rỗng thì dùng nhóm sql.
func groupOf(name string) queryFileGroup {
	if g, ok := queryFileGroups[name]; ok {
		return g
	}
	return queryFileGroups["sql"]
}

// labelOr trả về label, rỗng thì dùng fallback.
func labelOr(label, fallback string) string {
	if label == "" {
		return fallback
	}
	return label
}

// withDefaultExt thêm đuôi của nhóm khi path chưa có đuôi; đuôi nào đã có đều giữ nguyên.
func withDefaultExt(path string, g queryFileGroup) string {
	if path != "" && filepath.Ext(path) == "" {
		return path + g.ext
	}
	return path
}

// isQueryFile báo path có đuôi file query, không phân biệt hoa thường.
func isQueryFile(path string) bool {
	ext := filepath.Ext(path)
	return slices.ContainsFunc(queryExts, func(e string) bool { return strings.EqualFold(ext, e) })
}

// submoduleSqlFileMng mở, lưu file query qua s3b_file.dll và nhận file thả vào cửa sổ.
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

// chooseFiles mở hộp thoại chọn nhiều file query (bộ lọc mặc định là tất cả);
// hộp thoại chặn cho đến khi đóng nên không đặt timeout.
func (m *submoduleSqlFileMng) chooseFiles(input models.ChooseSqlFilesInput) models.Output[[]string] {
	output := models.NewOutput[[]string]()

	sql, mongo, redis := queryFileGroups["sql"], queryFileGroups["mongodb"], queryFileGroups["redis"]
	dialog := m.app.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false)
	dialog.AddFilter(labelOr(input.AllLabel, allQueryLabel), allQueryPattern)
	dialog.AddFilter(labelOr(input.SqlLabel, sql.label), sql.pattern)
	dialog.AddFilter(labelOr(input.MongoLabel, mongo.label), mongo.pattern)
	dialog.AddFilter(labelOr(input.RedisLabel, redis.label), redis.pattern)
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

// chooseSavePath mở hộp thoại lưu file query theo nhóm; Body rỗng nếu người dùng hủy.
func (m *submoduleSqlFileMng) chooseSavePath(input models.ChooseSqlSavePathInput) models.Output[string] {
	output := models.NewOutput[string]()

	g := groupOf(input.Group)
	dialog := m.app.Dialog.SaveFile().SetFilename(input.FileName)
	dialog.AddFilter(labelOr(input.FilterLabel, g.label), g.pattern)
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

	output.Body = withDefaultExt(path, g)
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

// buildSqlFilesDropped giữ các đường dẫn file query và đếm phần còn lại; không đọc đĩa.
func buildSqlFilesDropped(dropped []string) models.SqlFilesDroppedOutput {
	out := models.SqlFilesDroppedOutput{Paths: []string{}}
	for _, p := range dropped {
		if isQueryFile(p) {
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
