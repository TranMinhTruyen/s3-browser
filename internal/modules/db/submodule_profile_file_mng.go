package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"encoding/json"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	dbProfileFileFormat  = "s3browser-db-profile"
	s3ProfileFileFormat  = "s3browser-profile"
	dbProfileFileVersion = 1
	// maxProfileNameLen là độ dài tối đa của tên hồ sơ (tính bằng ký tự).
	maxProfileNameLen = 100
)

// dbProfileFile là nội dung file hồ sơ cơ sở dữ liệu đã xuất (phiên bản 1). Không có id, dấu thời gian hay noPassword.
type dbProfileFile struct {
	Format  string                `json:"format"`
	Version int                   `json:"version"`
	Profile *dbFileProfile        `json:"profile"`
	Secret  *utils.PasswordSealed `json:"secret,omitempty"`
}

// dbFileProfile là phần hồ sơ trong file.
type dbFileProfile struct {
	Name     string                 `json:"name"`
	Color    string                 `json:"color,omitempty"`
	Provider string                 `json:"provider"`
	Config   models.DbProfileConfig `json:"config"`
}

// dbFileSecret là secret dạng văn bản thuần được mã hóa vào dbProfileFile.Secret.
type dbFileSecret struct {
	Password string `json:"password"`
}

// secretAAD trả về dữ liệu xác thực bổ sung của secret: định dạng, provider, host, port, username dưới dạng mảng JSON.
// Sửa một trường trong file thì không thể giải mã secret (DBE032).
func secretAAD(p *dbFileProfile) []byte {
	aad, _ := json.Marshal([]any{dbProfileFileFormat, p.Provider, p.Config.Host, p.Config.Port, p.Config.Username})
	return aad
}

// submoduleProfileFileMng xuất hồ sơ cơ sở dữ liệu ra và nhập hồ sơ từ file JSON.
type submoduleProfileFileMng struct {
	logger   *slog.Logger
	app      *application.App
	q        *sqlc.Queries
	profiles *submoduleProfileMng
	km       *utils.KeyManager
}

// newSubmoduleProfileFileMng tạo submodule quản lý file hồ sơ; hồ sơ nhập được lưu qua profiles.
func newSubmoduleProfileFileMng(
	app *application.App,
	logger *slog.Logger,
	q *sqlc.Queries,
	profiles *submoduleProfileMng,
	km *utils.KeyManager,
) *submoduleProfileFileMng {
	return &submoduleProfileFileMng{
		logger: logger.With("submodules", "profile_file"), app: app, q: q, profiles: profiles, km: km,
	}
}

// fileMessage tạo thông báo lỗi của file hồ sơ; detail không bao giờ chứa nội dung file hay secret.
func fileMessage(code string, err error) *models.Message {
	detail := ""
	if err != nil {
		detail = err.Error()
	}
	msg := models.NewMessage(cnst.MessageTypeError, cnst.Db, code, detail)
	return &msg
}

// exportAction mở hộp thoại lưu của hệ điều hành để chọn file, sau đó ghi hồ sơ vào đó.
func (m *submoduleProfileFileMng) exportAction(input models.ExportProfileInput) models.Output[string] {
	return m.exportTo(input, func(filename string) (string, error) { return utils.ChooseSaveJSON(m.app, filename) })
}

