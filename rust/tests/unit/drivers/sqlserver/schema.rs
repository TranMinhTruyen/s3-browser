use super::quote_ident;

/// Tên thường được bọc ngoặc vuông.
#[test]
fn quote_ident_wraps_in_brackets() {
    assert_eq!(quote_ident("orders"), "[orders]");
    assert_eq!(quote_ident(""), "[]");
    assert_eq!(quote_ident("we ird ünï"), "[we ird ünï]");
}

/// `]` bên trong được nhân đôi nên không thoát được khỏi tên định danh.
#[test]
fn quote_ident_doubles_inner_closing_brackets() {
    assert_eq!(quote_ident("a]b"), "[a]]b]");
    assert_eq!(quote_ident("]"), "[]]]");
    assert_eq!(
        quote_ident("x]; DROP TABLE t; --"),
        "[x]]; DROP TABLE t; --]"
    );
}

/// `[` mở không cần nhân đôi, nháy kép và backtick giữ nguyên.
#[test]
fn quote_ident_leaves_other_characters_alone() {
    assert_eq!(quote_ident("a[b\"c`"), "[a[b\"c`]");
}
