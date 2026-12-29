package db

import (
	"S3Browser/internal/pkg/cnst"
	dbpkg "S3Browser/internal/pkg/db"
	"S3Browser/models"
	"context"
	"database/sql"
	"encoding/json"
	"io"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// RG-B1-03: ConnectDb với profile có secret và server không nhận → DBE016 kèm database, host, port; profile không đổi.
func TestConnectOpenFailedKeepsProfile(t *testing.T) {
	h := newHarness(t)
	h.native.serverPassword = "other"
	created := h.mod.CreateDbProfile(models.DbProfileInput{
		Name: "pg", Provider: providerPostgres, Secret: "pw",
		Config: models.DbProfileConfig{Host: "db.local", Port: 5432, Username: "u"},
	})
	before := h.stored(t, created.Body.Id)

	out := h.mod.ConnectDb(context.Background(), models.DbProfileRefInput{ProfileId: created.Body.Id})
	if out.Result || len(out.MessageList) != 1 {
		t.Fatalf("result=%v msgs=%+v", out.Result, out.MessageList)
	}
	msg := out.MessageList[0]
	if msg.MessageCode != DBE016 || msg.Params["database"] != "postgres" || msg.Params["host"] != "db.local" ||
		msg.Params["port"] != 5432 {
		t.Fatalf("message = %+v", msg)
	}
	if after := h.stored(t, created.Body.Id); after != before {
		t.Fatalf("profile changed: %+v -> %+v", before, after)
	}
}

// seedNoPassword tạo hồ sơ Redis không mật khẩu có cờ noPassword rồi gỡ kết nối để connect phải mở lại.
func seedNoPassword(t *testing.T, h *harness) string {
	t.Helper()
	out := h.connectRedis(t, "", false)
	if !out.Result || !h.storedConfig(t, out.Body.Id).NoPassword {
		t.Fatalf("setup: result=%v msgs=%+v", out.Result, out.MessageList)
	}
	h.mod.connMng.closeConns(h.mod.connMng.removeProfile(out.Body.Id)...)
	return out.Body.Id
}

// B1 bước 5: connect lỗi mở khi hồ sơ có cờ → DBE016 và cờ bị xoá; các cột khác giữ nguyên.
func TestConnectOpenFailedClearsNoPassword(t *testing.T) {
	h := newHarness(t)
	id := seedNoPassword(t, h)
	before := h.stored(t, id)
	h.native.serverPassword = "now-required"

	out := h.mod.ConnectDb(context.Background(), models.DbProfileRefInput{ProfileId: id})
	if out.Result || len(out.MessageList) != 1 || out.MessageList[0].MessageCode != DBE016 {
		t.Fatalf("result=%v msgs=%+v", out.Result, out.MessageList)
	}
	after := h.stored(t, id)
	cfg := h.storedConfig(t, id)
	if cfg.NoPassword || after.Name != before.Name || after.Secret != before.Secret || cfg.Host != "127.0.0.1" ||
		cfg.Port != 6379 {
		t.Fatalf("after=%+v cfg=%+v", after, cfg)
	}
}

// B1 bước 5: ctx bị huỷ trong lúc mở → trả im lặng và giữ cờ.
func TestConnectCanceledKeepsNoPassword(t *testing.T) {
	h := newHarness(t)
	id := seedNoPassword(t, h)
	h.native.failOpen = true
	ctx, cancel := context.WithCancel(context.Background())
	h.native.onOpen = cancel

	out := h.mod.ConnectDb(ctx, models.DbProfileRefInput{ProfileId: id})
	if out.Result || len(out.MessageList) != 0 {
		t.Fatalf("must fail silently: result=%v msgs=%+v", out.Result, out.MessageList)
	}
	if !h.storedConfig(t, id).NoPassword {
		t.Fatal("flag must stay when the call was canceled")
	}
}

// B1 bước 5: hồ sơ không có cờ, mở lỗi → DBE016, cấu hình không đổi.
func TestConnectOpenFailedWithoutFlagLeavesConfig(t *testing.T) {
	h := newHarness(t)
	h.native.failOpen = true
	created := h.mod.CreateDbProfile(redisInput("r", ""))
	before := h.stored(t, created.Body.Id)
	out := h.mod.ConnectDb(context.Background(), models.DbProfileRefInput{ProfileId: created.Body.Id})
	if out.Result || out.MessageList[0].MessageCode != DBE016 || h.stored(t, created.Body.Id) != before {
		t.Fatalf("result=%v msgs=%+v", out.Result, out.MessageList)
	}
}

// B1 bước 6: TestDbConnection không ghi cờ, không tạo hồ sơ.
func TestTestDbConnectionDoesNotWriteFlag(t *testing.T) {
	h := newHarness(t)
	created := h.mod.CreateDbProfile(redisInput("r", ""))
	before := h.stored(t, created.Body.Id)

	byId := h.mod.TestDbConnection(context.Background(), models.ConnectDbInput{
		Profile: models.DbProfileInput{Id: created.Body.Id},
	})
	byInput := h.mod.TestDbConnection(context.Background(), models.ConnectDbInput{Profile: redisInput("new", "")})
	if !byId.Result || !byInput.Result {
		t.Fatalf("byId=%+v byInput=%+v", byId.MessageList, byInput.MessageList)
	}
	rows, err := h.q.SelectAllDbProfile(context.Background())
	if err != nil || len(rows) != 1 || h.stored(t, created.Body.Id) != before {
		t.Fatalf("rows=%d err=%v", len(rows), err)
	}
}

// newTableHarness builds the module on a temporary application database (needed to name a profile in DBE014) with
// the profile "p1" connected with driver and the tab "t1". No keyring is touched, so it runs without the portable tag.
func newTableHarness(t *testing.T, driver string) *queryHarness {
	t.Helper()
	sqlDB, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "data.db"))
	if err != nil {
		t.Fatal(err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })
	if err := dbpkg.RunMigrations(context.Background(), sqlDB); err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	mod := NewModule(application.New(application.Options{}), logger, sqlDB, nil)
	fake := &queryFake{t: t, cancelled: map[uint64]chan struct{}{}, reply: replyWith(okRaw(`{}`))}
	mod.nativeMng.load = func() (nativeCaller, error) { return fake, nil }
	main := mainConn{connId: 1, params: openParams{Driver: driver}}
	if multiDatabase(driver) {
		main.params.Database = "app"
		main.dbs = map[string]uint64{"app": 1, "other": 2}
	}
	mod.connMng.mains["p1"] = main
	return &queryHarness{mod: mod, fake: fake}
}

