package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// errNotConnected cho biết hồ sơ trong yêu cầu chưa có kết nối chính.
var errNotConnected = errors.New("profile is not connected")

// errTabClosed cho biết tab đã đóng trong lúc kết nối đang được mở.
var errTabClosed = errors.New("tab was closed")

// errUnsupported cho biết provider của hồ sơ chưa có native driver.
var errUnsupported = errors.New("unsupported provider")

// errDbNotOpen cho biết database chưa được mở trên hồ sơ đã kết nối.
var errDbNotOpen = errors.New("database is not open")

// mainConn là kết nối của hồ sơ đã kết nối, dùng cho cây đối tượng và thông tin bảng. params lưu dữ liệu cần thiết
// để mở thêm kết nối (tab, database khác) cùng một đích.
// dbs (không phải SQLite) là các database đang mở trên cây → id kết nối; database đăng nhập dùng chung kết nối chính.
// Chỉ đọc và ghi dbs khi đang giữ submoduleConnMng.mu.
type mainConn struct {
	connId uint64
	params openParams
	dbs    map[string]uint64
}

// tabConn là kết nối của một tab; truy vấn đầu tiên trong tab sẽ mở kết nối này. database luôn rỗng với SQLite.
type tabConn struct {
	profileId string
	database  string
	connId    uint64
}

// submoduleConnMng quản lý các kết nối: mỗi hồ sơ đã kết nối có một kết nối chính và mỗi tab có một kết nối riêng.
type submoduleConnMng struct {
	logger *slog.Logger
	app    *application.App
	native *submoduleNativeMng
	q      *sqlc.Queries
	km     *utils.KeyManager
	// cancels do NewModule tạo, dùng chung với queryMng.
	cancels *cancelRegistry

	mu    sync.RWMutex
	mains map[string]mainConn
	tabs  map[string]tabConn
	// opening lưu các kết nối tab đang được mở, theo từng tab; chỉ lưu thao tác đang chạy nên danh sách luôn nhỏ.
	opening map[string]map[*pendingOpen]struct{}
	// dbOpening lưu các lần openDatabase đang mở kết nối; closeDatabase đánh dấu closed. Chỉ dùng khi giữ mu.
	dbOpening map[*pendingOpen]struct{}
}

// pendingOpen là một kết nối tab đang được mở; closeTab và closeDatabase đánh dấu để thao tác mở tự đóng kết nối
// vừa tạo. Chỉ đọc và ghi closed khi đang giữ submoduleConnMng.mu.
type pendingOpen struct {
	profileId string
	database  string
	closed    bool
}

// newSubmoduleConnMng tạo kho kết nối rỗng.
func newSubmoduleConnMng(
	app *application.App,
	logger *slog.Logger,
	native *submoduleNativeMng,
	q *sqlc.Queries,
	km *utils.KeyManager,
) *submoduleConnMng {
	return &submoduleConnMng{
		logger: logger.With("submodules", "conn"),
		app:    app,
		native: native,
		q:      q,
		km:     km,
		mains:  make(map[string]mainConn),
		tabs:   make(map[string]tabConn),

		opening:   make(map[string]map[*pendingOpen]struct{}),
		dbOpening: make(map[*pendingOpen]struct{}),
	}
}

// openParams là tham số của phương thức native "open". Chứa mật khẩu: không bao giờ log hay đưa vào message.
type openParams struct {
	Driver   string     `json:"driver"`
	Path     string     `json:"path"`
	ReadOnly bool       `json:"readOnly"`
	Host     string     `json:"host,omitempty"`
	Port     int        `json:"port,omitempty"`
	Database string     `json:"database,omitempty"`
	Username string     `json:"username,omitempty"`
	Password string     `json:"password,omitempty"`
	Tls      *tlsParams `json:"tls,omitempty"`
}

// tlsParams là cấu hình TLS của phương thức native "open".
type tlsParams struct {
	Mode   string `json:"mode"`
	CaFile string `json:"caFile,omitempty"`
}

