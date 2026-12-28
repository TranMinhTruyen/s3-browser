package profile

import (
	"S3Browser/internal/modules/global"
	"S3Browser/internal/pkg/cnst"
	dbpkg "S3Browser/internal/pkg/db"
	"S3Browser/internal/pkg/utils"
	"S3Browser/models"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"maps"
	"os"
	"path/filepath"
	"reflect"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/zalando/go-keyring"
)

const goodPassword = "correct-horse"

// newTestModule dựng module profile trên DB ứng dụng tạm, dùng keyring giả (với -tags portable thì KeyManager ghi
// khoá cạnh file exe của test).
func newTestModule(t *testing.T) *Module {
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
	return NewModule(app, logger, global.NewModule(), sqlDB, km)
}

func codes(msgs []models.Message) []string {
	out := make([]string, 0, len(msgs))
	for _, m := range msgs {
		out = append(out, m.MessageCode)
	}
	return out
}

func countProfiles(t *testing.T, m *Module) int {
	t.Helper()
	rows, err := m.q.SelectAllConnectionProfile(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return len(rows)
}

// exportFile xuất hồ sơ id ra file tạm (không qua hộp thoại) và trả về đường dẫn.
func exportFile(
	t *testing.T, m *Module, id string, includeSecret bool, password string,
) (string, models.Output[string]) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "profile.json")
	out := m.submoduleFileMng.exportTo(
		models.ExportProfileInput{Id: id, IncludeSecret: includeSecret, Password: password},
		func(string) (string, error) { return path, nil },
	)
	return path, out
}

