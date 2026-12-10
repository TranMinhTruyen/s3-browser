//! Test của `drivers::sqlite` (hàm private): `is_unc` quyết định có bật WAL hay không (N14, Q30).

use super::*;

#[test]
fn unc_paths_are_detected() {
    assert!(is_unc(r"\\srv\s\a.db"));
    assert!(is_unc("//srv/s/a.db"));
}

#[test]
fn local_paths_are_not_unc() {
    for p in [
        r"C:\a.db",
        "C:/a.db",
        "a.db",
        "",
        "/tmp/a.db",
        r"Z:\share\a.db",
        r"\a.db",
        "/a.db",
    ] {
        assert!(!is_unc(p), "{p:?}");
    }
}
