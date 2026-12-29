package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/models"
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

const (
	erdHelperAddrEnv = "S3B_TEST_ERD_HELPER_ADDR"
	erdHelperExitEnv = "S3B_TEST_ERD_HELPER_EXIT"
	erdPassword      = "s3cret-pw-9f1"
	// Compact and with a field the Go model does not know, so only a byte for byte forward keeps it.
	erdMetadata = `{"zNative":1,"schemas":[{"name":"public","tables":[{"name":"đơn hàng"}]}],"commands":[]}`
)

// erdHelperReport is what the helper process received.
type erdHelperReport struct {
	Args   []string `json:"args"`
	Length int      `json:"length"`
	Sum    string   `json:"sum"`
}

// In helper mode the test binary stands for erd-gpui-trial.exe. It runs before TestMain and flag parsing: it reads
// stdin to the end, reports it over loopback, stays alive until the test releases it and then exits.
func init() {
	addr := os.Getenv(erdHelperAddrEnv)
	if addr == "" {
		return
	}
	conn, err := net.Dial("tcp", addr)
	if err != nil {
		os.Exit(10)
	}
	_ = conn.SetDeadline(time.Now().Add(30 * time.Second))
	stdin, err := io.ReadAll(os.Stdin)
	if err != nil {
		os.Exit(11)
	}
	report := erdHelperReport{Args: os.Args[1:], Length: len(stdin), Sum: fmt.Sprintf("%x", sha256.Sum256(stdin))}
	if err := json.NewEncoder(conn).Encode(report); err != nil {
		os.Exit(12)
	}
	if _, err := bufio.NewReader(conn).ReadString('\n'); err != nil {
		os.Exit(13)
	}
	_, _ = io.WriteString(conn, "done\n")
	code, _ := strconv.Atoi(os.Getenv(erdHelperExitEnv))
	os.Exit(code)
}

// erdHelper is the test side of one helper process.
type erdHelper struct {
	listener *net.TCPListener
	conn     net.Conn
	reader   *bufio.Reader
}

func listenErdHelper(t *testing.T, exitCode int) *erdHelper {
	t.Helper()
	listener, err := net.ListenTCP("tcp", &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1)})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = listener.Close() })
	t.Setenv(erdHelperAddrEnv, listener.Addr().String())
	t.Setenv(erdHelperExitEnv, strconv.Itoa(exitCode))
	return &erdHelper{listener: listener}
}