// RG-B1-01, RG-B1-02: xuất rồi nhập lại, mỗi authType một file, có và không secret.
func TestExportImportRoundTrip(t *testing.T) {
	tests := []struct {
		name          string
		input         models.ConnectionProfileInput
		withSecret    bool
		wantSecrets   []string
		wantImportMsg string
		wantCleared   string
	}{
		{
			name: "static có secret",
			input: models.ConnectionProfileInput{
				Name: "Static", Provider: cnst.ProviderAWS, Region: "us-east-1", AccessKey: "AK",
				SecretKey: "SK-plain-value", SavePassword: true, AuthType: cnst.AuthStatic,
			},
			withSecret: true, wantSecrets: []string{"secretKey"}, wantImportMsg: PFS001,
		},
		{
			name: "static không xuất secret",
			input: models.ConnectionProfileInput{
				Name: "StaticNoSecret", Provider: cnst.ProviderAWS, Region: "us-east-1", AccessKey: "AK",
				SecretKey: "SK-plain-value", SavePassword: true, AuthType: cnst.AuthStatic,
			},
			withSecret: false, wantSecrets: []string{}, wantImportMsg: PFS001,
		},
		{
			name: "minioLdap có secret",
			input: models.ConnectionProfileInput{
				Name: "Ldap", Provider: cnst.ProviderMinio, Endpoint: "https://minio.local:9000", PathStyle: true,
				SavePassword: true, AuthType: cnst.AuthMinioLdap,
				AuthConfig: models.AuthConfig{LdapUsername: "bob", DurationSeconds: 3600},
				AuthSecret: models.AuthSecret{LdapPassword: "ldap-plain-value"},
			},
			withSecret: true, wantSecrets: []string{"ldapPassword"}, wantImportMsg: PFS001,
		},
		{
			name: "anonymous",
			input: models.ConnectionProfileInput{
				Name: "Anon", Provider: cnst.ProviderMinio, Endpoint: "http://localhost:9000",
				AuthType:   cnst.AuthAnonymous,
				AuthConfig: models.AuthConfig{Buckets: []string{"a", "b"}},
			},
			withSecret: false, wantSecrets: []string{}, wantImportMsg: PFS001,
		},
		{
			name: "defaultChain",
			input: models.ConnectionProfileInput{
				Name: "Chain", Provider: cnst.ProviderAWS, Region: "eu-west-1", AuthType: cnst.AuthDefaultChain,
			},
			withSecret: false, wantSecrets: []string{}, wantImportMsg: PFS001,
		},
		{
			name: "minioCert với file không tồn tại -> PFW001",
			input: models.ConnectionProfileInput{
				Name: "Cert", Provider: cnst.ProviderMinio, Endpoint: "https://minio.local:9000",
				AuthType: cnst.AuthMinioCert,
				AuthConfig: models.AuthConfig{
					CertFile: filepath.Join(os.TempDir(), "s3b-missing-dir", "c.pem"),
					KeyFile:  filepath.Join(os.TempDir(), "s3b-missing-dir", "k.pem"),
				},
			},
			withSecret: false, wantSecrets: []string{}, wantImportMsg: PFW001, wantCleared: "certFile, keyFile",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			m := newTestModule(t)
			created := m.CreateProfile(tt.input)
			if !created.Result {
				t.Fatalf("create failed: %v", codes(created.MessageList))
			}
			password := ""
			if tt.withSecret {
				password = goodPassword
			}
			path, exported := exportFile(t, m, created.Body.ID, tt.withSecret, password)
			if !exported.Result || exported.Body != path ||
				!slices.Equal(codes(exported.MessageList), []string{PFS004}) {
				t.Fatalf("export = %+v", exported)
			}

			raw, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			if runtime.GOOS != "windows" {
				if st, _ := os.Stat(path); st.Mode().Perm() != 0o600 {
					t.Errorf("file mode = %v, want 0600", st.Mode().Perm())
				}
			}
			var doc map[string]json.RawMessage
			if err := json.Unmarshal(raw, &doc); err != nil {
				t.Fatalf("file is not JSON: %v", err)
			}
			for _, key := range []string{"format", "version", "profile"} {
				if _, ok := doc[key]; !ok {
					t.Errorf("file thiếu khoá %q", key)
				}
			}
			if _, hasSecret := doc["secret"]; hasSecret != tt.withSecret {
				t.Errorf("có khoá secret = %v, want %v", hasSecret, tt.withSecret)
			}
			for _, plain := range []string{"SK-plain-value", "ldap-plain-value"} {
				if strings.Contains(string(raw), plain) {
					t.Errorf("file chứa secret dạng văn bản thuần %q", plain)
				}
			}

			imported := m.ImportProfile(models.ImportProfileInput{Path: path, Password: password})
			if !imported.Result {
				t.Fatalf("import failed: %v", codes(imported.MessageList))
			}
			if !slices.Equal(codes(imported.MessageList), []string{tt.wantImportMsg}) {
				t.Fatalf("messages = %v, want [%s]", codes(imported.MessageList), tt.wantImportMsg)
			}
			if tt.wantCleared != "" {
				if got := imported.MessageList[0].Params["fields"]; got != tt.wantCleared {
					t.Errorf("fields = %v, want %q", got, tt.wantCleared)
				}
			}
			got, want := imported.Body, created.Body
			if got.ID == want.ID || got.Name != want.Name+" (2)" {
				t.Errorf("id/name = %q/%q", got.ID, got.Name)
			}
			if got.Provider != want.Provider || got.Endpoint != want.Endpoint || got.Region != want.Region ||
				got.AccessKey != want.AccessKey || got.PathStyle != want.PathStyle || got.AuthType != want.AuthType {
				t.Errorf("profile khác: got %+v want %+v", got, want)
			}
			if tt.wantCleared == "" && !slices.Equal(got.AuthConfig.BucketNames(), want.AuthConfig.BucketNames()) {
				t.Errorf("buckets khác")
			}
			if tt.wantCleared == "" && (got.AuthConfig.LdapUsername != want.AuthConfig.LdapUsername ||
				got.AuthConfig.DurationSeconds != want.AuthConfig.DurationSeconds) {
				t.Errorf("authConfig khác: got %+v want %+v", got.AuthConfig, want.AuthConfig)
			}
			if tt.wantCleared != "" && (got.AuthConfig.CertFile != "" || got.AuthConfig.KeyFile != "") {
				t.Errorf("đường dẫn không tồn tại phải bị xoá: %+v", got.AuthConfig)
			}
			if !slices.Equal(got.SavedSecrets, tt.wantSecrets) {
				t.Errorf("SavedSecrets = %v, want %v", got.SavedSecrets, tt.wantSecrets)
			}
			if got.IsConnected {
				t.Error("import không được kết nối")
			}
		})
	}
}

