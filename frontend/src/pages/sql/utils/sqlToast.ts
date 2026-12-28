const MAX_SQL_LENGTH = 500;

/** Rút gọn câu SQL dài để đưa vào toast, thêm dấu ba chấm nếu có nội dung bị lược bỏ. */
export const truncateSql = (sql: string) => (sql.length > MAX_SQL_LENGTH ? `${sql.slice(0, MAX_SQL_LENGTH)}…` : sql);
