-- Dữ liệu mẫu cho SQLite: `sh scripts/test-env.sh seed` chạy file này bằng sqlite3 trong một container Alpine
-- (máy chủ không cần cài sqlite3) và ghi ra test-env/generated/demo.sqlite.
-- Cùng cấu trúc và giá trị với postgres.sql. SQLite không có schema nên order_status_history (audit.* ở
-- PostgreSQL/SQL Server) nằm chung file; vòng khoá ngoại departments <-> employees khai báo luôn trong CREATE TABLE
-- vì SQLite không có ALTER TABLE ADD CONSTRAINT. Các giá trị được tạo có thể lặp lại và không phải dữ liệu thật.
PRAGMA foreign_keys = ON;
BEGIN;

CREATE TABLE customers (
    id         INTEGER PRIMARY KEY
  , name       VARCHAR(100) NOT NULL
  , email      VARCHAR(150) NOT NULL UNIQUE
  , country    CHAR(2)      NOT NULL
  , is_active  BOOLEAN      NOT NULL
  , note       TEXT
  , created_at DATETIME     NOT NULL
);

CREATE TABLE products (
    id        INTEGER PRIMARY KEY
  , sku       VARCHAR(20)   NOT NULL UNIQUE
  , name      VARCHAR(100)  NOT NULL
  , price     DECIMAL(10,2) NOT NULL
  , stock     INTEGER       NOT NULL
  , attrs     JSON
  , thumbnail BLOB
);

