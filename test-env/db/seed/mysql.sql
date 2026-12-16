-- Dữ liệu mẫu cho MySQL 8.4 và MariaDB 11.4 (database demo), nạp bằng `sh scripts/test-env.sh seed`.
-- Cùng cấu trúc với mọi database SQL: customers, products, orders, order_items, events (10.000 hàng để kiểm tra phân trang)
-- và view v_order_summary, cùng các bảng quan hệ ở cuối file (README.txt mục 7a). Các giá trị được tạo có thể lặp lại và không phải dữ liệu thật.
CREATE DATABASE demo CHARACTER SET utf8mb4;
USE demo;

CREATE TABLE customers (
    id         INT PRIMARY KEY
  , name       VARCHAR(100) NOT NULL
  , email      VARCHAR(150) NOT NULL UNIQUE
  , country    CHAR(2)      NOT NULL
  , is_active  BOOLEAN      NOT NULL
  , note       TEXT         NULL
  , created_at DATETIME     NOT NULL
);

CREATE TABLE products (
    id        INT PRIMARY KEY
  , sku       VARCHAR(20)   NOT NULL UNIQUE
  , name      VARCHAR(100)  NOT NULL
  , price     DECIMAL(10,2) NOT NULL
  , stock     INT           NOT NULL
  , attrs     JSON          NULL
  , thumbnail VARBINARY(16) NULL
);

CREATE TABLE orders (
    id          INT PRIMARY KEY
  , customer_id INT           NOT NULL
  , status      VARCHAR(20)   NOT NULL
  , ordered_at  DATETIME      NOT NULL
  , total       DECIMAL(12,2) NOT NULL DEFAULT 0
  , FOREIGN KEY (customer_id) REFERENCES customers (id)
);

CREATE TABLE order_items (
    order_id   INT           NOT NULL
  , product_id INT           NOT NULL
  , qty        INT           NOT NULL
  , unit_price DECIMAL(10,2) NOT NULL
  , PRIMARY KEY (order_id, product_id)
  , FOREIGN KEY (order_id) REFERENCES orders (id)
  , FOREIGN KEY (product_id) REFERENCES products (id)
);

CREATE TABLE events (
    id         BIGINT PRIMARY KEY
  , kind       VARCHAR(20)  NOT NULL
  , payload    VARCHAR(200) NOT NULL
  , created_at DATETIME     NOT NULL
);

-- Các số 1..10000 (không dùng CTE đệ quy: MySQL giới hạn đệ quy ở 1000 và MariaDB không có cte_max_recursion_depth).
CREATE TABLE _digits (v INT);
INSERT INTO _digits VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9);
CREATE TABLE _seq (i INT PRIMARY KEY);
INSERT INTO _seq
SELECT a.v + b.v * 10 + c.v * 100 + d.v * 1000 + 1
FROM _digits a, _digits b, _digits c, _digits d;

INSERT INTO customers
SELECT i
     , CONCAT('Customer ', i)
     , CONCAT('customer', i, '@example.com')
     , ELT(1 + i % 6, 'VN', 'US', 'JP', 'DE', 'FR', 'GB')
     , i % 7 <> 0
     , CASE WHEN i % 5 = 0 THEN CONCAT('Note for customer ', i) END
     , TIMESTAMP('2025-01-01') + INTERVAL i * 13 HOUR
FROM _seq WHERE i <= 200;

INSERT INTO products
SELECT i
     , CONCAT('SKU-', LPAD(i, 4, '0'))
     , CONCAT('Product ', i)
     , 5 + i * 37 % 500 + (i % 100) / 100
     , i * 7 % 120
     , CASE WHEN i % 4 <> 0 THEN JSON_OBJECT('color', ELT(1 + i % 3, 'red', 'green', 'blue'), 'weightKg', i / 10) END
     , UNHEX(LPAD(HEX(i), 8, '0'))