// lastParams returns the parameters of the only native request, which must be of the given method.
func (f *queryFake) lastParams(t *testing.T, method string) string {
	t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.requests) != 1 || f.requests[0].Method != method {
		t.Fatalf("native requests = %+v, want exactly one %q", f.requests, method)
	}
	return string(f.requests[0].Params)
}

// RG-B1-01: GetTableInfo on a SQLite database with two tables keeps its request, body and messages.
func TestRGB101GetTableInfoIsUnchanged(t *testing.T) {
	const info = `{"columns":[{"name":"id"}],"indexes":[],"constraints":[],"foreignKeys":[],"ddl":"CREATE TABLE"}`
	for _, table := range []string{"orders", "customers"} {
		t.Run(table, func(t *testing.T) {
			h := newTableHarness(t, providerSqlite)
			h.fake.reply = replyWith(okRaw(info))

			out := h.mod.GetTableInfo(context.Background(),
				models.TableInfoInput{ProfileId: "p1", Schema: "main", Table: table})

			checkOutput(t, out, true)
			if len(out.Body.Columns) != 1 || out.Body.Columns[0].Name != "id" || out.Body.Ddl == nil {
				t.Errorf("body = %+v", out.Body)
			}
			want := `{"connId":1,"schema":"main","table":"` + table + `"}`
			if got := h.fake.lastParams(t, "tableInfo"); got != want {
				t.Errorf("params = %s, want %s", got, want)
			}
		})
	}
}

