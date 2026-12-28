package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strconv"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// Các provider được hỗ trợ.
const (
	providerSqlite    = "sqlite"
	providerPostgres  = "postgres"
	providerMysql     = "mysql"
	providerMariadb   = "mariadb"
	providerSqlserver = "sqlserver"
	providerMongodb   = "mongodb"
	providerRedis     = "redis"
)

// defaultDatabases là database đăng nhập của từng provider mạng khi hồ sơ để trống ô database.
var defaultDatabases = map[string]string{
	providerPostgres:  "postgres",
	providerMysql:     "information_schema",
	providerMariadb:   "information_schema",
	providerSqlserver: "master",
	providerMongodb:   "admin",
	providerRedis:     "0",
}

// multiDatabase cho biết provider có nhiều database trên server (mọi provider trừ SQLite).
func multiDatabase(driver string) bool { return driver != providerSqlite }

const maxPort = 65535

// maxRedisDatabase là số db Redis lớn nhất được chấp nhận (khớp giới hạn của Rust).
const maxRedisDatabase = 65535

// defaultSslMode là chế độ TLS khi hồ sơ để trống (mặc định của libpq).
const defaultSslMode = "prefer"

// sslModes là các chế độ TLS của provider mạng được chấp nhận.
var sslModes = map[string]struct{}{
	"disable": {}, "allow": {}, "prefer": {}, "require": {}, "verify-ca": {}, "verify-full": {},
}

// errInvalidConfig là nội dung chi tiết của DBE010 khi thiếu trường cấu hình hoặc trường không hợp lệ.
var errInvalidConfig = errors.New("invalid profile config")

// errLoadProfile là lỗi không tải được hồ sơ đã lưu theo id.
var errLoadProfile = errors.New("load db profile failed")

// submoduleProfileMng lưu hồ sơ cơ sở dữ liệu trong chế độ SQL; mật khẩu được mã hóa bằng key manager.
type submoduleProfileMng struct {
	logger *slog.Logger
	app    *application.App
	q      *sqlc.Queries
	conns  *submoduleConnMng
	km     *utils.KeyManager
}

// newSubmoduleProfileMng tạo kho hồ sơ; khi xóa hồ sơ, conns được yêu cầu đóng các kết nối tương ứng.
func newSubmoduleProfileMng(
	app *application.App,
	logger *slog.Logger,
	q *sqlc.Queries,
	conns *submoduleConnMng,
	km *utils.KeyManager,
) *submoduleProfileMng {
	return &submoduleProfileMng{logger: logger.With("submodules", "profile"), app: app, q: q, conns: conns, km: km}
}

// parseConfig đọc JSON cấu hình của hồ sơ đã lưu.
func parseConfig(p sqlc.DbProfile) (models.DbProfileConfig, error) {
	var cfg models.DbProfileConfig
	if err := json.Unmarshal([]byte(p.Config), &cfg); err != nil {
		return models.DbProfileConfig{}, err
	}
	return cfg, nil
}

// toOutput ánh xạ hồ sơ đã lưu; chỉ báo secret có tồn tại hay không.
func toOutput(p sqlc.DbProfile) (models.DbProfileOutput, error) {
	cfg, err := parseConfig(p)
	if err != nil {
		return models.DbProfileOutput{}, err
	}
	return models.DbProfileOutput{
		Id:        p.ID,
		Name:      p.Name,
		Color:     p.Color,
		Provider:  p.Provider,
		Config:    cfg,
		HasSecret: p.Secret.String != "",
	}, nil
}

// validateConfig kiểm tra các trường bắt buộc của provider rồi trả cấu hình chỉ gồm những trường provider đó sử dụng.
func validateConfig(provider string, cfg models.DbProfileConfig) (models.DbProfileConfig, error) {
	switch provider {
	case providerSqlite:
		if cfg.FilePath == "" {
			return cfg, fmt.Errorf("%w: file path is required", errInvalidConfig)
		}
		return models.DbProfileConfig{FilePath: cfg.FilePath, ReadOnly: cfg.ReadOnly}, nil
	case providerPostgres, providerMysql, providerMariadb, providerSqlserver, providerMongodb, providerRedis:
		// MongoDB và Redis cho phép không có username (không bật xác thực / ACL).
		optionalUser := provider == providerMongodb || provider == providerRedis
		if cfg.Host == "" && optionalUser {
			return cfg, fmt.Errorf("%w: host is required", errInvalidConfig)
		}
		if cfg.Host == "" || (cfg.Username == "" && !optionalUser) {
			return cfg, fmt.Errorf("%w: host and username are required", errInvalidConfig)
		}
		if cfg.Port < 1 || cfg.Port > maxPort {
			return cfg, fmt.Errorf("%w: port must be between 1 and %d", errInvalidConfig, maxPort)
		}
		if provider == providerRedis && cfg.Database != "" {
			if n, err := strconv.Atoi(cfg.Database); err != nil || n < 0 || n > maxRedisDatabase {
				return cfg, fmt.Errorf("%w: database must be a number between 0 and %d",
					errInvalidConfig, maxRedisDatabase)
			}
		}
		if cfg.SslMode == "" {
			cfg.SslMode = defaultSslMode
		}
		if _, ok := sslModes[cfg.SslMode]; !ok {
			return cfg, fmt.Errorf("%w: unsupported ssl mode %q", errInvalidConfig, cfg.SslMode)
		}
		return models.DbProfileConfig{
			Host: cfg.Host, Port: cfg.Port, Database: cfg.Database, Username: cfg.Username,
			SslMode: cfg.SslMode, CaFile: cfg.CaFile,
		}, nil
	}
	return cfg, fmt.Errorf("%w: unsupported provider %q", errInvalidConfig, provider)
}

