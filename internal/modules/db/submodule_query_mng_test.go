package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/models"
	"bytes"
	"context"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// captureTransport keeps the asset handler of the Wails app so that the stream endpoints can be driven in process,
// without a window or the Wails runtime.
type captureTransport struct{ handler http.Handler }

func (c *captureTransport) Start(context.Context, *application.MessageProcessor) error { return nil }
func (c *captureTransport) JSClient() []byte                                           { return nil }
func (c *captureTransport) Stop() error                                                { return nil }
func (c *captureTransport) ServeAssets(h http.Handler) error {
	c.handler = h
	return nil
}

var testTransport = &captureTransport{}

// TestMain creates the only Wails app of the test binary before any test asks for one.
func TestMain(m *testing.M) {
	application.New(application.Options{Transport: testTransport})
	os.Exit(m.Run())
}

type syncBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *syncBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.Write(p)
}

func (b *syncBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.buf.String()
}

type nativeRequest struct {
	Id     uint64          `json:"id"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
}

// queryFake stands for the native library; reply builds the raw response of each request.
type queryFake struct {
	t         *testing.T
	mu        sync.Mutex
	reply     func(nativeRequest) string
	requests  []nativeRequest
	cancelled map[uint64]chan struct{}
}

func (f *queryFake) cancelledChan(id uint64) chan struct{} {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.cancelled[id] == nil {
		f.cancelled[id] = make(chan struct{})
	}
	return f.cancelled[id]
}

func (f *queryFake) cancel(id uint64) {
	ch := f.cancelledChan(id)
	f.mu.Lock()
	defer f.mu.Unlock()
	select {
	case <-ch:
	default:
		close(ch)
	}
}

// waitCancel blocks inside a native call until the module asks the library to cancel that call.
func (f *queryFake) waitCancel(id uint64) {
	select {
	case <-f.cancelledChan(id):
	case <-time.After(3 * time.Second):
		f.t.Error("native cancel was never requested for the running call")
	}
}

func (f *queryFake) call(req []byte) ([]byte, error) {
	var r nativeRequest
	if err := json.Unmarshal(req, &r); err != nil {
		return nil, err
	}
	f.mu.Lock()
	f.requests = append(f.requests, r)
	reply := f.reply
	f.mu.Unlock()
	return []byte(reply(r)), nil
}

func (f *queryFake) count(method string) int {
	f.mu.Lock()
	defer f.mu.Unlock()
	n := 0
	for _, r := range f.requests {
		if r.Method == method {
			n++
		}
	}
	return n
}

func okRaw(result string) string { return `{"ok":true,"result":` + result + `}` }

func errRaw(code string) string {
	return `{"ok":false,"error":{"code":"` + code + `","message":""}}`
}

func replyWith(raw string) func(nativeRequest) string {
	return func(nativeRequest) string { return raw }
}

type queryHarness struct {
	mod  *Module
	fake *queryFake
	logs *syncBuffer
}

// newQueryHarness builds the module with a connected postgres profile "p1" and an open tab "t1", without SQLite or
// keyring, so it runs without the portable tag.
func newQueryHarness(t *testing.T) *queryHarness {
	t.Helper()
	logs := &syncBuffer{}
	logger := slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	mod := NewModule(application.New(application.Options{}), logger, nil, nil)
	fake := &queryFake{t: t, cancelled: map[uint64]chan struct{}{}, reply: replyWith(okRaw(`{}`))}
	mod.nativeMng.load = func() (nativeCaller, error) { return fake, nil }
	mod.connMng.mains["p1"] = mainConn{
		connId: 1,
		params: openParams{Driver: providerPostgres, Database: "app"},
		dbs:    map[string]uint64{"app": 1},
	}
	mod.connMng.tabs["t1"] = tabConn{profileId: "p1", database: "app", connId: 7}
	return &queryHarness{mod: mod, fake: fake, logs: logs}
}

// expiringCtx is a call context whose deadline passes exactly when the test says so.
type expiringCtx struct {
	context.Context
	done chan struct{}
	once sync.Once
}

func newExpiringCtx() *expiringCtx {
	return &expiringCtx{Context: context.Background(), done: make(chan struct{})}
}

func (c *expiringCtx) expire()               { c.once.Do(func() { close(c.done) }) }
func (c *expiringCtx) Done() <-chan struct{} { return c.done }
func (c *expiringCtx) Err() error {
	select {
	case <-c.done:
		return context.DeadlineExceeded
	default:
		return nil
	}
}

// msgs renders messages as "type code params" for comparison.
func msgs(list []models.Message) []string {
	out := []string{}
	for _, m := range list {
		out = append(out, fmt.Sprintf("%s %s %v", m.MessageType, m.MessageCode, m.Params))
	}
	return out
}

func wantMsg(messageType, code, params string) string {
	return messageType + " " + code + " " + params
}

func checkOutput[T any](t *testing.T, out models.Output[T], result bool, messages ...string) {
	t.Helper()
	if out.Result != result {
		t.Errorf("Result = %v, want %v", out.Result, result)
	}
	if got := msgs(out.MessageList); !slices.Equal(got, append([]string{}, messages...)) {
		t.Errorf("messages = %q, want %q", got, messages)
	}
}

var executeInput = models.ExecuteSqlInput{ProfileId: "p1", TabId: "t1", Sql: "SELECT secret_column FROM vault"}

const fetchPage = `{"rows":[["1"]],"done":false}`

// RG-B2-01: an empty requestId keeps the old behaviour when the Wails call is cancelled.
func TestRGB201CancelledCallStaysSilent(t *testing.T) {
	calls := []struct {
		name string
		run  func(context.Context, *Module) (bool, []models.Message)
	}{
		{"execute", func(ctx context.Context, m *Module) (bool, []models.Message) {
			out := m.ExecuteSql(ctx, executeInput)
			return out.Result, out.MessageList
		}},
		{"fetchRows", func(ctx context.Context, m *Module) (bool, []models.Message) {
			out := m.FetchRows(ctx, models.FetchRowsInput{TabId: "t1", CursorId: 3})
			return out.Result, out.MessageList
		}},
		{"fetchRows all", func(ctx context.Context, m *Module) (bool, []models.Message) {
			out := m.FetchRows(ctx, models.FetchRowsInput{TabId: "t1", CursorId: 3, All: true})
			return out.Result, out.MessageList
		}},
	}
	for _, call := range calls {
		for _, when := range []string{"before the native call", "during the native call"} {
			t.Run(call.name+" cancelled "+when, func(t *testing.T) {
				h := newQueryHarness(t)
				ctx, cancel := context.WithCancel(context.Background())
				defer cancel()
				h.fake.reply = func(r nativeRequest) string {
					cancel()
					h.fake.waitCancel(r.Id)
					return errRaw(codeCancelled)
				}
				if when == "before the native call" {
					cancel()
				}

				result, messages := call.run(ctx, h.mod)

				if result || len(messages) != 0 {
					t.Errorf("Result = %v, messages = %q, want false without messages", result, msgs(messages))
				}
			})
		}
	}
}

// RG-B2-02: a single statement cut by the time limit is still reported as DBE015.
func TestRGB202TimedOutExecuteReportsDBE015(t *testing.T) {
	h := newQueryHarness(t)
	ctx := newExpiringCtx()
	h.fake.reply = func(r nativeRequest) string {
		ctx.expire()
		h.fake.waitCancel(r.Id)
		return errRaw(codeCancelled)
	}

	out := h.mod.ExecuteSql(ctx, executeInput)

	checkOutput(t, out, false, wantMsg(cnst.MessageTypeError, DBE015, "map[timeout:5m]"))
}

// A response without cancelled or notRun statements is handled as before: forwarded byte for byte when no statement
// failed, engine errors mapped to message codes otherwise. SQL text and rows never reach the log.
func TestExecuteWithoutCancelledStatementsIsUnchanged(t *testing.T) {
	const clean = `{"wrote":false,"statements":[{"index":0,"sql":"SELECT 1","kind":"rows",` +
		`"rows":[["cell_value"]],"done":false,"truncated":true,"elapsedMs":1}]}`

	t.Run("raw forwarded", func(t *testing.T) {
		h := newQueryHarness(t)
		h.fake.reply = replyWith(okRaw(clean))

		out := h.mod.ExecuteSql(context.Background(), executeInput)

		checkOutput(t, out, true)
		got, err := json.Marshal(out.Body)
		if err != nil || string(got) != clean {
			t.Errorf("body = %s (%v), want %s", got, err, clean)
		}
		if strings.Contains(h.logs.String(), "secret_column") || strings.Contains(h.logs.String(), "cell_value") {
			t.Errorf("log contains SQL or data: %s", h.logs.String())
		}
	})

	engineCodes := []struct{ native, want string }{
		{codeSqlError, DBE006},
		{codeReadOnly, DBE023},
		{codeConnNotFound, DBE004},
		{"somethingNew", DBE008},
	}
	for _, tc := range engineCodes {
		t.Run("statement error "+tc.native, func(t *testing.T) {
			h := newQueryHarness(t)
			h.fake.reply = replyWith(okRaw(`{"wrote":false,"statements":[{"index":0,"sql":"x","kind":"affected",` +
				`"elapsedMs":1,"error":{"code":"` + tc.native + `","message":"detail"}}]}`))

			out := h.mod.ExecuteSql(context.Background(), executeInput)

			checkOutput(t, out, true)
			if len(out.Body.Statements) != 1 || out.Body.Statements[0].Error == nil {
				t.Fatalf("statements = %+v, want one failed statement", out.Body.Statements)
			}
			e := out.Body.Statements[0].Error
			if e.Code != tc.want || e.Message != "detail" {
				t.Errorf("error = %+v, want code %s", e, tc.want)
			}
		})
	}
}

// streamClient speaks the desktop stream protocol of Wails to the handler registered by the module.
type streamClient struct {
	t       *testing.T
	session string
}

var streamSessions atomic.Uint64

const (
	streamData  = 0
	streamOpen  = 1
	streamClose = 2
)

func (c *streamClient) request(ctx context.Context, method, path string, body []byte) *http.Request {
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req := httptest.NewRequestWithContext(ctx, method, path, reader)
	req.Header.Set("x-wails-stream-session", c.session)
	req.Header.Set("x-wails-stream-generation", "1")
	return req
}

func (c *streamClient) send(kind int, body []byte) int {
	req := c.request(context.Background(), http.MethodPost, "/wails/stream/send", body)
	req.Header.Set("x-wails-stream-conn", "1")
	req.Header.Set("x-wails-stream-kind", strconv.Itoa(kind))
	if kind == streamOpen {
		req.Header.Set("x-wails-stream-name", "db-fetch-rows")
	}
	rec := httptest.NewRecorder()
	testTransport.handler.ServeHTTP(rec, req)
	return rec.Code
}

type streamPage struct {
	Result      bool             `json:"result"`
	MessageList []models.Message `json:"messageList"`
	Body        struct {
		Rows [][]*string `json:"rows"`
		Done bool        `json:"done"`
	} `json:"body"`
}

// read opens the stream with input, acknowledges the page that reports done and returns every page received until the
// server closes the connection.
func (c *streamClient) read(input string) []streamPage {
	t := c.t
	t.Helper()
	if code := c.send(streamOpen, nil); code != http.StatusNoContent {
		t.Fatalf("open stream: status %d", code)
	}
	if code := c.send(streamData, []byte(input)); code != http.StatusNoContent {
		t.Fatalf("send stream input: status %d", code)
	}
	t.Cleanup(func() { c.send(streamClose, nil) })

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var pages []streamPage
	for ctx.Err() == nil {
		rec := httptest.NewRecorder()
		testTransport.handler.ServeHTTP(rec, c.request(ctx, http.MethodGet, "/wails/stream/poll", nil))
		if rec.Code == http.StatusNoContent {
			continue
		}
		if rec.Code != http.StatusOK {
			t.Fatalf("poll: status %d %s", rec.Code, rec.Body.String())
		}
		// "WS1\0" | flags(1) | count(4) | count x (conn(4) | kind(1) | len(4) | payload)
		frames := rec.Body.Bytes()
		count := binary.BigEndian.Uint32(frames[5:9])
		frames = frames[9:]
		for range count {
			kind := int(frames[4])
			size := binary.BigEndian.Uint32(frames[5:9])
			payload := frames[9 : 9+size]
			frames = frames[9+size:]
			switch kind {
			case streamClose:
				return pages
			case streamData:
				var page streamPage
				if err := json.Unmarshal(payload, &page); err != nil {
					t.Fatalf("decode page %s: %v", payload, err)
				}
				pages = append(pages, page)
				if page.Result && page.Body.Done {
					c.send(streamData, []byte(`{"type":"ack"}`))
				}
			}
		}
	}
	t.Fatalf("stream was not closed by the server, %d pages received", len(pages))
	return nil
}

func newStreamClient(t *testing.T) *streamClient {
	return &streamClient{t: t, session: "test-" + strconv.FormatUint(streamSessions.Add(1), 10)}
}

// Old behaviour of the stream: every page is sent and the connection closes after the last one is acknowledged.
func TestStreamFetchAllSendsEveryPage(t *testing.T) {
	h := newQueryHarness(t)
	var fetched atomic.Int32
	h.fake.reply = func(nativeRequest) string {
		if fetched.Add(1) < 3 {
			return okRaw(fetchPage)
		}
		return okRaw(`{"rows":[["3"]],"done":true}`)
	}

	pages := newStreamClient(t).read(`{"tabId":"t1","cursorId":9}`)

	if len(pages) != 3 || !pages[2].Body.Done || h.fake.count("fetch") != 3 {
		t.Errorf("pages = %+v, fetches = %d, want 3 pages ending with done", pages, h.fake.count("fetch"))
	}
	if !strings.Contains(h.logs.String(), "outcome=completed") {
		t.Errorf("outcome not completed: %s", h.logs.String())
	}
}

var commitInput = models.CommitTableChangesInput{
	TabId:     "t1",
	ProfileId: "p1",
	Table:     "users",
	Columns:   []string{"id"},
}

var foreignKeyInput = models.CreateForeignKeyInput{ProfileId: "p1", Table: "orders", Name: "fk_user"}

func commitFailed(kind string, applied int, transaction bool) string {
	return okRaw(fmt.Sprintf(`{"applied":%d,"total":3,"transaction":%t,"failure":{"kind":%q,"key":"k","message":"m"}}`,
		applied, transaction, kind))
}

// Old commit behaviour: success, validation and the failure kinds of a rejected change keep their messages.
func TestCommitChangesMessagesAreUnchanged(t *testing.T) {
	detail := "map[detail:m key:k]"
	cases := []struct {
		name     string
		raw      string
		result   bool
		applied  int
		messages []string
	}{
		{"success", okRaw(`{"applied":3,"total":3,"transaction":true}`), true, 3,
			[]string{wantMsg(cnst.MessageTypeSuccess, DBS001, "map[count:3]")}},
		{"update rejected in a transaction", commitFailed("update", 0, true), false, 0,
			[]string{wantMsg(cnst.MessageTypeError, DBE024, detail)}},
		{"insert rejected", commitFailed("insert", 0, false), false, 0,
			[]string{wantMsg(cnst.MessageTypeError, DBE025, detail)}},
		{"delete rejected after two writes", commitFailed("delete", 2, false), false, 2,
			[]string{
				wantMsg(cnst.MessageTypeError, DBE026, detail),
				wantMsg(cnst.MessageTypeWarn, DBW001, "map[applied:2]"),
			}},
		{"unknown kind", commitFailed("other", 0, true), false, 0,
			[]string{wantMsg(cnst.MessageTypeError, DBE008, detail)}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			h.fake.reply = replyWith(tc.raw)

			out := h.mod.CommitTableChanges(context.Background(), commitInput)

			checkOutput(t, out, tc.result, tc.messages...)
			if out.Body.Applied != tc.applied {
				t.Errorf("Applied = %d, want %d", out.Body.Applied, tc.applied)
			}
		})
	}

	t.Run("missing table", func(t *testing.T) {
		h := newQueryHarness(t)
		in := commitInput
		in.Table = ""

		out := h.mod.CommitTableChanges(context.Background(), in)

		checkOutput(t, out, false, wantMsg(cnst.MessageTypeError, DBE001, "map[]"))
		if n := h.fake.count("commit"); n != 0 {
			t.Errorf("native commit calls = %d, want 0", n)
		}
	})
}

// Old behaviour of the foreign key call: success message, silent dry run, engine error with the key name.
func TestCreateForeignKeyMessagesAreUnchanged(t *testing.T) {
	cases := []struct {
		name     string
		dryRun   bool
		raw      string
		result   bool
		messages []string
	}{
		{"created", false, okRaw(`{"sql":"ALTER"}`), true,
			[]string{wantMsg(cnst.MessageTypeSuccess, DBS002, "map[name:fk_user]")}},
		{"dry run", true, okRaw(`{"sql":"ALTER"}`), true, nil},
		{"engine error", false, errRaw(codeSqlError), false,
			[]string{wantMsg(cnst.MessageTypeError, DBE006, "map[name:fk_user]")}},
		{"cancelled by the library", false, errRaw(codeCancelled), false,
			[]string{wantMsg(cnst.MessageTypeError, DBE004, "map[]")}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			h.fake.reply = replyWith(tc.raw)
			in := foreignKeyInput
			in.DryRun = tc.dryRun

			out := h.mod.CreateForeignKey(context.Background(), in)

			checkOutput(t, out, tc.result, tc.messages...)
		})
	}
}

// Old behaviour of fetchRows: the page is forwarded as it is and a tab without connection reports DBE004.
func TestFetchRowsIsUnchanged(t *testing.T) {
	h := newQueryHarness(t)
	h.fake.reply = replyWith(okRaw(fetchPage))

	out := h.mod.FetchRows(context.Background(), models.FetchRowsInput{TabId: "t1", CursorId: 3})

	checkOutput(t, out, true)
	if got, err := json.Marshal(out.Body); err != nil || string(got) != fetchPage {
		t.Errorf("body = %s (%v), want %s", got, err, fetchPage)
	}
	closed := h.mod.FetchRows(context.Background(), models.FetchRowsInput{TabId: "gone", CursorId: 3})
	checkOutput(t, closed, false, wantMsg(cnst.MessageTypeError, DBE004, "map[]"))
}

// scriptStatement renders one statement result; an empty error code means the statement finished.
func scriptStatement(index int, errorCode string) string {
	failure := ""
	if errorCode != "" {
		failure = `,"error":{"code":"` + errorCode + `","message":"detail"}`
	}
	return fmt.Sprintf(`{"index":%d,"sql":"SELECT secret_column","kind":"rows","rows":[["cell_value"]],"done":true,`+
		`"elapsedMs":1%s}`, index, failure)
}

func scriptResult(wrote bool, errorCodes ...string) string {
	statements := []string{}
	for i, code := range errorCodes {
		statements = append(statements, scriptStatement(i, code))
	}
	return okRaw(fmt.Sprintf(`{"wrote":%t,"statements":[%s]}`, wrote, strings.Join(statements, ",")))
}

const (
	ctxCancelled = "cancelled by CancelDbRequest"
	ctxByCaller  = "cancelled by the Wails call"
	ctxTimedOut  = "timed out"
	ctxAlive     = "still alive"
)

// interruptedCall returns the context of a call and a reply that first brings that context into the given state and
// then answers raw, the way the library answers after the script was stopped.
func (h *queryHarness) interruptedCall(state, requestId, raw string) (context.Context, func(nativeRequest) string) {
	ctx, cancel := context.WithCancel(context.Background())
	expiring := newExpiringCtx()
	if state == ctxTimedOut {
		ctx = expiring
	}
	h.fake.t.Cleanup(cancel)
	return ctx, func(r nativeRequest) string {
		switch state {
		case ctxCancelled:
			h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: requestId})
		case ctxByCaller:
			cancel()
		case ctxTimedOut:
			expiring.expire()
		default:
			return raw
		}
		h.fake.waitCancel(r.Id)
		return raw
	}
}

// Every row of the situation table of the contract, applied to the statements returned by a stopped script.
func TestExecuteStoppedScript(t *testing.T) {
	dbw003 := wantMsg(cnst.MessageTypeWarn, DBW003, "map[timeout:5m]")
	dbw004 := wantMsg(cnst.MessageTypeWarn, DBW004, "map[]")
	dbe015 := wantMsg(cnst.MessageTypeError, DBE015, "map[timeout:5m]")
	dbe004 := wantMsg(cnst.MessageTypeError, DBE004, "map[]")

	partial := []string{"", codeCancelled, "notRun"}
	none := []string{codeCancelled, "notRun"}

	cases := []struct {
		name     string
		state    string
		codes    []string
		result   bool
		messages []string
		want     []string // statement error codes of the body, "" for a finished statement
	}{
		{"user cancel with finished statements", ctxCancelled, partial, true, nil, partial},
		{"user cancel without finished statement", ctxCancelled, none, true, nil, none},
		{"wails cancel with finished statements", ctxByCaller, partial, true, nil, partial},
		{"timeout with finished statements", ctxTimedOut, partial, true, []string{dbw003}, partial},
		{"timeout with only notRun after finished", ctxTimedOut, []string{"", "notRun"}, true,
			[]string{dbw003}, []string{"", "notRun"}},
		{"timeout without finished statement", ctxTimedOut, none, false, []string{dbe015}, nil},
		{"connection closed with finished statements", ctxAlive, partial, true, []string{dbw004}, partial},
		{"connection closed without finished statement", ctxAlive, none, false, []string{dbe004}, nil},
		{"other engine codes are still mapped", ctxAlive, []string{"", codeSqlError, codeCancelled}, true,
			[]string{dbw004}, []string{"", DBE006, codeCancelled}},
	}
	for _, tc := range cases {
		for _, wrote := range []bool{true, false} {
			t.Run(fmt.Sprintf("%s wrote=%t", tc.name, wrote), func(t *testing.T) {
				h := newQueryHarness(t)
				ctx, reply := h.interruptedCall(tc.state, "r1", scriptResult(wrote, tc.codes...))
				h.fake.reply = reply
				in := executeInput
				in.RequestId = "r1"

				out := h.mod.ExecuteSql(ctx, in)

				checkOutput(t, out, tc.result, tc.messages...)
				log := h.logs.String()
				if strings.Contains(log, "secret_column") || strings.Contains(log, "cell_value") {
					t.Errorf("log contains SQL or data: %s", log)
				}
				if !tc.result {
					return
				}
				got := []string{}
				for _, s := range out.Body.Statements {
					code := ""
					if s.Error != nil {
						code = s.Error.Code
					}
					got = append(got, code)
				}
				if !slices.Equal(got, tc.want) {
					t.Errorf("statement codes = %q, want %q", got, tc.want)
				}
				body, err := json.Marshal(out.Body)
				if key := fmt.Sprintf(`"wrote":%t`, wrote); err != nil || !strings.Contains(string(body), key) {
					t.Errorf("body = %s (%v), want it to contain %s", body, err, key)
				}
				if out.Body.Wrote != wrote {
					t.Errorf("Wrote = %t, want %t", out.Body.Wrote, wrote)
				}
			})
		}
	}
}

// affectedStatement renders one "affected" statement. An empty rowsAffected leaves the key out, as the library does
// when the row count is unknown; an empty error code means the statement finished.
func affectedStatement(index int, rowsAffected, errorCode string) string {
	optional := ""
	if rowsAffected != "" {
		optional = `,"rowsAffected":` + rowsAffected
	}
	if errorCode != "" {
		optional += `,"error":{"code":"` + errorCode + `","message":"detail"}`
	}
	return fmt.Sprintf(`{"index":%d,"sql":"UPDATE t","kind":"affected","elapsedMs":1%s}`, index, optional)
}

// bodyRowsAffected runs a two statement script in the given context state and returns the raw "rowsAffected" of each
// statement of the body sent to the frontend, "absent" when the key is missing.
func bodyRowsAffected(t *testing.T, state, first, second string) []string {
	t.Helper()
	h := newQueryHarness(t)
	raw := okRaw(`{"wrote":true,"statements":[` + first + `,` + second + `]}`)
	ctx, reply := h.interruptedCall(state, "r1", raw)
	h.fake.reply = reply
	in := executeInput
	in.RequestId = "r1"

	out := h.mod.ExecuteSql(ctx, in)

	checkOutput(t, out, true)
	encoded, err := json.Marshal(out.Body)
	if err != nil {
		t.Fatalf("encode body: %v", err)
	}
	var body struct {
		Statements []map[string]json.RawMessage `json:"statements"`
	}
	if err := json.Unmarshal(encoded, &body); err != nil {
		t.Fatalf("decode body %s: %v", encoded, err)
	}
	got := []string{}
	for _, s := range body.Statements {
		value, ok := s["rowsAffected"]
		if !ok {
			got = append(got, "absent")
			continue
		}
		got = append(got, string(value))
	}
	return got
}

// Old behaviour: a row count sent by the library reaches the frontend unchanged when the response is decoded, zero
// included.
func TestExecuteKeepsKnownRowsAffected(t *testing.T) {
	cases := []struct {
		name         string
		state        string
		rowsAffected string
		secondError  string
	}{
		{"cancelled script", ctxCancelled, "5", "notRun"},
		{"cancelled script with no row changed", ctxCancelled, "0", "notRun"},
		{"failed statement", ctxAlive, "5", codeSqlError},
		{"failed statement with no row changed", ctxAlive, "0", codeSqlError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := bodyRowsAffected(t, tc.state,
				affectedStatement(0, tc.rowsAffected, ""), affectedStatement(1, "", tc.secondError))

			if len(got) != 2 || got[0] != tc.rowsAffected {
				t.Errorf("rowsAffected = %q, want first statement %s", got, tc.rowsAffected)
			}
		})
	}
}

// A row count the library does not send stays unknown: the frontend gets null, never 0.
func TestExecuteUnknownRowsAffectedIsNull(t *testing.T) {
	cases := []struct {
		name   string
		state  string
		first  string
		second string
		want   []string
	}{
		{"count lost to the cancel, next statement not run", ctxCancelled,
			affectedStatement(0, "", ""), affectedStatement(1, "", "notRun"), []string{"null", "null"}},
		{"failed statement has no count", ctxAlive,
			affectedStatement(0, "5", ""), affectedStatement(1, "", codeSqlError), []string{"5", "null"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := bodyRowsAffected(t, tc.state, tc.first, tc.second)

			if !slices.Equal(got, tc.want) {
				t.Errorf("rowsAffected = %q, want %q", got, tc.want)
			}
		})
	}
}

// Cancelling a request that stopped nothing yet: the native error stays silent.
func TestCancelDbRequestStopsRunningExecute(t *testing.T) {
	h := newQueryHarness(t)
	var cancelOut models.Output[bool]
	h.fake.reply = func(r nativeRequest) string {
		cancelOut = h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})
		h.fake.waitCancel(r.Id)
		return errRaw(codeCancelled)
	}
	in := executeInput
	in.RequestId = "r1"

	out := h.mod.ExecuteSql(context.Background(), in)

	checkOutput(t, out, false)
	checkOutput(t, cancelOut, true)
}

// An unknown or empty id is accepted silently and never touches another running call.
func TestCancelDbRequestOfAnotherId(t *testing.T) {
	cases := []struct{ name, running, cancelled string }{
		{"other id", "r1", "r2"},
		{"empty id on a call with id", "r1", ""},
		{"empty id on a call without id", "", ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			var cancelOut models.Output[bool]
			h.fake.reply = func(nativeRequest) string {
				cancelOut = h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: tc.cancelled})
				return scriptResult(false, "", codeCancelled)
			}
			in := executeInput
			in.RequestId = tc.running

			out := h.mod.ExecuteSql(context.Background(), in)

			// DBW004 is only possible while the context of the call is still alive.
			checkOutput(t, out, true, wantMsg(cnst.MessageTypeWarn, DBW004, "map[]"))
			checkOutput(t, cancelOut, true)
		})
	}
}

// CancelDbRequest answers at once, even while the library has not stopped yet.
func TestCancelDbRequestDoesNotWaitForTheStop(t *testing.T) {
	h := newQueryHarness(t)
	entered, release := make(chan nativeRequest, 1), make(chan struct{})
	h.fake.reply = func(r nativeRequest) string {
		entered <- r
		<-release
		return errRaw(codeCancelled)
	}
	in := executeInput
	in.RequestId = "r1"
	executed := make(chan models.Output[models.ExecuteSqlOutput], 1)
	go func() { executed <- h.mod.ExecuteSql(context.Background(), in) }()
	running := <-entered

	answered := make(chan models.Output[bool], 1)
	go func() { answered <- h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"}) }()

	select {
	case out := <-answered:
		checkOutput(t, out, true)
	case <-time.After(2 * time.Second):
		t.Error("CancelDbRequest waited for the running call")
	}
	h.fake.waitCancel(running.Id)
	close(release)
	checkOutput(t, <-executed, false)
}

// The registration covers the opening of the tab connection, not only the statement.
func TestCancelDbRequestWhileTheTabConnectionOpens(t *testing.T) {
	h := newQueryHarness(t)
	h.fake.reply = func(r nativeRequest) string {
		h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})
		h.fake.waitCancel(r.Id)
		return errRaw(codeCancelled)
	}
	in := executeInput
	in.TabId, in.RequestId = "t2", "r1"

	out := h.mod.ExecuteSql(context.Background(), in)

	checkOutput(t, out, false)
	if n := h.fake.count("execute"); n != 0 {
		t.Errorf("native execute calls = %d, want 0", n)
	}
}

type cancellableCall struct {
	name   string
	method string
	ok     string
	run    func(*Module, string) (bool, []models.Message)
}

var cancellableCalls = []cancellableCall{
	{"execute", "execute", `{"wrote":false,"statements":[]}`, func(m *Module, id string) (bool, []models.Message) {
		in := executeInput
		in.RequestId = id
		out := m.ExecuteSql(context.Background(), in)
		return out.Result, out.MessageList
	}},
	{"fetchRows", "fetch", `{"rows":[],"done":true}`, func(m *Module, id string) (bool, []models.Message) {
		out := m.FetchRows(context.Background(), models.FetchRowsInput{TabId: "t1", CursorId: 3, RequestId: id})
		return out.Result, out.MessageList
	}},
	{"commitChanges", "commit", `{"applied":1,"total":1,"transaction":true}`,
		func(m *Module, id string) (bool, []models.Message) {
			in := commitInput
			in.RequestId = id
			out := m.CommitTableChanges(context.Background(), in)
			return out.Result, out.MessageList
		}},
	{"createForeignKey", "createForeignKey", `{"sql":"ALTER"}`, func(m *Module, id string) (bool, []models.Message) {
		in := foreignKeyInput
		in.RequestId = id
		out := m.CreateForeignKey(context.Background(), in)
		return out.Result, out.MessageList
	}},
}

// A cancel that arrives before its call stops it before the library is reached.
func TestCancelDbRequestBeforeTheCall(t *testing.T) {
	for _, call := range cancellableCalls {
		t.Run(call.name, func(t *testing.T) {
			h := newQueryHarness(t)
			h.fake.reply = replyWith(okRaw(call.ok))
			h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "early"})

			result, messages := call.run(h.mod, "early")

			if result || len(messages) != 0 {
				t.Errorf("Result = %v, messages = %q, want false without messages", result, msgs(messages))
			}
			if n := h.fake.count(call.method); n != 0 {
				t.Errorf("native %s calls = %d, want 0", call.method, n)
			}
		})
	}
}

// The id is released when the call ends, successfully or not: a later cancel counts as an early one, so the next call
// with that id does not start. A registration left behind would swallow the cancel.
func TestRequestIdIsReleasedAfterTheCall(t *testing.T) {
	for _, call := range cancellableCalls {
		for _, first := range []struct{ name, raw string }{
			{"success", okRaw(call.ok)},
			{"engine error", errRaw(codeSqlError)},
		} {
			t.Run(call.name+" after "+first.name, func(t *testing.T) {
				h := newQueryHarness(t)
				h.fake.reply = replyWith(first.raw)
				call.run(h.mod, "r1")
				h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})
				h.fake.reply = replyWith(okRaw(call.ok))

				result, messages := call.run(h.mod, "r1")

				if result || len(messages) != 0 || h.fake.count(call.method) != 1 {
					t.Errorf("Result = %v, messages = %q, native calls = %d, want false, none, 1",
						result, msgs(messages), h.fake.count(call.method))
				}
			})
		}
	}
}

// A page that arrives after the cancel is still returned.
func TestCancelledFetchRowsKeepsTheArrivedPage(t *testing.T) {
	h := newQueryHarness(t)
	ctx, reply := h.interruptedCall(ctxCancelled, "r1", okRaw(fetchPage))
	h.fake.reply = reply

	out := h.mod.FetchRows(ctx, models.FetchRowsInput{TabId: "t1", CursorId: 3, RequestId: "r1"})

	checkOutput(t, out, true)
	if got, err := json.Marshal(out.Body); err != nil || string(got) != fetchPage {
		t.Errorf("body = %s (%v), want %s", got, err, fetchPage)
	}
}

// Outcomes of a commit that was stopped: a commit that finished anyway reports success, a partial MongoDB commit
// reports the saved changes together with the reason of the stop.
func TestCommitChangesStopped(t *testing.T) {
	saved := wantMsg(cnst.MessageTypeWarn, DBW001, "map[applied:2]")
	stopped := commitFailed(codeCancelled, 2, false)
	cases := []struct {
		name     string
		state    string
		raw      string
		result   bool
		applied  int
		messages []string
	}{
		{"cancelled but committed", ctxCancelled, okRaw(`{"applied":3,"total":3,"transaction":true}`), true, 3,
			[]string{wantMsg(cnst.MessageTypeSuccess, DBS001, "map[count:3]")}},
		{"cancelled with nothing applied", ctxCancelled, errRaw(codeCancelled), false, 0, nil},
		{"cancelled after two changes", ctxCancelled, stopped, false, 2, []string{saved}},
		{"wails cancel after two changes", ctxByCaller, stopped, false, 2, []string{saved}},
		{"timeout after two changes", ctxTimedOut, stopped, false, 2,
			[]string{wantMsg(cnst.MessageTypeError, DBE015, "map[timeout:5m]"), saved}},
		{"connection closed after two changes", ctxAlive, stopped, false, 2,
			[]string{wantMsg(cnst.MessageTypeError, DBE004, "map[]"), saved}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			ctx, reply := h.interruptedCall(tc.state, "r1", tc.raw)
			h.fake.reply = reply
			in := commitInput
			in.RequestId = "r1"

			out := h.mod.CommitTableChanges(ctx, in)

			checkOutput(t, out, tc.result, tc.messages...)
			if out.Body.Applied != tc.applied {
				t.Errorf("Applied = %d, want %d", out.Body.Applied, tc.applied)
			}
		})
	}
}

// A foreign key that the server created despite the cancel is still reported; a stopped one stays silent.
func TestCreateForeignKeyStopped(t *testing.T) {
	cases := []struct {
		name     string
		raw      string
		result   bool
		messages []string
	}{
		{"cancelled but created", okRaw(`{"sql":"ALTER"}`), true,
			[]string{wantMsg(cnst.MessageTypeSuccess, DBS002, "map[name:fk_user]")}},
		{"cancelled before the server finished", errRaw(codeCancelled), false, nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			ctx, reply := h.interruptedCall(ctxCancelled, "r1", tc.raw)
			h.fake.reply = reply
			in := foreignKeyInput
			in.RequestId = "r1"

			out := h.mod.CreateForeignKey(ctx, in)

			checkOutput(t, out, tc.result, tc.messages...)
		})
	}
}

// The requestId of the opening JSON stops the whole stream: the page being read is sent, no further page is fetched
// and the connection closes without waiting for an acknowledgement.
func TestStreamFetchAllCancelDbRequest(t *testing.T) {
	cases := []struct {
		name    string
		arrived bool // the second page still arrives after the cancel
	}{
		{"page arrives after the cancel", true},
		{"no page after the cancel", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newQueryHarness(t)
			var fetched atomic.Int32
			h.fake.reply = func(r nativeRequest) string {
				if fetched.Add(1) != 2 {
					return okRaw(fetchPage)
				}
				h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})
				h.fake.waitCancel(r.Id)
				if tc.arrived {
					return okRaw(fetchPage)
				}
				return errRaw(codeCancelled)
			}

			pages := newStreamClient(t).read(`{"tabId":"t1","cursorId":9,"requestId":"r1"}`)

			if len(pages) != 2 || h.fake.count("fetch") != 2 {
				t.Fatalf("pages = %+v, fetches = %d, want 2 and 2", pages, h.fake.count("fetch"))
			}
			if last := pages[1]; last.Result != tc.arrived || len(last.MessageList) != 0 {
				t.Errorf("last page = %+v, want result %t without messages", last, tc.arrived)
			}
			if tc.arrived && !strings.Contains(h.logs.String(), "outcome=cancelled") {
				t.Errorf("outcome not cancelled: %s", h.logs.String())
			}
		})
	}
}

func TestStreamFetchAllRequestId(t *testing.T) {
	const input = `{"tabId":"t1","cursorId":9,"requestId":"r1"}`
	lastPage := replyWith(okRaw(`{"rows":[["1"]],"done":true}`))

	t.Run("cancelled before the stream opens", func(t *testing.T) {
		h := newQueryHarness(t)
		h.fake.reply = lastPage
		h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})

		pages := newStreamClient(t).read(input)

		if h.fake.count("fetch") != 0 {
			t.Errorf("fetches = %d, want 0", h.fake.count("fetch"))
		}
		for _, p := range pages {
			if p.Result || len(p.MessageList) != 0 {
				t.Errorf("page = %+v, want only silent failed pages", p)
			}
		}
	})

	t.Run("cancel of another id", func(t *testing.T) {
		h := newQueryHarness(t)
		var fetched atomic.Int32
		h.fake.reply = func(r nativeRequest) string {
			if fetched.Add(1) < 3 {
				h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r2"})
				return okRaw(fetchPage)
			}
			return lastPage(r)
		}

		if pages := newStreamClient(t).read(input); len(pages) != 3 || !pages[2].Body.Done {
			t.Errorf("pages = %+v, want 3 ending with done", pages)
		}
	})

	t.Run("id released when the stream ends", func(t *testing.T) {
		h := newQueryHarness(t)
		h.fake.reply = lastPage
		newStreamClient(t).read(input)
		h.mod.CancelDbRequest(models.CancelDbRequestInput{RequestId: "r1"})

		newStreamClient(t).read(input)

		if n := h.fake.count("fetch"); n != 1 {
			t.Errorf("fetches = %d, want 1", n)
		}
	})
}

// countReply answers "open" with the connection 9, "countRows" with count and everything else with success.
func countReply(count string) func(nativeRequest) string {
	return func(r nativeRequest) string {
		switch r.Method {
		case "open":
			return okRaw(`{"connId":9}`)
		case "countRows":
			return count
		}
		return okRaw(`{}`)
	}
}

// paramsOf returns the parameters of every request of the method, in order.
func (f *queryFake) paramsOf(method string) []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	params := []string{}
	for _, r := range f.requests {
		if r.Method == method {
			params = append(params, string(r.Params))
		}
	}
	return params
}

func countInput(table string) models.CountTableRowsInput {
	return models.CountTableRowsInput{ProfileId: "p1", TabId: "objects", Schema: "main", Table: table}
}

// B1 step 3: the count runs on the connection of the tab "objects", never on the tree connection, and the connection
// is opened only once.
func TestCountTableRows(t *testing.T) {
	cases := []struct {
		name   string
		driver string
		raw    string
		want   int64
	}{
		{"sqlite three rows", providerSqlite, `{"count":3}`, 3},
		{"empty table", providerSqlite, `{"count":0}`, 0},
		{"postgres count above 32 bits", providerPostgres, `{"count":5000000000}`, 5000000000},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newTableHarness(t, tc.driver)
			h.fake.reply = countReply(okRaw(tc.raw))

			for range 2 {
				out := h.mod.queryMng.countTableRows(context.Background(), countInput("orders"))

				checkOutput(t, out, true)
				if out.Body != tc.want {
					t.Errorf("count = %d, want %d", out.Body, tc.want)
				}
			}

			const params = `{"connId":9,"schema":"main","table":"orders"}`
			if got := h.fake.paramsOf("countRows"); !slices.Equal(got, []string{params, params}) {
				t.Errorf("countRows params = %q, want twice %s", got, params)
			}
			if n := h.fake.count("open"); n != 1 {
				t.Errorf("open requests = %d, want 1", n)
			}
		})
	}
}

// B1 step 3: every error branch, with the table as the name of the message.
func TestCountTableRowsErrors(t *testing.T) {
	cases := []struct {
		name    string
		profile string
		reply   func(nativeRequest) string
		counts  int
		message string
	}{
		{"not connected", "nope", countReply(okRaw(`{"count":1}`)), 0,
			wantMsg(cnst.MessageTypeError, DBE014, "map[name:nope]")},
		{"connection cannot be opened", "p1", replyWith(errRaw(codeOpenFailed)), 0,
			wantMsg(cnst.MessageTypeError, DBE016, "map[database:app host: port:0]")},
		{"missing table", "p1", countReply(errRaw(codeTableNotFound)), 1,
			wantMsg(cnst.MessageTypeError, DBE007, "map[name:missing]")},
		{"sql error", "p1", countReply(errRaw(codeSqlError)), 1,
			wantMsg(cnst.MessageTypeError, DBE006, "map[name:missing]")},
		{"connection closed while counting", "p1", countReply(errRaw(codeCancelled)), 1,
			wantMsg(cnst.MessageTypeError, DBE004, "map[]")},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			h := newTableHarness(t, providerPostgres)
			h.fake.reply = tc.reply
			in := countInput("missing")
			in.ProfileId = tc.profile

			out := h.mod.queryMng.countTableRows(context.Background(), in)

			checkOutput(t, out, false, tc.message)
			if n := h.fake.count("countRows"); n != tc.counts {
				t.Errorf("countRows requests = %d, want %d", n, tc.counts)
			}
		})
	}
}

// B1 step 3-4: a cancelled call is silent and cancels the native request; the time limit is queryTimeout; a tab closed
// while its connection opens is silent too.
func TestCountTableRowsInterrupted(t *testing.T) {
	// interrupt runs stop inside the native request of the given method and then answers like a cancelled request.
	interrupt := func(h *queryHarness, method string, stop func()) {
		h.fake.reply = func(r nativeRequest) string {
			if r.Method == method {
				stop()
				h.fake.waitCancel(r.Id)
				return errRaw(codeCancelled)
			}
			return countReply(okRaw(`{"count":1}`))(r)
		}
	}

	t.Run("cancelled before", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		h.fake.reply = countReply(okRaw(`{"count":1}`))
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		checkOutput(t, h.mod.queryMng.countTableRows(ctx, countInput("orders")), false)
		if n := h.fake.count("countRows"); n != 0 {
			t.Errorf("countRows requests = %d, want 0", n)
		}
	})

	t.Run("cancelled while counting", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		interrupt(h, "countRows", cancel)

		checkOutput(t, h.mod.queryMng.countTableRows(ctx, countInput("orders")), false)
		if n := h.fake.count("countRows"); n != 1 {
			t.Errorf("countRows requests = %d, want 1", n)
		}
	})

	t.Run("timed out while counting", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		ctx := newExpiringCtx()
		interrupt(h, "countRows", ctx.expire)

		checkOutput(t, h.mod.queryMng.countTableRows(ctx, countInput("orders")), false,
			wantMsg(cnst.MessageTypeError, DBE015, "map[timeout:5m]"))
	})

	t.Run("tab closed while opening", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		h.fake.reply = func(r nativeRequest) string {
			if r.Method == "open" {
				h.mod.CloseDbTab(models.CloseDbTabInput{TabId: "objects"})
			}
			return countReply(okRaw(`{"count":1}`))(r)
		}

		checkOutput(t, h.mod.queryMng.countTableRows(context.Background(), countInput("orders")), false)
		if n := h.fake.count("countRows"); n != 0 {
			t.Errorf("countRows requests = %d, want 0", n)
		}
	})
}