// jsonKeys liệt kê đường dẫn mọi khoá của object JSON, ví dụ "profile.authConfig.roleArn".
func jsonKeys(prefix string, obj map[string]any) []string {
	var keys []string
	for k, v := range obj {
		keys = append(keys, prefix+k)
		if child, ok := v.(map[string]any); ok {
			keys = append(keys, jsonKeys(prefix+k+".", child)...)
		}
	}
	slices.Sort(keys)
	return keys
}

func readProfileDoc(t *testing.T, path string) (map[string]any, profileFile) {
	t.Helper()
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	var file profileFile
	if err := json.Unmarshal(raw, &file); err != nil {
		t.Fatal(err)
	}
	return doc, file
}

// secretPlain giải mã khối secret của file thành object JSON.
func secretPlain(t *testing.T, file profileFile) map[string]string {
	t.Helper()
	raw, err := utils.OpenWithPassword(*file.Secret, goodPassword, secretAAD(file.Profile))
	if err != nil {
		t.Fatal(err)
	}
	var plain map[string]string
	if err := json.Unmarshal(raw, &plain); err != nil {
		t.Fatal(err)
	}
	return plain
}

// RG-B1-01, RG-B1-02: nhập file do code của commit gốc (4161bf68) xuất ra, mỗi authType một file, có và không secret.
// File trong testdata không được tạo lại bằng code hiện tại: chúng giữ định dạng và AAD mà người dùng đang có.
func TestImportBaseCommitFiles(t *testing.T) {
	const (
		missing = "s3b-fixture-missing/"
		akid    = "AKFIXTURE"
		region  = "eu-west-1"
		local   = "https://localhost:9000"
	)
	aws := func(authType string, cfg models.AuthConfig) models.ConnectionProfileOutput {
		return models.ConnectionProfileOutput{
			Name: authType, Color: "#d0ebff", Provider: cnst.ProviderAWS, Region: region,
			AutoConnect: true, AuthType: authType, AuthConfig: cfg,
		}
	}
	minio := func(authType string, cfg models.AuthConfig) models.ConnectionProfileOutput {
		return models.ConnectionProfileOutput{
			Name: authType, Color: "#d0ebff", Provider: cnst.ProviderMinio, Endpoint: local, PathStyle: true,
			AutoConnect: true, AuthType: authType, AuthConfig: cfg,
		}
	}

	static := aws(cnst.AuthStatic, models.AuthConfig{})
	static.AccessKey = akid
	assume := aws(cnst.AuthAssumeRole, models.AuthConfig{
		SourceType: "static", RoleArn: "arn:aws:iam::000000000000:role/fixture", ExternalId: "ext",
		SessionName: "session", DurationSeconds: 3600, MfaSerial: "arn:aws:iam::000000000000:mfa/fixture",
	})
	assume.AccessKey, assume.AutoConnect = akid, false
	minioAssume := minio(cnst.AuthMinioAssumeRole, models.AuthConfig{DurationSeconds: 900, Policy: "{}"})
	minioAssume.AccessKey = akid
	oidc := minio(cnst.AuthMinioOidc, models.AuthConfig{
		ClientId: "client", IssuerUrl: "http://localhost:8080/realm", Scope: "openid", CallbackPort: 9999,
		RoleArn: "arn:minio:iam:::role/fixture",
	})
	oidc.AutoConnect = false

	tests := []struct {
		want models.ConnectionProfileOutput
		// secrets là secret phải giải mã được từ file -secret; rỗng nếu authType không có secret.
		secrets plainSecrets
		cleared []string
	}{
		{want: static, secrets: plainSecrets{
			secretKey:  "fake-secret-key",
			AuthSecret: models.AuthSecret{SessionToken: "fake-session-token"},
		}},
		{want: assume, secrets: plainSecrets{
			secretKey:  "fake-secret-key",
			AuthSecret: models.AuthSecret{SessionToken: "fake-session-token"},
		}},
		{want: minioAssume, secrets: plainSecrets{secretKey: "fake-secret-key"}},
		{
			want:    minio(cnst.AuthMinioLdap, models.AuthConfig{LdapUsername: "bob", DurationSeconds: 3600}),
			secrets: plainSecrets{AuthSecret: models.AuthSecret{LdapPassword: "fake-ldap-password"}},
		},
		{
			want: minio(cnst.AuthMinioCert, models.AuthConfig{
				CertFile: missing + "client.crt", KeyFile: missing + "client.key", CaFile: missing + "ca.crt",
				KeyEncrypted: true,
			}),
			secrets: plainSecrets{AuthSecret: models.AuthSecret{KeyPassword: "fake-key-password"}},
			cleared: []string{"certFile", "keyFile", "caFile"},
		},
		{
			want: aws(cnst.AuthSharedProfile, models.AuthConfig{
				ProfileName: "dev", ConfigFile: missing + "config", CredentialsFile: missing + "credentials",
			}),
			cleared: []string{"configFile", "credentialsFile"},
		},
		{
			want:    aws(cnst.AuthSSO, models.AuthConfig{ProfileName: "sso-dev", ConfigFile: missing + "config"}),
			cleared: []string{"configFile"},
		},
		{want: aws(cnst.AuthDefaultChain, models.AuthConfig{})},
		{want: aws(cnst.AuthAnonymous, models.AuthConfig{Buckets: []string{"alpha", "beta"}})},
		{want: oidc},
	}

	for _, tt := range tests {
		variants := []bool{false}
		if len(tt.secrets.names()) > 0 {
			variants = append(variants, true)
		}
		for _, withSecret := range variants {
			name, password, secrets := tt.want.AuthType, "", plainSecrets{}
			if withSecret {
				name, password, secrets = name+"-secret", goodPassword, tt.secrets
			}
			t.Run(name, func(t *testing.T) {
				m := newTestModule(t)
				path := filepath.Join("testdata", name+".json")
				oldDoc, oldFile := readProfileDoc(t, path)

				out := m.ImportProfile(models.ImportProfileInput{Path: path, Password: password})
				wantMsg := PFS001
				if len(tt.cleared) > 0 {
					wantMsg = PFW001
				}
				if !out.Result || !slices.Equal(codes(out.MessageList), []string{wantMsg}) {
					t.Fatalf("Result=%v codes=%v, want [%s]", out.Result, codes(out.MessageList), wantMsg)
				}
				fields := strings.Join(tt.cleared, ", ")
				if wantMsg == PFW001 && out.MessageList[0].Params["fields"] != fields {
					t.Errorf("fields = %v, want %q", out.MessageList[0].Params["fields"], fields)
				}

				want := tt.want
				oldProfile := oldDoc["profile"].(map[string]any)
				for _, field := range tt.cleared {
					delete(oldProfile["authConfig"].(map[string]any), field)
					switch field {
					case "certFile":
						want.AuthConfig.CertFile = ""
					case "keyFile":
						want.AuthConfig.KeyFile = ""
					case "caFile":
						want.AuthConfig.CaFile = ""
					case "configFile":
						want.AuthConfig.ConfigFile = ""
					case "credentialsFile":
						want.AuthConfig.CredentialsFile = ""
					}
				}
				got := out.Body
				if got.Name != want.Name || got.Color != want.Color || got.Provider != want.Provider ||
					got.Endpoint != want.Endpoint || got.Region != want.Region || got.AccessKey != want.AccessKey ||
					got.PathStyle != want.PathStyle || got.AutoConnect != want.AutoConnect ||
					got.AuthType != want.AuthType || !reflect.DeepEqual(got.AuthConfig, want.AuthConfig) {
					t.Errorf("profile = %+v, want %+v", got, want)
				}
				row, err := m.q.SelectConnectionProfileById(context.Background(), got.ID)
				if err != nil {
					t.Fatal(err)
				}
				stored, err := m.submoduleAuthMng.open(row)
				if err != nil || stored != secrets {
					t.Errorf("secret sau nhập = %+v (%v), want %+v", stored, err, secrets)
				}

				// Xuất lại bằng code hiện tại: cùng tập khoá JSON với file gốc.
				again, exported := exportFile(t, m, got.ID, withSecret, password)
				if !exported.Result {
					t.Fatalf("export = %+v", exported)
				}
				newDoc, newFile := readProfileDoc(t, again)
				if gotKeys, wantKeys := jsonKeys("", newDoc), jsonKeys("", oldDoc); !slices.Equal(gotKeys, wantKeys) {
					t.Errorf("khoá JSON = %v, want %v", gotKeys, wantKeys)
				}
				if withSecret {
					newPlain, oldPlain := secretPlain(t, newFile), secretPlain(t, oldFile)
					if !maps.Equal(newPlain, oldPlain) {
						t.Errorf("secret trong file = %v, want %v", newPlain, oldPlain)
					}
				}
			})
		}
	}
}