FROM _seq WHERE i <= 50;

INSERT INTO orders (id, customer_id, status, ordered_at)
SELECT i
     , 1 + i * 7 % 200
     , ELT(1 + i % 4, 'new', 'paid', 'shipped', 'cancelled')
     , TIMESTAMP('2025-06-01') + INTERVAL i * 3 HOUR
FROM _seq WHERE i <= 2000;

-- Mỗi đơn hàng có từ 1 đến 3 sản phẩm khác nhau.
INSERT INTO order_items
SELECT o.i, p.id, 1 + (o.i + k.i) % 5, p.price
FROM _seq o
JOIN _seq k ON k.i <= 1 + o.i % 3
JOIN products p ON p.id = 1 + (o.i + k.i * 17) % 50
WHERE o.i <= 2000;

UPDATE orders o SET total = (SELECT SUM(qty * unit_price) FROM order_items WHERE order_id = o.id);

INSERT INTO events
SELECT i
     , ELT(1 + i % 5, 'login', 'logout', 'view', 'click', 'purchase')
     , CONCAT('{"seq":', i, '}')
     , TIMESTAMP('2025-01-01') + INTERVAL i MINUTE
FROM _seq;

-- ---------------------------------------------------------------- Quan hệ mở rộng (cùng cấu trúc với postgres.sql)
-- 1-1, 1-n, n-n, tự tham chiếu, vòng khoá ngoại departments <-> employees, khoá ngoại kép, ON DELETE CASCADE/SET NULL/RESTRICT.
-- MySQL/MariaDB không có schema trong database nên order_status_history (ở PostgreSQL/SQL Server là audit.*) nằm trong demo.
-- Khoá ngoại viết ở mức bảng vì MySQL bỏ qua REFERENCES đặt cạnh cột.
CREATE TABLE categories (
    id        INT PRIMARY KEY
  , parent_id INT         NULL
  , name      VARCHAR(50) NOT NULL
  , FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE CASCADE
);

CREATE TABLE product_categories (
    product_id  INT NOT NULL
  , category_id INT NOT NULL
  , PRIMARY KEY (product_id, category_id)
  , FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
  , FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE CASCADE
);

CREATE TABLE customer_profiles (
    customer_id INT PRIMARY KEY
  , birthday    DATE        NOT NULL
  , phone       VARCHAR(20) NULL
  , FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
);

CREATE TABLE addresses (
    id          INT PRIMARY KEY
  , customer_id INT          NOT NULL
  , kind        VARCHAR(10)  NOT NULL CHECK (kind IN ('home', 'work'))
  , line1       VARCHAR(100) NOT NULL
  , city        VARCHAR(50)  NOT NULL
  , FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE
);

CREATE TABLE shipments (
    id         INT PRIMARY KEY
  , order_id   INT         NOT NULL UNIQUE
  , address_id INT         NULL
  , carrier    VARCHAR(20) NOT NULL
  , shipped_at DATETIME    NOT NULL
  , FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
  , FOREIGN KEY (address_id) REFERENCES addresses (id) ON DELETE SET NULL
);

CREATE TABLE departments (
    id               INT PRIMARY KEY
  , parent_id        INT         NULL
  , name             VARCHAR(50) NOT NULL
  , head_employee_id INT         NULL -- khoá ngoại tới employees thêm sau (vòng)
  , FOREIGN KEY (parent_id) REFERENCES departments (id) ON DELETE RESTRICT
);

CREATE TABLE employees (
    id            INT PRIMARY KEY
  , department_id INT          NOT NULL
  , manager_id    INT          NULL
  , name          VARCHAR(100) NOT NULL
  , email         VARCHAR(150) NOT NULL UNIQUE
  , hired_on      DATE         NOT NULL
  , FOREIGN KEY (department_id) REFERENCES departments (id) ON DELETE RESTRICT
  , FOREIGN KEY (manager_id) REFERENCES employees (id) ON DELETE SET NULL
);

