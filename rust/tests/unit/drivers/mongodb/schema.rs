use super::*;
use crate::context::CancelSignal;
use crate::protocol::CANCELLED;
use mongodb::Client;

/// Lỗi của kết quả (`T` không có `Debug` nên không dùng `expect_err`).
fn err_of<T>(r: DbResult<T>) -> DbError {
    match r {
        Ok(_) => panic!("phải là lỗi"),
        Err(e) => e,
    }
}

/// Client không nối tới đâu (lười kết nối) và tín hiệu huỷ đã bật: mọi hàm phải trả `cancelled`
/// trước khi chạm mạng (`drive` kiểm huỷ trước, `biased`).
async fn lazy_session() -> (Session, CancelSignal) {
    let client = Client::with_uri_str("mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=300")
        .await
        .expect("uri hợp lệ");
    let cancel = CancelSignal::new();
    cancel.cancel();
    (
        Session {
            client,
            db: "d".to_owned(),
        },
        cancel,
    )
}

#[tokio::test]
async fn list_databases_returns_cancelled_when_already_cancelled() {
    let (session, cancel) = lazy_session().await;
    let e = err_of(list_databases(&session, &cancel).await);
    assert_eq!(e.code, CANCELLED);
}

#[tokio::test]
async fn schema_tree_returns_cancelled_when_already_cancelled() {
    let (session, cancel) = lazy_session().await;
    let e = err_of(schema_tree(&session, &cancel).await);
    assert_eq!(e.code, CANCELLED);
}

#[tokio::test]
async fn collection_exists_returns_cancelled_when_already_cancelled() {
    let (session, cancel) = lazy_session().await;
    let e = err_of(collection_exists(&session.client, "d", "c", &cancel).await);
    assert_eq!(e.code, CANCELLED);
}

#[tokio::test]
async fn collection_exists_with_unreachable_server_is_a_sql_error_not_false() {
    let (session, _) = lazy_session().await;
    let live = CancelSignal::new();
    let e = err_of(collection_exists(&session.client, "d", "c", &live).await);
    assert_eq!(e.code, SQL_ERROR);
}