func (h *erdHelper) report(t *testing.T) erdHelperReport {
	t.Helper()
	_ = h.listener.SetDeadline(time.Now().Add(20 * time.Second))
	conn, err := h.listener.Accept()
	if err != nil {
		t.Fatalf("the helper process did not connect: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })
	_ = conn.SetDeadline(time.Now().Add(20 * time.Second))
	h.conn, h.reader = conn, bufio.NewReader(conn)
	line, err := h.reader.ReadBytes('\n')
	if err != nil {
		t.Fatalf("no report from the helper: %v", err)
	}
	var report erdHelperReport
	if err := json.Unmarshal(line, &report); err != nil {
		t.Fatal(err)
	}
	return report
}

// finish releases the helper and waits until it has exited.
func (h *erdHelper) finish(t *testing.T) {
	t.Helper()
	_ = h.conn.SetDeadline(time.Now().Add(20 * time.Second))
	if _, err := io.WriteString(h.conn, "go\n"); err != nil {
		t.Fatalf("helper is gone: %v", err)
	}
	if line, err := h.reader.ReadString('\n'); err != nil || line != "done\n" {
		t.Fatalf("helper did not run to the end: line=%q err=%v", line, err)
	}
	_, _ = io.Copy(io.Discard, h.reader)
}

func testExe(t *testing.T) string {
	t.Helper()
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	return exe
}

type erdStart struct {
	exe   string
	args  []string
	stdin []byte
}

// fakeErdRust points the module at an exe file in a temporary directory and records every start.
func fakeErdRust(t *testing.T, mod *Module) (string, *[]erdStart) {
	t.Helper()
	exe := filepath.Join(t.TempDir(), "erd-gpui-trial.exe")
	if err := os.WriteFile(exe, []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	starts := &[]erdStart{}
	mod.erdRustMng.exePath = func() (string, error) { return exe, nil }
	mod.erdRustMng.start = func(exe string, args []string, stdin []byte) error {
		*starts = append(*starts, erdStart{exe: exe, args: slices.Clone(args), stdin: bytes.Clone(stdin)})
		return nil
	}
	return exe, starts
}

func erdInput(database string, dark bool) models.OpenErdInput {
	return models.OpenErdInput{
		Request: models.ErdRequest{
			ProfileId: "p1", ProfileName: "pg", Provider: providerPostgres, Database: database, Schema: "public",
		},
		Dark: dark,
	}
}

func erdArgs(theme string) []string {
	return []string{"--schema-stdin", "public", "--theme", theme, "--size", "medium"}
}

// newErdRustHarness is a connected postgres profile with a password whose native library returns erdMetadata.
func newErdRustHarness(t *testing.T) *queryHarness {
	t.Helper()
	h := newQueryHarness(t)
	main := h.mod.connMng.mains["p1"]
	main.params.Password = erdPassword
	main.dbs = map[string]uint64{"app": 1, "other": 2}
	h.mod.connMng.mains["p1"] = main
	h.fake.reply = replyWith(okRaw(erdMetadata))
	return h
}

// B1 step 1: the default exe path is erd-gpui-trial.exe beside the app exe.
func TestErdRustDefaultExePath(t *testing.T) {
	h := newErdRustHarness(t)

	got, err := h.mod.erdRustMng.exePath()

	want := filepath.Join(filepath.Dir(testExe(t)), "erd-gpui-trial.exe")
	if err != nil || got != want {
		t.Errorf("exePath = %q, %v, want %q", got, err, want)
	}
}

// B1 step 1: HasErdRust is true only for a regular file and never has a message.
func TestHasErdRust(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "erd-gpui-trial.exe")
	if err := os.WriteFile(file, []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}

	for _, tc := range []struct {
		name string
		path string
		err  error
		want bool
	}{
		{"file beside the app", file, nil, true},
		{"missing", filepath.Join(dir, "missing.exe"), nil, false},
		{"directory", dir, nil, false},
		{"executable unknown", file, errors.New("no executable"), false},
		{"empty path", "", nil, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newErdRustHarness(t)
			h.mod.erdRustMng.exePath = func() (string, error) { return tc.path, tc.err }

			out := h.mod.HasErdRust()

			checkOutput(t, out, true)
			if out.Body != tc.want {
				t.Errorf("body = %v, want %v", out.Body, tc.want)
			}
		})
	}
}

// B1 step 2: the exe gets the theme of the request and the native JSON byte for byte; each call starts a process.
func TestOpenErdRustStartsTheExe(t *testing.T) {
	for _, tc := range []struct {
		name, database, theme, params string
		dark                          bool
	}{
		{"dark", "app", "dark", `{"connId":1,"schema":"public"}`, true},
		{"light, other database", "other", "light", `{"connId":2,"schema":"public"}`, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newErdRustHarness(t)
			exe, starts := fakeErdRust(t, h.mod)

			for range 2 {
				out := h.mod.OpenErdRust(context.Background(), erdInput(tc.database, tc.dark))
				checkOutput(t, out, true)
				if !out.Body {
					t.Fatal("body = false")
				}
			}

			if len(*starts) != 2 {
				t.Fatalf("starts = %d, want 2", len(*starts))
			}
			for _, start := range *starts {
				if start.exe != exe || !slices.Equal(start.args, erdArgs(tc.theme)) {
					t.Errorf("start = %q %q", start.exe, start.args)
				}
				if string(start.stdin) != erdMetadata {
					t.Errorf("stdin = %s, want %s", start.stdin, erdMetadata)
				}
				if strings.Contains(strings.Join(start.args, " ")+string(start.stdin), erdPassword) {
					t.Error("the password reached the child process")
				}
			}
			if got := h.fake.paramsOf("schemaMetadata"); !slices.Equal(got, []string{tc.params, tc.params}) {
				t.Errorf("native params = %q", got)
			}
			if strings.Contains(h.logs.String(), erdPassword) {
				t.Errorf("password in logs: %s", h.logs.String())
			}
		})
	}
}

