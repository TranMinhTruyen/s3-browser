//! Unit test của `s3b_ffi`: `call`/`free`, đóng gói response và parse params.

use super::*;
use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering};

fn echo(req: Vec<u8>) -> Vec<u8> {
    req
}

fn boom(_: Vec<u8>) -> Vec<u8> {
    panic!("test panic");
}

/// Gọi `call` với request cho trước, trả (mã, buffer trả về nếu có) và đã `free`.
fn run(req: &[u8], handler: fn(Vec<u8>) -> Vec<u8>) -> (i32, Option<Vec<u8>>, *mut u8) {
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    let rc = unsafe { call(req.as_ptr(), req.len(), &mut out, &mut len, handler) };
    if out.is_null() {
        return (rc, None, out);
    }
    let data = unsafe { slice::from_raw_parts(out, len) }.to_vec();
    unsafe { free(out, len) };
    (rc, Some(data), out)
}

#[test]
fn call_echo_returns_ok_and_exact_bytes() {
    let (rc, data, _) = run(b"hello", echo);
    assert_eq!(rc, OK);
    assert_eq!(data.unwrap(), b"hello");
}

#[test]
fn call_with_zero_len_passes_empty_vec() {
    fn assert_empty(req: Vec<u8>) -> Vec<u8> {
        assert!(req.is_empty());
        b"x".to_vec()
    }
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    let rc = unsafe { call(b"".as_ptr(), 0, &mut out, &mut len, assert_empty) };
    assert_eq!(rc, OK);
    assert_eq!(len, 1);
    unsafe { free(out, len) };
}

static CALLED: AtomicBool = AtomicBool::new(false);
fn mark(_: Vec<u8>) -> Vec<u8> {
    CALLED.store(true, Ordering::SeqCst);
    Vec::new()
}

#[test]
fn call_null_args_return_err_arg_without_calling_handler() {
    let mut out: *mut u8 = ptr::null_mut();
    let mut len = 0usize;
    let req = b"x";
    unsafe {
        assert_eq!(call(ptr::null(), 1, &mut out, &mut len, mark), ERR_ARG);
        assert_eq!(
            call(req.as_ptr(), 1, ptr::null_mut(), &mut len, mark),
            ERR_ARG
        );
        assert_eq!(
            call(req.as_ptr(), 1, &mut out, ptr::null_mut(), mark),
            ERR_ARG
        );
    }
    assert!(!CALLED.load(Ordering::SeqCst));
    assert!(out.is_null());
}

#[test]
fn call_panic_returns_err_panic_and_keeps_out_null() {
    let (rc, data, out) = run(b"x", boom);
    assert_eq!(rc, ERR_PANIC);
    assert!(data.is_none());
    assert!(out.is_null());
}

#[test]
fn free_null_is_noop() {
    unsafe { free(ptr::null_mut(), 0) };
}

#[test]
fn ok_response_wraps_result() {
    let b = ok_response(&json!({"a": 1}));
    assert_eq!(b, br#"{"ok":true,"result":{"a":1}}"#);
}

#[test]
fn error_response_has_stable_shape() {
    let b = error_response(&ApiError::new("x", "y"));
    assert_eq!(b, br#"{"ok":false,"error":{"code":"x","message":"y"}}"#);
}

#[test]
fn api_error_internal_uses_internal_code() {
    let e = ApiError::internal("boom");
    assert_eq!(e.code, INTERNAL);
    assert_eq!(e.message, "boom");
}

#[test]
fn error_codes_are_the_documented_strings() {
    assert_eq!(INVALID_REQUEST, "invalidRequest");
    assert_eq!(INTERNAL, "internal");
    assert_eq!((OK, ERR_ARG, ERR_PANIC), (0, 1, -1));
}

#[test]
fn request_params_are_optional_and_borrowed() {
    let r: Request = serde_json::from_slice(br#"{"id":7,"method":"m"}"#).unwrap();
    assert_eq!((r.id, r.method.as_str()), (7, "m"));
    assert!(r.params.is_none());
    let r: Request = serde_json::from_slice(br#"{"id":1,"method":"m","params":{"a":2}}"#).unwrap();
    assert_eq!(r.params.unwrap().get(), r#"{"a":2}"#);
}

#[derive(Deserialize, Debug)]
#[serde(deny_unknown_fields)]
struct P {
    #[allow(dead_code)]
    name: String,
    #[allow(dead_code)]
    port: u16,
}

fn raw(s: &str) -> Box<RawValue> {
    RawValue::from_string(s.to_string()).unwrap()
}

#[test]
fn parse_params_none_is_missing_params() {
    let e = parse_params::<P>(None).unwrap_err();
    assert_eq!(e.code, INVALID_REQUEST);
    assert_eq!(e.message, "missing params");
}

#[test]
fn parse_params_ok() {
    let r = raw(r#"{"name":"a","port":5}"#);
    assert!(parse_params::<P>(Some(&r)).is_ok());
}

#[test]
fn parse_params_names_missing_field_with_position() {
    let r = raw(r#"{"name":"a"}"#);
    let e = parse_params::<P>(Some(&r)).unwrap_err();
    assert_eq!(e.code, INVALID_REQUEST);
    assert!(e.message.contains(": port"), "{}", e.message);
    assert!(e.message.contains("line 1 column"), "{}", e.message);
}

#[test]
fn parse_params_does_not_leak_wrong_typed_secret() {
    let r = raw(r#"{"name":"a","port":"s3cr3t-pass"}"#);
    let e = parse_params::<P>(Some(&r)).unwrap_err();
    assert!(!e.message.contains("s3cr3t"), "{}", e.message);
}

#[test]
fn missing_field_forms() {
    assert_eq!(missing_field("missing field `abc_1`"), Some("abc_1"));
    assert_eq!(
        missing_field("unknown field `x`, expected one of"),
        Some("x")
    );
    assert_eq!(missing_field("invalid type: string \"s\""), None);
    assert_eq!(missing_field("missing field `a b`"), None);
    assert_eq!(missing_field("missing field `abc"), None);
    assert_eq!(missing_field("missing field `pass\"word`"), None);
}