// nameMessage tạo thông báo về hồ sơ, trong đó {name} được thay bằng tên hồ sơ.
func nameMessage(code, name, errorDetail string) models.Message {
	return models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, code, errorDetail, map[string]any{"name": name})
}

// seal mã hóa mật khẩu; nếu mật khẩu rỗng thì lưu thành NULL.
func (m *submoduleProfileMng) seal(v string) (sql.NullString, error) {
	if v == "" {
		return sql.NullString{}, nil
	}
	cipher, err := m.km.Encrypt(v)
	return sql.NullString{String: cipher, Valid: err == nil}, err
}

// prepare kiểm tra input rồi trả JSON cấu hình và secret đã mã hóa để lưu. stored là hàng hiện tại khi cập nhật
// (nil khi tạo mới): SQLite không lưu secret; với provider mạng,
// secret để trống sẽ giữ giá trị đã lưu nếu provider không đổi, nếu không thì xóa secret cũ.
func (m *submoduleProfileMng) prepare(
	input models.DbProfileInput,
	stored *sqlc.DbProfile,
) (string, sql.NullString, error) {
	cfg, err := validateConfig(input.Provider, input.Config)
	if err != nil {
		return "", sql.NullString{}, err
	}
	if stored != nil && input.Secret == "" {
		old, err := parseConfig(*stored)
		cfg.NoPassword = err == nil && old.NoPassword && stored.Provider == input.Provider &&
			old.Host == cfg.Host && old.Port == cfg.Port && old.Username == cfg.Username
	}
	raw, err := json.Marshal(cfg)
	if err != nil {
		return "", sql.NullString{}, err
	}

	if input.Provider == providerSqlite {
		return string(raw), sql.NullString{}, nil // SQLite không có secret
	}
	if input.Secret == "" && stored != nil && stored.Provider == input.Provider {
		return string(raw), stored.Secret, nil
	}
	secret, err := m.seal(input.Secret)
	return string(raw), secret, err
}

// getAll liệt kê hồ sơ theo thứ tự từ cũ đến mới, kèm id các hồ sơ đang kết nối.
func (m *submoduleProfileMng) getAll() models.Output[models.GetAllDbProfileOutput] {
	output := models.NewOutput[models.GetAllDbProfileOutput]()

	rows, err := m.q.SelectAllDbProfile(m.app.Context())
	if err != nil {
		m.logger.Error("get all db profile failed", "error", err)
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE012, err.Error()))
	}

	output.Body.ConnectedIds = m.conns.connectedIds()
	output.Body.DbProfiles = make([]models.DbProfileOutput, 0, len(rows))
	for _, row := range rows {
		profile, err := toOutput(row)
		if err != nil {
			m.logger.Error("read db profile failed", "profileId", row.ID, "error", err)
			return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE012, err.Error()))
		}
		output.Body.DbProfiles = append(output.Body.DbProfiles, profile)
	}
	return output
}

// create lưu hồ sơ mới.
func (m *submoduleProfileMng) create(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	output := models.NewOutput[models.DbProfileOutput]()

	config, secret, err := m.prepare(input, nil)
	if err != nil {
		m.logger.Error("validate db profile failed", "error", err)
		return output.ThrowError(nameMessage(DBE010, input.Name, err.Error()))
	}

	row, err := m.q.InsertDbProfile(m.app.Context(), sqlc.InsertDbProfileParams{
		ID:       utils.GenerateUUID(),
		Name:     input.Name,
		Color:    input.Color,
		Provider: input.Provider,
		Config:   config,
		Secret:   secret,
	})
	if err != nil {
		m.logger.Error("save db profile failed", "error", err)
		return output.ThrowError(nameMessage(DBE010, input.Name, err.Error()))
	}

	return m.saved(output, row, input.Name)
}