CREATE TABLE orders (
    id          INTEGER PRIMARY KEY
  , customer_id INTEGER       NOT NULL REFERENCES customers (id)
  , status      VARCHAR(20)   NOT NULL
  , ordered_at  DATETIME      NOT NULL
  , total       DECIMAL(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX orders_customer_id_idx ON orders (customer_id);

CREATE TABLE order_items (
    order_id   INTEGER       NOT NULL REFERENCES orders (id)
  , product_id INTEGER       NOT NULL REFERENCES products (id)
  , qty        INTEGER       NOT NULL
  , unit_price DECIMAL(10,2) NOT NULL
  , PRIMARY KEY (order_id, product_id)
);

CREATE TABLE events (
    id         INTEGER PRIMARY KEY
  , kind       VARCHAR(20) NOT NULL
  , payload    JSON        NOT NULL
  , created_at DATETIME    NOT NULL
);

-- ---------------------------------------------------------------- Quan hệ mở rộng (xem chú thích ở postgres.sql)
CREATE TABLE categories (
    id        INTEGER PRIMARY KEY
  , parent_id INTEGER     REFERENCES categories (id) ON DELETE CASCADE
  , name      VARCHAR(50) NOT NULL
);

CREATE TABLE product_categories (
    product_id  INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE CASCADE
  , PRIMARY KEY (product_id, category_id)
);
CREATE INDEX product_categories_category_id_idx ON product_categories (category_id);

CREATE TABLE customer_profiles (
    customer_id INTEGER PRIMARY KEY REFERENCES customers (id) ON DELETE CASCADE
  , birthday    DATE        NOT NULL
  , phone       VARCHAR(20)
);

CREATE TABLE addresses (
    id          INTEGER PRIMARY KEY
  , customer_id INTEGER      NOT NULL REFERENCES customers (id) ON DELETE CASCADE
  , kind        VARCHAR(10)  NOT NULL CHECK (kind IN ('home', 'work'))
  , line1       VARCHAR(100) NOT NULL
  , city        VARCHAR(50)  NOT NULL
);
CREATE INDEX addresses_customer_id_idx ON addresses (customer_id);

CREATE TABLE shipments (
    id         INTEGER PRIMARY KEY
  , order_id   INTEGER     NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE
  , address_id INTEGER     REFERENCES addresses (id) ON DELETE SET NULL
  , carrier    VARCHAR(20) NOT NULL
  , shipped_at DATETIME    NOT NULL
);

CREATE TABLE departments (
    id               INTEGER PRIMARY KEY
  , parent_id        INTEGER     REFERENCES departments (id) ON DELETE RESTRICT
  , name             VARCHAR(50) NOT NULL
  , head_employee_id INTEGER     REFERENCES employees (id) ON DELETE SET NULL -- vòng: employees tạo sau
);

CREATE TABLE employees (
    id            INTEGER PRIMARY KEY
  , department_id INTEGER      NOT NULL REFERENCES departments (id) ON DELETE RESTRICT
  , manager_id    INTEGER      REFERENCES employees (id) ON DELETE SET NULL
  , name          VARCHAR(100) NOT NULL
  , email         VARCHAR(150) NOT NULL UNIQUE
  , hired_on      DATE         NOT NULL
);
CREATE INDEX employees_department_id_idx ON employees (department_id);
CREATE INDEX employees_manager_id_idx ON employees (manager_id);

CREATE TABLE warehouses (
    id   INTEGER PRIMARY KEY
  , code VARCHAR(10) NOT NULL UNIQUE
  , city VARCHAR(50) NOT NULL
);

CREATE TABLE inventory (
    warehouse_id INTEGER NOT NULL REFERENCES warehouses (id) ON DELETE CASCADE
  , product_id   INTEGER NOT NULL REFERENCES products (id) ON DELETE RESTRICT
  , qty          INTEGER NOT NULL CHECK (qty >= 0)
  , PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE stock_movements (
    id           INTEGER PRIMARY KEY
  , warehouse_id INTEGER  NOT NULL
  , product_id   INTEGER  NOT NULL
  , employee_id  INTEGER  REFERENCES employees (id) ON DELETE SET NULL
  , qty_change   INTEGER  NOT NULL
  , moved_at     DATETIME NOT NULL
  , FOREIGN KEY (warehouse_id, product_id) REFERENCES inventory (warehouse_id, product_id) ON DELETE CASCADE
);

CREATE TABLE reviews (
    id          INTEGER PRIMARY KEY
  , product_id  INTEGER  NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , customer_id INTEGER  REFERENCES customers (id) ON DELETE SET NULL
  , rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5)
  , body        TEXT
  , created_at  DATETIME NOT NULL
);

CREATE TABLE order_status_history (
    id         INTEGER PRIMARY KEY
  , order_id   INTEGER     NOT NULL REFERENCES orders (id) ON DELETE CASCADE
  , old_status VARCHAR(20)
  , new_status VARCHAR(20) NOT NULL
  , changed_by INTEGER     REFERENCES employees (id) ON DELETE SET NULL
  , changed_at DATETIME    NOT NULL
);

-- Các số 1..10000 (bảng tạm, mất khi đóng file). pick(list, n) của các file khác viết bằng json_extract.
CREATE TEMP TABLE _seq AS
WITH RECURSIVE s (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM s WHERE i < 10000)
SELECT i FROM s;

INSERT INTO customers
SELECT i
     , 'Customer ' || i
     , 'customer' || i || '@example.com'
     , json_extract('["VN", "US", "JP", "DE", "FR", "GB"]', '$[' || (i % 6) || ']')
     , i % 7 <> 0
     , CASE WHEN i % 5 = 0 THEN 'Note for customer ' || i END
     , datetime('2025-01-01', '+' || (i * 13) || ' hours')
FROM _seq WHERE i <= 200;

INSERT INTO products
SELECT i
     , 'SKU-' || printf('%04d', i)
     , 'Product ' || i
     , round(5 + i * 37 % 500 + (i % 100) / 100.0, 2)
     , i * 7 % 120
     , CASE WHEN i % 4 <> 0 THEN json_object('color', json_extract('["red", "green", "blue"]', '$[' || (i % 3) || ']'), 'weightKg', i / 10.0) END
     , unhex(printf('%08x', i))
FROM _seq WHERE i <= 50;

INSERT INTO orders (id, customer_id, status, ordered_at)
SELECT i
     , 1 + i * 7 % 200
     , json_extract('["new", "paid", "shipped", "cancelled"]', '$[' || (i % 4) || ']')
     , datetime('2025-06-01', '+' || (i * 3) || ' hours')
FROM _seq WHERE i <= 2000;

-- Mỗi đơn hàng có từ 1 đến 3 sản phẩm khác nhau.
INSERT INTO order_items
SELECT o.i, p.id, 1 + (o.i + k.i) % 5, p.price
FROM _seq o
JOIN _seq k ON k.i <= 1 + o.i % 3
JOIN products p ON p.id = 1 + (o.i + k.i * 17) % 50
WHERE o.i <= 2000;

UPDATE orders SET total = round((SELECT sum(qty * unit_price) FROM order_items WHERE order_id = orders.id), 2);

INSERT INTO events
SELECT i
     , json_extract('["login", "logout", "view", "click", "purchase"]', '$[' || (i % 5) || ']')
     , json_object('seq', i)
     , strftime('%Y-%m-%dT%H:%M:%SZ', '2025-01-01', '+' || i || ' minutes')
FROM _seq;

-- Cây danh mục: 1-4 gốc, 5-12 con của gốc, 13-20 cháu (khoá ngoại kiểm từng hàng nên chèn cha trước).
INSERT INTO categories
SELECT i, CASE WHEN i <= 4 THEN NULL WHEN i <= 12 THEN 1 + (i - 5) % 4 ELSE i - 8 END, 'Category ' || i
FROM _seq WHERE i <= 20 ORDER BY i;

-- Mỗi sản phẩm thuộc 1 danh mục con hoặc cháu, sản phẩm chia hết cho 3 thuộc thêm 1 danh mục gốc.
INSERT INTO product_categories
SELECT i, 5 + i % 16 FROM _seq WHERE i <= 50
UNION ALL
SELECT i, 1 + i % 4 FROM _seq WHERE i <= 50 AND i % 3 = 0;

-- 1-1 tuỳ chọn: khách hàng chia hết cho 3 không có hồ sơ.
INSERT INTO customer_profiles
SELECT i, date('1970-01-01', '+' || (i * 97) || ' days'), CASE WHEN i % 4 <> 0 THEN '+84-90-' || printf('%04d', i) END
FROM _seq
WHERE i <= 200 AND i % 3 <> 0;

-- Mọi khách hàng có địa chỉ nhà (id lẻ), khách hàng chẵn có thêm địa chỉ công ty (id chẵn).
INSERT INTO addresses
SELECT 2 * c.i - 2 + k.i
     , c.i
     , CASE k.i WHEN 1 THEN 'home' ELSE 'work' END
     , (c.i * 7 + k.i) || ' Main Street'
     , json_extract('["Ha Noi", "Ho Chi Minh", "Da Nang", "Tokyo", "Berlin"]', '$[' || (c.i % 5) || ']')
FROM _seq c
JOIN _seq k ON k.i <= 2
WHERE c.i <= 200 AND (k.i = 1 OR c.i % 2 = 0);

-- Đơn đã giao có một lần giao; vài lần giao không còn địa chỉ (như sau ON DELETE SET NULL).
INSERT INTO shipments
SELECT id
     , id
     , CASE WHEN id % 10 <> 2 THEN 2 * customer_id - 1 END
     , json_extract('["DHL", "FedEx", "VNPost"]', '$[' || (id % 3) || ']')
     , datetime(ordered_at, '+1 day')
FROM orders
WHERE status = 'shipped';

INSERT INTO departments (id, parent_id, name) VALUES
    (1, NULL, 'Head office'), (2, 1, 'Sales'), (3, 1, 'Operations')
  , (4, 2, 'Online sales'), (5, 3, 'Warehouse'), (6, 3, 'Support');

INSERT INTO employees
SELECT i
     , 1 + i % 6
     , CASE WHEN i > 1 THEN max(1, i / 4) END
     , 'Employee ' || i
     , 'employee' || i || '@example.com'
     , date('2020-01-01', '+' || (i * 30) || ' days')
FROM _seq WHERE i <= 40 ORDER BY i;

-- Trưởng phòng là một nhân viên của chính phòng đó.
UPDATE departments SET head_employee_id = CASE WHEN id = 1 THEN 6 ELSE id - 1 END;

INSERT INTO warehouses VALUES (1, 'SGN', 'Ho Chi Minh'), (2, 'HAN', 'Ha Noi'), (3, 'DAD', 'Da Nang');

-- Không phải kho nào cũng có mọi sản phẩm.
INSERT INTO inventory
SELECT w.i, p.i, p.i * w.i * 13 % 200
FROM _seq w
JOIN _seq p ON p.i <= 50
WHERE w.i <= 3 AND (p.i + w.i) % 5 <> 0;

-- 4 lần nhập/xuất cho mỗi dòng tồn kho; vài lần không ghi nhân viên.
INSERT INTO stock_movements
SELECT row_number() OVER (ORDER BY v.warehouse_id, v.product_id, k.i)
     , v.warehouse_id
     , v.product_id
     , CASE WHEN (v.product_id + k.i) % 10 <> 0 THEN 1 + v.product_id * k.i % 40 END
     , CASE WHEN k.i % 2 = 1 THEN 10 * k.i ELSE -3 * k.i END
     , datetime('2025-03-01', '+' || ((v.product_id * 4 + k.i) * 5) || ' hours')
FROM inventory v
JOIN _seq k ON k.i <= 4;

INSERT INTO reviews
SELECT i
     , 1 + i * 3 % 50
     , CASE WHEN i % 9 <> 0 THEN 1 + i * 11 % 200 END
     , 1 + i % 5
     , CASE WHEN i % 4 <> 0 THEN 'Review ' || i END
     , datetime('2025-07-01', '+' || (i * 7) || ' hours')
FROM _seq WHERE i <= 300;

-- Lịch sử trạng thái suy từ trạng thái hiện tại của đơn hàng.
INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, changed_at)
SELECT row_number() OVER (ORDER BY h.order_id, h.changed_at), h.order_id, h.old_status, h.new_status, h.changed_by, h.changed_at
FROM (
    SELECT id AS order_id, NULL AS old_status, 'new' AS new_status, NULL AS changed_by, ordered_at AS changed_at FROM orders
    UNION ALL
    SELECT id, 'new', 'paid', 1 + id % 40, datetime(ordered_at, '+1 hour') FROM orders WHERE status IN ('paid', 'shipped')
    UNION ALL
    SELECT id, 'paid', 'shipped', 1 + id % 40, datetime(ordered_at, '+1 day') FROM orders WHERE status = 'shipped'
    UNION ALL
    SELECT id, 'new', 'cancelled', NULL, datetime(ordered_at, '+2 hours') FROM orders WHERE status = 'cancelled'
) h;

DROP TABLE _seq;

CREATE VIEW v_order_summary AS
SELECT o.id
     , c.name AS customer
     , o.status
     , o.ordered_at
     , count(oi.product_id) AS items
     , o.total
FROM orders o
JOIN customers c ON c.id = o.customer_id
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id, c.name, o.status, o.ordered_at, o.total;

CREATE VIEW v_product_stock AS
SELECT p.id
     , p.sku
     , p.name
     , (SELECT count(*) FROM product_categories pc WHERE pc.product_id = p.id) AS categories
     , coalesce((SELECT sum(i.qty) FROM inventory i WHERE i.product_id = p.id), 0) AS stock_total
     , (SELECT round(avg(r.rating), 2) FROM reviews r WHERE r.product_id = p.id) AS avg_rating
FROM products p;

CREATE VIEW v_employees AS
SELECT e.id
     , e.name
     , d.name AS department
     , m.name AS manager
     , h.name AS department_head
FROM employees e
JOIN departments d ON d.id = e.department_id
LEFT JOIN employees m ON m.id = e.manager_id
LEFT JOIN employees h ON h.id = d.head_employee_id;

COMMIT;
