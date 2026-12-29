// Package db xử lý chế độ SQL: hồ sơ cơ sở dữ liệu đã lưu, kết nối đến engine cơ sở dữ liệu native
// (s3b_db.dll, được nạp không dùng cgo) và các truy vấn frontend gửi qua những kết nối đó.
package db

import (
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"database/sql"
	"log/slog"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

var (
	// DBE001 - Yêu cầu gửi đến engine cơ sở dữ liệu không hợp lệ.
	DBE001 = "DBE001"

	// DBE002 - Không thể mở file cơ sở dữ liệu {path}.
	DBE002 = "DBE002"

	// DBE003 - File không phải cơ sở dữ liệu SQLite.
	DBE003 = "DBE003"

	// DBE004 - Kết nối đã đóng. Hãy kết nối lại.
	DBE004 = "DBE004"

	// DBE005 - Kết quả không còn khả dụng. Hãy chạy lại truy vấn.
	DBE005 = "DBE005"

	// DBE006 - Lỗi SQL (chi tiết là lỗi từ engine; hiển thị cùng kết quả, không hiện dưới dạng toast).
	DBE006 = "DBE006"

	// DBE007 - Bảng [{name}] không tồn tại.
	DBE007 = "DBE007"

	// DBE008 - Lỗi engine cơ sở dữ liệu.
	DBE008 = "DBE008"

	// DBE009 - Không thể nạp engine cơ sở dữ liệu (s3b_db.dll).
	DBE009 = "DBE009"

	// DBE010 - Không thể lưu hồ sơ cơ sở dữ liệu [{name}].
	DBE010 = "DBE010"

	// DBE011 - Không thể xóa hồ sơ cơ sở dữ liệu [{name}].
	DBE011 = "DBE011"

	// DBE012 - Không thể tải danh sách hồ sơ cơ sở dữ liệu.
	DBE012 = "DBE012"

	// DBE013 - Không thể mở hộp thoại chọn file.
	DBE013 = "DBE013"

	// DBE014 - Hồ sơ [{name}] chưa được kết nối.
	DBE014 = "DBE014"

	// DBE015 - Thao tác đã hết thời gian chờ sau {timeout}.
	DBE015 = "DBE015"

	// DBE016 - Không thể kết nối đến database [{database}] trên {host}:{port}.
	DBE016 = "DBE016"

	// DBE017 - Database [{database}] chưa được mở.
	DBE017 = "DBE017"

	// DBE018 - File [{name}] không tồn tại.
	DBE018 = "DBE018"

	// DBE019 - Không có quyền truy cập file [{name}].
	DBE019 = "DBE019"

	// DBE020 - File [{name}] lớn hơn 10 MB nên không thể mở.
	DBE020 = "DBE020"

	// DBE021 - Không thể đọc hoặc ghi file [{name}].
	DBE021 = "DBE021"

	// DBE022 - Không thể nạp engine đọc/ghi file (s3b_file.dll).
	DBE022 = "DBE022"

	// DBE023 - Hồ sơ ở chế độ chỉ đọc nên không thể ghi thay đổi.
	DBE023 = "DBE023"

	// DBE024 - Không thể sửa hàng [{key}]: {detail}
	DBE024 = "DBE024"

	// DBE025 - Không thể thêm hàng [{key}]: {detail}
	DBE025 = "DBE025"

	// DBE026 - Không thể xóa hàng [{key}]: {detail}
	DBE026 = "DBE026"

	// DBE027 - Không thể xuất hồ sơ [{name}].
	DBE027 = "DBE027"

	// DBE028 - Không thể đọc file hồ sơ (có thể lớn hơn 1 MiB).
	DBE028 = "DBE028"

	// DBE029 - File không phải file hồ sơ cơ sở dữ liệu hợp lệ của S3Browser.
	DBE029 = "DBE029"

	// DBE030 - Phiên bản {version} của file hồ sơ không được hỗ trợ.
	DBE030 = "DBE030"

	// DBE031 - File chứa hồ sơ S3. Hãy nhập ở chế độ S3.
	DBE031 = "DBE031"

	// DBE032 - Sai mật khẩu hoặc file bị hỏng.
	DBE032 = "DBE032"

	// DBE033 - Nhập mật khẩu từ 8 ký tự trở lên.
	DBE033 = "DBE033"

	// DBE034 - Không thể mở cửa sổ ERD Rust.
	DBE034 = "DBE034"

	// DBW001 - {applied} thay đổi trước đó đã được lưu vì MongoDB này không phải replica set nên không thể hoàn tác.
	DBW001 = "DBW001"

	// DBS001 - Đã ghi {count} thay đổi.
	DBS001 = "DBS001"

	// DBS002 - Đã tạo khóa ngoại [{name}].
	DBS002 = "DBS002"

	// DBS003 - Đã xuất hồ sơ [{name}].
	DBS003 = "DBS003"

	// DBS004 - Đã nhập hồ sơ [{name}].
	DBS004 = "DBS004"

	// DBW002 - Đã nhập hồ sơ [{name}] nhưng các đường dẫn file sau không tồn tại trên máy này: {fields}.
	DBW002 = "DBW002"

	// DBW003 - Script hết thời gian chờ sau {timeout}; các câu lệnh đã xong được liệt kê trong Messages.
	DBW003 = "DBW003"

	// DBW004 - Kết nối đã đóng trước khi script chạy xong; các câu lệnh đã xong được liệt kê trong Messages.
	DBW004 = "DBW004"
)

const (
	// queryTimeout giới hạn thời gian của một lần gọi ExecuteSql, OpenTableRows hoặc FetchRows; cursor đang mở nhưng
	// nhàn rỗi không bị tính giờ.
	queryTimeout = 5 * time.Minute
	// metaTimeout giới hạn thời gian mở kết nối và đọc schema.
	metaTimeout = 30 * time.Second

	// pageSize là số hàng trong trang đầu và mỗi trang FetchRows.
	pageSize = 10000
	// maxPageBytes giới hạn lượng văn bản của mỗi trang (luôn có ít nhất một hàng) để trang chứa giá trị lớn không quá
	// nặng.
	maxPageBytes = 16 << 20
	// unlimited là giới hạn trang của FetchRows khi bật All; cao hơn nhiều so với mọi bảng thực tế và vẫn nằm trong
	// kiểu usize của Rust.
	unlimited = 1 << 62
)

// Module quản lý hồ sơ cơ sở dữ liệu và các kết nối trong chế độ SQL.
type Module struct {
	logger *slog.Logger
	app    *application.App

	profileMng     *submoduleProfileMng
	profileFileMng *submoduleProfileFileMng
	connMng        *submoduleConnMng
	queryMng       *submoduleQueryMng
	nativeMng      *submoduleNativeMng
	sqlFileMng     *submoduleSqlFileMng
	erdMng         *submoduleErdMng
	erdRustMng     *submoduleErdRustMng
}

// NewModule tạo module cơ sở dữ liệu. Hai thư viện native (s3b_db, s3b_file) đều chỉ được nạp ở lần gọi đầu tiên.
func NewModule(app *application.App, logger *slog.Logger, db *sql.DB, km *utils.KeyManager) *Module {
	log := logger.With("component", "db_module")
	native := newSubmoduleNativeMng(logger, loadNative)
	fileNative := newSubmoduleNativeMng(logger.With("dll", fileDllName), loadFileNative)
	q := sqlc.New(db)
	conns := newSubmoduleConnMng(app, logger, native, q, km)
	conns.cancels = &cancelRegistry{}
	profiles := newSubmoduleProfileMng(app, logger, q, conns, km)

	return &Module{
		logger:         log,
		app:            app,
		profileMng:     profiles,
		profileFileMng: newSubmoduleProfileFileMng(app, logger, q, profiles, km),
		connMng:        conns,
		queryMng:       newSubmoduleQueryMng(app, logger, native, conns),
		nativeMng:      native,
		sqlFileMng:     newSubmoduleSqlFileMng(app, logger, fileNative),
		erdMng:         newSubmoduleErdMng(app, logger),
		erdRustMng:     newSubmoduleErdRustMng(logger, conns),
	}
}

// CancelDbRequest huỷ thao tác SQL đang chạy (hoặc sắp chạy) theo requestId; trả về ngay, không chờ thao tác dừng.
func (m *Module) CancelDbRequest(input models.CancelDbRequestInput) models.Output[bool] {
	m.queryMng.cancels.cancel(input.RequestId)

	output := models.NewOutput[bool]()
	output.Body = true
	return output
}

// ChooseSqlFiles mở hộp thoại chọn nhiều file query và trả về đường dẫn đã sắp theo tên; Body nil nếu người dùng hủy.
func (m *Module) ChooseSqlFiles(input models.ChooseSqlFilesInput) models.Output[[]string] {
	return m.sqlFileMng.chooseFiles(input)
}

// ChooseSqlSavePath mở hộp thoại lưu file query và trả về đường dẫn (thêm đuôi của nhóm nếu thiếu); Body rỗng nếu hủy.
func (m *Module) ChooseSqlSavePath(input models.ChooseSqlSavePathInput) models.Output[string] {
	return m.sqlFileMng.chooseSavePath(input)
}

// ReadSqlFile đọc file .sql bằng s3b_file.dll và chuyển nguyên JSON kết quả (nội dung, encoding, BOM, EOL, stamp).
func (m *Module) ReadSqlFile(input models.ReadSqlFileInput) models.Output[models.ReadSqlFileOutput] {
	return m.sqlFileMng.readFile(input)
}

// SaveSqlFile ghi file .sql; xung đột stamp hoặc ký tự không mã hoá được vẫn là Result=true với Status tương ứng.
func (m *Module) SaveSqlFile(input models.SaveSqlFileInput) models.Output[models.SaveSqlFileOutput] {
	return m.sqlFileMng.saveFile(input)
}

// StatSqlFiles cho biết các đường dẫn còn là file thường hay không, trong một lời gọi.
func (m *Module) StatSqlFiles(input models.StatSqlFilesInput) models.Output[models.StatSqlFilesOutput] {
	return m.sqlFileMng.statFiles(input)
}

// HandleSqlFilesDropped chuyển file query thả vào vùng data-drop-kind="sql" thành sự kiện EventSqlFilesDropped.
func (m *Module) HandleSqlFilesDropped(event *application.WindowEvent) {
	m.sqlFileMng.handleFilesDropped(event)
}

// Loaded cho biết thư viện native đã được nạp hay chưa; hàm này không tự nạp thư viện.
func (m *Module) Loaded() bool {
	return m.nativeMng.loaded()
}

// GetAllDbProfile trả về danh sách hồ sơ cơ sở dữ liệu đã lưu và id các hồ sơ đang kết nối.
func (m *Module) GetAllDbProfile() models.Output[models.GetAllDbProfileOutput] {
	return m.profileMng.getAll()
}

// CreateDbProfile lưu hồ sơ mới. Provider là sqlite, postgres, mysql, mariadb, sqlserver, mongodb hoặc redis;
// mật khẩu lưu dạng mã hóa.
func (m *Module) CreateDbProfile(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	return m.profileMng.create(input)
}

// UpdateDbProfileById cập nhật hồ sơ.
func (m *Module) UpdateDbProfileById(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	return m.profileMng.update(input)
}

// DeleteDbProfileById xóa hồ sơ rồi đóng các kết nối của hồ sơ; nếu xóa thất bại, kết nối vẫn được giữ mở.
func (m *Module) DeleteDbProfileById(input models.DbProfileInput) models.Output[bool] {
	return m.profileMng.delete(input)
}

// ChooseDbFile mở hộp thoại của hệ điều hành để chọn file SQLite và trả về đường dẫn; body rỗng nếu người dùng hủy.
func (m *Module) ChooseDbFile() models.Output[string] {
	return m.profileMng.chooseFile()
}

// ExportDbProfile mở hộp thoại lưu rồi ghi hồ sơ ra file JSON; secret chỉ có khi IncludeSecret, mã hóa bằng Password.
// Body là đường dẫn file, rỗng nếu người dùng hủy.
func (m *Module) ExportDbProfile(input models.ExportProfileInput) models.Output[string] {
	return m.profileFileMng.exportAction(input)
}

// ChooseDbImportFile mở hộp thoại chọn file hồ sơ, kiểm tra file và cho biết file có mã hóa secret hay không;
// body rỗng nếu người dùng hủy.
func (m *Module) ChooseDbImportFile() models.Output[models.ImportFileOutput] {
	return m.profileFileMng.chooseImport()
}

// ImportDbProfile tạo hồ sơ mới từ file hồ sơ đã chọn mà không kết nối. Tên trùng được thêm " (2)".
func (m *Module) ImportDbProfile(input models.ImportProfileInput) models.Output[models.DbProfileOutput] {
	return m.profileFileMng.importFile(input)
}

// ConnectDb mở kết nối chính của hồ sơ đã lưu (SQLite hoặc server mạng; dùng cho cây đối tượng và thông tin bảng).
// Server mạng mở sẵn database đăng nhập. Nếu hồ sơ đã kết nối thì hàm không làm gì.
func (m *Module) ConnectDb(ctx context.Context, input models.DbProfileRefInput) models.Output[bool] {
	return m.connMng.connect(ctx, input.ProfileId)
}

// ConnectDbWithInput kết nối bằng dữ liệu nhập trong modal Connect (kể cả mật khẩu không lưu). Id rỗng: kết nối được
// thì tạo hồ sơ mới; Id có: kết nối hồ sơ đã lưu, mật khẩu nhập thay mật khẩu đã lưu. Mật khẩu chỉ được lưu khi
// SavePassword. Hồ sơ đã kết nối thì không mở thêm.
func (m *Module) ConnectDbWithInput(
	ctx context.Context,
	input models.ConnectDbInput,
) models.Output[models.DbProfileOutput] {
	return m.profileMng.connectInput(ctx, input)
}

// TestDbConnection thử kết nối bằng dữ liệu nhập trong modal Connect rồi đóng ngay; không lưu gì.
func (m *Module) TestDbConnection(ctx context.Context, input models.ConnectDbInput) models.Output[bool] {
	return m.profileMng.testInput(ctx, input)
}

// DisconnectDb đóng kết nối chính, các database đang mở và mọi kết nối tab của hồ sơ.
func (m *Module) DisconnectDb(input models.DbProfileRefInput) models.Output[bool] {
	return m.connMng.disconnect(input.ProfileId)
}

// ListDatabases liệt kê database trên server của hồ sơ mạng đã kết nối (bỏ template và database không cho kết nối).
func (m *Module) ListDatabases(
	ctx context.Context,
	input models.DbProfileRefInput,
) models.Output[models.ListDatabasesOutput] {
	return m.connMng.listDatabases(ctx, input.ProfileId)
}

// OpenDatabase mở kết nối riêng tới input.Database của hồ sơ server mạng; database đã mở thì không làm gì.
func (m *Module) OpenDatabase(ctx context.Context, input models.DbProfileRefInput) models.Output[bool] {
	return m.connMng.openDatabase(ctx, input.ProfileId, input.Database)
}

// CloseDatabase đóng kết nối của input.Database và các kết nối tab của database đó.
func (m *Module) CloseDatabase(input models.DbProfileRefInput) models.Output[bool] {
	return m.connMng.closeDatabase(input.ProfileId, input.Database)
}

// GetSchemaTree đọc cây đối tượng của database đã mở (input.Database rỗng = database đăng nhập).
func (m *Module) GetSchemaTree(
	ctx context.Context,
	input models.DbProfileRefInput,
) models.Output[models.SchemaTreeOutput] {
	return m.connMng.schemaTree(ctx, input.ProfileId, input.Database)
}

// GetTableInfo đọc cột, chỉ mục, ràng buộc, khóa ngoại và câu lệnh tạo bảng.
func (m *Module) GetTableInfo(
	ctx context.Context,
	input models.TableInfoInput,
) models.Output[models.TableInfoOutput] {
	return m.connMng.tableInfo(ctx, input)
}

// GetSchemaMetadata đọc schema, bảng, cột và khóa ngoại của database đã mở (Redis: danh sách lệnh).
func (m *Module) GetSchemaMetadata(
	ctx context.Context,
	input models.SchemaMetadataInput,
) models.Output[models.SchemaMetadataOutput] {
	return m.connMng.schemaMetadata(ctx, input)
}

// ListTableStats đọc số dòng ước lượng, dung lượng và comment của mọi bảng trong database đã mở.
func (m *Module) ListTableStats(
	ctx context.Context,
	input models.TableStatsInput,
) models.Output[models.TableStatsOutput] {
	return m.connMng.listTableStats(ctx, input)
}

// CountTableRows đếm chính xác số dòng của một bảng trên kết nối của tab.
func (m *Module) CountTableRows(ctx context.Context, input models.CountTableRowsInput) models.Output[int64] {
	return m.queryMng.countTableRows(ctx, input)
}

// CreateForeignKey tạo khóa ngoại trên database đã mở; input.DryRun chỉ trả câu lệnh, không chạy.
func (m *Module) CreateForeignKey(
	ctx context.Context,
	input models.CreateForeignKeyInput,
) models.Output[models.CreateForeignKeyOutput] {
	return m.connMng.createForeignKey(ctx, input)
}

// OpenErd mở cửa sổ ERD (hoặc đưa cửa sổ đang mở lên trước) và đưa yêu cầu vào hàng chờ của cửa sổ đó.
func (m *Module) OpenErd(input models.OpenErdInput) models.Output[bool] {
	return m.erdMng.open(input)
}

// TakeErdRequests lấy và xóa các yêu cầu mở ERD đang chờ, theo thứ tự đã gửi.
func (m *Module) TakeErdRequests() models.Output[[]models.ErdRequest] {
	return m.erdMng.take()
}

// CloseErd đóng cửa sổ ERD nếu đang mở.
func (m *Module) CloseErd() {
	m.erdMng.close()
}

// HasErdRust cho biết exe ERD viết bằng Rust có nằm cạnh exe của app hay không.
func (m *Module) HasErdRust() models.Output[bool] {
	return m.erdRustMng.hasErdRust()
}

// OpenErdRust mở một cửa sổ ERD Rust mới (process riêng) cho schema trong input.
func (m *Module) OpenErdRust(ctx context.Context, input models.OpenErdInput) models.Output[bool] {
	return m.erdRustMng.openErdRust(ctx, input)
}

// ExecuteSql chạy lần lượt các câu lệnh trong input.Sql trên kết nối của tab và dừng ở câu đầu tiên thất bại.
// Lỗi SQL được ghi vào kết quả câu lệnh, không gửi dưới dạng thông báo.
func (m *Module) ExecuteSql(
	ctx context.Context,
	input models.ExecuteSqlInput,
) models.Output[models.ExecuteSqlOutput] {
	return m.queryMng.execute(ctx, input)
}

// OpenTableRows đọc trang đầu tiên của các hàng trong bảng trên kết nối của tab.
func (m *Module) OpenTableRows(
	ctx context.Context,
	input models.OpenTableRowsInput,
) models.Output[models.StatementResult] {
	return m.queryMng.openTableRows(ctx, input)
}

// CommitTableChanges ghi các thay đổi đang chờ của bảng trên kết nối của tab trong một giao dịch.
// Lỗi ở một thay đổi trả message DBE024-DBE026 kèm Body (số đã ghi) để frontend biết trạng thái.
func (m *Module) CommitTableChanges(
	ctx context.Context,
	input models.CommitTableChangesInput,
) models.Output[models.CommitTableChangesOutput] {
	return m.queryMng.commitChanges(ctx, input)
}

// FetchRows tải trang tiếp theo từ cursor của tab hoặc, nếu input.All được bật, tải toàn bộ hàng còn lại
// (không giới hạn số trang hay thời gian chờ; frontend có thể dừng bằng cách hủy lời gọi).
func (m *Module) FetchRows(ctx context.Context, input models.FetchRowsInput) models.Output[models.FetchRowsOutput] {
	return m.queryMng.fetchRows(ctx, input)
}

// CloseDbTab đóng kết nối của tab; tab không có kết nối cũng được chấp nhận.
func (m *Module) CloseDbTab(input models.CloseDbTabInput) models.Output[bool] {
	return m.connMng.closeTab(input.TabId)
}

// Close đóng mọi kết nối khi ứng dụng tắt. Hàm không làm gì nếu thư viện native chưa từng được nạp.
func (m *Module) Close() {
	m.connMng.closeAll()
}
