package db

import (
	"S3Browser/internal/pkg/cnst"
	dbpkg "S3Browser/internal/pkg/db"
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/zalando/go-keyring"
)

const (
	filePassword  = "correct-horse"
	allProviders  = "sqlite postgres mysql mariadb sqlserver mongodb redis"
	missingSuffix = "s3b-missing-dir"
)

type fileHarness struct {
	mod   *Module
	q     *sqlc.Queries
	km    *utils.KeyManager
	files string // thư mục chứa file SQLite có thật
}

// newFileHarness dựng Module bằng NewModule (đúng đường dựng thật) trên DB ứng dụng tạm, dùng keyring giả (với
// -tags portable thì KeyManager ghi khoá cạnh file exe của test).
func newFileHarness(t *testing.T) *fileHarness {
	t.Helper()
	keyring.MockInit() // khoá nằm trong bộ nhớ, không đụng keyring của máy
	sqlDB, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "data.db")+"?_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := dbpkg.RunMigrations(context.Background(), sqlDB); err != nil {
		t.Fatal(err)
	}
	km, err := utils.NewKeyManager("S3BrowserTest")
	if err != nil {
		t.Fatal(err)
	}
	app := application.New(application.Options{})
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return &fileHarness{
		mod: NewModule(app, logger, sqlDB, km), q: sqlc.New(sqlDB), km: km, files: t.TempDir(),
	}
}

func (h *fileHarness) count(t *testing.T) int {
	t.Helper()
	rows, err := h.q.SelectAllDbProfile(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return len(rows)
}

// input trả dữ liệu tạo hồ sơ hợp lệ cho provider; SQLite trỏ tới file có thật.
func (h *fileHarness) input(t *testing.T, provider string) models.DbProfileInput {
	t.Helper()
	if provider == providerSqlite {
		path := filepath.Join(h.files, "lite.db")
		if err := os.WriteFile(path, nil, 0o600); err != nil {
			t.Fatal(err)
		}
		return models.DbProfileInput{
			Name: "p-sqlite", Color: "#d0ebff", Provider: provider,
			Config: models.DbProfileConfig{FilePath: path, ReadOnly: true},
		}
	}
	in := networkInputs()[provider]
	in.Color = "#d0ebff"
	in.Config.SslMode = "require"
	return in
}

func (h *fileHarness) create(t *testing.T, in models.DbProfileInput) models.DbProfileOutput {
	t.Helper()
	out := h.mod.CreateDbProfile(in)
	if !out.Result {
		t.Fatalf("create failed: %+v", out.MessageList)
	}
	return out.Body
}

// exportFile xuất hồ sơ ra file tạm (không qua hộp thoại).
func (h *fileHarness) exportFile(
	t *testing.T, id string, includeSecret bool, password string,
) (string, models.Output[string]) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "profile.json")
	out := h.mod.profileFileMng.exportTo(
		models.ExportProfileInput{Id: id, IncludeSecret: includeSecret, Password: password},
		func(string) (string, error) { return path, nil },
	)
	return path, out
}

func msgCodes(msgs []models.Message) []string {
	out := make([]string, 0, len(msgs))
	for _, m := range msgs {
		out = append(out, m.MessageCode)
	}
	return out
}

func writeFile(t *testing.T, content []byte) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "in.json")
	if err := os.WriteFile(p, content, 0o600); err != nil {
		t.Fatal(err)
	}
	return p
}

// editFile đọc file JSON xuất ra, cho edit sửa cây JSON rồi ghi sang file mới.
func editFile(t *testing.T, path string, edit func(doc map[string]any)) string {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	edit(doc)
	out, err := json.Marshal(doc)
	if err != nil {
		t.Fatal(err)
	}
	return writeFile(t, out)
}

