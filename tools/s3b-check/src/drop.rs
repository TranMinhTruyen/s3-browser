//! `drop`: kéo thả file thật của hệ điều hành vào cửa sổ app (Windows), để app nhận đúng sự kiện
//! thả file như khi người dùng kéo từ Explorer. Chỉ dời con trỏ chuột, không bấm chuột.

use crate::{flag_values, reject_unknown};

pub fn run(args: &[String]) -> Result<bool, String> {
    reject_unknown(args, &["--pid", "--pid-file", "--at", "--dpr", "--file"], &[])?;
    let pid = match (flag_values(args, "--pid")?.pop(), flag_values(args, "--pid-file")?.pop()) {
        (Some(p), _) => p,
        (None, Some(f)) => std::fs::read_to_string(&f).map_err(|e| format!("đọc {f}: {e}"))?.trim().to_string(),
        (None, None) => return Err("thiếu --pid hoặc --pid-file".into()),
    };
    let pid: u32 = pid.parse().map_err(|_| format!("pid không hợp lệ: {pid}"))?;
    let at = parse_point(&flag_values(args, "--at")?)?;
    let dpr: f64 = match flag_values(args, "--dpr")?.pop() {
        Some(v) => v.parse().map_err(|_| format!("--dpr phải là số: {v}"))?,
        None => 1.0,
    };
    if !(0.5..=8.0).contains(&dpr) {
        return Err(format!("--dpr ngoài khoảng 0.5–8: {dpr}"));
    }
    let files = raw_values(args, "--file")?;
    if files.is_empty() {
        return Err("thiếu --file <file> (lặp lại cho nhiều file)".into());
    }
    let mut abs = Vec::new();
    for f in &files {
        let p = std::fs::canonicalize(f).map_err(|e| format!("file {f}: {e}"))?;
        abs.push(plain_path(&p.to_string_lossy()));
    }
    let r = imp::drop_files(pid, at, dpr, &abs)?;
    println!("## Kết quả s3b-check drop\n");
    println!("| Bước | Kết quả | Ghi chú |\n|---|---|---|");
    println!("| Tìm cửa sổ | PASS | pid {pid}, điểm màn hình ({}, {}) |", r.screen.0, r.screen.1);
    println!("| Thả file | {} | {} |", if r.dropped { "PASS" } else { "FAIL" }, r.note.replace('|', "/"));
    println!("\nKết luận tool: {}", if r.dropped { "ĐẠT" } else { "CÓ FAIL" });
    Ok(r.dropped)
}

pub struct DropResult {
    pub screen: (i32, i32),
    pub dropped: bool,
    pub note: String,
}

/// Giá trị của cờ lặp lại, giữ nguyên (tên file có thể chứa dấu phẩy).
fn raw_values(args: &[String], name: &str) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    let mut it = args.iter();
    while let Some(a) = it.next() {
        if a == name {
            out.push(it.next().ok_or_else(|| format!("{name} thiếu giá trị"))?.clone());
        }
    }
    Ok(out)
}

/// `--at x,y` theo pixel CSS trong trang (gốc là góc trên trái vùng client của cửa sổ).
fn parse_point(v: &[String]) -> Result<(f64, f64), String> {
    match v {
        [x, y] => {
            let x: f64 = x.parse().map_err(|_| format!("--at x không hợp lệ: {x}"))?;
            let y: f64 = y.parse().map_err(|_| format!("--at y không hợp lệ: {y}"))?;
            if x < 0.0 || y < 0.0 {
                return Err("--at phải không âm".into());
            }
            Ok((x, y))
        }
        _ => Err("thiếu --at <x>,<y> (pixel CSS)".into()),
    }
}

