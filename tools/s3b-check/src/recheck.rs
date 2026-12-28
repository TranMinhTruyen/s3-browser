//! `recheck`: ghi file tín hiệu để extension `tools/vscode-ra-recheck` chạy lại flycheck của rust-analyzer
//! (dòng lệnh không gọi được lệnh của VS Code).

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const SIGNAL: &str = "tools/vscode-ra-recheck/.signal";

pub fn run(args: &[String]) -> Result<bool, String> {
    crate::reject_unknown(args, &[], &[])?;
    let top = crate::git::git(Path::new("."), &["rev-parse", "--show-toplevel"])?;
    signal(Path::new(top.trim()))?;
    println!("recheck: đã ghi {SIGNAL}; VS Code có cài extension sẽ chạy Clear flycheck rồi Run flycheck");
    Ok(true)
}

fn signal(root: &Path) -> Result<(), String> {
    let path = root.join(SIGNAL);
    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e| e.to_string())?.as_nanos();
    std::fs::write(&path, stamp.to_string()).map_err(|e| format!("ghi {}: {e}", path.display()))
}

#[cfg(test)]
mod tests {
    use super::{SIGNAL, signal};

    #[test]
    fn signal_content_changes_on_every_call() {
        let root = std::env::temp_dir().join(format!("s3b-check-recheck-{}", std::process::id()));
        let file = root.join(SIGNAL);
        std::fs::create_dir_all(file.parent().unwrap()).unwrap();
        signal(&root).unwrap();
        let first = std::fs::read_to_string(&file).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(2));
        signal(&root).unwrap();
        let second = std::fs::read_to_string(&file).unwrap();
        std::fs::remove_dir_all(&root).unwrap();
        assert!(!first.is_empty());
        assert_ne!(first, second);
    }
}