// B1 step 2: a failure to read the metadata keeps its message and starts nothing.
func TestOpenErdRustMetadataFailure(t *testing.T) {
	t.Run("native error", func(t *testing.T) {
		h := newErdRustHarness(t)
		h.fake.reply = replyWith(errRaw("engine"))
		_, starts := fakeErdRust(t, h.mod)
		want := h.mod.GetSchemaMetadata(context.Background(),
			models.SchemaMetadataInput{ProfileId: "p1", Database: "app", Schema: "public"})
		if want.Result || len(want.MessageList) != 1 {
			t.Fatalf("setup: %+v", want.MessageList)
		}

		out := h.mod.OpenErdRust(context.Background(), erdInput("app", true))

		checkOutput(t, out, false, msgs(want.MessageList)...)
		if out.Body || len(*starts) != 0 {
			t.Errorf("body = %v, starts = %d", out.Body, len(*starts))
		}
	})

	t.Run("profile not connected", func(t *testing.T) {
		h := newTableHarness(t, providerPostgres)
		_, starts := fakeErdRust(t, h.mod)
		input := erdInput("app", true)
		input.Request.ProfileId = "nope"

		out := h.mod.OpenErdRust(context.Background(), input)

		checkOutput(t, out, false, wantMsg(cnst.MessageTypeError, DBE014, "map[name:nope]"))
		if out.Body || len(*starts) != 0 || h.fake.count("schemaMetadata") != 0 {
			t.Errorf("body = %v, starts = %d", out.Body, len(*starts))
		}
	})

	t.Run("call canceled", func(t *testing.T) {
		h := newErdRustHarness(t)
		_, starts := fakeErdRust(t, h.mod)
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		out := h.mod.OpenErdRust(ctx, erdInput("app", true))

		checkOutput(t, out, false)
		if len(*starts) != 0 {
			t.Errorf("starts = %d", len(*starts))
		}
	})
}

// B1 step 2: without the exe the answer is DBE034 and the database is not queried.
func TestOpenErdRustWithoutExe(t *testing.T) {
	dir := t.TempDir()
	for _, tc := range []struct {
		name string
		path string
		err  error
	}{
		{"missing", filepath.Join(dir, "missing.exe"), nil},
		{"directory", dir, nil},
		{"executable unknown", "", errors.New("no executable")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newErdRustHarness(t)
			_, starts := fakeErdRust(t, h.mod)
			h.mod.erdRustMng.exePath = func() (string, error) { return tc.path, tc.err }

			out := h.mod.OpenErdRust(context.Background(), erdInput("app", true))

			checkOutput(t, out, false, wantMsg(cnst.MessageTypeError, DBE034, "map[]"))
			if out.Body || len(*starts) != 0 || h.fake.count("schemaMetadata") != 0 {
				t.Errorf("body = %v, starts = %d, native = %d", out.Body, len(*starts),
					h.fake.count("schemaMetadata"))
			}
		})
	}
}

// B1 step 2: a start failure is DBE034; the log names the error and the profile but not the schema or the password.
func TestOpenErdRustStartFailure(t *testing.T) {
	h := newErdRustHarness(t)
	fakeErdRust(t, h.mod)
	h.mod.erdRustMng.start = func(string, []string, []byte) error { return errors.New("spawn refused") }

	out := h.mod.OpenErdRust(context.Background(), erdInput("app", true))

	checkOutput(t, out, false, wantMsg(cnst.MessageTypeError, DBE034, "map[]"))
	if out.Body {
		t.Error("body = true")
	}
	logs := h.logs.String()
	for _, want := range []string{"level=ERROR", "spawn refused", "p1"} {
		if !strings.Contains(logs, want) {
			t.Errorf("logs lack %q: %s", want, logs)
		}
	}
	for _, secret := range []string{erdPassword, "zNative", "đơn hàng"} {
		if strings.Contains(logs, secret) {
			t.Errorf("logs contain %q: %s", secret, logs)
		}
	}
}