// saved ánh xạ hàng đã lưu thành body đầu ra.
func (m *submoduleProfileMng) saved(
	output models.Output[models.DbProfileOutput],
	row sqlc.DbProfile,
	name string,
) models.Output[models.DbProfileOutput] {
	body, err := toOutput(row)
	if err != nil {
		m.logger.Error("read db profile failed", "profileId", row.ID, "error", err)
		return output.ThrowError(nameMessage(DBE010, name, err.Error()))
	}
	output.Body = body
	return output
}

// update lưu các thay đổi của hồ sơ input.Id và giữ nguyên id; id không xác định sẽ trả DBE010.
func (m *submoduleProfileMng) update(input models.DbProfileInput) models.Output[models.DbProfileOutput] {
	output := models.NewOutput[models.DbProfileOutput]()

	stored, err := m.q.SelectDbProfileById(m.app.Context(), input.Id)
	if err != nil {
		m.logger.Error("load db profile failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE010, input.Name, err.Error()))
	}
	config, secret, err := m.prepare(input, &stored)
	if err != nil {
		m.logger.Error("validate db profile failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE010, input.Name, err.Error()))
	}

	row, err := m.q.UpdateDbProfileById(m.app.Context(), sqlc.UpdateDbProfileByIdParams{
		ID:       input.Id,
		Name:     input.Name,
		Color:    input.Color,
		Provider: input.Provider,
		Config:   config,
		Secret:   secret,
	})
	if err != nil {
		m.logger.Error("update db profile failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE010, input.Name, err.Error()))
	}

	return m.saved(output, row, input.Name)
}

// delete xóa hồ sơ rồi đóng các kết nối tương ứng; nếu thao tác xóa thất bại thì giữ các kết nối mở.
func (m *submoduleProfileMng) delete(input models.DbProfileInput) models.Output[bool] {
	output := models.NewOutput[bool]()

	if _, err := m.q.DeleteDbProfileById(m.app.Context(), input.Id); err != nil {
		m.logger.Error("delete db profile failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE011, input.Name, err.Error()))
	}
	m.conns.closeConns(m.conns.removeProfile(input.Id)...)

	output.Body = true
	return output
}

// inputParams dựng tham số mở kết nối từ dữ liệu modal Connect. Id rỗng: dùng cấu hình và mật khẩu nhập; Id có: dùng
// hồ sơ đã lưu, mật khẩu nhập (nếu có) thay mật khẩu đã lưu. Hồ sơ đã lưu được trả kèm.
func (m *submoduleProfileMng) inputParams(
	ctx context.Context,
	in models.ConnectDbInput,
) (openParams, *sqlc.DbProfile, error) {
	if in.Profile.Id == "" {
		cfg, err := validateConfig(in.Profile.Provider, in.Profile.Config)
		if err != nil {
			return openParams{}, nil, err
		}
		p, err := m.conns.configParams(in.Profile.Provider, cfg)
		if err != nil {
			return openParams{}, nil, err
		}
		if p.Driver != providerSqlite {
			p.Password = in.Profile.Secret
		}
		return p, nil, nil
	}

	stored, err := m.q.SelectDbProfileById(ctx, in.Profile.Id)
	if err != nil {
		return openParams{}, nil, fmt.Errorf("%w: %w", errLoadProfile, err)
	}
	p, err := m.conns.profileParams(stored)
	if err != nil {
		return openParams{}, nil, err
	}
	if p.Driver != providerSqlite && in.Profile.Secret != "" {
		p.Password = in.Profile.Secret
	}
	return p, &stored, nil
}

// paramsFail ghi log rồi ánh xạ lỗi dựng tham số mở kết nối thành thông báo. Không log tham số kết nối và mật khẩu.
func paramsFail[T any](
	ctx context.Context,
	logger *slog.Logger,
	output models.Output[T],
	in models.ConnectDbInput,
	err error,
) models.Output[T] {
	logCallFailure(ctx, logger, "prepare db connection failed", err,
		"profileId", in.Profile.Id, "provider", in.Profile.Provider)
	switch {
	case isCallCanceled(ctx):
		return output.ThrowError()
	case errors.Is(err, errInvalidConfig):
		return output.ThrowError(nameMessage(DBE010, in.Profile.Name, err.Error()))
	case errors.Is(err, errUnsupported):
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, err.Error()))
	}
	return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE012, err.Error()))
}