// RG-B1-01: GetSchemaMetadata forwards the native JSON byte for byte.
func TestRGB101GetSchemaMetadataIsUnchanged(t *testing.T) {
	const metadata = `{"schemas":[{"name":"main","tables":[{"name":"orders"},{"name":"customers"}]}],"extra":1}`
	for _, tc := range []struct{ schema, params string }{
		{"", `{"connId":1,"schema":null}`},
		{"main", `{"connId":1,"schema":"main"}`},
	} {
		t.Run("schema "+tc.schema, func(t *testing.T) {
			h := newTableHarness(t, providerSqlite)
			h.fake.reply = replyWith(okRaw(metadata))

			out := h.mod.GetSchemaMetadata(context.Background(),
				models.SchemaMetadataInput{ProfileId: "p1", Schema: tc.schema})

			checkOutput(t, out, true)
			if got, err := json.Marshal(out.Body); err != nil || string(got) != metadata {
				t.Errorf("body = %s (%v), want %s", got, err, metadata)
			}
			if got := h.fake.lastParams(t, "schemaMetadata"); got != tc.params {
				t.Errorf("params = %s, want %s", got, tc.params)
			}
		})
	}
}

// RG-B1-01: the error codes of both calls.
func TestRGB101TableErrorsAreUnchanged(t *testing.T) {
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	cases := []struct {
		name     string
		driver   string
		profile  string
		database string
		raw      string
		ctx      context.Context
		info     []string // messages of GetTableInfo
		metadata []string // messages of GetSchemaMetadata
	}{
		{"not connected", providerSqlite, "nope", "", okRaw(`{}`), context.Background(),
			[]string{wantMsg(cnst.MessageTypeError, DBE014, "map[name:nope]")},
			[]string{wantMsg(cnst.MessageTypeError, DBE014, "map[name:nope]")}},
		{"database not open", providerPostgres, "p1", "closed", okRaw(`{}`), context.Background(),
			[]string{wantMsg(cnst.MessageTypeError, DBE017, "map[database:closed]")},
			[]string{wantMsg(cnst.MessageTypeError, DBE017, "map[database:closed]")}},
		{"table not found", providerPostgres, "p1", "", errRaw(codeTableNotFound), context.Background(),
			[]string{wantMsg(cnst.MessageTypeError, DBE007, "map[name:orders]")},
			[]string{wantMsg(cnst.MessageTypeError, DBE007, "map[name:app]")}},
		{"sql error", providerPostgres, "p1", "other", errRaw(codeSqlError), context.Background(),
			[]string{wantMsg(cnst.MessageTypeError, DBE006, "map[name:orders]")},
			[]string{wantMsg(cnst.MessageTypeError, DBE006, "map[name:other]")}},
		{"cancelled call", providerSqlite, "p1", "", okRaw(`{}`), cancelled, nil, nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newTableHarness(t, tc.driver)
			h.fake.reply = replyWith(tc.raw)

			info := h.mod.GetTableInfo(tc.ctx, models.TableInfoInput{
				ProfileId: tc.profile, Database: tc.database, Schema: "main", Table: "orders",
			})
			metadata := h.mod.GetSchemaMetadata(tc.ctx,
				models.SchemaMetadataInput{ProfileId: tc.profile, Database: tc.database})

			checkOutput(t, info, false, tc.info...)
			checkOutput(t, metadata, false, tc.metadata...)
		})
	}
}

const twoTableStats = `{"tables":[{"schema":"main","name":"customers","rows":null,"bytes":null,"comment":null},` +
	`{"schema":"main","name":"orders","rows":null,"bytes":null,"comment":null}]}`

// B1 step 1-2: two SQLite tables are returned with unknown row counts, from one request on the tree connection.
func TestListTableStatsSqlite(t *testing.T) {
	h := newTableHarness(t, providerSqlite)
	h.fake.reply = replyWith(okRaw(twoTableStats))

	out := h.mod.connMng.listTableStats(context.Background(), models.TableStatsInput{ProfileId: "p1"})

	checkOutput(t, out, true)
	encoded, err := json.Marshal(out.Body)
	if err != nil {
		t.Fatal(err)
	}
	var body models.TableStatsOutput
	if err := json.Unmarshal(encoded, &body); err != nil || len(body.Tables) != 2 {
		t.Fatalf("body = %s (%v), want 2 tables", encoded, err)
	}
	for _, table := range body.Tables {
		if table.Rows != nil {
			t.Errorf("rows of %s = %d, want null", table.Name, *table.Rows)
		}
	}
	if got := h.fake.lastParams(t, "tableStats"); got != `{"connId":1,"schema":null}` {
		t.Errorf("params = %s", got)
	}
}