// openError là lỗi mở kết nối đến server (không phải SQLite); params điền vào DBE016.
type openError struct {
	err    error
	params map[string]any
}

func (e *openError) Error() string { return e.err.Error() }
func (e *openError) Unwrap() error { return e.err }

// profileParams dựng tham số mở kết nối từ hồ sơ đã lưu; mật khẩu được giải mã tại đây và chỉ giữ trong RAM.
func (m *submoduleConnMng) profileParams(profile sqlc.DbProfile) (openParams, error) {
	cfg, err := parseConfig(profile)
	if err != nil {
		return openParams{}, err
	}
	p, err := m.configParams(profile.Provider, cfg)
	if err != nil {
		return openParams{}, err
	}
	if profile.Provider != providerSqlite && profile.Secret.Valid && profile.Secret.String != "" {
		if p.Password, err = m.km.Decrypt(profile.Secret.String); err != nil {
			return openParams{}, err
		}
	}
	return p, nil
}

// configParams dựng tham số mở kết nối từ cấu hình, chưa có mật khẩu.
func (m *submoduleConnMng) configParams(provider string, cfg models.DbProfileConfig) (openParams, error) {
	switch provider {
	case providerSqlite:
		return openParams{Driver: providerSqlite, Path: cfg.FilePath, ReadOnly: cfg.ReadOnly}, nil
	case providerPostgres, providerMysql, providerMariadb, providerSqlserver, providerMongodb, providerRedis:
		p := openParams{
			Driver: provider, Host: cfg.Host, Port: cfg.Port, Database: cfg.Database, Username: cfg.Username,
			Tls: &tlsParams{Mode: cfg.SslMode, CaFile: cfg.CaFile},
		}
		if p.Database == "" {
			p.Database = defaultDatabases[provider]
		}
		if p.Tls.Mode == "" {
			p.Tls.Mode = defaultSslMode
		}
		return p, nil
	}
	return openParams{}, errUnsupported
}

// connIdResult là kết quả của phương thức native "open".
type connIdResult struct {
	ConnId uint64 `json:"connId"`
}

// connParams là tham số của các phương thức native chỉ cần kết nối.
type connParams struct {
	ConnId uint64 `json:"connId"`
}

// tableInfoParams là tham số của phương thức native "tableInfo".
type tableInfoParams struct {
	ConnId uint64 `json:"connId"`
	Schema string `json:"schema"`
	Table  string `json:"table"`
}

// schemaMetadataParams là tham số của phương thức native "schemaMetadata" và "tableStats"; Schema nil = cả database.
type schemaMetadataParams struct {
	ConnId uint64  `json:"connId"`
	Schema *string `json:"schema"`
}

// createForeignKeyParams là tham số của phương thức native "createForeignKey".
type createForeignKeyParams struct {
	ConnId    uint64 `json:"connId"`
	Schema    string `json:"schema"`
	Table     string `json:"table"`
	Column    string `json:"column"`
	RefSchema string `json:"refSchema"`
	RefTable  string `json:"refTable"`
	RefColumn string `json:"refColumn"`
	Name      string `json:"name"`
	OnDelete  string `json:"onDelete"`
	OnUpdate  string `json:"onUpdate"`
	DryRun    bool   `json:"dryRun"`
}

// open mở kết nối đến file SQLite hoặc database trên server. Lỗi mở kết nối mạng được bọc thành openError.
func (m *submoduleConnMng) open(ctx context.Context, p openParams) (uint64, error) {
	res, err := callNative[connIdResult](ctx, m.native, "open", p)
	var native *nativeError
	if err != nil && p.Driver != providerSqlite && errors.As(err, &native) && native.Code == codeOpenFailed {
		err = &openError{err, map[string]any{"database": p.Database, "host": p.Host, "port": p.Port}}
	}
	return res.ConnId, err
}

