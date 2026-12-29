package db

import (
	"S3Browser/internal/pkg/cnst"
	"S3Browser/models"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// executeParams là tham số của phương thức native "execute".
type executeParams struct {
	ConnId       uint64 `json:"connId"`
	Sql          string `json:"sql"`
	PageSize     int    `json:"pageSize"`
	MaxPageBytes int    `json:"maxPageBytes"`
}

// fetchParams là tham số của phương thức native "fetch".
type fetchParams struct {
	ConnId       uint64 `json:"connId"`
	CursorId     uint64 `json:"cursorId"`
	PageSize     int    `json:"pageSize"`
	MaxPageBytes int    `json:"maxPageBytes"`
}

// tableRowsParams là tham số của phương thức native "tableRows".
type tableRowsParams struct {
	ConnId       uint64 `json:"connId"`
	Schema       string `json:"schema"`
	Table        string `json:"table"`
	PageSize     int    `json:"pageSize"`
	MaxPageBytes int    `json:"maxPageBytes"`
}

// countRowsResult là kết quả của phương thức native "countRows".
type countRowsResult struct {
	Count int64 `json:"count"`
}

// commitParams là tham số của phương thức native "commit".
type commitParams struct {
	ConnId  uint64                   `json:"connId"`
	Schema  string                   `json:"schema"`
	Table   string                   `json:"table"`
	Columns []string                 `json:"columns"`
	Updates []models.CommitRowUpdate `json:"updates"`
	Inserts [][]*string              `json:"inserts"`
	Deletes []models.CommitRowDelete `json:"deletes"`
}

// commitResult là kết quả của phương thức native "commit"; Failure khác nil khi một thay đổi bị từ chối.
type commitResult struct {
	Applied     int  `json:"applied"`
	Total       int  `json:"total"`
	Transaction bool `json:"transaction"`
	Failure     *struct {
		Kind    string `json:"kind"`
		Key     string `json:"key"`
		Message string `json:"message"`
	} `json:"failure"`
}

// commitFailureCodes ánh xạ loại thay đổi bị lỗi sang mã thông báo.
var commitFailureCodes = map[string]string{"update": DBE024, "insert": DBE025, "delete": DBE026}

// submoduleQueryMng chạy truy vấn và phân trang kết quả trên kết nối của tab. Các hàng chỉ được chuyển tiếp:
// module không lưu hay ghi log câu SQL hoặc dữ liệu.
type submoduleQueryMng struct {
	logger *slog.Logger
	app    *application.App
	native *submoduleNativeMng
	conns  *submoduleConnMng
	// cancels là registry dùng chung với conns.
	cancels *cancelRegistry
}

// newSubmoduleQueryMng tạo bộ chạy truy vấn.
func newSubmoduleQueryMng(
	app *application.App,
	logger *slog.Logger,
	native *submoduleNativeMng,
	conns *submoduleConnMng,
) *submoduleQueryMng {
	m := &submoduleQueryMng{
		logger:  logger.With("submodules", "query"),
		app:     app,
		native:  native,
		conns:   conns,
		cancels: conns.cancels,
	}
	app.HandleStream("db-fetch-rows", m.streamFetchAll)
	return m
}

// streamFetchAll drains a cursor page by page and sends each page over Wails Stream.
// Closing the frontend stream or CancelDbRequest cancels the active native call.
func (m *submoduleQueryMng) streamFetchAll(c *application.StreamConn) {
	defer func() { _ = c.Close() }()

	var input models.FetchRowsInput
	if err := c.ReceiveJSON(&input); err != nil {
		return
	}
	started := time.Now()
	pages := 0
	var bytesSent int64
	outcome := "completed"
	defer func() {
		m.logger.Info("fetch all stream finished",
			"tabId", input.TabId,
			"duration_ms", time.Since(started).Milliseconds(),
			"pages", pages,
			"bytes", bytesSent,
			"outcome", outcome,
		)
	}()

	// One registration covers the whole stream, so a cancel between two pages is not lost.
	ctx, release := m.cancels.begin(c.Context(), input.RequestId)
	defer release()

	for {
		if ctx.Err() != nil {
			outcome = "cancelled"
			return
		}
		// Stream mode always uses the normal bounded page size. The `all` flag
		// on the regular FetchRows method deliberately remains a single-call API.
		page := m.fetchRows(ctx, models.FetchRowsInput{TabId: input.TabId, CursorId: input.CursorId})
		pageRaw, err := json.Marshal(page)
		if err != nil {
			outcome = "encode_error"
			logCallFailure(c.Context(), m.logger, "encode streamed SQL page failed", err, "tabId", input.TabId)
			return
		}
		if err := c.Send(pageRaw); err != nil {
			if c.Context().Err() != nil {
				outcome = "cancelled"
			} else {
				outcome = "stream_error"
			}
			return
		}
		pages++
		bytesSent += int64(len(pageRaw))
		if !page.Result {
			outcome = "query_error"
			if ctx.Err() != nil {
				outcome = "cancelled"
			}
			return
		}

		// Only inspect `done`; json.Unmarshal skips the potentially large rows array.
		var pageMeta struct {
			Body struct {
				Done bool `json:"done"`
			} `json:"body"`
		}
		if err := json.Unmarshal(pageRaw, &pageMeta); err != nil {
			outcome = "decode_error"
			logCallFailure(c.Context(), m.logger, "read streamed SQL page metadata failed", err, "tabId", input.TabId)
			return
		}
		if pageMeta.Body.Done {
			// The frontend acknowledges the final frame after parsing it and
			// applying the last page, so this duration includes client receipt.
			var ack struct {
				Type string `json:"type"`
			}
			if err := c.ReceiveJSON(&ack); err != nil || ack.Type != "ack" {
				if c.Context().Err() != nil {
					outcome = "cancelled"
				} else {
					outcome = "ack_error"
				}
			}
			return
		}
	}
}

// statementErrorKey đánh dấu câu lệnh lỗi trong JSON kết quả. Cell và câu SQL không thể chứa chuỗi này
// (dấu ngoặc kép được escape), nên kết quả không có chuỗi này nghĩa là không có câu lệnh lỗi; nếu khớp nhầm thì chỉ tốn
// thêm một lần decode.
var statementErrorKey = []byte(`"error":`)

// tabFail kết thúc lời gọi thất bại cần kết nối của tab: hồ sơ chưa kết nối trả DBE014, lỗi khác là lỗi native.
// errTabClosed (tab đóng trong lúc mở kết nối) trả Result=false mà không gửi thông báo.
func tabFail[T any](
	ctx context.Context,
	m *submoduleQueryMng,
	output models.Output[T],
	profileId string,
	err error,
	params map[string]any,
) models.Output[T] {
	if errors.Is(err, errTabClosed) {
		return output.ThrowError() // the tab is gone, nobody waits for the result
	}
	if errors.Is(err, errNotConnected) {
		return output.ThrowError(m.conns.notConnectedMessage(profileId))
	}
	return failCall(ctx, output, err, queryTimeout, params)
}

// execute chạy câu SQL của tab. Lỗi câu lệnh được trả về bên trong kết quả câu lệnh dưới dạng DBE006; câu bị huỷ
// hoặc chưa chạy giữ mã "cancelled", "notRun".
func (m *submoduleQueryMng) execute(
	ctx context.Context,
	input models.ExecuteSqlInput,
) models.Output[models.ExecuteSqlOutput] {
	output := models.NewOutput[models.ExecuteSqlOutput]()

	ctx, release := m.cancels.begin(ctx, input.RequestId)
	defer release()
	ctx, cancel := withCallContext(ctx, m.app.Context(), queryTimeout)
	defer cancel()

	connId, err := m.conns.tabConnOf(ctx, input.ProfileId, input.Database, input.TabId)
	if err != nil {
		if !errors.Is(err, errTabClosed) { // expected when the tab closes while opening
			logCallFailure(ctx, m.logger, "open tab connection failed", err, "tabId", input.TabId)
		}
		return tabFail(ctx, m, output, input.ProfileId, err, nil)
	}

	raw, err := callNativeRaw(ctx, m.native, "execute", executeParams{connId, input.Sql, pageSize, maxPageBytes})
	if err != nil {
		logCallFailure(ctx, m.logger, "execute failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, nil)
	}

	// Chuyển tiếp nguyên trạng các hàng; chỉ cần decode để ánh xạ mã lỗi của câu lệnh thất bại.
	if !bytes.Contains(raw, statementErrorKey) {
		output.Body = output.Body.WithRaw(raw)
		return output
	}

	var res models.ExecuteSqlOutput
	if err := json.Unmarshal(raw, &res); err != nil {
		err = &nativeError{Code: codeInternal, Message: "decode response: " + err.Error()}
		logCallFailure(ctx, m.logger, "execute failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, nil)
	}
	stopped, finished := false, false
	for i := range res.Statements {
		e := res.Statements[i].Error
		switch {
		case e == nil:
			finished = true
		case e.Code == codeCancelled || e.Code == codeNotRun:
			stopped = true
		default:
			e.Code = errorCodeMessage(e.Code)
		}
	}
	if stopped {
		return stoppedScript(ctx, res, finished)
	}
	output.Body = res
	return output
}

// stoppedScript dựng kết quả của script dừng giữa chừng. Người dùng huỷ: không thông báo. Hết giờ hoặc kết nối bị đóng:
// cảnh báo nếu đã có câu chạy xong, ngược lại là lỗi như một lời gọi thất bại.
func stoppedScript(
	ctx context.Context,
	res models.ExecuteSqlOutput,
	finished bool,
) models.Output[models.ExecuteSqlOutput] {
	output := models.NewOutput[models.ExecuteSqlOutput]()
	if !isCallCanceled(ctx) && !finished {
		return failCall(ctx, output, &nativeError{Code: codeCancelled}, queryTimeout, nil)
	}

	output.Body = res
	switch {
	case isCallCanceled(ctx):
		return output
	case ctx.Err() != nil: // deadline exceeded
		return *output.AddMessage(models.NewParamsMessage(cnst.MessageTypeWarn, cnst.Db, DBW003, "",
			map[string]any{"timeout": timeoutText(queryTimeout)}))
	}
	return *output.AddMessage(models.NewMessage(cnst.MessageTypeWarn, cnst.Db, DBW004, ""))
}

// openTableRows đọc trang đầu tiên của các hàng trong bảng.
func (m *submoduleQueryMng) openTableRows(
	ctx context.Context,
	input models.OpenTableRowsInput,
) models.Output[models.StatementResult] {
	output := models.NewOutput[models.StatementResult]()

	ctx, cancel := withCallContext(ctx, m.app.Context(), queryTimeout)
	defer cancel()

	connId, err := m.conns.tabConnOf(ctx, input.ProfileId, input.Database, input.TabId)
	if err != nil {
		if !errors.Is(err, errTabClosed) { // expected when the tab closes while opening
			logCallFailure(ctx, m.logger, "open tab connection failed", err, "tabId", input.TabId)
		}
		return tabFail(ctx, m, output, input.ProfileId, err, nil)
	}

	raw, err := callNativeRaw(ctx, m.native, "tableRows",
		tableRowsParams{connId, input.Schema, input.Table, pageSize, maxPageBytes})
	if err != nil {
		logCallFailure(ctx, m.logger, "read table rows failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, map[string]any{"name": input.Table})
	}
	output.Body = output.Body.WithRaw(raw)
	return output
}

// countTableRows đếm chính xác số dòng của bảng trên kết nối của tab; huỷ bằng ctx của lời gọi.
func (m *submoduleQueryMng) countTableRows(
	ctx context.Context,
	input models.CountTableRowsInput,
) models.Output[int64] {
	output := models.NewOutput[int64]()

	ctx, cancel := withCallContext(ctx, m.app.Context(), queryTimeout)
	defer cancel()

	connId, err := m.conns.tabConnOf(ctx, input.ProfileId, input.Database, input.TabId)
	if err != nil {
		if !errors.Is(err, errTabClosed) { // expected when the tab closes while opening
			logCallFailure(ctx, m.logger, "open tab connection failed", err, "tabId", input.TabId)
		}
		return tabFail(ctx, m, output, input.ProfileId, err, nil)
	}

	res, err := callNative[countRowsResult](ctx, m.native, "countRows",
		tableInfoParams{connId, input.Schema, input.Table})
	if err != nil {
		logCallFailure(ctx, m.logger, "count table rows failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, map[string]any{"name": input.Table})
	}
	output.Body = res.Count
	return output
}

// commitChanges chuyển các thay đổi của bảng sang native để ghi trong một giao dịch.
func (m *submoduleQueryMng) commitChanges(
	ctx context.Context,
	input models.CommitTableChangesInput,
) models.Output[models.CommitTableChangesOutput] {
	output := models.NewOutput[models.CommitTableChangesOutput]()

	if input.TabId == "" || input.ProfileId == "" || input.Table == "" || len(input.Columns) == 0 {
		return output.ThrowError(models.NewMessage(cnst.MessageTypeError, cnst.Db, DBE001, ""))
	}

	ctx, release := m.cancels.begin(ctx, input.RequestId)
	defer release()
	ctx, cancel := withCallContext(ctx, m.app.Context(), queryTimeout)
	defer cancel()

	connId, err := m.conns.tabConnOf(ctx, input.ProfileId, input.Database, input.TabId)
	if err != nil {
		if !errors.Is(err, errTabClosed) { // expected when the tab closes while committing
			logCallFailure(ctx, m.logger, "open tab connection failed", err, "tabId", input.TabId)
		}
		return tabFail(ctx, m, output, input.ProfileId, err, nil)
	}

	// Native đọc mảng rỗng chứ không đọc null.
	params := commitParams{
		connId, input.Schema, input.Table, input.Columns, input.Updates, input.Inserts, input.Deletes,
	}
	if params.Updates == nil {
		params.Updates = []models.CommitRowUpdate{}
	}
	if params.Inserts == nil {
		params.Inserts = [][]*string{}
	}
	if params.Deletes == nil {
		params.Deletes = []models.CommitRowDelete{}
	}

	res, err := callNative[commitResult](ctx, m.native, "commit", params)
	if err != nil {
		logCallFailure(ctx, m.logger, "commit table changes failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, map[string]any{"name": input.Table})
	}

	output.Body = models.CommitTableChangesOutput{Applied: res.Applied, Total: res.Total, Transaction: res.Transaction}
	if res.Failure == nil {
		return *output.AddMessage(models.NewParamsMessage(cnst.MessageTypeSuccess, cnst.Db, DBS001, "",
			map[string]any{"count": res.Applied}))
	}
	if res.Failure.Kind == codeCancelled {
		return cancelledCommit(ctx, output, res.Applied)
	}

	// DBE024-026 đã chứa thông báo DB trong params "detail", errorDetail để rỗng để toast không lặp lại.
	code, ok := commitFailureCodes[res.Failure.Kind]
	errorDetail := ""
	if !ok {
		code = DBE008
		errorDetail = res.Failure.Message
	}
	msgs := []models.Message{models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, code, errorDetail,
		map[string]any{"key": res.Failure.Key, "detail": res.Failure.Message})}
	if !res.Transaction && res.Applied > 0 {
		msgs = append(msgs, models.NewParamsMessage(cnst.MessageTypeWarn, cnst.Db, DBW001, "",
			map[string]any{"applied": res.Applied}))
	}
	return output.ThrowError(msgs...)
}

// cancelledCommit báo lần ghi dừng giữa chừng sau khi đã lưu applied thay đổi (MongoDB không phải replica set):
// luôn có DBW001, đứng trước là DBE015 khi hết giờ hoặc DBE004 khi kết nối bị đóng.
func cancelledCommit(
	ctx context.Context,
	output models.Output[models.CommitTableChangesOutput],
	applied int,
) models.Output[models.CommitTableChangesOutput] {
	msgs := []models.Message{}
	switch {
	case errors.Is(ctx.Err(), context.DeadlineExceeded):
		msgs = append(msgs, models.NewParamsMessage(cnst.MessageTypeError, cnst.Db, DBE015, "",
			map[string]any{"timeout": timeoutText(queryTimeout)}))
	case ctx.Err() == nil:
		msgs = append(msgs, closedMessage())
	}
	msgs = append(msgs, models.NewParamsMessage(cnst.MessageTypeWarn, cnst.Db, DBW001, "",
		map[string]any{"applied": applied}))
	return output.ThrowError(msgs...)
}

// fetchRows tải trang tiếp theo của cursor thuộc tab; trả DBE004 nếu tab chưa có kết nối.
func (m *submoduleQueryMng) fetchRows(
	ctx context.Context,
	input models.FetchRowsInput,
) models.Output[models.FetchRowsOutput] {
	output := models.NewOutput[models.FetchRowsOutput]()

	tab, ok := m.conns.tabOf(input.TabId)
	if !ok {
		return output.ThrowError(closedMessage())
	}

	size, maxBytes, timeout := pageSize, maxPageBytes, queryTimeout
	if input.All {
		size, maxBytes, timeout = unlimited, unlimited, 0
	}
	ctx, release := m.cancels.begin(ctx, input.RequestId)
	defer release()
	ctx, cancel := withCallContext(ctx, m.app.Context(), timeout)
	defer cancel()

	raw, err := callNativeRaw(ctx, m.native, "fetch", fetchParams{tab.connId, input.CursorId, size, maxBytes})
	if err != nil {
		logCallFailure(ctx, m.logger, "fetch rows failed", err, "tabId", input.TabId)
		return failCall(ctx, output, err, queryTimeout, nil)
	}
	output.Body = output.Body.WithRaw(raw)
	return output
}
