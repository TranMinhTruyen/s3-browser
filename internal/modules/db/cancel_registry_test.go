package db

import (
	"context"
	"errors"
	"strconv"
	"sync"
	"testing"
	"testing/synctest"
	"time"
)

func isCancelled(ctx context.Context) bool { return errors.Is(ctx.Err(), context.Canceled) }

func TestCancelRegistryEmptyId(t *testing.T) {
	r := &cancelRegistry{}
	type parentKey struct{}
	parent := context.WithValue(context.Background(), parentKey{}, "parent")
	r.cancel("")

	ctx, release := r.begin(parent, "")
	defer release()
	r.cancel("")

	if ctx != parent || ctx.Err() != nil {
		t.Errorf("ctx = %v (%v), want the parent context untouched", ctx, ctx.Err())
	}
}

func TestCancelRegistryCancelWhileRunning(t *testing.T) {
	r := &cancelRegistry{}
	first, releaseFirst := r.begin(context.Background(), "first")
	defer releaseFirst()
	second, releaseSecond := r.begin(context.Background(), "second")
	defer releaseSecond()

	r.cancel("first")
	r.cancel("first")

	if !isCancelled(first) || second.Err() != nil {
		t.Errorf("first = %v, second = %v, want only first cancelled", first.Err(), second.Err())
	}
}

func TestCancelRegistryCancelBeforeBegin(t *testing.T) {
	r := &cancelRegistry{}
	r.cancel("early")

	other, releaseOther := r.begin(context.Background(), "other")
	defer releaseOther()
	ctx, release := r.begin(context.Background(), "early")
	defer release()

	if !isCancelled(ctx) || other.Err() != nil {
		t.Errorf("early = %v, other = %v, want only early cancelled", ctx.Err(), other.Err())
	}
}

func TestCancelRegistryReleaseRemovesTheId(t *testing.T) {
	r := &cancelRegistry{}
	_, release := r.begin(context.Background(), "a")
	release()

	ctx, releaseAgain := r.begin(context.Background(), "a")
	if ctx.Err() != nil {
		t.Errorf("reused id = %v, want alive", ctx.Err())
	}
	releaseAgain()

	// With the id gone this cancel is an early one; a registration left behind would swallow it.
	r.cancel("a")
	next, releaseNext := r.begin(context.Background(), "a")
	defer releaseNext()
	if !isCancelled(next) {
		t.Errorf("ctx after release and cancel = %v, want cancelled", next.Err())
	}
}

func TestCancelRegistryEarlyCancelExpires(t *testing.T) {
	cases := []struct {
		name      string
		wait      time.Duration
		cancelled bool
	}{
		{"kept within a minute", 59 * time.Second, true},
		{"forgotten after a minute", 61 * time.Second, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			synctest.Test(t, func(t *testing.T) {
				r := &cancelRegistry{}
				r.cancel("late")
				time.Sleep(tc.wait)
				synctest.Wait()

				ctx, release := r.begin(context.Background(), "late")
				defer release()

				if isCancelled(ctx) != tc.cancelled {
					t.Errorf("cancelled = %t after %v, want %t", isCancelled(ctx), tc.wait, tc.cancelled)
				}
			})
		})
	}
}

// Cancel and begin of one id race in any order: the context always ends up cancelled.
func TestCancelRegistryConcurrentUse(t *testing.T) {
	r := &cancelRegistry{}
	var wg sync.WaitGroup
	contexts := make([]context.Context, 100)
	releases := make([]func(), 100)
	for i := range contexts {
		id := strconv.Itoa(i)
		wg.Go(func() { contexts[i], releases[i] = r.begin(context.Background(), id) })
		wg.Go(func() { r.cancel(id) })
	}
	wg.Wait()

	for i, ctx := range contexts {
		if !isCancelled(ctx) {
			t.Errorf("request %d = %v, want cancelled", i, ctx.Err())
		}
		releases[i]()
	}
}