// RG-B2-01: CreateDbProfile của 7 provider vẫn lưu đúng như cũ.
func TestCreateDbProfileAllProviders(t *testing.T) {
	h := newFileHarness(t)
	for _, provider := range strings.Fields(allProviders) {
		t.Run(provider, func(t *testing.T) {
			in := h.input(t, provider)
			out := h.mod.CreateDbProfile(in)
			if !out.Result || out.Body.Provider != provider || out.Body.Name != in.Name || out.Body.Id == "" {
				t.Fatalf("out = %+v", out)
			}
			if wantSecret := provider != providerSqlite; out.Body.HasSecret != wantSecret {
				t.Errorf("HasSecret = %v, want %v", out.Body.HasSecret, wantSecret)
			}
			sqliteCfgLost := out.Body.Config.FilePath != in.Config.FilePath || !out.Body.Config.ReadOnly
			if provider == providerSqlite && sqliteCfgLost {
				t.Errorf("config = %+v", out.Body.Config)
			}
		})
	}
}

// Xuất rồi nhập: 7 provider x có/không secret -> cấu hình bằng nhau, secret giải mã đúng.
func TestExportImportRoundTrip(t *testing.T) {
	for _, provider := range strings.Fields(allProviders) {
		for _, withSecret := range []bool{true, false} {
			name := provider + "/không secret"
			if withSecret {
				name = provider + "/có secret"
			}
			t.Run(name, func(t *testing.T) {
				h := newFileHarness(t)
				orig := h.create(t, h.input(t, provider))
				password := ""
				if withSecret {
					password = filePassword
				}
				path, exp := h.exportFile(t, orig.Id, withSecret, password)
				if !exp.Result || exp.Body != path || !slices.Equal(msgCodes(exp.MessageList), []string{DBS003}) {
					t.Fatalf("export = %+v", exp)
				}
				if exp.MessageList[0].MessageType != cnst.MessageTypeSuccess ||
					exp.MessageList[0].Params["name"] != orig.Name {
					t.Errorf("DBS003 = %+v", exp.MessageList[0])
				}

				raw, err := os.ReadFile(path)
				if err != nil {
					t.Fatal(err)
				}
				var doc struct {
					Format  string          `json:"format"`
					Version int             `json:"version"`
					Profile map[string]any  `json:"profile"`
					Secret  json.RawMessage `json:"secret"`
				}
				if err := json.Unmarshal(raw, &doc); err != nil {
					t.Fatalf("file không phải JSON: %v", err)
				}
				if doc.Format != "s3browser-db-profile" || doc.Version != 1 || doc.Profile["provider"] != provider ||
					doc.Profile["name"] != orig.Name || doc.Profile["color"] != "#d0ebff" {
					t.Errorf("file = %s", raw)
				}
				wantSecretInFile := withSecret && provider != providerSqlite
				if (doc.Secret != nil) != wantSecretInFile {
					t.Errorf("có secret trong file = %v, want %v", doc.Secret != nil, wantSecretInFile)
				}
				if strings.Contains(string(raw), `"pw"`) || strings.Contains(string(raw), "noPassword") {
					t.Errorf("file lộ secret hoặc có noPassword: %s", raw)
				}

				imp := h.mod.ImportDbProfile(models.ImportProfileInput{Path: path, Password: password})
				if !imp.Result || !slices.Equal(msgCodes(imp.MessageList), []string{DBS004}) {
					t.Fatalf("import = %+v", imp)
				}
				if imp.MessageList[0].Params["name"] != orig.Name+" (2)" {
					t.Errorf("DBS004 params = %v", imp.MessageList[0].Params)
				}
				got := imp.Body
				if got.Id == orig.Id || got.Name != orig.Name+" (2)" || got.Color != orig.Color ||
					got.Provider != orig.Provider || got.Config != orig.Config {
					t.Errorf("imported = %+v, orig = %+v", got, orig)
				}
				if got.HasSecret != wantSecretInFile {
					t.Errorf("HasSecret = %v, want %v", got.HasSecret, wantSecretInFile)
				}
				if wantSecretInFile {
					row, err := h.q.SelectDbProfileById(context.Background(), got.Id)
					if err != nil {
						t.Fatal(err)
					}
					if plain, err := h.km.Decrypt(row.Secret.String); err != nil || plain != "pw" {
						t.Errorf("secret = %q (%v), want pw", plain, err)
					}
				}
				if n := h.count(t); n != 2 {
					t.Errorf("số profile = %d, want 2", n)
				}
			})
		}
	}
}