// closeConns đóng các kết nối đã được gỡ khỏi map. Lỗi chỉ được ghi log vì không có thao tác nào để thử lại.
// Hàm không phụ thuộc context ứng dụng nên vẫn chạy khi tắt ứng dụng. Gọi hàm khi không giữ khóa.
func (m *submoduleConnMng) closeConns(connIds ...uint64) {
	for _, id := range connIds {
		ctx, cancel := context.WithTimeout(context.Background(), metaTimeout)
		if _, err := callNative[struct{}](ctx, m.native, "close", connParams{id}); err != nil {
			m.logger.Warn("close connection failed", "connId", id, "error", err)
		}
		cancel()
	}
}

// connect mở kết nối chính của hồ sơ. Nếu hồ sơ đã kết nối thì giữ nguyên trạng thái hiện tại.
func (m *submoduleConnMng) connect(ctx context.Context, profileId string) models.Output[bool] {
	output := models.NewOutput[bool]()

	if _, connected := m.mainOf(profileId); connected {
		output.Body = true
		return output
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	profile, err := m.q.SelectDbProfileById(ctx, profileId)
	if err != nil {
		logCallFailure(ctx, m.logger, "load db profile failed", err, "profileId", profileId)
		if isCallCanceled(ctx) {
			return output.ThrowError()
		}
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE012, err.Error()))
	}
	p, err := m.profileParams(profile)
	if errors.Is(err, errUnsupported) {
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, err.Error()))
	}
	if err != nil {
		m.logger.Error("read db profile config failed", "profileId", profileId, "error", err)
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE012, err.Error()))
	}

	connId, err := m.open(ctx, p)
	if err != nil {
		logCallFailure(ctx, m.logger, "open db failed", err, "profileId", profileId)
		if ctx.Err() == nil {
			// Server không còn nhận kết nối không mật khẩu: bỏ cờ để lần sau hỏi lại.
			if _, werr := m.setNoPassword(profile, false); werr != nil {
				m.logger.Warn("clear db profile noPassword failed", "profileId", profileId, "error", werr)
			}
		}
		return failCall(ctx, output, err, metaTimeout, map[string]any{"path": p.Path})
	}

	m.attach(profileId, connId, p)

	output.Body = true
	return output
}

// setNoPassword ghi cờ noPassword vào cấu hình hồ sơ, giữ nguyên các cột khác; giá trị không đổi thì không ghi.
// Dùng context của ứng dụng để vẫn ghi được khi lời gọi vừa hết hạn.
func (m *submoduleConnMng) setNoPassword(stored sqlc.DbProfile, value bool) (sqlc.DbProfile, error) {
	cfg, err := parseConfig(stored)
	if err != nil {
		return stored, err
	}
	if cfg.NoPassword == value {
		return stored, nil
	}
	cfg.NoPassword = value
	raw, err := json.Marshal(cfg)
	if err != nil {
		return stored, err
	}
	return m.q.UpdateDbProfileById(m.app.Context(), sqlc.UpdateDbProfileByIdParams{
		ID:       stored.ID,
		Name:     stored.Name,
		Color:    stored.Color,
		Provider: stored.Provider,
		Config:   string(raw),
		Secret:   stored.Secret,
	})
}

// attach giữ kết nối vừa mở làm kết nối chính của hồ sơ; hồ sơ đã có kết nối (raced) thì đóng kết nối vừa mở.
func (m *submoduleConnMng) attach(profileId string, connId uint64, p openParams) {
	m.mu.Lock()
	_, raced := m.mains[profileId]
	if !raced {
		main := mainConn{connId: connId, params: p}
		if multiDatabase(p.Driver) {
			main.dbs = map[string]uint64{p.Database: connId}
		}
		m.mains[profileId] = main
	}
	m.mu.Unlock()
	if raced {
		m.closeConns(connId)
		return
	}
	m.emitConn(profileId, mainDatabase(p), true)
}

