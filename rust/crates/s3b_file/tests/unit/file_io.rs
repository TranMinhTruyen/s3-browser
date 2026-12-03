//! Unit test của `file_io`: đọc/ghi/stat trên thư mục tạm riêng mỗi test.

use super::*;
use crate::protocol::{Eol, INVALID_REQUEST};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};

static SEQ: AtomicU32 = AtomicU32::new(0);

/// Thư mục tạm duy nhất, tự xoá khi `Drop` (kể cả khi assert fail).
struct Tmp(PathBuf);

impl Tmp {
    fn new() -> Self {
        let n = SEQ.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!("s3b_file_ut_{}_{n}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        Tmp(dir)
    }
    fn path(&self, name: &str) -> String {
        self.0.join(name).to_string_lossy().into_owned()
    }
}

impl Drop for Tmp {
    fn drop(&mut self) {
        // Gỡ cờ chỉ đọc nếu có, rồi xoá.
        if let Ok(rd) = fs::read_dir(&self.0) {
            for e in rd.flatten() {
                if let Ok(m) = e.metadata() {
                    let mut p = m.permissions();
                    #[allow(clippy::permissions_set_readonly_false)]
                    p.set_readonly(false);
                    let _ = fs::set_permissions(e.path(), p);
                }
            }
        }
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn rd(path: &str) -> ApiResult<ReadFileResult> {
    read_file(ReadFileParams {
        path: path.into(),
        encoding: None,
    })
}

fn wr(
    path: &str,
    content: &str,
    expected: Option<&str>,
    force: bool,
) -> ApiResult<WriteFileResult> {
    write_file(WriteFileParams {
        path: path.into(),
        content: content.into(),
        encoding: "UTF-8".into(),
        bom: false,
        eol: Eol::Lf,
        expected_stamp: expected.map(String::from),
        force,
    })
}

fn saved_stamp(r: ApiResult<WriteFileResult>) -> String {
    match r.unwrap() {
        WriteFileResult::Saved { stamp } => stamp,
        other => panic!("không phải Saved: {other:?}"),
    }
}

#[test]
fn read_missing_file_is_file_not_found() {
    let t = Tmp::new();
    let e = rd(&t.path("nope.sql")).err().unwrap();
    assert_eq!(e.code, FILE_NOT_FOUND);
}

#[test]
fn read_directory_is_not_a_file() {
    let t = Tmp::new();
    let e = rd(&t.0.to_string_lossy()).err().unwrap();
    assert_eq!(e.code, NOT_A_FILE);
}

#[test]
fn read_over_limit_is_file_too_large_and_exact_limit_reads() {
    let t = Tmp::new();
    let big = t.path("big.sql");
    fs::File::create(&big)
        .unwrap()
        .set_len(MAX_READ_BYTES + 1)
        .unwrap();
    let e = rd(&big).err().unwrap();
    assert_eq!(e.code, FILE_TOO_LARGE);
    assert!(e.message.contains("10485761"));

    let ok = t.path("ok.sql");
    fs::File::create(&ok)
        .unwrap()
        .set_len(MAX_READ_BYTES)
        .unwrap();
    let r = rd(&ok).unwrap();
    assert_eq!(r.content.len() as u64, MAX_READ_BYTES);
}

#[test]
fn read_returns_decoded_fields() {
    let t = Tmp::new();
    let p = t.path("a.sql");
    fs::write(&p, b"\xEF\xBB\xBFselect 1;\r\nselect 2;").unwrap();
    let r = rd(&p).unwrap();
    assert_eq!(r.content, "select 1;\nselect 2;");
    assert_eq!(
        (r.encoding, r.bom, r.eol, r.malformed),
        ("UTF-8", true, Eol::Crlf, false)
    );
    assert!(r.stamp.contains(':'));
}

#[test]
fn read_with_explicit_bad_label_is_invalid_request() {
    let t = Tmp::new();
    let p = t.path("a.sql");
    fs::write(&p, b"x").unwrap();
    let e = read_file(ReadFileParams {
        path: p,
        encoding: Some("foo".into()),
    })
    .err()
    .unwrap();
    assert_eq!(e.code, INVALID_REQUEST);
}

#[test]
fn write_new_file_saves_and_stamp_changes_with_size() {
    let t = Tmp::new();
    let p = t.path("n.sql");
    let s1 = saved_stamp(wr(&p, "a", None, false));
    assert_eq!(fs::read(&p).unwrap(), b"a");
    let s2 = saved_stamp(wr(&p, "abc", Some(&s1), false));
    assert_ne!(s1, s2);
    assert_eq!(rd(&p).unwrap().stamp, s2);
}

#[test]
fn write_with_stale_stamp_after_external_edit_conflicts_modified() {
    let t = Tmp::new();
    let p = t.path("c.sql");
    let s1 = saved_stamp(wr(&p, "a", None, false));
    fs::write(&p, b"externally changed").unwrap();
    let r = wr(&p, "mine", Some(&s1), false).unwrap();
    assert_eq!(
        r,
        WriteFileResult::Conflict {
            reason: ConflictReason::Modified
        }
    );
    assert_eq!(fs::read(&p).unwrap(), b"externally changed");
}

#[test]
fn write_after_delete_conflicts_deleted_and_force_saves() {
    let t = Tmp::new();
    let p = t.path("d.sql");
    let s1 = saved_stamp(wr(&p, "a", None, false));
    fs::remove_file(&p).unwrap();
    let r = wr(&p, "mine", Some(&s1), false).unwrap();
    assert_eq!(
        r,
        WriteFileResult::Conflict {
            reason: ConflictReason::Deleted
        }
    );
    assert!(!std::path::Path::new(&p).exists());
    saved_stamp(wr(&p, "mine", Some(&s1), true));
    assert_eq!(fs::read(&p).unwrap(), b"mine");
}

#[test]
fn force_saves_despite_modified_stamp() {
    let t = Tmp::new();
    let p = t.path("f.sql");
    let s1 = saved_stamp(wr(&p, "a", None, false));
    fs::write(&p, b"other").unwrap();
    saved_stamp(wr(&p, "forced", Some(&s1), true));
    assert_eq!(fs::read(&p).unwrap(), b"forced");
}

#[test]
fn unmappable_does_not_touch_disk() {
    let t = Tmp::new();
    let p = t.path("u.sql");
    fs::write(&p, b"keep").unwrap();
    let r = write_file(WriteFileParams {
        path: p.clone(),
        content: "a\n😀".into(),
        encoding: "Shift_JIS".into(),
        bom: false,
        eol: Eol::Lf,
        expected_stamp: None,
        force: false,
    })
    .unwrap();
    assert_eq!(
        r,
        WriteFileResult::Unmappable {
            char: "😀".into(),
            line: 2
        }
    );
    assert_eq!(fs::read(&p).unwrap(), b"keep");
}

#[test]
fn unmappable_wins_even_when_target_is_missing_dir() {
    let t = Tmp::new();
    let r = write_file(WriteFileParams {
        path: t.path("nodir/x.sql"),
        content: "😀".into(),
        encoding: "windows-1252".into(),
        bom: false,
        eol: Eol::Lf,
        expected_stamp: None,
        force: false,
    })
    .unwrap();
    assert!(matches!(r, WriteFileResult::Unmappable { .. }));
}

#[test]
fn write_into_missing_parent_is_file_not_found() {
    let t = Tmp::new();
    let e = wr(&t.path("nodir/x.sql"), "a", None, false).err().unwrap();
    assert_eq!(e.code, FILE_NOT_FOUND);
}

#[test]
fn write_readonly_file_is_access_denied() {
    let t = Tmp::new();
    let p = t.path("ro.sql");
    fs::write(&p, b"x").unwrap();
    let mut perm = fs::metadata(&p).unwrap().permissions();
    perm.set_readonly(true);
    fs::set_permissions(&p, perm).unwrap();
    let e = wr(&p, "y", None, false).err().unwrap();
    assert_eq!(e.code, ACCESS_DENIED);
    assert_eq!(fs::read(&p).unwrap(), b"x");
}

#[test]
fn write_to_directory_path_is_not_a_file() {
    let t = Tmp::new();
    let e = wr(&t.0.to_string_lossy(), "a", None, false).err().unwrap();
    assert_eq!(e.code, NOT_A_FILE);
}

#[test]
fn write_without_expected_stamp_overwrites_existing() {
    let t = Tmp::new();
    let p = t.path("o.sql");
    fs::write(&p, b"old").unwrap();
    saved_stamp(wr(&p, "new", None, false));
    assert_eq!(fs::read(&p).unwrap(), b"new");
}

#[test]
fn write_applies_encoding_bom_and_eol() {
    let t = Tmp::new();
    let p = t.path("e.sql");
    write_file(WriteFileParams {
        path: p.clone(),
        content: "a\nb".into(),
        encoding: "UTF-8".into(),
        bom: true,
        eol: Eol::Crlf,
        expected_stamp: None,
        force: false,
    })
    .unwrap();
    assert_eq!(fs::read(&p).unwrap(), b"\xEF\xBB\xBFa\r\nb");
}

#[test]
fn stat_files_keeps_order_and_dirs_do_not_exist() {
    let t = Tmp::new();
    let a = t.path("a.sql");
    fs::write(&a, b"x").unwrap();
    let missing = t.path("m.sql");
    let dir = t.0.to_string_lossy().into_owned();
    let r = stat_files(StatFilesParams {
        paths: vec![missing.clone(), a.clone(), dir.clone()],
    });
    let got: Vec<(String, bool)> = r.files.into_iter().map(|f| (f.path, f.exists)).collect();
    assert_eq!(got, vec![(missing, false), (a, true), (dir, false)]);
}

#[test]
fn stat_files_empty_list() {
    assert!(
        stat_files(StatFilesParams { paths: vec![] })
            .files
            .is_empty()
    );
}
