package db

import (
	"S3Browser/models"
	"context"
	"testing"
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