// mainDatabase trả tên database của kết nối chính: rỗng với SQLite.
func mainDatabase(p openParams) string {
	if multiDatabase(p.Driver) {
		return p.Database
	}
	return ""
}

// emitConn báo cho mọi cửa sổ biết database (rỗng = cả hồ sơ) vừa mở hoặc đóng. Gọi khi không giữ khóa.
func (m *submoduleConnMng) emitConn(profileId, database string, connected bool) {
	m.app.Event.Emit(EventConnectionChanged, models.DbConnectionChanged{
		ProfileId: profileId, Database: database, Connected: connected,
	})
}

// disconnect đóng kết nối chính và các kết nối tab của hồ sơ.
func (m *submoduleConnMng) disconnect(profileId string) models.Output[bool] {
	output := models.NewOutput[bool]()
	m.closeConns(m.removeProfile(profileId)...)
	output.Body = true
	return output
}

// removeProfile gỡ các kết nối của hồ sơ khỏi map và trả về id của chúng để đóng. Hồ sơ đang kết nối thì phát
// event ngắt (database rỗng) sau khi nhả khóa.
func (m *submoduleConnMng) removeProfile(profileId string) []uint64 {
	m.mu.Lock()
	var ids []uint64
	main, connected := m.mains[profileId]
	if connected {
		ids = append(ids, main.connId)
		ids = appendOpenDbs(ids, main)
		delete(m.mains, profileId)
	}
	for tabId, tab := range m.tabs {
		if tab.profileId == profileId {
			ids = append(ids, tab.connId)
			delete(m.tabs, tabId)
		}
	}
	m.mu.Unlock()
	if connected {
		m.emitConn(profileId, "", false)
	}
	return ids
}

// appendOpenDbs thêm id kết nối của các database đang mở (trừ kết nối chính) vào ids. Gọi khi đang giữ khóa.
func appendOpenDbs(ids []uint64, main mainConn) []uint64 {
	for _, id := range main.dbs {
		if id != main.connId {
			ids = append(ids, id)
		}
	}
	return ids
}

// closeTab đóng kết nối của tab.
func (m *submoduleConnMng) closeTab(tabId string) models.Output[bool] {
	output := models.NewOutput[bool]()

	m.mu.Lock()
	tab, ok := m.tabs[tabId]
	delete(m.tabs, tabId)
	for p := range m.opening[tabId] {
		p.closed = true
	}
	m.mu.Unlock()
	if ok {
		m.closeConns(tab.connId)
	}

	output.Body = true
	return output
}

// closeAll đóng mọi kết nối và đánh dấu closed các lần mở đang chạy (tabConnOf, openDatabase) để chúng tự đóng
// kết nối vừa mở thay vì ghi vào map đã reset.
func (m *submoduleConnMng) closeAll() {
	m.mu.Lock()
	for _, set := range m.opening {
		for p := range set {
			p.closed = true
		}
	}
	for p := range m.dbOpening {
		p.closed = true
	}
	ids := make([]uint64, 0, len(m.mains)+len(m.tabs))
	for _, main := range m.mains {
		ids = append(ids, main.connId)
		ids = appendOpenDbs(ids, main)
	}
	for _, tab := range m.tabs {
		ids = append(ids, tab.connId)
	}
	m.mains = make(map[string]mainConn)
	m.tabs = make(map[string]tabConn)
	m.mu.Unlock()

	m.closeConns(ids...)
}

// notConnectedMessage tạo thông báo DBE014 cho hồ sơ, dùng tên đã lưu (hoặc id nếu không đọc được tên).
func (m *submoduleConnMng) notConnectedMessage(profileId string) models.Message {
	name := profileId
	if profile, err := m.q.SelectDbProfileById(m.app.Context(), profileId); err == nil {
		name = profile.Name
	}
	return models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, DBE014, "", map[string]any{"name": name})
}

// closedMessage tạo thông báo DBE004.
func closedMessage() models.Message {
	return models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE004, "")
}