// RG-B1-02: nhánh lỗi và huỷ của xuất file.
func TestExportTo(t *testing.T) {
	m := newTestModule(t)
	created := m.CreateProfile(models.ConnectionProfileInput{
		Name: "Kết nối thử", Provider: cnst.ProviderAWS, AccessKey: "AK", SecretKey: "SK", SavePassword: true,
	})
	if !created.Result {
		t.Fatal("create failed")
	}

	t.Run("mật khẩu ngắn -> PFE015", func(t *testing.T) {
		called := false
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: created.Body.ID, IncludeSecret: true, Password: "short"},
			func(string) (string, error) { called = true; return "", nil },
		)
		if out.Result || !slices.Equal(codes(out.MessageList), []string{PFE015}) || called {
			t.Errorf("out = %+v called=%v", out, called)
		}
	})
	t.Run("huỷ hộp thoại -> body rỗng, không thông báo", func(t *testing.T) {
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: created.Body.ID},
			func(string) (string, error) { return "", nil },
		)
		if !out.Result || out.Body != "" || len(out.MessageList) != 0 {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("tên file gợi ý và thêm đuôi .json", func(t *testing.T) {
		var suggested string
		dir := t.TempDir()
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: created.Body.ID},
			func(name string) (string, error) { suggested = name; return filepath.Join(dir, "out"), nil },
		)
		if !out.Result || out.Body != filepath.Join(dir, "out.json") {
			t.Errorf("body = %q", out.Body)
		}
		if suggested != "ket_noi_thu.json" {
			t.Errorf("suggested = %q", suggested)
		}
		if _, err := os.Stat(out.Body); err != nil {
			t.Error(err)
		}
	})
	t.Run("hộp thoại lỗi -> PFE010", func(t *testing.T) {
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: created.Body.ID},
			func(string) (string, error) { return "", errors.New("dialog failed") },
		)
		if out.Result || !slices.Equal(codes(out.MessageList), []string{PFE010}) {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("ghi file lỗi -> PFE010", func(t *testing.T) {
		bad := filepath.Join(t.TempDir(), "no-such-dir", "x.json")
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: created.Body.ID},
			func(string) (string, error) { return bad, nil },
		)
		if out.Result || !slices.Equal(codes(out.MessageList), []string{PFE010}) {
			t.Errorf("out = %+v", out)
		}
	})
	t.Run("id không có -> PFE003", func(t *testing.T) {
		out := m.submoduleFileMng.exportTo(
			models.ExportProfileInput{Id: "missing"},
			func(string) (string, error) { return filepath.Join(t.TempDir(), "x.json"), nil },
		)
		if out.Result || !slices.Equal(codes(out.MessageList), []string{PFE003}) {
			t.Errorf("out = %+v", out)
		}
	})
}

