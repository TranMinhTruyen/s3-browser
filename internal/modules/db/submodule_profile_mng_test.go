package db

import (
	dbpkg "S3Browser/internal/pkg/db"
	"S3Browser/internal/pkg/db/sqlc"
	"S3Browser/internal/pkg/portable"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"log/slog"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// fakeNative giả thư viện native: chỉ hiểu "open" và "close". Server giả chấp nhận kết nối khi mật khẩu khớp
// serverPassword (SQLite luôn thành công).
type fakeNative struct {
	mu             sync.Mutex
	serverPassword string
	failOpen       bool
	onOpen         func()
	opens          []openParams
	nextConn       uint64
}

func (f *fakeNative) cancel(uint64) {}

func (f *fakeNative) call(req []byte) ([]byte, error) {
	var r struct {
		Method string          `json:"method"`
		Params json.RawMessage `json:"params"`
	}
	if err := json.Unmarshal(req, &r); err != nil {
		return nil, err
	}
	if r.Method != "open" {
		return []byte(`{"ok":true,"result":{}}`), nil
	}
	var p openParams
	if err := json.Unmarshal(r.Params, &p); err != nil {
		return nil, err
	}
	f.mu.Lock()
	f.opens = append(f.opens, p)
	hook := f.onOpen
	reject := f.failOpen || (p.Driver != providerSqlite && p.Password != f.serverPassword)
	f.nextConn++
	id := f.nextConn
	f.mu.Unlock()
	if hook != nil {
		hook()
	}
	if reject {
		return []byte(`{"ok":false,"error":{"code":"openFailed","message":"refused"}}`), nil
	}
	return []byte(`{"ok":true,"result":{"connId":` + itoa(id) + `}}`), nil
}

func itoa(n uint64) string {
	b, _ := json.Marshal(n)
	return string(b)
}

type harness struct {
	mod    *Module
	q      *sqlc.Queries
	sqlDB  *sql.DB
	km     *utils.KeyManager
	native *fakeNative
}

// newHarness dựng module trên DB ứng dụng tạm và thư viện native giả. Khoá mã hoá chỉ được tạo ở chế độ portable
// (go test -tags portable) để test không đụng keyring của máy.
func newHarness(t *testing.T) *harness {
	t.Helper()
	if !portable.Enabled {
		t.Skip("cần -tags portable để KeyManager ghi khoá vào thư mục tạm thay vì keyring của máy")
	}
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
	native := &fakeNative{}
	nm := newSubmoduleNativeMng(logger, func() (nativeCaller, error) { return native, nil })
	q := sqlc.New(sqlDB)
	conns := newSubmoduleConnMng(app, logger, nm, q, km)
	return &harness{
		mod: &Module{
			logger:     logger,
			app:        app,
			profileMng: newSubmoduleProfileMng(app, logger, q, conns, km),
			connMng:    conns,
		},
		q: q, sqlDB: sqlDB, km: km, native: native,
	}
}

func (h *harness) stored(t *testing.T, id string) sqlc.DbProfile {
	t.Helper()
	row, err := h.q.SelectDbProfileById(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return row
}

func redisInput(name, secret string) models.DbProfileInput {
	return models.DbProfileInput{
		Name: name, Provider: providerRedis, Secret: secret,
		Config: models.DbProfileConfig{Host: "127.0.0.1", Port: 6379},
	}
}

func networkInputs() map[string]models.DbProfileInput {
	in := map[string]models.DbProfileInput{}
	for provider, user := range map[string]string{
		providerPostgres: "u", providerMysql: "u", providerMariadb: "u", providerSqlserver: "u",
		providerMongodb: "", providerRedis: "",
	} {
		database := "d"
		if provider == providerRedis {
			database = "3"
		}
		in[provider] = models.DbProfileInput{
			Name: "p-" + provider, Provider: provider, Secret: "pw",
			Config: models.DbProfileConfig{Host: "h", Port: 1234, Database: database, Username: user},
		}
	}
	return in
}

// RG-B1-01: tạo và sửa từng provider vẫn lưu đúng cấu hình, không có noPassword; SQLite không có field mạng.
func TestProfileCreateUpdateStoresConfig(t *testing.T) {
	h := newHarness(t)

	for provider, input := range networkInputs() {
		t.Run(provider, func(t *testing.T) {
			created := h.mod.CreateDbProfile(input)
			if !created.Result {
				t.Fatalf("create failed: %+v", created.MessageList)
			}
			want := models.DbProfileConfig{
				Host: "h", Port: 1234, Database: input.Config.Database, Username: input.Config.Username,
				SslMode: defaultSslMode,
			}
			if created.Body.Config != want {
				t.Fatalf("created config = %+v, want %+v", created.Body.Config, want)
			}
			if !created.Body.HasSecret {
				t.Fatal("secret must be stored")
			}

			input.Id = created.Body.Id
			input.Name = "renamed"
			input.Secret = ""
			updated := h.mod.UpdateDbProfileById(input)
			if !updated.Result {
				t.Fatalf("update failed: %+v", updated.MessageList)
			}
			row := h.stored(t, input.Id)
			if strings.Contains(row.Config, "noPassword") {
				t.Fatalf("stored config has noPassword: %s", row.Config)
			}
			got, err := parseConfig(row)
			if err != nil || got != want || row.Name != "renamed" || !updated.Body.HasSecret {
				t.Fatalf("stored = %+v (err %v), name %q", got, err, row.Name)
			}
		})
	}

	t.Run("sqlite", func(t *testing.T) {
		input := models.DbProfileInput{
			Name: "lite", Provider: providerSqlite, Secret: "ignored",
			Config: models.DbProfileConfig{FilePath: "a.db", ReadOnly: true, Host: "h", Port: 5, Username: "u"},
		}
		created := h.mod.CreateDbProfile(input)
		if !created.Result {
			t.Fatalf("create failed: %+v", created.MessageList)
		}
		input.Id = created.Body.Id
		input.Config.ReadOnly = false
		if updated := h.mod.UpdateDbProfileById(input); !updated.Result {
			t.Fatalf("update failed: %+v", updated.MessageList)
		}
		row := h.stored(t, input.Id)
		if row.Config != `{"filePath":"a.db"}` || row.Secret.Valid {
			t.Fatalf("stored = %s secret=%v", row.Config, row.Secret)
		}
	})
}

// RG-B1-02: SavePassword bật thì lưu secret, tắt thì không.
func TestConnectInputSavePassword(t *testing.T) {
	tests := []struct {
		name string
		save bool
	}{{"bật lưu", true}, {"tắt lưu", false}}
	for _, tt := range tests {
		t.Run("redis mới "+tt.name, func(t *testing.T) {
			h := newHarness(t)
			h.native.serverPassword = "pw"
			out := h.mod.ConnectDbWithInput(context.Background(),
				models.ConnectDbInput{Profile: redisInput("r", "pw"), SavePassword: tt.save})
			if !out.Result {
				t.Fatalf("connect failed: %+v", out.MessageList)
			}
			row := h.stored(t, out.Body.Id)
			if row.Secret.Valid != tt.save || out.Body.HasSecret != tt.save {
				t.Fatalf("secret valid=%v hasSecret=%v, want %v", row.Secret.Valid, out.Body.HasSecret, tt.save)
			}
			if tt.save {
				if plain, err := h.km.Decrypt(row.Secret.String); err != nil || plain != "pw" {
					t.Fatalf("decrypt = %q, %v", plain, err)
				}
			}
		})

		t.Run("redis đã lưu "+tt.name, func(t *testing.T) {
			h := newHarness(t)
			h.native.serverPassword = "new"
			created := h.mod.CreateDbProfile(redisInput("r", "old"))
			out := h.mod.ConnectDbWithInput(context.Background(), models.ConnectDbInput{
				Profile:      models.DbProfileInput{Id: created.Body.Id, Secret: "new"},
				SavePassword: tt.save,
			})
			if !out.Result {
				t.Fatalf("connect failed: %+v", out.MessageList)
			}
			plain, err := h.km.Decrypt(h.stored(t, created.Body.Id).Secret.String)
			want := "old"
			if tt.save {
				want = "new"
			}
			if err != nil || plain != want {
				t.Fatalf("stored secret = %q (%v), want %q", plain, err, want)
			}
		})
	}

	t.Run("sqlite không có secret", func(t *testing.T) {
		h := newHarness(t)
		in := models.DbProfileInput{
			Name: "lite", Provider: providerSqlite, Secret: "x",
			Config: models.DbProfileConfig{FilePath: filepath.Join(t.TempDir(), "x.db")},
		}
		out := h.mod.ConnectDbWithInput(context.Background(), models.ConnectDbInput{Profile: in, SavePassword: true})
		if !out.Result || h.stored(t, out.Body.Id).Secret.Valid {
			t.Fatalf("result=%v msgs=%+v", out.Result, out.MessageList)
		}
	})
}

// connectRedis kết nối nhanh bằng dữ liệu modal Connect của một hồ sơ Redis mới.
func (h *harness) connectRedis(t *testing.T, secret string, save bool) models.Output[models.DbProfileOutput] {
	t.Helper()
	return h.mod.ConnectDbWithInput(context.Background(),
		models.ConnectDbInput{Profile: redisInput("r", secret), SavePassword: save})
}

func (h *harness) storedConfig(t *testing.T, id string) models.DbProfileConfig {
	t.Helper()
	cfg, err := parseConfig(h.stored(t, id))
	if err != nil {
		t.Fatal(err)
	}
	return cfg
}

// B1 bước 1: validateConfig không chép NoPassword từ input.
func TestValidateConfigIgnoresNoPassword(t *testing.T) {
	for provider, input := range networkInputs() {
		t.Run(provider, func(t *testing.T) {
			input.Config.NoPassword = true
			cfg, err := validateConfig(provider, input.Config)
			if err != nil || cfg.NoPassword {
				t.Fatalf("cfg=%+v err=%v", cfg, err)
			}
		})
	}
	t.Run("sqlite", func(t *testing.T) {
		cfg, err := validateConfig(providerSqlite, models.DbProfileConfig{FilePath: "a.db", NoPassword: true})
		if err != nil || cfg.NoPassword {
			t.Fatalf("cfg=%+v err=%v", cfg, err)
		}
	})
}

// B1 bước 1: CreateDbProfile bỏ qua noPassword do FE gửi.
func TestCreateIgnoresNoPasswordFromInput(t *testing.T) {
	h := newHarness(t)
	in := redisInput("r", "")
	in.Config.NoPassword = true
	out := h.mod.CreateDbProfile(in)
	if !out.Result || out.Body.Config.NoPassword || strings.Contains(h.stored(t, out.Body.Id).Config, "noPassword") {
		t.Fatalf("result=%v body=%+v", out.Result, out.Body.Config)
	}
}

// B1 bước 3 (connectInput, hồ sơ mới): mật khẩu trống thành công → true; có mật khẩu → false; mở lỗi → không tạo hồ sơ.
func TestConnectInputNewProfileNoPasswordFlag(t *testing.T) {
	tests := []struct {
		name     string
		secret   string
		save     bool
		server   string
		failOpen bool
		wantFlag bool
	}{
		{"mật khẩu trống", "", false, "", false, true},
		{"mật khẩu trống, SavePassword bật", "", true, "", false, true},
		{"có mật khẩu, không lưu", "pw", false, "pw", false, false},
		{"có mật khẩu, lưu", "pw", true, "pw", false, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := newHarness(t)
			h.native.serverPassword = tt.server
			out := h.connectRedis(t, tt.secret, tt.save)
			if !out.Result {
				t.Fatalf("connect failed: %+v", out.MessageList)
			}
			if out.Body.Config.NoPassword != tt.wantFlag || h.storedConfig(t, out.Body.Id).NoPassword != tt.wantFlag {
				t.Fatalf("output flag=%v stored flag=%v, want %v",
					out.Body.Config.NoPassword, h.storedConfig(t, out.Body.Id).NoPassword, tt.wantFlag)
			}
		})
	}

	t.Run("mở lỗi không tạo hồ sơ", func(t *testing.T) {
		h := newHarness(t)
		h.native.failOpen = true
		if out := h.connectRedis(t, "", false); out.Result {
			t.Fatal("connect must fail")
		}
		if rows, err := h.q.SelectAllDbProfile(context.Background()); err != nil || len(rows) != 0 {
			t.Fatalf("rows=%d err=%v", len(rows), err)
		}
	})

	t.Run("noPassword do FE gửi kèm mật khẩu bị bỏ qua", func(t *testing.T) {
		h := newHarness(t)
		h.native.serverPassword = "pw"
		in := redisInput("r", "pw")
		in.Config.NoPassword = true
		out := h.mod.ConnectDbWithInput(context.Background(), models.ConnectDbInput{Profile: in})
		if !out.Result || out.Body.Config.NoPassword || h.storedConfig(t, out.Body.Id).NoPassword {
			t.Fatalf("result=%v flag=%v", out.Result, out.Body.Config.NoPassword)
		}
	})

	t.Run("sqlite không có cờ", func(t *testing.T) {
		h := newHarness(t)
		in := models.DbProfileInput{
			Name: "lite", Provider: providerSqlite,
			Config: models.DbProfileConfig{FilePath: filepath.Join(t.TempDir(), "x.db"), NoPassword: true},
		}
		out := h.mod.ConnectDbWithInput(context.Background(), models.ConnectDbInput{Profile: in})
		if !out.Result || out.Body.Config.NoPassword ||
			strings.Contains(h.stored(t, out.Body.Id).Config, "noPassword") {
			t.Fatalf("result=%v cfg=%+v", out.Result, out.Body.Config)
		}
	})
}

// B1 bước 3 (connectInput, hồ sơ đã lưu): cờ theo mật khẩu thực tế đã dùng, ghi sau savePassword.
func TestConnectInputStoredProfileNoPasswordFlag(t *testing.T) {
	connect := func(h *harness, id, secret string, save bool) models.Output[models.DbProfileOutput] {
		return h.mod.ConnectDbWithInput(context.Background(), models.ConnectDbInput{
			Profile: models.DbProfileInput{Id: id, Secret: secret}, SavePassword: save,
		})
	}

	t.Run("không có mật khẩu đã lưu, nhập trống → true", func(t *testing.T) {
		h := newHarness(t)
		created := h.mod.CreateDbProfile(redisInput("r", ""))
		out := connect(h, created.Body.Id, "", false)
		if !out.Result || !out.Body.Config.NoPassword || !h.storedConfig(t, created.Body.Id).NoPassword {
			t.Fatalf("result=%v msgs=%+v flag=%v", out.Result, out.MessageList, out.Body.Config.NoPassword)
		}
		if h.stored(t, created.Body.Id).Name != "r" {
			t.Fatal("other columns must stay")
		}
	})

	t.Run("dùng mật khẩu đã lưu → false", func(t *testing.T) {
		h := newHarness(t)
		h.native.serverPassword = "old"
		created := h.mod.CreateDbProfile(redisInput("r", "old"))
		out := connect(h, created.Body.Id, "", false)
		if !out.Result || out.Body.Config.NoPassword || h.storedConfig(t, created.Body.Id).NoPassword {
			t.Fatalf("result=%v flag=%v", out.Result, out.Body.Config.NoPassword)
		}
	})

	t.Run("nhập mật khẩu mới và lưu → false, secret mới giữ", func(t *testing.T) {
		h := newHarness(t)
		created := h.mod.CreateDbProfile(redisInput("r", ""))
		if out := connect(h, created.Body.Id, "", false); !out.Result {
			t.Fatalf("setup connect failed: %+v", out.MessageList)
		}
		h.mod.connMng.closeConns(h.mod.connMng.removeProfile(created.Body.Id)...)

		h.native.serverPassword = "new"
		out := connect(h, created.Body.Id, "new", true)
		if !out.Result || out.Body.Config.NoPassword || h.storedConfig(t, created.Body.Id).NoPassword {
			t.Fatalf("result=%v flag=%v", out.Result, out.Body.Config.NoPassword)
		}
		if plain, err := h.km.Decrypt(h.stored(t, created.Body.Id).Secret.String); err != nil || plain != "new" {
			t.Fatalf("secret = %q, %v", plain, err)
		}
	})

	t.Run("hồ sơ đã kết nối trả nguyên trạng, không ghi cờ", func(t *testing.T) {
		h := newHarness(t)
		created := h.mod.CreateDbProfile(redisInput("r", ""))
		if out := connect(h, created.Body.Id, "", false); !out.Result {
			t.Fatalf("setup connect failed: %+v", out.MessageList)
		}
		before := h.stored(t, created.Body.Id)
		opens := len(h.native.opens)
		out := connect(h, created.Body.Id, "", false)
		if !out.Result || len(h.native.opens) != opens || h.stored(t, created.Body.Id) != before {
			t.Fatalf("result=%v opens=%d->%d", out.Result, opens, len(h.native.opens))
		}
	})

	t.Run("lỗi ghi cờ chỉ cảnh báo, kết nối vẫn thành công", func(t *testing.T) {
		h := newHarness(t)
		created := h.mod.CreateDbProfile(redisInput("r", ""))
		h.native.onOpen = func() { _ = h.sqlDB.Close() }
		out := connect(h, created.Body.Id, "", false)
		if !out.Result {
			t.Fatalf("connect must succeed: %+v", out.MessageList)
		}
		if _, connected := h.mod.connMng.mainOf(created.Body.Id); !connected {
			t.Fatal("connection must be attached")
		}
	})
}

// B1 bước 4: update giữ cờ khi provider, host, port, username không đổi và không có mật khẩu mới; ngược lại false.
func TestUpdateNoPasswordFlag(t *testing.T) {
	tests := []struct {
		name     string
		mutate   func(in *models.DbProfileInput)
		wantFlag bool
	}{
		{"đổi tên", func(in *models.DbProfileInput) { in.Name = "other" }, true},
		{"đổi màu", func(in *models.DbProfileInput) { in.Color = "red" }, true},
		{"đổi database", func(in *models.DbProfileInput) { in.Config.Database = "5" }, true},
		{"đổi host", func(in *models.DbProfileInput) { in.Config.Host = "other" }, false},
		{"đổi port", func(in *models.DbProfileInput) { in.Config.Port = 6380 }, false},
		{"đổi username", func(in *models.DbProfileInput) { in.Config.Username = "u2" }, false},
		{"nhập mật khẩu", func(in *models.DbProfileInput) { in.Secret = "pw" }, false},
		{"đổi provider", func(in *models.DbProfileInput) { in.Provider = providerMongodb }, false},
		{
			"input gửi noPassword:false vẫn giữ cờ đang lưu",
			func(in *models.DbProfileInput) { in.Config.NoPassword = false },
			true,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			h := newHarness(t)
			out := h.connectRedis(t, "", false)
			if !out.Result || !out.Body.Config.NoPassword {
				t.Fatalf("setup: result=%v flag=%v", out.Result, out.Body.Config.NoPassword)
			}
			input := models.DbProfileInput{
				Id: out.Body.Id, Name: out.Body.Name, Provider: out.Body.Provider, Config: out.Body.Config,
			}
			tt.mutate(&input)
			updated := h.mod.UpdateDbProfileById(input)
			if !updated.Result {
				t.Fatalf("update failed: %+v", updated.MessageList)
			}
			if updated.Body.Config.NoPassword != tt.wantFlag || h.storedConfig(t, input.Id).NoPassword != tt.wantFlag {
				t.Fatalf("flag output=%v stored=%v, want %v",
					updated.Body.Config.NoPassword, h.storedConfig(t, input.Id).NoPassword, tt.wantFlag)
			}
		})
	}

	t.Run("input gửi noPassword:true bị bỏ qua khi hồ sơ chưa có cờ", func(t *testing.T) {
		h := newHarness(t)
		created := h.mod.CreateDbProfile(redisInput("r", "pw"))
		input := redisInput("r2", "")
		input.Id = created.Body.Id
		input.Config.NoPassword = true
		updated := h.mod.UpdateDbProfileById(input)
		if !updated.Result || updated.Body.Config.NoPassword || h.storedConfig(t, input.Id).NoPassword {
			t.Fatalf("result=%v flag=%v", updated.Result, updated.Body.Config.NoPassword)
		}
	})
}
