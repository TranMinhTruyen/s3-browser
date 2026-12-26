//! Bộ cấp phát đếm byte cho `examples/mongo_parse_mem`, chỉ biên dịch khi bật feature
//! `bench-alloc` (DLL phát hành không có, xem `lib.rs`).

use mimalloc::MiMalloc;
use std::alloc::{GlobalAlloc, Layout};
use std::sync::atomic::{AtomicUsize, Ordering};

static CURRENT: AtomicUsize = AtomicUsize::new(0);
static PEAK: AtomicUsize = AtomicUsize::new(0);

/// Đặt lại đỉnh bằng số byte đang dùng và trả số đó.
pub fn reset_peak() -> usize {
    let current = CURRENT.load(Ordering::Relaxed);
    PEAK.store(current, Ordering::Relaxed);
    current
}

/// Số byte đang dùng lớn nhất kể từ `reset_peak`.
pub fn peak() -> usize {
    PEAK.load(Ordering::Relaxed)
}

fn grow(size: usize) {
    let current = CURRENT.fetch_add(size, Ordering::Relaxed) + size;
    PEAK.fetch_max(current, Ordering::Relaxed);
}

fn shrink(size: usize) {
    CURRENT.fetch_sub(size, Ordering::Relaxed);
}

/// `MiMalloc` kèm bộ đếm (đếm cỡ yêu cầu, không tính phần làm tròn của mimalloc).
pub(crate) struct Counting;

// SAFETY: mọi thao tác cấp phát chuyển nguyên cho `MiMalloc`; phần thêm chỉ cập nhật bộ đếm.
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        // SAFETY: `layout` thoả điều kiện do bên gọi `alloc` bảo đảm.
        let ptr = unsafe { MiMalloc.alloc(layout) };
        if !ptr.is_null() {
            grow(layout.size());
        }
        ptr
    }

    unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
        // SAFETY: như `alloc`.
        let ptr = unsafe { MiMalloc.alloc_zeroed(layout) };
        if !ptr.is_null() {
            grow(layout.size());
        }
        ptr
    }

    unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
        // SAFETY: `ptr` và `layout` là cặp bộ cấp phát này đã trả.
        unsafe { MiMalloc.dealloc(ptr, layout) };
        shrink(layout.size());
    }

    unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        // SAFETY: `ptr`, `layout`, `new_size` thoả điều kiện do bên gọi `realloc` bảo đảm.
        let new = unsafe { MiMalloc.realloc(ptr, layout, new_size) };
        if !new.is_null() {
            if new_size >= layout.size() {
                grow(new_size - layout.size());
            } else {
                shrink(layout.size() - new_size);
            }
        }
        new
    }
}