// B1 step 3: the default start gives the child the whole of a 5 MB stdin.
func TestStartErdRustWritesAllOfStdin(t *testing.T) {
	h := newErdRustHarness(t)
	helper := listenErdHelper(t, 0)
	stdin := bytes.Repeat([]byte("0123456789abcdef"), 5<<20/16)

	if err := h.mod.erdRustMng.start(testExe(t), erdArgs("dark"), stdin); err != nil {
		t.Fatal(err)
	}

	report := helper.report(t)
	if report.Length != 5<<20 || report.Sum != fmt.Sprintf("%x", sha256.Sum256(stdin)) {
		t.Errorf("helper got %d bytes, sum %s", report.Length, report.Sum)
	}
	if !slices.Equal(report.Args, erdArgs("dark")) {
		t.Errorf("args = %q", report.Args)
	}
	helper.finish(t)
}

// B1 step 3: cancelling the context of the call does not stop the process that was opened.
func TestOpenErdRustProcessOutlivesTheCall(t *testing.T) {
	h := newErdRustHarness(t)
	exe := testExe(t)
	h.mod.erdRustMng.exePath = func() (string, error) { return exe, nil }
	helper := listenErdHelper(t, 0)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	out := h.mod.OpenErdRust(ctx, erdInput("app", false))
	checkOutput(t, out, true)
	if !out.Body {
		t.Fatal("body = false")
	}
	report := helper.report(t)
	if report.Length != len(erdMetadata) || !slices.Equal(report.Args, erdArgs("light")) {
		t.Errorf("report = %+v", report)
	}

	cancel()
	// A killed child closes the socket at once; a live one stays silent until it is released.
	_ = helper.conn.SetReadDeadline(time.Now().Add(300 * time.Millisecond))
	var netErr net.Error
	if _, err := helper.reader.Peek(1); !errors.As(err, &netErr) || !netErr.Timeout() {
		t.Fatalf("the child did not stay alive after cancel: %v", err)
	}
	helper.reader = bufio.NewReader(helper.conn) // drop the stored timeout
	helper.finish(t)
}

// B1 step 3: an exe that does not exist is an error.
func TestStartErdRustMissingExe(t *testing.T) {
	h := newErdRustHarness(t)

	err := h.mod.erdRustMng.start(filepath.Join(t.TempDir(), "missing.exe"), erdArgs("dark"), []byte(`{}`))

	if err == nil {
		t.Error("err = nil")
	}
}

var exitCode3 = regexp.MustCompile(`\b3\b`)

// lineWriter sends every log line to a channel.
type lineWriter chan string

func (w lineWriter) Write(p []byte) (int, error) {
	select {
	case w <- string(p):
	default:
	}
	return len(p), nil
}

// B1 step 3: a child that exits with a failure is logged as a warning with its exit code.
func TestStartErdRustLogsExitCode(t *testing.T) {
	lines := make(lineWriter, 16)
	// Without the time, a lone 3 in a line can only be the exit code.
	logger := slog.New(slog.NewTextHandler(lines, &slog.HandlerOptions{
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.TimeKey {
				return slog.Attr{}
			}
			return a
		},
	}))
	mod := NewModule(application.New(application.Options{}), logger, nil, nil)
	helper := listenErdHelper(t, 3)

	if err := mod.erdRustMng.start(testExe(t), erdArgs("dark"), []byte(`{}`)); err != nil {
		t.Fatal(err)
	}
	helper.report(t)
	helper.finish(t)

	deadline := time.After(10 * time.Second)
	for {
		select {
		case line := <-lines:
			if strings.Contains(line, "level=WARN") && exitCode3.MatchString(line) {
				return
			}
		case <-deadline:
			t.Fatal("no warning for exit code 3")
		}
	}
}