// noPassword không được xuất và không được nhập.
func TestExportDropsNoPassword(t *testing.T) {
	h := newFileHarness(t)
	orig := h.create(t, h.input(t, providerPostgres))
	row, err := h.q.SelectDbProfileById(context.Background(), orig.Id)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := h.mod.connMng.setNoPassword(row, true); err != nil {
		t.Fatal(err)
	}
	path, exp := h.exportFile(t, orig.Id, false, "")
	if !exp.Result {
		t.Fatalf("export = %+v", exp)
	}
	if raw, _ := os.ReadFile(path); strings.Contains(string(raw), "noPassword") {
		t.Errorf("file có noPassword: %s", raw)
	}
	imp := h.mod.ImportDbProfile(models.ImportProfileInput{Path: path})
	if !imp.Result || imp.Body.Config.NoPassword {
		t.Errorf("import = %+v", imp)
	}
}

func TestExportTo(t *testing.T) {
	h := newFileHarness(t)
	orig := h.create(t, h.input(t, providerPostgres))
	never := func(t *testing.T) func(string) (string, error) {
		return func(string) (string, error) { t.Fatal("không được mở hộp thoại"); return "", nil }
	}

	t.Run("mật khẩu ngắn -> DBE033", func(t *testing.T) {
		out := h.mod.profileFileMng.exportTo(
			models.ExportProfileInput{Id: orig.Id, IncludeSecret: true, Password: "short"}, never(t))
		if out.Result || !slices.Equal(msgCodes(out.MessageList), []string{DBE033}) {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("mật khẩu 8 ký tự tính theo rune", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "x.json")
		out := h.mod.profileFileMng.exportTo(
			models.ExportProfileInput{Id: orig.Id, IncludeSecret: true, Password: "ếếếếếếếế"},
			func(string) (string, error) { return path, nil })
		if !out.Result {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("id không có -> DBE012", func(t *testing.T) {
		out := h.mod.profileFileMng.exportTo(models.ExportProfileInput{Id: "missing"}, never(t))
		if out.Result || !slices.Equal(msgCodes(out.MessageList), []string{DBE012}) {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("huỷ hộp thoại -> body rỗng, không thông báo", func(t *testing.T) {
		out := h.mod.profileFileMng.exportTo(models.ExportProfileInput{Id: orig.Id},
			func(string) (string, error) { return "", nil })
		if !out.Result || out.Body != "" || len(out.MessageList) != 0 {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("tên gợi ý và thêm đuôi .json", func(t *testing.T) {
		var suggested string
		dir := t.TempDir()
		out := h.mod.profileFileMng.exportTo(models.ExportProfileInput{Id: orig.Id},
			func(name string) (string, error) { suggested = name; return filepath.Join(dir, "out"), nil })
		if !out.Result || out.Body != filepath.Join(dir, "out.json") || suggested != "p_postgres.json" {
			t.Errorf("body=%q suggested=%q", out.Body, suggested)
		}
	})
	t.Run("ghi lỗi -> DBE027 kèm tên", func(t *testing.T) {
		bad := filepath.Join(t.TempDir(), missingSuffix, "x.json")
		out := h.mod.profileFileMng.exportTo(models.ExportProfileInput{Id: orig.Id},
			func(string) (string, error) { return bad, nil })
		if out.Result || !slices.Equal(msgCodes(out.MessageList), []string{DBE027}) ||
			out.MessageList[0].Params["name"] != orig.Name {
			t.Errorf("out = %+v", out)
		}
	})
}

// Mỗi trường hợp lỗi: đúng mã, Result=false, số profile không đổi.
func TestImportDbProfileFailures(t *testing.T) {
	h := newFileHarness(t)
	orig := h.create(t, h.input(t, providerPostgres))
	sealed, exp := h.exportFile(t, orig.Id, true, filePassword)
	if !exp.Result {
		t.Fatal("export failed")
	}
	before := h.count(t)

	s3File := `{"format":"s3browser-profile","version":1,` +
		`"profile":{"name":"x","provider":"aws","endpoint":"","authType":"static","authConfig":{}}}`
	tests := []struct {
		name     string
		path     func(t *testing.T) string
		password string
		want     string
	}{
		{"file S3 -> DBE031", func(t *testing.T) string { return writeFile(t, []byte(s3File)) }, "", DBE031},
		{"JSON hỏng", func(t *testing.T) string { return writeFile(t, []byte("{oops")) }, "", DBE029},
		{"format lạ", func(t *testing.T) string {
			return writeFile(t, []byte(`{"format":"other","version":1,"profile":{"provider":"postgres"}}`))
		}, "", DBE029},
		{"thiếu profile", func(t *testing.T) string {
			return writeFile(t, []byte(`{"format":"s3browser-db-profile","version":1}`))
		}, "", DBE029},
		{"provider lạ", func(t *testing.T) string {
			return editFile(t, sealed, func(d map[string]any) {
				delete(d, "secret")
				d["profile"].(map[string]any)["provider"] = "oracle"
			})
		}, "", DBE029},
		{"cấu hình thiếu host", func(t *testing.T) string {
			return editFile(t, sealed, func(d map[string]any) {
				delete(d, "secret")
				d["profile"].(map[string]any)["config"].(map[string]any)["host"] = ""
			})
		}, "", DBE029},
		{"version 2 -> DBE030", func(t *testing.T) string {
			return editFile(t, sealed, func(d map[string]any) { d["version"] = 2 })
		}, "", DBE030},
		{"quá 1 MiB -> DBE028", func(t *testing.T) string { return writeFile(t, make([]byte, 1<<20+1)) }, "", DBE028},
		{"file không tồn tại -> DBE028", func(t *testing.T) string {
			return filepath.Join(t.TempDir(), "none.json")
		}, "", DBE028},
		{"sai mật khẩu -> DBE032", func(t *testing.T) string { return sealed }, "wrong-password", DBE032},
		{"sửa host trong file -> DBE032", func(t *testing.T) string {
			return editFile(t, sealed, func(d map[string]any) {
				d["profile"].(map[string]any)["config"].(map[string]any)["host"] = "evil.example"
			})
		}, filePassword, DBE032},
		{"thiếu mật khẩu -> DBE033", func(t *testing.T) string { return sealed }, "", DBE033},
		{"mật khẩu ngắn -> DBE033", func(t *testing.T) string { return sealed }, "short", DBE033},
		{"FilePath UNC -> DBE029", func(t *testing.T) string {
			return writeFile(t, []byte(`{"format":"s3browser-db-profile","version":1,`+
				`"profile":{"name":"u","provider":"sqlite","config":{"filePath":"\\\\host\\share\\a.db"}}}`))
		}, "", DBE029},
		{"FilePath UNC dạng //", func(t *testing.T) string {
			return writeFile(t, []byte(`{"format":"s3browser-db-profile","version":1,`+
				`"profile":{"name":"u","provider":"sqlite","config":{"filePath":"//host/share/a.db"}}}`))
		}, "", DBE029},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			out := h.mod.ImportDbProfile(models.ImportProfileInput{Path: tt.path(t), Password: tt.password})
			if out.Result || !slices.Equal(msgCodes(out.MessageList), []string{tt.want}) {
				t.Fatalf("Result=%v codes=%v, want [%s]", out.Result, msgCodes(out.MessageList), tt.want)
			}
			if out.MessageList[0].MessageType != cnst.MessageTypeError {
				t.Errorf("type = %q", out.MessageList[0].MessageType)
			}
			if tt.want == DBE030 && out.MessageList[0].Params["version"] != 2 {
				t.Errorf("params = %v", out.MessageList[0].Params)
			}
			if n := h.count(t); n != before {
				t.Errorf("số profile %d -> %d, không được đổi", before, n)
			}
		})
	}
}

func TestImportDbProfileNames(t *testing.T) {
	h := newFileHarness(t)
	orig := h.create(t, h.input(t, providerRedis))
	path, _ := h.exportFile(t, orig.Id, false, "")

	var names []string
	for range 2 {
		out := h.mod.ImportDbProfile(models.ImportProfileInput{Path: path})
		if !out.Result {
			t.Fatalf("import = %+v", out)
		}
		names = append(names, out.Body.Name)
	}
	if !slices.Equal(names, []string{"p-redis (2)", "p-redis (3)"}) {
		t.Errorf("names = %v", names)
	}

	long := strings.Repeat("ế", 150)
	longPath := editFile(t, path, func(d map[string]any) { d["profile"].(map[string]any)["name"] = long })
	first := h.mod.ImportDbProfile(models.ImportProfileInput{Path: longPath})
	second := h.mod.ImportDbProfile(models.ImportProfileInput{Path: longPath})
	if !first.Result || !second.Result {
		t.Fatalf("import = %+v / %+v", first, second)
	}
	if first.Body.Name != strings.Repeat("ế", 100) || second.Body.Name != strings.Repeat("ế", 96)+" (2)" {
		t.Errorf("names = %q / %q", first.Body.Name, second.Body.Name)
	}
}

func TestImportDbProfileMissingPaths(t *testing.T) {
	h := newFileHarness(t)
	missing := filepath.Join(os.TempDir(), missingSuffix, "x")
	existing := filepath.Join(h.files, "ca.pem")
	if err := os.WriteFile(existing, []byte("pem"), 0o600); err != nil {
		t.Fatal(err)
	}
	netFile := func(ca string) string {
		doc, _ := json.Marshal(map[string]any{
			"format": "s3browser-db-profile", "version": 1,
			"profile": map[string]any{"name": "n", "provider": "postgres", "config": map[string]any{
				"host": "db", "port": 5432, "username": "u", "sslMode": "require", "caFile": ca,
			}},
		})
		return writeFile(t, doc)
	}
	sqliteFile := func(p string) string {
		doc, _ := json.Marshal(map[string]any{
			"format": "s3browser-db-profile", "version": 1,
			"profile": map[string]any{"name": "s", "provider": "sqlite", "config": map[string]any{"filePath": p}},
		})
		return writeFile(t, doc)
	}

	tests := []struct {
		name       string
		path       string
		wantCode   string
		wantFields string
		check      func(t *testing.T, b models.DbProfileOutput)
	}{
		{"CaFile mất -> xoá, DBW002", netFile(missing), DBW002, "CA certificate",
			func(t *testing.T, b models.DbProfileOutput) {
				if b.Config.CaFile != "" {
					t.Errorf("CaFile = %q", b.Config.CaFile)
				}
			}},
		{"CaFile UNC -> xoá, DBW002", netFile(`\\host\share\ca.pem`), DBW002, "CA certificate",
			func(t *testing.T, b models.DbProfileOutput) {
				if b.Config.CaFile != "" {
					t.Errorf("CaFile = %q", b.Config.CaFile)
				}
			}},
		{"CaFile có thật -> giữ, DBS004", netFile(existing), DBS004, "",
			func(t *testing.T, b models.DbProfileOutput) {
				if b.Config.CaFile != existing {
					t.Errorf("CaFile = %q", b.Config.CaFile)
				}
			}},
		{"CaFile rỗng -> DBS004", netFile(""), DBS004, "", func(*testing.T, models.DbProfileOutput) {}},
		{"FilePath mất -> giữ, DBW002", sqliteFile(missing), DBW002, "SQLite file",
			func(t *testing.T, b models.DbProfileOutput) {
				if b.Config.FilePath != missing {
					t.Errorf("FilePath = %q", b.Config.FilePath)
				}
			}},
		{"FilePath có thật -> DBS004", sqliteFile(existing), DBS004, "",
			func(t *testing.T, b models.DbProfileOutput) {
				if b.Config.FilePath != existing {
					t.Errorf("FilePath = %q", b.Config.FilePath)
				}
			}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			out := h.mod.ImportDbProfile(models.ImportProfileInput{Path: tt.path})
			if !out.Result || !slices.Equal(msgCodes(out.MessageList), []string{tt.wantCode}) {
				t.Fatalf("out = %+v", out)
			}
			msg := out.MessageList[0]
			if tt.wantCode == DBW002 {
				if msg.MessageType != cnst.MessageTypeWarn || msg.Params["fields"] != tt.wantFields ||
					msg.Params["name"] != out.Body.Name {
					t.Errorf("DBW002 = %+v", msg)
				}
			}
			tt.check(t, out.Body)
		})
	}
}
