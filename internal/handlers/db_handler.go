package handlers

import (
	"S3Browser/internal/modules/db"
	"S3Browser/models"
	"context"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// DbHandler là service Wails cho chế độ SQL: hồ sơ cơ sở dữ liệu, kết nối và truy vấn.
type DbHandler struct {
	db *db.Module
}

// NewDbHandler tạo handler cơ sở dữ liệu.
func NewDbHandler(db *db.Module) *DbHandler {
	return &DbHandler{
		db: db,
	}
}

// GetAllDbProfile liệt kê các hồ sơ cơ sở dữ liệu đã lưu và id các hồ sơ đang kết nối.
func (h *DbHandler) GetAllDbProfile() models.Output[models.GetAllDbProfileOutput] {
	return h.db.GetAllDbProfile()
}

// CreateDbProfile lưu hồ sơ cơ sở dữ liệu mới.
func (h *DbHandler) CreateDbProfile(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	return h.db.CreateDbProfile(input)
}

// UpdateDbProfileById cập nhật hồ sơ cơ sở dữ liệu.
func (h *DbHandler) UpdateDbProfileById(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	return h.db.UpdateDbProfileById(input)
}

// DeleteDbProfileById xóa hồ sơ cơ sở dữ liệu và đóng các kết nối tương ứng.
func (h *DbHandler) DeleteDbProfileById(input models.DbProfileInput) models.Output[bool] {
	return h.db.DeleteDbProfileById(input)
}

// ChooseDbFile mở hộp thoại của hệ điều hành để chọn file SQLite.
func (h *DbHandler) ChooseDbFile() models.Output[string] {
	return h.db.ChooseDbFile()
}

// ExportDbProfile mở hộp thoại lưu rồi ghi hồ sơ cơ sở dữ liệu ra file JSON.
func (h *DbHandler) ExportDbProfile(input models.ExportProfileInput) models.Output[string] {
	return h.db.ExportDbProfile(input)
}

// ChooseDbImportFile mở hộp thoại chọn file hồ sơ cơ sở dữ liệu để nhập.
func (h *DbHandler) ChooseDbImportFile() models.Output[models.ImportFileOutput] {
	return h.db.ChooseDbImportFile()
}

// ImportDbProfile tạo hồ sơ cơ sở dữ liệu mới từ file đã chọn.
func (h *DbHandler) ImportDbProfile(input models.ImportProfileInput) models.Output[models.DbProfileOutput] {
	return h.db.ImportDbProfile(input)
}

// ConnectDb mở kết nối chính của hồ sơ đã lưu.
func (h *DbHandler) ConnectDb(ctx context.Context, input models.DbProfileRefInput) models.Output[bool] {
	return h.db.ConnectDb(ctx, input)
}

// ConnectDbWithInput kết nối bằng dữ liệu nhập trong modal Connect.
func (h *DbHandler) ConnectDbWithInput(
	ctx context.Context,
	input models.ConnectDbInput,
) models.Output[models.DbProfileOutput] {
	return h.db.ConnectDbWithInput(ctx, input)
}

// TestDbConnection thử kết nối bằng dữ liệu nhập trong modal Connect.
func (h *DbHandler) TestDbConnection(ctx context.Context, input models.ConnectDbInput) models.Output[bool] {
	return h.db.TestDbConnection(ctx, input)
}

// DisconnectDb đóng mọi kết nối của một hồ sơ.
func (h *DbHandler) DisconnectDb(input models.DbProfileRefInput) models.Output[bool] {
	return h.db.DisconnectDb(input)
}

// ListDatabases liệt kê database trên server của hồ sơ postgres đã kết nối.
func (h *DbHandler) ListDatabases(
	ctx context.Context,
	input models.DbProfileRefInput,
) models.Output[models.ListDatabasesOutput] {
	return h.db.ListDatabases(ctx, input)
}

// OpenDatabase mở kết nối riêng tới một database của hồ sơ postgres.
func (h *DbHandler) OpenDatabase(ctx context.Context, input models.DbProfileRefInput) models.Output[bool] {
	return h.db.OpenDatabase(ctx, input)
}

// CloseDatabase đóng kết nối của một database và các kết nối tab của nó.
func (h *DbHandler) CloseDatabase(input models.DbProfileRefInput) models.Output[bool] {
	return h.db.CloseDatabase(input)
}

// GetSchemaTree đọc cây đối tượng của hồ sơ đã kết nối.
func (h *DbHandler) GetSchemaTree(
	ctx context.Context,
	input models.DbProfileRefInput,
) models.Output[models.SchemaTreeOutput] {
	return h.db.GetSchemaTree(ctx, input)
}

// GetTableInfo đọc cấu trúc của bảng.
func (h *DbHandler) GetTableInfo(
	ctx context.Context,
	input models.TableInfoInput,
) models.Output[models.TableInfoOutput] {
	return h.db.GetTableInfo(ctx, input)
}

// CreateForeignKey tạo khóa ngoại trên database đã mở; input.DryRun chỉ trả câu lệnh, không chạy.
func (h *DbHandler) CreateForeignKey(
	ctx context.Context,
	input models.CreateForeignKeyInput,
) models.Output[models.CreateForeignKeyOutput] {
	return h.db.CreateForeignKey(ctx, input)
}

// OpenErd mở cửa sổ ERD (hoặc đưa cửa sổ đang mở lên trước) và đưa yêu cầu vào hàng chờ của cửa sổ đó.
func (h *DbHandler) OpenErd(input models.OpenErdInput) models.Output[bool] {
	return h.db.OpenErd(input)
}

// TakeErdRequests lấy và xóa các yêu cầu mở ERD đang chờ, theo thứ tự đã gửi.
func (h *DbHandler) TakeErdRequests() models.Output[[]models.ErdRequest] {
	return h.db.TakeErdRequests()
}

// HasErdRust cho biết exe ERD viết bằng Rust có nằm cạnh exe của app hay không.
func (h *DbHandler) HasErdRust() models.Output[bool] {
	return h.db.HasErdRust()
}

// OpenErdRust mở một cửa sổ ERD Rust mới (process riêng) cho schema trong input.
func (h *DbHandler) OpenErdRust(ctx context.Context, input models.OpenErdInput) models.Output[bool] {
	return h.db.OpenErdRust(ctx, input)
}

// CloseErd là listener WindowClosing của cửa sổ chính, không phải API frontend:
// wails:ignore ngăn hàm này xuất hiện trong binding được sinh tự động.
//
//wails:ignore
func (h *DbHandler) CloseErd() {
	h.db.CloseErd()
}

// GetSchemaMetadata đọc schema, bảng, cột và khóa ngoại của database đã mở (Redis: danh sách lệnh) cho editor.
func (h *DbHandler) GetSchemaMetadata(
	ctx context.Context,
	input models.SchemaMetadataInput,
) models.Output[models.SchemaMetadataOutput] {
	return h.db.GetSchemaMetadata(ctx, input)
}

// ListTableStats đọc thống kê mọi bảng của database đã mở cho tab Objects.
func (h *DbHandler) ListTableStats(
	ctx context.Context,
	input models.TableStatsInput,
) models.Output[models.TableStatsOutput] {
	return h.db.ListTableStats(ctx, input)
}

// CountTableRows đếm chính xác số dòng của một bảng.
func (h *DbHandler) CountTableRows(ctx context.Context, input models.CountTableRowsInput) models.Output[int64] {
	return h.db.CountTableRows(ctx, input)
}

// ExecuteSql chạy các câu lệnh SQL trên kết nối của tab.
func (h *DbHandler) ExecuteSql(
	ctx context.Context,
	input models.ExecuteSqlInput,
) models.Output[models.ExecuteSqlOutput] {
	return h.db.ExecuteSql(ctx, input)
}

// OpenTableRows đọc trang đầu tiên của các hàng trong bảng.
func (h *DbHandler) OpenTableRows(
	ctx context.Context,
	input models.OpenTableRowsInput,
) models.Output[models.StatementResult] {
	return h.db.OpenTableRows(ctx, input)
}

// CommitTableChanges ghi các thay đổi đang chờ của bảng trên kết nối của tab.
func (h *DbHandler) CommitTableChanges(
	ctx context.Context,
	input models.CommitTableChangesInput,
) models.Output[models.CommitTableChangesOutput] {
	return h.db.CommitTableChanges(ctx, input)
}

// FetchRows tải trang tiếp theo của cursor thuộc tab.
func (h *DbHandler) FetchRows(ctx context.Context, input models.FetchRowsInput) models.Output[models.FetchRowsOutput] {
	return h.db.FetchRows(ctx, input)
}

// CancelDbRequest huỷ thao tác SQL theo requestId; trả về ngay, không chờ thao tác dừng.
func (h *DbHandler) CancelDbRequest(input models.CancelDbRequestInput) models.Output[bool] {
	return h.db.CancelDbRequest(input)
}

// CloseDbTab đóng kết nối của tab.
func (h *DbHandler) CloseDbTab(input models.CloseDbTabInput) models.Output[bool] {
	return h.db.CloseDbTab(input)
}

// ChooseSqlFiles mở hộp thoại chọn các file query; Body nil nếu người dùng hủy.
func (h *DbHandler) ChooseSqlFiles(input models.ChooseSqlFilesInput) models.Output[[]string] {
	return h.db.ChooseSqlFiles(input)
}

// ChooseSqlSavePath mở hộp thoại lưu file query; Body rỗng nếu người dùng hủy.
func (h *DbHandler) ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string] {
	return h.db.ChooseSqlSavePath(input)
}

// ReadSqlFile đọc và giải mã một file .sql.
func (h *DbHandler) ReadSqlFile(input models.ReadSqlFileInput) models.Output[models.ReadSqlFileOutput] {
	return h.db.ReadSqlFile(input)
}

// SaveSqlFile ghi nội dung xuống file .sql.
func (h *DbHandler) SaveSqlFile(input models.SaveSqlFileInput) models.Output[models.SaveSqlFileOutput] {
	return h.db.SaveSqlFile(input)
}

// StatSqlFiles kiểm tra các file .sql còn tồn tại hay không.
func (h *DbHandler) StatSqlFiles(input models.StatSqlFilesInput) models.Output[models.StatSqlFilesOutput] {
	return h.db.StatSqlFiles(input)
}

// SqlFilesDropped là listener WindowFilesDropped của cửa sổ chính, không phải API frontend:
// wails:ignore ngăn hàm này xuất hiện trong binding được sinh tự động.
//
//wails:ignore
func (h *DbHandler) SqlFilesDropped(event *application.WindowEvent) {
	h.db.HandleSqlFilesDropped(event)
}