// connectInput kết nối bằng dữ liệu modal Connect. Hồ sơ mới chỉ được tạo, hồ sơ cũ chỉ được cập nhật mật khẩu sau khi
// mở kết nối thành công; hồ sơ đã kết nối thì trả về nguyên trạng.
func (m *submoduleProfileMng) connectInput(
	ctx context.Context,
	in models.ConnectDbInput,
) models.Output[models.DbProfileOutput] {
	output := models.NewOutput[models.DbProfileOutput]()

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	p, stored, err := m.inputParams(ctx, in)
	if err != nil {
		return paramsFail(ctx, m.logger, output, in, err)
	}
	if stored != nil {
		if _, connected := m.conns.mainOf(stored.ID); connected {
			return m.saved(output, *stored, stored.Name)
		}
	}

	connId, err := m.conns.open(ctx, p)
	if err != nil {
		logCallFailure(ctx, m.logger, "open db failed", err, "profileId", in.Profile.Id)
		return failCall(ctx, output, err, metaTimeout, map[string]any{"path": p.Path})
	}
	if isCallCanceled(ctx) { // modal đóng trong lúc mở
		m.conns.closeConns(connId)
		return output.ThrowError()
	}

	if stored == nil {
		input := in.Profile
		input.Secret = ""
		if in.SavePassword {
			input.Secret = in.Profile.Secret
		}
		created := m.create(input)
		if !created.Result {
			m.conns.closeConns(connId)
			return created
		}
		if p.Driver != providerSqlite {
			row, err := m.q.SelectDbProfileById(ctx, created.Body.Id)
			if err == nil {
				row, err = m.conns.setNoPassword(row, p.Password == "")
			}
			if err != nil {
				m.logger.Warn("save db profile noPassword failed", "profileId", created.Body.Id, "error", err)
			} else {
				created = m.saved(output, row, row.Name)
			}
		}
		m.conns.attach(created.Body.Id, connId, p)
		return created
	}

	if in.SavePassword && in.Profile.Secret != "" && stored.Provider != providerSqlite {
		row, err := m.savePassword(*stored, in.Profile.Secret)
		if err != nil {
			m.logger.Error("save db profile password failed", "profileId", stored.ID, "error", err)
			m.conns.closeConns(connId)
			return output.ThrowError(nameMessage(DBE010, stored.Name, err.Error()))
		}
		stored = &row
	}
	if stored.Provider != providerSqlite {
		if row, err := m.conns.setNoPassword(*stored, p.Password == ""); err != nil {
			m.logger.Warn("save db profile noPassword failed", "profileId", stored.ID, "error", err)
		} else {
			stored = &row
		}
	}
	m.conns.attach(stored.ID, connId, p)
	return m.saved(output, *stored, stored.Name)
}

// savePassword mã hóa rồi lưu mật khẩu mới của hồ sơ đã lưu, giữ nguyên các trường khác.
func (m *submoduleProfileMng) savePassword(stored sqlc.DbProfile, password string) (sqlc.DbProfile, error) {
	sealed, err := m.seal(password)
	if err != nil {
		return sqlc.DbProfile{}, err
	}
	return m.q.UpdateDbProfileById(m.app.Context(), sqlc.UpdateDbProfileByIdParams{
		ID:       stored.ID,
		Name:     stored.Name,
		Color:    stored.Color,
		Provider: stored.Provider,
		Config:   stored.Config,
		Secret:   sealed,
	})
}

// testInput thử kết nối bằng dữ liệu modal Connect rồi đóng ngay; không ghi DB ứng dụng, không giữ kết nối.
func (m *submoduleProfileMng) testInput(ctx context.Context, in models.ConnectDbInput) models.Output[bool] {
	output := models.NewOutput[bool]()

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	p, _, err := m.inputParams(ctx, in)
	if err != nil {
		return paramsFail(ctx, m.logger, output, in, err)
	}
	connId, err := m.conns.open(ctx, p)
	if err != nil {
		logCallFailure(ctx, m.logger, "test db connection failed", err, "profileId", in.Profile.Id)
		return failCall(ctx, output, err, metaTimeout, map[string]any{"path": p.Path})
	}
	m.conns.closeConns(connId)
	if isCallCanceled(ctx) {
		return output.ThrowError()
	}

	output.Body = true
	return output
}

// chooseFile mở hộp thoại của hệ điều hành để chọn file SQLite rồi trả về đường dẫn. Hộp thoại chặn cho đến khi đóng,
// vì vậy không đặt timeout.
func (m *submoduleProfileMng) chooseFile() models.Output[string] {
	output := models.NewOutput[string]()

	dialog := m.app.Dialog.OpenFile().CanChooseFiles(true).CanChooseDirectories(false)
	dialog.AddFilter("SQLite database", "*.db;*.sqlite;*.sqlite3;*.db3")
	dialog.AddFilter("All files", "*.*")
	// Ứng dụng chỉ có một cửa sổ; gắn hộp thoại vào cửa sổ này để hộp thoại ở chế độ modal (Current có thể là nil).
	if window := m.app.Window.Current(); window != nil {
		dialog.AttachToWindow(window)
	}

	path, err := dialog.PromptForSingleSelection()
	if utils.IsDialogCancelled(err) {
		return output
	}
	if err != nil {
		m.logger.Error("choose db file error", "error", err)
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE013, err.Error()))
	}

	output.Body = path
	return output
}
