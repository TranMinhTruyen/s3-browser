//! Chạy binary thật theo "Hợp đồng giữa các lớp" §Dòng lệnh.
#![allow(dead_code)]

use std::ffi::OsStr;
use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::process::{Command, ExitStatus, Stdio};
use std::thread;
use std::time::{Duration, Instant};

/// Tham số sai mà bị nhận nhầm thì binary mở cửa sổ và không tự thoát.
const LIMIT: Duration = Duration::from_secs(60);

pub fn run<S: AsRef<OsStr>>(args: &[S]) -> (ExitStatus, String) {
    let shown: Vec<_> = args.iter().map(|a| a.as_ref().to_owned()).collect();
    let mut child = Command::new(env!("CARGO_BIN_EXE_erd-gpui-trial"))
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .expect("không chạy được binary");
    let mut pipe = child.stderr.take().expect("stderr");
    let reader = thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = pipe.read_to_end(&mut buf);
        String::from_utf8_lossy(&buf).into_owned()
    });
    let start = Instant::now();
    loop {
        if let Some(status) = child.try_wait().expect("try_wait") {
            return (status, reader.join().expect("đọc stderr"));
        }
        if start.elapsed() > LIMIT {
            let _ = child.kill();
            let _ = child.wait();
            panic!("{shown:?}: không thoát sau {LIMIT:?} (mở cửa sổ?)");
        }
        thread::sleep(Duration::from_millis(20));
    }
}

/// Thư mục rỗng riêng cho một test.
pub fn scratch(name: &str) -> PathBuf {
    let dir = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(name);
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).expect("tạo thư mục tạm");
    dir
}