// RG-B1-03: file hỏng, sai mật khẩu, quá lớn, version lạ -> mã PFE cũ, không tạo profile.
func TestImportProfileFailures(t *testing.T) {
	m := newTestModule(t)
	created := m.CreateProfile(models.ConnectionProfileInput{
		Name: "Src", Provider: cnst.ProviderAWS, AccessKey: "AK", SecretKey: "SK-secret", SavePassword: true,
	})
	if !created.Result {
		t.Fatal("create failed")
	}
	sealedPath, out := exportFile(t, m, created.Body.ID, true, goodPassword)
	if !out.Result {
		t.Fatal("export failed")
	}
	sealedRaw, _ := os.ReadFile(sealedPath)
	before := countProfiles(t, m)

	write := func(t *testing.T, content []byte) string {
		p := filepath.Join(t.TempDir(), "in.json")
		if err := os.WriteFile(p, content, 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}
	tampered := strings.Replace(string(sealedRaw), `"endpoint": ""`, `"endpoint": "https://evil.example"`, 1)
	if tampered == string(sealedRaw) {
		t.Fatal("không sửa được endpoint trong file mẫu")
	}

	tests := []struct {
		name     string
		path     func(t *testing.T) string
		password string
		want     string
	}{
		{"không phải JSON", func(t *testing.T) string { return write(t, []byte("{not json")) }, "", PFE012},
		{"format lạ", func(t *testing.T) string {
			return write(t, []byte(`{"format":"x","version":1,"profile":{}}`))
		}, "", PFE012},
		{"thiếu profile", func(t *testing.T) string {
			return write(t, []byte(`{"format":"s3browser-profile","version":1}`))
		}, "", PFE012},
		{"file của SQL vào S3", func(t *testing.T) string {
			return write(t, []byte(`{"format":"s3browser-db-profile","version":1,`+
				`"profile":{"name":"x","provider":"postgres"}}`))
		}, "", PFE012},
		{"version 2", func(t *testing.T) string {
			return write(t, []byte(`{"format":"s3browser-profile","version":2,"profile":{"name":"x"}}`))
		}, "", PFE013},
		{"quá 1 MiB", func(t *testing.T) string { return write(t, make([]byte, 1<<20+1)) }, "", PFE011},
		{"file không tồn tại", func(t *testing.T) string {
			return filepath.Join(t.TempDir(), "none.json")
		}, "", PFE011},
		{"sai mật khẩu", func(t *testing.T) string { return sealedPath }, "wrong-password", PFE014},
		{"sửa endpoint trong file", func(t *testing.T) string {
			return write(t, []byte(tampered))
		}, goodPassword, PFE014},
		{"thiếu mật khẩu", func(t *testing.T) string { return sealedPath }, "", PFE015},
		{"mật khẩu ngắn", func(t *testing.T) string { return sealedPath }, "short", PFE015},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			out := m.ImportProfile(models.ImportProfileInput{Path: tt.path(t), Password: tt.password})
			if out.Result || !slices.Equal(codes(out.MessageList), []string{tt.want}) {
				t.Errorf("Result=%v codes=%v, want [%s]", out.Result, codes(out.MessageList), tt.want)
			}
			if tt.want == PFE013 && out.MessageList[0].Params["version"] != 2 {
				t.Errorf("params = %v", out.MessageList[0].Params)
			}
			if n := countProfiles(t, m); n != before {
				t.Errorf("số profile %d -> %d, không được đổi", before, n)
			}
		})
	}
}

// RG-B1-01: tên trùng được thêm " (2)", " (3)"...
func TestImportProfileUniqueName(t *testing.T) {
	m := newTestModule(t)
	created := m.CreateProfile(models.ConnectionProfileInput{
		Name: "Dup", Provider: cnst.ProviderAWS, AuthType: cnst.AuthDefaultChain,
	})
	path, _ := exportFile(t, m, created.Body.ID, false, "")
	var names []string
	for range 2 {
		out := m.ImportProfile(models.ImportProfileInput{Path: path})
		if !out.Result {
			t.Fatalf("import failed: %v", codes(out.MessageList))
		}
		names = append(names, out.Body.Name)
	}
	if !slices.Equal(names, []string{"Dup (2)", "Dup (3)"}) {
		t.Errorf("names = %v", names)
	}
}