// B1 step 1: the native JSON reaches the frontend byte for byte, without being decoded again.
func TestListTableStatsForwardsNativeJson(t *testing.T) {
	const raw = `{"tables":[{"schema":"public","name":"orders","rows":120345,"bytes":18874368,` +
		`"comment":"Đơn hàng"}],"extra":true}`
	h := newTableHarness(t, providerPostgres)
	h.fake.reply = replyWith(okRaw(raw))

	out := h.mod.connMng.listTableStats(context.Background(), models.TableStatsInput{ProfileId: "p1"})

	checkOutput(t, out, true)
	if got, err := json.Marshal(out.Body); err != nil || string(got) != raw {
		t.Errorf("body = %s (%v), want %s", got, err, raw)
	}
}

// B1 step 2: the request goes to the connection of the opened database; an empty schema is sent as null.
func TestListTableStatsParams(t *testing.T) {
	cases := []struct{ name, database, schema, params string }{
		{"login database, every schema", "", "", `{"connId":1,"schema":null}`},
		{"login database by name", "app", "", `{"connId":1,"schema":null}`},
		{"one schema", "app", "public", `{"connId":1,"schema":"public"}`},
		{"other opened database", "other", "public", `{"connId":2,"schema":"public"}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newTableHarness(t, providerPostgres)
			h.fake.reply = replyWith(okRaw(`{"tables":[]}`))

			out := h.mod.connMng.listTableStats(context.Background(),
				models.TableStatsInput{ProfileId: "p1", Database: tc.database, Schema: tc.schema})

			checkOutput(t, out, true)
			if got := h.fake.lastParams(t, "tableStats"); got != tc.params {
				t.Errorf("params = %s, want %s", got, tc.params)
			}
		})
	}
}

// B1 step 2: every error branch, with the database as the name of the message.
func TestListTableStatsErrors(t *testing.T) {
	cases := []struct {
		name     string
		profile  string
		database string
		raw      string
		requests int
		message  string
	}{
		{"not connected", "nope", "", okRaw(`{}`), 0,
			wantMsg(cnst.MessageTypeError, DBE014, "map[name:nope]")},
		{"database not open", "p1", "closed", okRaw(`{}`), 0,
			wantMsg(cnst.MessageTypeError, DBE017, "map[database:closed]")},
		{"sql error", "p1", "", errRaw(codeSqlError), 1,
			wantMsg(cnst.MessageTypeError, DBE006, "map[name:app]")},
		{"sql error on another database", "p1", "other", errRaw(codeSqlError), 1,
			wantMsg(cnst.MessageTypeError, DBE006, "map[name:other]")},
		{"connection closed by the app", "p1", "", errRaw(codeCancelled), 1,
			wantMsg(cnst.MessageTypeError, DBE004, "map[]")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newTableHarness(t, providerPostgres)
			h.fake.reply = replyWith(tc.raw)

			out := h.mod.connMng.listTableStats(context.Background(),
				models.TableStatsInput{ProfileId: tc.profile, Database: tc.database})

			checkOutput(t, out, false, tc.message)
			if n := h.fake.count("tableStats"); n != tc.requests || h.fake.count("open") != 0 {
				t.Errorf("tableStats requests = %d, want %d and no new connection", n, tc.requests)
			}
		})
	}
}

// B1 step 2: a cancelled call is silent and cancels the native request; the time limit is metaTimeout.
func TestListTableStatsInterrupted(t *testing.T) {
	input := models.TableStatsInput{ProfileId: "p1"}

	t.Run("cancelled before", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		checkOutput(t, h.mod.connMng.listTableStats(ctx, input), false)
		if n := h.fake.count("tableStats"); n != 0 {
			t.Errorf("native requests = %d, want 0", n)
		}
	})

	t.Run("cancelled while running", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		h.fake.reply = func(r nativeRequest) string {
			cancel()
			h.fake.waitCancel(r.Id)
			return errRaw(codeCancelled)
		}

		checkOutput(t, h.mod.connMng.listTableStats(ctx, input), false)
	})

	t.Run("timed out", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		ctx := newExpiringCtx()
		h.fake.reply = func(r nativeRequest) string {
			ctx.expire()
			h.fake.waitCancel(r.Id)
			return errRaw(codeCancelled)
		}

		checkOutput(t, h.mod.connMng.listTableStats(ctx, input), false,
			wantMsg(cnst.MessageTypeError, DBE015, "map[timeout:30s]"))
	})
}