/// `canonicalize` trên Windows trả `\\?\C:\...`; shell không nhận tiền tố này.
fn plain_path(p: &str) -> String {
    p.strip_prefix(r"\\?\").unwrap_or(p).to_string()
}

#[cfg(not(windows))]
mod imp {
    pub fn drop_files(_: u32, _: (f64, f64), _: f64, _: &[String]) -> Result<super::DropResult, String> {
        Err("lệnh drop chỉ chạy trên Windows".into())
    }
}

#[cfg(windows)]
mod imp {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;

    use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT};
    use windows::Win32::Graphics::Gdi::ClientToScreen;
    use windows::Win32::System::Com::{IBindCtx, IDataObject};
    use windows::Win32::System::Ole::{
        DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_NONE, DoDragDrop, IDropSource, IDropSource_Impl, OleInitialize,
        OleUninitialize,
    };
    use windows::Win32::System::SystemServices::MODIFIERKEYS_FLAGS;
    use windows::Win32::UI::HiDpi::{DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, SetProcessDpiAwarenessContext};
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{
        BHID_DataObject, IShellItemArray, SHCreateShellItemArrayFromIDLists, SHParseDisplayName,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GW_OWNER, GetClientRect, GetCursorPos, GetWindow, GetWindowThreadProcessId, IsWindowVisible,
        SetCursorPos, SetForegroundWindow,
    };
    use windows::core::{BOOL, HRESULT, HSTRING, implement};

    const DRAGDROP_S_DROP: HRESULT = HRESULT(0x0004_0100);
    const DRAGDROP_S_CANCEL: HRESULT = HRESULT(0x0004_0101);
    const DRAGDROP_S_USEDEFAULTCURSORS: HRESULT = HRESULT(0x0004_0102);

    /// Nguồn kéo: thả khi luồng dời chuột báo xong, huỷ khi bấm Esc. Không dựa vào nút chuột.
    #[implement(IDropSource)]
    struct Source {
        done: Arc<AtomicBool>,
    }

    impl IDropSource_Impl for Source_Impl {
        fn QueryContinueDrag(&self, escape: BOOL, _keys: MODIFIERKEYS_FLAGS) -> HRESULT {
            if escape.as_bool() {
                DRAGDROP_S_CANCEL
            } else if self.done.load(Ordering::SeqCst) {
                DRAGDROP_S_DROP
            } else {
                HRESULT(0)
            }
        }

        fn GiveFeedback(&self, _effect: DROPEFFECT) -> HRESULT {
            DRAGDROP_S_USEDEFAULTCURSORS
        }
    }

    /// Cửa sổ chính của pid: hiện, không có owner, diện tích client lớn nhất.
    fn main_window(pid: u32) -> Option<HWND> {
        struct Search {
            pid: u32,
            best: Option<(HWND, i64)>,
        }
        unsafe extern "system" fn each(hwnd: HWND, lp: LPARAM) -> BOOL {
            let s = unsafe { &mut *(lp.0 as *mut Search) };
            let mut owner_pid = 0u32;
            unsafe { GetWindowThreadProcessId(hwnd, Some(&mut owner_pid)) };
            let owned = unsafe { GetWindow(hwnd, GW_OWNER) }.is_ok_and(|h| !h.is_invalid());
            if owner_pid == s.pid && unsafe { IsWindowVisible(hwnd) }.as_bool() && !owned {
                let mut r = RECT::default();
                if unsafe { GetClientRect(hwnd, &mut r) }.is_ok() {
                    let area = i64::from(r.right - r.left) * i64::from(r.bottom - r.top);
                    if s.best.is_none_or(|(_, a)| area > a) {
                        s.best = Some((hwnd, area));
                    }
                }
            }
            BOOL(1)
        }
        let mut s = Search { pid, best: None };
        let _ = unsafe { EnumWindows(Some(each), LPARAM(&mut s as *mut Search as isize)) };
        s.best.map(|(h, _)| h)
    }

    fn data_object(files: &[String]) -> Result<IDataObject, String> {
        let mut pidls: Vec<*mut ITEMIDLIST> = Vec::new();
        for f in files {
            let mut pidl: *mut ITEMIDLIST = std::ptr::null_mut();
            unsafe { SHParseDisplayName(&HSTRING::from(f.as_str()), None, &mut pidl, 0, None) }
                .map_err(|e| format!("không đọc được {f}: {e}"))?;
            pidls.push(pidl);
        }
        let list: Vec<*const ITEMIDLIST> = pidls.iter().map(|p| *p as *const ITEMIDLIST).collect();
        let items: IShellItemArray =
            unsafe { SHCreateShellItemArrayFromIDLists(&list) }.map_err(|e| format!("tạo danh sách file: {e}"))?;
        let obj = unsafe { items.BindToHandler::<_, IDataObject>(None::<&IBindCtx>, &BHID_DataObject) }
            .map_err(|e| format!("tạo dữ liệu kéo: {e}"));
        for p in pidls {
            unsafe { windows::Win32::System::Com::CoTaskMemFree(Some(p as *const _)) };
        }
        obj
    }

    pub fn drop_files(pid: u32, at: (f64, f64), dpr: f64, files: &[String]) -> Result<super::DropResult, String> {
        // Toạ độ vật lý để khớp cửa sổ ở mọi mức scale của màn hình.
        let _ = unsafe { SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2) };
        let hwnd = main_window(pid).ok_or_else(|| format!("không thấy cửa sổ hiện của pid {pid}"))?;
        let mut client = RECT::default();
        unsafe { GetClientRect(hwnd, &mut client) }.map_err(|e| format!("đọc vùng client: {e}"))?;
        let (cx, cy) = ((at.0 * dpr).round() as i32, (at.1 * dpr).round() as i32);
        if cx >= client.right || cy >= client.bottom {
            return Err(format!("điểm ({cx}, {cy}) nằm ngoài vùng client {}x{}", client.right, client.bottom));
        }
        let mut pt = POINT { x: cx, y: cy };
        let _ = unsafe { ClientToScreen(hwnd, &mut pt) };
        let screen = (pt.x, pt.y);

        unsafe { OleInitialize(None) }.map_err(|e| format!("OleInitialize: {e}"))?;
        let result = (|| {
            let data = data_object(files)?;
            let mut saved = POINT::default();
            let _ = unsafe { GetCursorPos(&mut saved) };
            let _ = unsafe { SetForegroundWindow(hwnd) };
            unsafe { SetCursorPos(screen.0, screen.1) }.map_err(|e| format!("dời chuột: {e}"))?;

            let done = Arc::new(AtomicBool::new(false));
            let source: IDropSource = Source { done: done.clone() }.into();
            // Dời chuột vài lần quanh điểm đích để vòng kéo của OLE gọi DragEnter/DragOver, rồi báo thả.
            let mover = std::thread::spawn(move || {
                for i in 0..8 {
                    std::thread::sleep(Duration::from_millis(60));
                    let _ = unsafe { SetCursorPos(screen.0 + (i % 2), screen.1) };
                }
                done.store(true, Ordering::SeqCst);
                std::thread::sleep(Duration::from_millis(60));
                let _ = unsafe { SetCursorPos(screen.0, screen.1) };
            });
            let mut effect = DROPEFFECT_NONE;
            let hr = unsafe { DoDragDrop(&data, &source, DROPEFFECT_COPY, &mut effect) };
            let _ = mover.join();
            let _ = unsafe { SetCursorPos(saved.x, saved.y) };
            let dropped = hr == DRAGDROP_S_DROP && effect != DROPEFFECT_NONE;
            let note = if dropped {
                format!("{} file, effect {}", files.len(), effect.0)
            } else if hr == DRAGDROP_S_DROP {
                "app từ chối file (effect NONE): vùng đích có data-file-drop-target, EnableFileDrop đã bật?".into()
            } else {
                format!("DoDragDrop trả {hr:?}")
            };
            Ok(super::DropResult { screen, dropped, note })
        })();
        unsafe { OleUninitialize() };
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn point_needs_two_non_negative_numbers() {
        assert_eq!(parse_point(&s(&["10.5", "20"])).unwrap(), (10.5, 20.0));
        assert!(parse_point(&s(&["10"])).is_err());
        assert!(parse_point(&s(&["-1", "2"])).is_err());
        assert!(parse_point(&s(&["a", "2"])).is_err());
    }

    #[test]
    fn file_flag_keeps_commas() {
        let a = s(&["--file", "a,b.txt", "--file", "c.txt"]);
        assert_eq!(raw_values(&a, "--file").unwrap(), s(&["a,b.txt", "c.txt"]));
        assert!(raw_values(&s(&["--file"]), "--file").is_err());
    }

    #[test]
    fn strips_verbatim_prefix() {
        assert_eq!(plain_path(r"\\?\C:\a\b.txt"), r"C:\a\b.txt");
        assert_eq!(plain_path("/tmp/a"), "/tmp/a");
    }

    #[cfg(not(windows))]
    #[test]
    fn refuses_off_windows() {
        let f = std::env::temp_dir().join("s3b-drop-test.txt");
        std::fs::write(&f, "x").unwrap();
        let args = s(&["--pid", "1", "--at", "1,1", "--file", f.to_str().unwrap()]);
        assert!(run(&args).unwrap_err().contains("chỉ chạy trên Windows"));
    }
}
