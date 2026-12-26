package db

import (
	"context"
	"sync"
	"time"
)

// earlyCancelTtl là thời gian nhớ một lệnh huỷ tới trước thao tác cần huỷ.
const earlyCancelTtl = time.Minute

// cancelRegistry lưu hàm huỷ của các thao tác đang chạy theo requestId. Giá trị rỗng dùng được ngay.
type cancelRegistry struct {
	mu      sync.Mutex
	running map[string]context.CancelFunc
	// early là các id đã huỷ khi chưa có thao tác nào: lệnh huỷ đôi khi tới trước lệnh chạy.
	early map[string]struct{}
}

// begin đăng ký thao tác id và trả ctx bị huỷ khi gọi cancel(id); ctx đã huỷ sẵn nếu id bị huỷ trước đó.
// Phải defer hàm trả về để gỡ id. id rỗng: trả nguyên ctx.
func (r *cancelRegistry) begin(ctx context.Context, id string) (context.Context, func()) {
	if id == "" {
		return ctx, func() {}
	}
	ctx, cancel := context.WithCancel(ctx)

	r.mu.Lock()
	defer r.mu.Unlock()

	if _, ok := r.early[id]; ok {
		cancel()
	}
	if r.running == nil {
		r.running = make(map[string]context.CancelFunc)
	}
	r.running[id] = cancel

	return ctx, func() {
		r.mu.Lock()
		delete(r.running, id)
		r.mu.Unlock()
		cancel()
	}
}

// cancel huỷ thao tác đang chạy của id; nếu chưa có thì nhớ id trong earlyCancelTtl.
func (r *cancelRegistry) cancel(id string) {
	if id == "" {
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	if cancel, ok := r.running[id]; ok {
		cancel()
		return
	}
	if r.early == nil {
		r.early = make(map[string]struct{})
	}
	r.early[id] = struct{}{}
	time.AfterFunc(earlyCancelTtl, func() {
		r.mu.Lock()
		defer r.mu.Unlock()
		delete(r.early, id)
	})
}