// mainOf trả về kết nối chính của hồ sơ.
func (m *submoduleConnMng) mainOf(profileId string) (mainConn, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	main, ok := m.mains[profileId]
	return main, ok
}

// connectedIds trả id các hồ sơ đang kết nối, không theo thứ tự nào.
func (m *submoduleConnMng) connectedIds() []string {
	m.mu.RLock()
	defer m.mu.RUnlock()
	ids := make([]string, 0, len(m.mains))
	for id := range m.mains {
		ids = append(ids, id)
	}
	return ids
}

// tabOf trả về kết nối của tab.
func (m *submoduleConnMng) tabOf(tabId string) (tabConn, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	tab, ok := m.tabs[tabId]
	return tab, ok
}

// dbName trả tên database của yêu cầu: SQLite không có database; server rỗng = database đăng nhập.
func dbName(main mainConn, database string) string {
	if !multiDatabase(main.params.Driver) {
		return ""
	}
	if database == "" {
		return main.params.Database
	}
	return database
}

// tabConnOf trả id kết nối của tab và mở kết nối ở lần dùng đầu tiên. Nếu tab chuyển sang hồ sơ hoặc database khác,
// kết nối cũ bị đóng. Hai lời gọi song song cùng tab/hồ sơ/database dùng chung kết nối đăng ký trước, kết nối thừa
// bị đóng (không đóng kết nối đang chạy request của lời gọi kia). Lời gọi đã bị hủy thì không đăng ký kết nối mới và
// trả lỗi của ctx. errNotConnected nghĩa là hồ sơ chưa có kết nối chính; errTabClosed nghĩa là tab đã đóng trong
// lúc chờ (bên gọi trả Result=false mà không gửi thông báo).
func (m *submoduleConnMng) tabConnOf(ctx context.Context, profileId, database, tabId string) (uint64, error) {
	main, connected := m.mainOf(profileId)
	if !connected {
		return 0, errNotConnected
	}
	db := dbName(main, database)
	if tab, ok := m.tabOf(tabId); ok && tab.profileId == profileId && tab.database == db {
		return tab.connId, nil
	}

	p := &pendingOpen{profileId: profileId, database: db}
	m.mu.Lock()
	if m.opening[tabId] == nil {
		m.opening[tabId] = make(map[*pendingOpen]struct{})
	}
	m.opening[tabId][p] = struct{}{}
	m.mu.Unlock()

	params := main.params
	if multiDatabase(params.Driver) {
		params.Database = db
	}
	connId, err := m.open(ctx, params)

	m.mu.Lock()
	closed := p.closed // đặt bởi closeTab hoặc closeDatabase trong lúc lần mở này đang chạy
	delete(m.opening[tabId], p)
	if len(m.opening[tabId]) == 0 {
		delete(m.opening, tabId)
	}
	if closed {
		m.mu.Unlock()
		if err == nil {
			m.closeConns(connId)
		}
		return 0, errTabClosed // tab đã đóng thì báo errTabClosed, kể cả khi lần mở lỗi
	}
	if err != nil {
		m.mu.Unlock()
		return 0, err
	}
	if ctxErr := ctx.Err(); ctxErr != nil {
		m.mu.Unlock()
		m.closeConns(connId)
		return 0, ctxErr
	}
	_, stillConnected := m.mains[profileId]
	old, hadOld := m.tabs[tabId]
	raced := hadOld && old.profileId == profileId && old.database == db
	if stillConnected && !closed && !raced {
		m.tabs[tabId] = tabConn{profileId: profileId, database: db, connId: connId}
	}
	m.mu.Unlock()

	if !stillConnected {
		m.closeConns(connId)
		return 0, errNotConnected
	}
	if raced {
		// Lời gọi song song đã đăng ký kết nối cùng hồ sơ/database: dùng chung nó, đóng kết nối vừa mở.
		m.closeConns(connId)
		return old.connId, nil
	}
	if hadOld {
		m.closeConns(old.connId)
	}
	return connId, nil
}

