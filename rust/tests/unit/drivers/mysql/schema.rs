use super::quote_ident;

/// Tên thường được bọc backtick.
#[test]
fn quote_ident_wraps_in_backticks() {
    assert_eq!(quote_ident("orders"), "`orders`");
    assert_eq!(quote_ident(""), "``");
    assert_eq!(quote_ident("we ird ünï"), "`we ird ünï`");
}

/// Backtick bên trong được nhân đôi nên không thoát được khỏi tên định danh.
#[test]
fn quote_ident_doubles_inner_backticks() {
    assert_eq!(quote_ident("a`b"), "`a``b`");
    assert_eq!(quote_ident("`"), "````");
    assert_eq!(
        quote_ident("x` ; DROP TABLE t; --"),
        "`x`` ; DROP TABLE t; --`"
    );
}

/// Ngoặc vuông và nháy kép không bị đổi (chỉ backtick đặc biệt với MySQL).
#[test]
fn quote_ident_leaves_other_quotes_alone() {
    assert_eq!(quote_ident("a]b\"c"), "`a]b\"c`");
}
