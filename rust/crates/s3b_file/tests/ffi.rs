//! Test qua hai hàm C export `s3b_call`/`s3b_free`: hình dạng JSON của hợp đồng plan §11.4.1.

use s3b_file::ffi::{s3b_call, s3b_free};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::ptr;

/// Gọi `s3b_call` với chuỗi request thô, trả (mã, JSON response) và `s3b_free` buffer.
fn raw_call(req: &[u8]) -> (i32, Value) {
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    let rc = unsafe { s3b_call(req.as_ptr(), req.len(), &mut out, &mut len) };
    if out.is_null() {
        return (rc, Value::Null);
    }
    let v = serde_json::from_slice(unsafe { std::slice::from_raw_parts(out, len) }).unwrap();
    unsafe { s3b_free(out, len) };
    (rc, v)
}

fn call(method: &str, params: Value) -> Value {
    let req = json!({"id": 1, "method": method, "params": params});
    let (rc, v) = raw_call(req.to_string().as_bytes());
    assert_eq!(rc, 0);
    v
}

fn keys(v: &Value) -> Vec<String> {
    let mut k: Vec<String> = v.as_object().unwrap().keys().cloned().collect();
    k.sort();
    k
}

struct Tmp(PathBuf);
impl Tmp {
    fn new(tag: &str) -> Self {
        let d = std::env::temp_dir().join(format!("s3b_file_ffi_{}_{tag}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        Tmp(d)
    }
    fn p(&self, n: &str) -> String {
        self.0.join(n).to_string_lossy().into_owned()
    }
}
impl Drop for Tmp {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

#[test]
fn read_file_has_exactly_six_camel_case_keys() {
    let t = Tmp::new("read");
    let p = t.p("a.sql");
    std::fs::write(&p, b"\xEF\xBB\xBFselect 1;\r\n").unwrap();
    let v = call("readFile", json!({"path": p}));
    assert_eq!(v["ok"], true);
    let r = &v["result"];
    assert_eq!(
        keys(r),
        ["bom", "content", "encoding", "eol", "malformed", "stamp"]
    );
    assert_eq!(r["content"], "select 1;\n");
    assert_eq!(r["encoding"], "UTF-8");
    assert_eq!(r["bom"], true);
    assert_eq!(r["eol"], "crlf");
    assert_eq!(r["malformed"], false);
    assert!(r["stamp"].as_str().unwrap().contains(':'));
}

#[test]
fn write_file_three_status_shapes() {
    let t = Tmp::new("write");
    let p = t.p("w.sql");
    let base = |content: &str, enc: &str, stamp: Value, force: bool| {
        json!({"path": p, "content": content, "encoding": enc, "bom": false,
               "eol": "lf", "expectedStamp": stamp, "force": force})
    };

    let v = call("writeFile", base("a", "UTF-8", Value::Null, false));
    assert_eq!(v["ok"], true);
    assert_eq!(v["result"]["status"], "saved");
    let stamp = v["result"]["stamp"].as_str().unwrap().to_string();
    assert_eq!(keys(&v["result"]), ["stamp", "status"]);

    std::fs::write(&p, b"changed elsewhere").unwrap();
    let v = call("writeFile", base("b", "UTF-8", json!(stamp), false));
    assert_eq!(
        v["result"],
        json!({"status": "conflict", "reason": "modified"})
    );

    std::fs::remove_file(&p).unwrap();
    let v = call("writeFile", base("b", "UTF-8", json!(stamp), false));
    assert_eq!(
        v["result"],
        json!({"status": "conflict", "reason": "deleted"})
    );

    let v = call("writeFile", base("x\n😀", "Shift_JIS", Value::Null, false));
    assert_eq!(
        v["result"],
        json!({"status": "unmappable", "char": "😀", "line": 2})
    );
    assert!(!std::path::Path::new(&p).exists());
}

#[test]
fn write_file_without_optional_fields_is_accepted() {
    let t = Tmp::new("opt");
    let p = t.p("o.sql");
    let v = call(
        "writeFile",
        json!({"path": p, "content": "a", "encoding": "UTF-8", "bom": false, "eol": "crlf"}),
    );
    assert_eq!(v["result"]["status"], "saved");
}

#[test]
fn stat_files_json() {
    let t = Tmp::new("stat");
    let p = t.p("s.sql");
    std::fs::write(&p, b"x").unwrap();
    let missing = t.p("none.sql");
    let v = call(
        "statFiles",
        json!({"paths": [p, missing, t.0.to_string_lossy()]}),
    );
    let files = v["result"]["files"].as_array().unwrap();
    assert_eq!(files.len(), 3);
    assert_eq!(keys(&files[0]), ["exists", "path"]);
    let flags: Vec<bool> = files
        .iter()
        .map(|f| f["exists"].as_bool().unwrap())
        .collect();
    assert_eq!(flags, [true, false, false]);
}

#[test]
fn error_codes_over_ffi() {
    let t = Tmp::new("err");
    let v = call("readFile", json!({"path": t.p("nope")}));
    assert_eq!(v["ok"], false);
    assert_eq!(v["error"]["code"], "fileNotFound");
    let v = call("readFile", json!({"path": t.0.to_string_lossy()}));
    assert_eq!(v["error"]["code"], "notAFile");
    let v = call("readFile", json!({"path": t.p("x"), "encoding": "foo"}));
    assert_eq!(v["error"]["code"], "fileNotFound");
}

#[test]
fn file_too_large_over_ffi() {
    let t = Tmp::new("big");
    let p = t.p("big.sql");
    std::fs::File::create(&p)
        .unwrap()
        .set_len(10 * 1024 * 1024 + 1)
        .unwrap();
    let v = call("readFile", json!({"path": p}));
    assert_eq!(v["error"]["code"], "fileTooLarge");
}

#[test]
fn unknown_method_and_missing_params_and_bad_json() {
    let v = call("nope", json!({}));
    assert_eq!(v["ok"], false);
    assert_eq!(v["error"]["code"], "invalidRequest");

    let (rc, v) = raw_call(br#"{"id":1,"method":"readFile"}"#);
    assert_eq!(rc, 0);
    assert_eq!(v["error"]["code"], "invalidRequest");

    let (rc, v) = raw_call(br#"{"id":1,"method":"readFile","params":{"path":5}}"#);
    assert_eq!(rc, 0);
    assert_eq!(v["error"]["code"], "invalidRequest");

    let (rc, v) = raw_call(b"{not json");
    assert_eq!(rc, 0);
    assert_eq!(v["error"]["code"], "invalidRequest");
    let (rc, v) = raw_call(b"");
    assert_eq!(rc, 0);
    assert_eq!(v["error"]["code"], "invalidRequest");
}

#[test]
fn null_pointers_return_code_1_and_free_null_is_safe() {
    let req = b"{}";
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    unsafe {
        assert_eq!(s3b_call(ptr::null(), 2, &mut out, &mut len), 1);
        assert_eq!(s3b_call(req.as_ptr(), 2, ptr::null_mut(), &mut len), 1);
        assert_eq!(s3b_call(req.as_ptr(), 2, &mut out, ptr::null_mut()), 1);
        s3b_free(ptr::null_mut(), 0);
    }
    assert!(out.is_null());
}