// dbConnOf trả id kết nối và tên database đã chuẩn hoá (dùng cho thông báo lỗi) của database đã mở trên cây:
// SQLite là kết nối chính, server tra theo tên database.
func (m *submoduleConnMng) dbConnOf(profileId, database string) (uint64, string, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	main, ok := m.mains[profileId]
	if !ok {
		return 0, "", errNotConnected
	}
	if !multiDatabase(main.params.Driver) {
		return main.connId, database, nil
	}
	db := dbName(main, database)
	connId, ok := main.dbs[db]
	if !ok {
		return 0, db, errDbNotOpen
	}
	return connId, db, nil
}

// dbConnFail trả thông báo cho lỗi của dbConnOf: chưa kết nối là DBE014, database chưa mở là DBE017.
func dbConnFail[T any](
	m *submoduleConnMng,
	output models.Output[T],
	profileId, database string,
	err error,
) models.Output[T] {
	if errors.Is(err, errDbNotOpen) {
		return output.ThrowError(models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, DBE017, "",
			map[string]any{"database": database}))
	}
	return output.ThrowError(m.notConnectedMessage(profileId))
}

// schemaTree đọc cây đối tượng của database đã mở.
func (m *submoduleConnMng) schemaTree(
	ctx context.Context,
	profileId, database string,
) models.Output[models.SchemaTreeOutput] {
	output := models.NewOutput[models.SchemaTreeOutput]()

	connId, db, err := m.dbConnOf(profileId, database)
	if err != nil {
		return dbConnFail(m, output, profileId, db, err)
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	res, err := callNative[models.SchemaTreeOutput](ctx, m.native, "schemaTree", connParams{connId})
	if err != nil {
		logCallFailure(ctx, m.logger, "read schema tree failed", err, "profileId", profileId)
		return failCall(ctx, output, err, metaTimeout, nil)
	}
	output.Body = res
	return output
}

// tableInfo đọc cấu trúc bảng của database đã mở.
func (m *submoduleConnMng) tableInfo(
	ctx context.Context,
	input models.TableInfoInput,
) models.Output[models.TableInfoOutput] {
	output := models.NewOutput[models.TableInfoOutput]()

	connId, db, err := m.dbConnOf(input.ProfileId, input.Database)
	if err != nil {
		return dbConnFail(m, output, input.ProfileId, db, err)
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	res, err := callNative[models.TableInfoOutput](ctx, m.native, "tableInfo",
		tableInfoParams{connId, input.Schema, input.Table})
	if err != nil {
		logCallFailure(ctx, m.logger, "read table info failed", err, "profileId", input.ProfileId)
		return failCall(ctx, output, err, metaTimeout, map[string]any{"name": input.Table})
	}
	output.Body = res
	return output
}

// schemaMetadata đọc schema, bảng, cột, khóa ngoại (Redis: danh sách lệnh) của database đã mở.
// JSON của native được chuyển nguyên, không giải mã.
func (m *submoduleConnMng) schemaMetadata(
	ctx context.Context,
	input models.SchemaMetadataInput,
) models.Output[models.SchemaMetadataOutput] {
	output := models.NewOutput[models.SchemaMetadataOutput]()

	connId, db, err := m.dbConnOf(input.ProfileId, input.Database)
	if err != nil {
		return dbConnFail(m, output, input.ProfileId, db, err)
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	params := schemaMetadataParams{ConnId: connId}
	if input.Schema != "" {
		params.Schema = &input.Schema
	}
	raw, err := callNativeRaw(ctx, m.native, "schemaMetadata", params)
	if err != nil {
		logCallFailure(ctx, m.logger, "read schema metadata failed", err, "profileId", input.ProfileId)
		return failCall(ctx, output, err, metaTimeout, map[string]any{"name": db})
	}
	output.Body = models.SchemaMetadataOutput{}.WithRaw(raw)
	return output
}

// listTableStats đọc số dòng ước lượng, dung lượng và comment của mọi bảng trên kết nối của cây.
// JSON của native được chuyển nguyên, không giải mã.
func (m *submoduleConnMng) listTableStats(
	ctx context.Context,
	input models.TableStatsInput,
) models.Output[models.TableStatsOutput] {
	output := models.NewOutput[models.TableStatsOutput]()

	connId, db, err := m.dbConnOf(input.ProfileId, input.Database)
	if err != nil {
		return dbConnFail(m, output, input.ProfileId, db, err)
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	params := schemaMetadataParams{ConnId: connId}
	if input.Schema != "" {
		params.Schema = &input.Schema
	}
	raw, err := callNativeRaw(ctx, m.native, "tableStats", params)
	if err != nil {
		logCallFailure(ctx, m.logger, "read table stats failed", err, "profileId", input.ProfileId)
		return failCall(ctx, output, err, metaTimeout, map[string]any{"name": db})
	}
	output.Body = models.TableStatsOutput{}.WithRaw(raw)
	return output
}

// createForeignKey tạo khóa ngoại trên database đã mở. Thông báo DBS002 chỉ có khi chạy thật thành công.
func (m *submoduleConnMng) createForeignKey(
	ctx context.Context,
	input models.CreateForeignKeyInput,
) models.Output[models.CreateForeignKeyOutput] {
	output := models.NewOutput[models.CreateForeignKeyOutput]()

	connId, db, err := m.dbConnOf(input.ProfileId, input.Database)
	if err != nil {
		return dbConnFail(m, output, input.ProfileId, db, err)
	}

	ctx, release := m.cancels.begin(ctx, input.RequestId)
	defer release()
	ctx, cancel := withCallContext(ctx, m.app.Context(), queryTimeout)
	defer cancel()

	res, err := callNative[models.CreateForeignKeyOutput](ctx, m.native, "createForeignKey", createForeignKeyParams{
		connId, input.Schema, input.Table, input.Column, input.RefSchema, input.RefTable, input.RefColumn,
		input.Name, input.OnDelete, input.OnUpdate, input.DryRun,
	})
	if err != nil {
		logCallFailure(ctx, m.logger, "create foreign key failed", err, "profileId", input.ProfileId)
		return failCall(ctx, output, err, queryTimeout, map[string]any{"name": input.Name})
	}
	output.Body = res
	if input.DryRun {
		return output
	}
	return *output.AddMessage(models.NewParamsMessage(cnst.MessageTypeSuccess, cnst.Db, DBS002, "",
		map[string]any{"name": input.Name}))
}

// listDatabases liệt kê database trên server của hồ sơ server đã kết nối.
func (m *submoduleConnMng) listDatabases(
	ctx context.Context,
	profileId string,
) models.Output[models.ListDatabasesOutput] {
	output := models.NewOutput[models.ListDatabasesOutput]()

	main, ok := m.mainOf(profileId)
	if !ok {
		return output.ThrowError(m.notConnectedMessage(profileId))
	}
	if !multiDatabase(main.params.Driver) {
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, errUnsupported.Error()))
	}

	ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
	defer cancel()

	res, err := callNative[models.ListDatabasesOutput](ctx, m.native, "listDatabases", connParams{main.connId})
	if err != nil {
		logCallFailure(ctx, m.logger, "list databases failed", err, "profileId", profileId)
		return failCall(ctx, output, err, metaTimeout, nil)
	}
	output.Body = res
	return output
}

// openDatabase mở kết nối riêng tới database của hồ sơ server; database đã mở thì không làm gì.
// Database đăng nhập dùng lại kết nối chính.
func (m *submoduleConnMng) openDatabase(ctx context.Context, profileId, database string) models.Output[bool] {
	output := models.NewOutput[bool]()

	main, ok := m.mainOf(profileId)
	if !ok {
		return output.ThrowError(m.notConnectedMessage(profileId))
	}
	if !multiDatabase(main.params.Driver) {
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, errUnsupported.Error()))
	}
	db := dbName(main, database)

	m.mu.RLock()
	_, opened := m.mains[profileId].dbs[db]
	m.mu.RUnlock()
	if opened {
		output.Body = true
		return output
	}

	connId := main.connId
	// pending theo dõi lần mở kết nối riêng để closeDatabase chạy lúc đang mở có thể đánh dấu closed.
	pending := &pendingOpen{profileId: profileId, database: db}
	if db != main.params.Database {
		ctx, cancel := withCallContext(ctx, m.app.Context(), metaTimeout)
		defer cancel()

		m.mu.Lock()
		m.dbOpening[pending] = struct{}{}
		m.mu.Unlock()

		p := main.params
		p.Database = db
		var err error
		connId, err = m.open(ctx, p)
		if err != nil {
			m.mu.Lock()
			delete(m.dbOpening, pending)
			m.mu.Unlock()
			logCallFailure(ctx, m.logger, "open database failed", err, "profileId", profileId, "database", db)
			return failCall(ctx, output, err, metaTimeout, nil)
		}
	}

	m.mu.Lock()
	closed := pending.closed // đặt bởi closeDatabase trong lúc lần mở này đang chạy
	delete(m.dbOpening, pending)
	cur, stillConnected := m.mains[profileId]
	_, raced := cur.dbs[db]
	keep := stillConnected && cur.connId == main.connId && !raced && !closed
	if keep {
		cur.dbs[db] = connId
	}
	m.mu.Unlock()

	if keep {
		m.emitConn(profileId, db, true)
	}
	if !keep {
		if connId != main.connId {
			m.closeConns(connId)
		}
		if closed {
			return output.ThrowError() // đã đóng database trong lúc mở, không ai chờ kết quả
		}
		if !stillConnected || cur.connId != main.connId {
			return output.ThrowError(m.notConnectedMessage(profileId))
		}
	}
	output.Body = true
	return output
}