ALTER TABLE departments ADD CONSTRAINT departments_head_employee_id_fkey
    FOREIGN KEY (head_employee_id) REFERENCES employees (id) ON DELETE SET NULL;

CREATE TABLE warehouses (
    id   INT PRIMARY KEY
  , code VARCHAR(10) NOT NULL UNIQUE
  , city VARCHAR(50) NOT NULL
);

CREATE TABLE inventory (
    warehouse_id INT NOT NULL
  , product_id   INT NOT NULL
  , qty          INT NOT NULL CHECK (qty >= 0)
  , PRIMARY KEY (warehouse_id, product_id)
  , FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE CASCADE
  , FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT
);

CREATE TABLE stock_movements (
    id           INT PRIMARY KEY
  , warehouse_id INT      NOT NULL
  , product_id   INT      NOT NULL
  , employee_id  INT      NULL
  , qty_change   INT      NOT NULL
  , moved_at     DATETIME NOT NULL
  , FOREIGN KEY (warehouse_id, product_id) REFERENCES inventory (warehouse_id, product_id) ON DELETE CASCADE
  , FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE SET NULL
);

CREATE TABLE reviews (
    id          INT PRIMARY KEY
  , product_id  INT      NOT NULL
  , customer_id INT      NULL
  , rating      SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5)
  , body        TEXT     NULL
  , created_at  DATETIME NOT NULL
  , FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
  , FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE SET NULL
);

CREATE TABLE order_status_history (
    id         INT PRIMARY KEY
  , order_id   INT         NOT NULL
  , old_status VARCHAR(20) NULL
  , new_status VARCHAR(20) NOT NULL
  , changed_by INT         NULL
  , changed_at DATETIME    NOT NULL
  , FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
  , FOREIGN KEY (changed_by) REFERENCES employees (id) ON DELETE SET NULL
);

-- Cây danh mục: 1-4 gốc, 5-12 con của gốc, 13-20 cháu (ORDER BY để cha được chèn trước con).
INSERT INTO categories
SELECT i, CASE WHEN i <= 4 THEN NULL WHEN i <= 12 THEN 1 + (i - 5) % 4 ELSE i - 8 END, CONCAT('Category ', i)
FROM _seq WHERE i <= 20 ORDER BY i;

-- Mỗi sản phẩm thuộc 1 danh mục con hoặc cháu, sản phẩm chia hết cho 3 thuộc thêm 1 danh mục gốc.
INSERT INTO product_categories
SELECT i, 5 + i % 16 FROM _seq WHERE i <= 50
UNION ALL
SELECT i, 1 + i % 4 FROM _seq WHERE i <= 50 AND i % 3 = 0;

-- 1-1 tuỳ chọn: khách hàng chia hết cho 3 không có hồ sơ.
INSERT INTO customer_profiles
SELECT i, DATE '1970-01-01' + INTERVAL i * 97 DAY, CASE WHEN i % 4 <> 0 THEN CONCAT('+84-90-', LPAD(i, 4, '0')) END
FROM _seq
WHERE i <= 200 AND i % 3 <> 0;

-- Mọi khách hàng có địa chỉ nhà (id lẻ), khách hàng chẵn có thêm địa chỉ công ty (id chẵn).
INSERT INTO addresses
SELECT 2 * c.i - 2 + k.i
     , c.i
     , CASE k.i WHEN 1 THEN 'home' ELSE 'work' END
     , CONCAT(c.i * 7 + k.i, ' Main Street')
     , ELT(1 + c.i % 5, 'Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Tokyo', 'Berlin')
FROM _seq c
JOIN _seq k ON k.i <= 2
WHERE c.i <= 200 AND (k.i = 1 OR c.i % 2 = 0);