// exportTo xuất hồ sơ vào đường dẫn choosePath trả về (kèm tên file gợi ý). Đường dẫn rỗng hoặc hộp thoại bị hủy thì
// kết thúc im lặng với body rỗng. Mật khẩu và secret không bao giờ được ghi log hoặc đưa vào thông báo.
func (m *submoduleProfileFileMng) exportTo(
	input models.ExportProfileInput,
	choosePath func(filename string) (string, error),
) models.Output[string] {
	output := models.NewOutput[string]()

	if input.IncludeSecret && len([]rune(input.Password)) < utils.MinExportPasswordLen {
		return output.ThrowError(*fileMessage(DBE033, nil))
	}
	row, err := m.q.SelectDbProfileById(m.app.Context(), input.Id)
	if err != nil {
		m.logger.Error("export: get profile failed", "profileId", input.Id, "error", err)
		return output.ThrowError(*fileMessage(DBE012, err))
	}

	data, err := m.buildFile(row, input)
	if err != nil {
		m.logger.Error("export: build file failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE027, row.Name, err.Error()))
	}

	path, err := choosePath(utils.SafeFileName(row.Name) + ".json")
	if utils.IsDialogCancelled(err) || (err == nil && path == "") {
		m.logger.Debug("export db profile dialog cancelled")
		return output
	}
	if err == nil {
		if !strings.EqualFold(filepath.Ext(path), ".json") {
			path += ".json"
		}
		err = utils.WriteJSONFile(path, data)
	}
	if err != nil {
		m.logger.Error("export: write file failed", "profileId", input.Id, "error", err)
		return output.ThrowError(nameMessage(DBE027, row.Name, err.Error()))
	}

	output.Body = path
	output.AddMessage(
		models.NewParamsMessage(cnst.MessageTypeSuccess, cnst.Db, DBS003, "", map[string]any{"name": row.Name}),
	)
	return output
}

// buildFile tạo JSON của file hồ sơ. Secret chỉ có khi input.IncludeSecret và hồ sơ có mật khẩu đã lưu, được mã hóa
// bằng input.Password; file không bao giờ chứa mật khẩu dạng văn bản thuần.
func (m *submoduleProfileFileMng) buildFile(row sqlc.DbProfile, input models.ExportProfileInput) ([]byte, error) {
	cfg, err := parseConfig(row)
	if err != nil {
		return nil, err
	}
	cfg.NoPassword = false
	file := dbProfileFile{
		Format:  dbProfileFileFormat,
		Version: dbProfileFileVersion,
		Profile: &dbFileProfile{Name: row.Name, Color: row.Color, Provider: row.Provider, Config: cfg},
	}

	if input.IncludeSecret && row.Provider != providerSqlite && row.Secret.String != "" {
		password, err := m.km.Decrypt(row.Secret.String)
		if err != nil {
			return nil, err
		}
		plain, err := json.Marshal(dbFileSecret{Password: password})
		if err != nil {
			return nil, err
		}
		sealed, err := utils.SealWithPassword(plain, input.Password, secretAAD(file.Profile))
		if err != nil {
			return nil, err
		}
		file.Secret = &sealed
	}
	return json.MarshalIndent(file, "", "  ")
}

// chooseImport mở hộp thoại của hệ điều hành để chọn và kiểm tra file hồ sơ. Hủy thao tác sẽ trả body rỗng.
func (m *submoduleProfileFileMng) chooseImport() models.Output[models.ImportFileOutput] {
	output := models.NewOutput[models.ImportFileOutput]()

	path, err := utils.ChooseOpenJSON(m.app)
	if utils.IsDialogCancelled(err) || (err == nil && path == "") {
		m.logger.Debug("import db profile dialog cancelled")
		return output
	}
	if err != nil {
		m.logger.Error("import: choose file failed", "error", err)
		return output.ThrowError(*fileMessage(DBE013, err))
	}

	file, failure := m.readFile(path)
	if failure != nil {
		return output.ThrowError(*failure)
	}
	output.Body = models.ImportFileOutput{Path: path, Name: filepath.Base(path), Encrypted: file.Secret != nil}
	return output
}

// readFile đọc file hồ sơ có kích thước tối đa utils.MaxImportFileSize byte rồi kiểm tra định dạng và phiên bản.
// File hồ sơ S3 được báo riêng để người dùng nhập đúng chế độ.
func (m *submoduleProfileFileMng) readFile(path string) (dbProfileFile, *models.Message) {
	data, err := utils.ReadLimited(path, utils.MaxImportFileSize)
	if err != nil {
		m.logger.Error("import: read file failed", "error", err)
		return dbProfileFile{}, fileMessage(DBE028, err)
	}

	var file dbProfileFile
	if err := json.Unmarshal(data, &file); err != nil {
		return dbProfileFile{}, fileMessage(DBE029, errors.New("not a json profile file"))
	}
	switch {
	case file.Format == s3ProfileFileFormat:
		return dbProfileFile{}, fileMessage(DBE031, nil)
	case file.Format != dbProfileFileFormat:
		return dbProfileFile{}, fileMessage(DBE029, errors.New("unknown file format"))
	case file.Version != dbProfileFileVersion:
		msg := models.NewParamsMessage(
			cnst.MessageTypeError, cnst.Db, DBE030, "", map[string]any{"version": file.Version},
		)
		return dbProfileFile{}, &msg
	case file.Profile == nil:
		return dbProfileFile{}, fileMessage(DBE029, errors.New("missing profile"))
	}
	return file, nil
}

// importFile đọc và kiểm tra lại file hồ sơ, giải mã secret bằng mật khẩu rồi lưu thành hồ sơ mới. Không kết nối.
// Secret và mật khẩu không bao giờ được ghi log hoặc đưa vào thông báo.
func (m *submoduleProfileFileMng) importFile(input models.ImportProfileInput) models.Output[models.DbProfileOutput] {
	output := models.NewOutput[models.DbProfileOutput]()

	file, failure := m.readFile(input.Path)
	if failure != nil {
		return output.ThrowError(*failure)
	}
	p := file.Profile

	var secret dbFileSecret
	if file.Secret != nil {
		if len([]rune(input.Password)) < utils.MinExportPasswordLen {
			return output.ThrowError(*fileMessage(DBE033, nil))
		}
		plain, err := utils.OpenWithPassword(*file.Secret, input.Password, secretAAD(p))
		if err == nil {
			err = json.Unmarshal(plain, &secret)
		}
		if err != nil {
			m.logger.Warn("import: open secret failed")
			return output.ThrowError(*fileMessage(DBE032, err))
		}
	}

	cfg, err := validateConfig(p.Provider, p.Config)
	if err != nil {
		return output.ThrowError(*fileMessage(DBE029, err))
	}
	missing, err := clearMissingPaths(p.Provider, &cfg)
	if err != nil {
		return output.ThrowError(*fileMessage(DBE029, err))
	}

	name, err := m.uniqueProfileName(p.Name)
	if err != nil {
		m.logger.Error("import: get profiles failed", "error", err)
		return output.ThrowError(*fileMessage(DBE012, err))
	}

	created := m.profiles.create(models.DbProfileInput{
		Name: name, Color: p.Color, Provider: p.Provider, Config: cfg, Secret: secret.Password,
	})
	if !created.Result {
		return created
	}

	params := map[string]any{"name": created.Body.Name}
	if len(missing) > 0 {
		params["fields"] = strings.Join(missing, ", ")
		created.AddMessage(models.NewParamsMessage(cnst.MessageTypeWarn, cnst.Db, DBW002, "", params))
	} else {
		created.AddMessage(models.NewParamsMessage(cnst.MessageTypeSuccess, cnst.Db, DBS004, "", params))
	}
	return created
}

// uniqueProfileName cắt name còn maxProfileNameLen ký tự rồi thêm " (n)" nếu trùng tên hồ sơ đang có.
func (m *submoduleProfileFileMng) uniqueProfileName(name string) (string, error) {
	rows, err := m.q.SelectAllDbProfile(m.app.Context())
	if err != nil {
		return "", err
	}
	taken := make(map[string]struct{}, len(rows))
	for _, row := range rows {
		taken[row.Name] = struct{}{}
	}
	runes := []rune(name)
	return utils.UniqueName(string(runes[:min(len(runes), maxProfileNameLen)]), taken, maxProfileNameLen), nil
}

// errUnsafeFilePath là lỗi khi đường dẫn file SQLite trong file hồ sơ trỏ đến máy khác hoặc thiết bị.
var errUnsafeFilePath = errors.New("sqlite file path points to another machine or a device")

// clearMissingPaths xử lý đường dẫn file không tồn tại trên máy này: CaFile bị xóa, FilePath của SQLite được giữ để
// người dùng chọn lại. Trả tên các trường đó. Đường dẫn UNC hoặc dạng thiết bị không bao giờ bị stat: CaFile bị xóa,
// FilePath làm cả file bị từ chối.
func clearMissingPaths(provider string, cfg *models.DbProfileConfig) ([]string, error) {
	if provider == providerSqlite {
		path := utils.ExpandHome(cfg.FilePath)
		if utils.IsUnsafePath(path) {
			return nil, errUnsafeFilePath
		}
		if _, err := os.Stat(path); err != nil {
			return []string{"SQLite file"}, nil
		}
		return nil, nil
	}
	if cfg.CaFile == "" {
		return nil, nil
	}
	path := utils.ExpandHome(cfg.CaFile)
	if utils.IsUnsafePath(path) {
		cfg.CaFile = ""
		return []string{"CA certificate"}, nil
	}
	if _, err := os.Stat(path); err != nil {
		cfg.CaFile = ""
		return []string{"CA certificate"}, nil
	}
	return nil, nil
}