// closeDatabase đóng kết nối của database và mọi kết nối tab đang dùng database đó. Kết nối chính (database đăng nhập)
// vẫn được giữ tới khi ngắt kết nối hồ sơ. Hồ sơ chưa kết nối hoặc là SQLite thì không làm gì.
func (m *submoduleConnMng) closeDatabase(profileId, database string) models.Output[bool] {
	output := models.NewOutput[bool]()
	output.Body = true

	var ids []uint64
	m.mu.Lock()
	main, ok := m.mains[profileId]
	if !ok || !multiDatabase(main.params.Driver) {
		m.mu.Unlock()
		return output
	}
	db := dbName(main, database)
	id, wasOpen := main.dbs[db]
	if wasOpen {
		delete(main.dbs, db)
		if id != main.connId {
			ids = append(ids, id)
		}
	}
	for tabId, tab := range m.tabs {
		if tab.profileId == profileId && tab.database == db {
			ids = append(ids, tab.connId)
			delete(m.tabs, tabId)
		}
	}
	// Lần mở tab đang chạy cho database này (kể cả tab đã có kết nối); chỉ đánh dấu đúng database vì cùng tab
	// có thể đang mở database khác.
	for _, pending := range m.opening {
		for p := range pending {
			if p.profileId == profileId && p.database == db {
				p.closed = true
			}
		}
	}
	// Lần openDatabase đang mở kết nối cho database này: mở xong sẽ tự đóng, không ghi vào main.dbs.
	for p := range m.dbOpening {
		if p.profileId == profileId && p.database == db {
			p.closed = true
		}
	}
	m.mu.Unlock()

	// Phát trước khi đóng (có thể chậm) để event mở lại không đến trước event đóng này.
	if wasOpen {
		m.emitConn(profileId, db, false)
	}
	m.closeConns(ids...)
	return output
}