-- Đơn đã giao có một lần giao; vài lần giao không còn địa chỉ (như sau ON DELETE SET NULL).
INSERT INTO shipments
SELECT id
     , id
     , CASE WHEN id % 10 <> 2 THEN 2 * customer_id - 1 END
     , ELT(1 + id % 3, 'DHL', 'FedEx', 'VNPost')
     , ordered_at + INTERVAL 1 DAY
FROM orders
WHERE status = 'shipped';

INSERT INTO departments (id, parent_id, name) VALUES
    (1, NULL, 'Head office'), (2, 1, 'Sales'), (3, 1, 'Operations')
  , (4, 2, 'Online sales'), (5, 3, 'Warehouse'), (6, 3, 'Support');

INSERT INTO employees
SELECT i
     , 1 + i % 6
     , CASE WHEN i > 1 THEN GREATEST(1, i DIV 4) END
     , CONCAT('Employee ', i)
     , CONCAT('employee', i, '@example.com')
     , DATE '2020-01-01' + INTERVAL i * 30 DAY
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
SELECT ROW_NUMBER() OVER (ORDER BY v.warehouse_id, v.product_id, k.i)
     , v.warehouse_id
     , v.product_id
     , CASE WHEN (v.product_id + k.i) % 10 <> 0 THEN 1 + v.product_id * k.i % 40 END
     , CASE WHEN k.i % 2 = 1 THEN 10 * k.i ELSE -3 * k.i END
     , TIMESTAMP('2025-03-01') + INTERVAL (v.product_id * 4 + k.i) * 5 HOUR
FROM inventory v
JOIN _seq k ON k.i <= 4;

INSERT INTO reviews
SELECT i
     , 1 + i * 3 % 50
     , CASE WHEN i % 9 <> 0 THEN 1 + i * 11 % 200 END
     , 1 + i % 5
     , CASE WHEN i % 4 <> 0 THEN CONCAT('Review ', i) END
     , TIMESTAMP('2025-07-01') + INTERVAL i * 7 HOUR
FROM _seq WHERE i <= 300;

-- Lịch sử trạng thái suy từ trạng thái hiện tại của đơn hàng.
INSERT INTO order_status_history (id, order_id, old_status, new_status, changed_by, changed_at)
SELECT ROW_NUMBER() OVER (ORDER BY h.order_id, h.changed_at), h.order_id, h.old_status, h.new_status, h.changed_by, h.changed_at
FROM (
    SELECT id AS order_id, NULL AS old_status, 'new' AS new_status, NULL AS changed_by, ordered_at AS changed_at FROM orders
    UNION ALL
    SELECT id, 'new', 'paid', 1 + id % 40, ordered_at + INTERVAL 1 HOUR FROM orders WHERE status IN ('paid', 'shipped')
    UNION ALL
    SELECT id, 'paid', 'shipped', 1 + id % 40, ordered_at + INTERVAL 1 DAY FROM orders WHERE status = 'shipped'
    UNION ALL
    SELECT id, 'new', 'cancelled', NULL, ordered_at + INTERVAL 2 HOUR FROM orders WHERE status = 'cancelled'
) h;

DROP TABLE _seq;
DROP TABLE _digits;

CREATE VIEW v_order_summary AS
SELECT o.id
     , c.name AS customer
     , o.status
     , o.ordered_at
     , COUNT(oi.product_id) AS items
     , o.total
FROM orders o
JOIN customers c ON c.id = o.customer_id
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY o.id, c.name, o.status, o.ordered_at, o.total;

CREATE VIEW v_product_stock AS
SELECT p.id
     , p.sku
     , p.name
     , (SELECT COUNT(*) FROM product_categories pc WHERE pc.product_id = p.id) AS categories
     , COALESCE((SELECT SUM(i.qty) FROM inventory i WHERE i.product_id = p.id), 0) AS stock_total
     , (SELECT ROUND(AVG(r.rating), 2) FROM reviews r WHERE r.product_id = p.id) AS avg_rating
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
