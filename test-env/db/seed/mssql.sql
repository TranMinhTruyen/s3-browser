-- Dữ liệu mẫu cho SQL Server 2022 (database demo), nạp bằng `sh scripts/test-env.sh seed` qua sqlcmd.
-- Cùng cấu trúc với mysql.sql; các giá trị được tạo có thể lặp lại và không phải dữ liệu thật.
CREATE DATABASE demo;
GO
USE demo;
GO

CREATE TABLE customers (
    id         INT PRIMARY KEY
  , name       NVARCHAR(100) NOT NULL
  , email      NVARCHAR(150) NOT NULL UNIQUE
  , country    CHAR(2)       NOT NULL
  , is_active  BIT           NOT NULL
  , note       NVARCHAR(MAX) NULL
  , created_at DATETIME2(0)  NOT NULL
);

CREATE TABLE products (
    id        INT PRIMARY KEY
  , sku       VARCHAR(20)   NOT NULL UNIQUE
  , name      NVARCHAR(100) NOT NULL
  , price     DECIMAL(10,2) NOT NULL
  , stock     INT           NOT NULL
  , attrs     NVARCHAR(MAX) NULL CHECK (attrs IS NULL OR ISJSON(attrs) = 1)
  , thumbnail VARBINARY(16) NULL
);

CREATE TABLE orders (
    id          INT PRIMARY KEY
  , customer_id INT           NOT NULL REFERENCES customers (id)
  , status      VARCHAR(20)   NOT NULL
  , ordered_at  DATETIME2(0)  NOT NULL
  , total       DECIMAL(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX orders_customer_id_idx ON orders (customer_id);

CREATE TABLE order_items (
    order_id   INT           NOT NULL REFERENCES orders (id)
  , product_id INT           NOT NULL REFERENCES products (id)
  , qty        INT           NOT NULL
  , unit_price DECIMAL(10,2) NOT NULL
  , PRIMARY KEY (order_id, product_id)
);

CREATE TABLE events (
    id         BIGINT PRIMARY KEY
  , kind       VARCHAR(20)       NOT NULL
  , payload    NVARCHAR(200)     NOT NULL
  , created_at DATETIMEOFFSET(0) NOT NULL
);

-- Các số 1..10000 (bảng tạm của phiên, được giữ lại qua các batch GO bên dưới).
CREATE TABLE #seq (i INT PRIMARY KEY);
WITH d AS (SELECT v FROM (VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9)) t (v))
INSERT INTO #seq
SELECT a.v + b.v * 10 + c.v * 100 + e.v * 1000 + 1
FROM d a CROSS JOIN d b CROSS JOIN d c CROSS JOIN d e;

INSERT INTO customers
SELECT i
     , CONCAT('Customer ', i)
     , CONCAT('customer', i, '@example.com')
     , CHOOSE(1 + i % 6, 'VN', 'US', 'JP', 'DE', 'FR', 'GB')
     , CASE WHEN i % 7 <> 0 THEN 1 ELSE 0 END
     , CASE WHEN i % 5 = 0 THEN CONCAT('Note for customer ', i) END
     , DATEADD(HOUR, i * 13, '2025-01-01')
FROM #seq WHERE i <= 200;

INSERT INTO products
SELECT i
     , CONCAT('SKU-', RIGHT(CONCAT('0000', i), 4))
     , CONCAT('Product ', i)
     , 5 + i * 37 % 500 + (i % 100) / 100.0
     , i * 7 % 120
     , CASE WHEN i % 4 <> 0
         THEN CONCAT('{"color":"', CHOOSE(1 + i % 3, 'red', 'green', 'blue'), '","weightKg":'
                   , CAST(i / 10.0 AS DECIMAL(5,1)), '}')
       END
     , CAST(i AS VARBINARY(4))
FROM #seq WHERE i <= 50;

INSERT INTO orders (id, customer_id, status, ordered_at)
SELECT i
     , 1 + i * 7 % 200
     , CHOOSE(1 + i % 4, 'new', 'paid', 'shipped', 'cancelled')
     , DATEADD(HOUR, i * 3, '2025-06-01')
FROM #seq WHERE i <= 2000;

-- Mỗi đơn hàng có từ 1 đến 3 sản phẩm khác nhau.
INSERT INTO order_items
SELECT o.i, p.id, 1 + (o.i + k.i) % 5, p.price
FROM #seq o
JOIN #seq k ON k.i <= 1 + o.i % 3
JOIN products p ON p.id = 1 + (o.i + k.i * 17) % 50
WHERE o.i <= 2000;

UPDATE o
SET total = s.total
FROM orders o
JOIN (SELECT order_id, SUM(qty * unit_price) AS total FROM order_items GROUP BY order_id) s ON s.order_id = o.id;

INSERT INTO events
SELECT i
     , CHOOSE(1 + i % 5, 'login', 'logout', 'view', 'click', 'purchase')
     , CONCAT('{"seq":', i, '}')
     , DATEADD(MINUTE, i, CAST('2025-01-01 00:00:00 +00:00' AS DATETIMEOFFSET(0)))
FROM #seq;

GO

-- ---------------------------------------------------------------- Quan hệ mở rộng (cùng cấu trúc với postgres.sql)
-- SQL Server không cho ON DELETE CASCADE/SET NULL trên khoá ngoại tự tham chiếu hay tạo vòng/nhiều đường cascade,
-- nên categories.parent_id, departments.parent_id, employees.manager_id dùng NO ACTION; RESTRICT ở DB khác là NO ACTION.
-- CREATE SCHEMA phải là câu lệnh duy nhất trong batch.
CREATE SCHEMA audit;
GO

CREATE TABLE categories (
    id        INT PRIMARY KEY
  , parent_id INT           NULL REFERENCES categories (id)
  , name      NVARCHAR(50)  NOT NULL
);

CREATE TABLE product_categories (
    product_id  INT NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , category_id INT NOT NULL REFERENCES categories (id) ON DELETE CASCADE
  , PRIMARY KEY (product_id, category_id)
);
CREATE INDEX product_categories_category_id_idx ON product_categories (category_id);

CREATE TABLE customer_profiles (
    customer_id INT PRIMARY KEY REFERENCES customers (id) ON DELETE CASCADE
  , birthday    DATE        NOT NULL
  , phone       VARCHAR(20) NULL
);

CREATE TABLE addresses (
    id          INT PRIMARY KEY
  , customer_id INT           NOT NULL REFERENCES customers (id) ON DELETE CASCADE
  , kind        VARCHAR(10)   NOT NULL CHECK (kind IN ('home', 'work'))
  , line1       NVARCHAR(100) NOT NULL
  , city        NVARCHAR(50)  NOT NULL
);
CREATE INDEX addresses_customer_id_idx ON addresses (customer_id);

CREATE TABLE shipments (
    id         INT PRIMARY KEY
  , order_id   INT          NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE
  , address_id INT          NULL REFERENCES addresses (id) ON DELETE SET NULL
  , carrier    VARCHAR(20)  NOT NULL
  , shipped_at DATETIME2(0) NOT NULL
);

CREATE TABLE departments (
    id               INT PRIMARY KEY
  , parent_id        INT          NULL REFERENCES departments (id)
  , name             NVARCHAR(50) NOT NULL
  , head_employee_id INT          NULL -- khoá ngoại tới employees thêm sau (vòng)
);

CREATE TABLE employees (
    id            INT PRIMARY KEY
  , department_id INT           NOT NULL REFERENCES departments (id)
  , manager_id    INT           NULL REFERENCES employees (id)
  , name          NVARCHAR(100) NOT NULL
  , email         NVARCHAR(150) NOT NULL UNIQUE
  , hired_on      DATE          NOT NULL
);
CREATE INDEX employees_department_id_idx ON employees (department_id);
CREATE INDEX employees_manager_id_idx ON employees (manager_id);

ALTER TABLE departments ADD CONSTRAINT departments_head_employee_id_fkey
    FOREIGN KEY (head_employee_id) REFERENCES employees (id) ON DELETE SET NULL;

CREATE TABLE warehouses (
    id   INT PRIMARY KEY
  , code VARCHAR(10)  NOT NULL UNIQUE
  , city NVARCHAR(50) NOT NULL
);

CREATE TABLE inventory (
    warehouse_id INT NOT NULL REFERENCES warehouses (id) ON DELETE CASCADE
  , product_id   INT NOT NULL REFERENCES products (id)
  , qty          INT NOT NULL CHECK (qty >= 0)
  , PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE stock_movements (
    id           INT PRIMARY KEY
  , warehouse_id INT          NOT NULL
  , product_id   INT          NOT NULL
  , employee_id  INT          NULL REFERENCES employees (id) ON DELETE SET NULL
  , qty_change   INT          NOT NULL
  , moved_at     DATETIME2(0) NOT NULL
  , FOREIGN KEY (warehouse_id, product_id) REFERENCES inventory (warehouse_id, product_id) ON DELETE CASCADE
);

CREATE TABLE reviews (
    id          INT PRIMARY KEY
  , product_id  INT           NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , customer_id INT           NULL REFERENCES customers (id) ON DELETE SET NULL
  , rating      SMALLINT      NOT NULL CHECK (rating BETWEEN 1 AND 5)
  , body        NVARCHAR(MAX) NULL
  , created_at  DATETIME2(0)  NOT NULL
);

CREATE TABLE audit.order_status_history (
    id         INT PRIMARY KEY
  , order_id   INT          NOT NULL REFERENCES orders (id) ON DELETE CASCADE
  , old_status VARCHAR(20)  NULL
  , new_status VARCHAR(20)  NOT NULL
  , changed_by INT          NULL REFERENCES employees (id) ON DELETE SET NULL
  , changed_at DATETIME2(0) NOT NULL
);

-- Cây danh mục: 1-4 gốc, 5-12 con của gốc, 13-20 cháu.
INSERT INTO categories
SELECT i, CASE WHEN i <= 4 THEN NULL WHEN i <= 12 THEN 1 + (i - 5) % 4 ELSE i - 8 END, CONCAT('Category ', i)
FROM #seq WHERE i <= 20;

-- Mỗi sản phẩm thuộc 1 danh mục con hoặc cháu, sản phẩm chia hết cho 3 thuộc thêm 1 danh mục gốc.
INSERT INTO product_categories
SELECT i, 5 + i % 16 FROM #seq WHERE i <= 50
UNION ALL
SELECT i, 1 + i % 4 FROM #seq WHERE i <= 50 AND i % 3 = 0;

-- 1-1 tuỳ chọn: khách hàng chia hết cho 3 không có hồ sơ.
INSERT INTO customer_profiles
SELECT i, DATEADD(DAY, i * 97, CAST('1970-01-01' AS DATE)), CASE WHEN i % 4 <> 0 THEN CONCAT('+84-90-', RIGHT(CONCAT('000', i), 4)) END
FROM #seq
WHERE i <= 200 AND i % 3 <> 0;

-- Mọi khách hàng có địa chỉ nhà (id lẻ), khách hàng chẵn có thêm địa chỉ công ty (id chẵn).
INSERT INTO addresses
SELECT 2 * c.i - 2 + k.i
     , c.i
     , CASE k.i WHEN 1 THEN 'home' ELSE 'work' END
     , CONCAT(c.i * 7 + k.i, ' Main Street')
     , CHOOSE(1 + c.i % 5, 'Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Tokyo', 'Berlin')
FROM #seq c
JOIN #seq k ON k.i <= 2
WHERE c.i <= 200 AND (k.i = 1 OR c.i % 2 = 0);

-- Đơn đã giao có một lần giao; vài lần giao không còn địa chỉ (như sau ON DELETE SET NULL).
INSERT INTO shipments
SELECT id
     , id
     , CASE WHEN id % 10 <> 2 THEN 2 * customer_id - 1 END
     , CHOOSE(1 + id % 3, 'DHL', 'FedEx', 'VNPost')
     , DATEADD(DAY, 1, ordered_at)
FROM orders
WHERE status = 'shipped';

INSERT INTO departments (id, parent_id, name) VALUES
    (1, NULL, 'Head office'), (2, 1, 'Sales'), (3, 1, 'Operations')
  , (4, 2, 'Online sales'), (5, 3, 'Warehouse'), (6, 3, 'Support');

INSERT INTO employees
SELECT i
     , 1 + i % 6
     , CASE WHEN i > 1 THEN GREATEST(1, i / 4) END
     , CONCAT('Employee ', i)
     , CONCAT('employee', i, '@example.com')
     , DATEADD(DAY, i * 30, CAST('2020-01-01' AS DATE))
FROM #seq WHERE i <= 40;

-- Trưởng phòng là một nhân viên của chính phòng đó.
UPDATE departments SET head_employee_id = CASE WHEN id = 1 THEN 6 ELSE id - 1 END;

INSERT INTO warehouses VALUES (1, 'SGN', 'Ho Chi Minh'), (2, 'HAN', 'Ha Noi'), (3, 'DAD', 'Da Nang');

-- Không phải kho nào cũng có mọi sản phẩm.
INSERT INTO inventory
SELECT w.i, p.i, p.i * w.i * 13 % 200
FROM #seq w
JOIN #seq p ON p.i <= 50
WHERE w.i <= 3 AND (p.i + w.i) % 5 <> 0;

-- 4 lần nhập/xuất cho mỗi dòng tồn kho; vài lần không ghi nhân viên.
INSERT INTO stock_movements
SELECT ROW_NUMBER() OVER (ORDER BY v.warehouse_id, v.product_id, k.i)
     , v.warehouse_id
     , v.product_id
     , CASE WHEN (v.product_id + k.i) % 10 <> 0 THEN 1 + v.product_id * k.i % 40 END
     , CASE WHEN k.i % 2 = 1 THEN 10 * k.i ELSE -3 * k.i END
     , DATEADD(HOUR, (v.product_id * 4 + k.i) * 5, CAST('2025-03-01' AS DATETIME2(0)))
FROM inventory v
JOIN #seq k ON k.i <= 4;

INSERT INTO reviews
SELECT i
     , 1 + i * 3 % 50
     , CASE WHEN i % 9 <> 0 THEN 1 + i * 11 % 200 END
     , 1 + i % 5
     , CASE WHEN i % 4 <> 0 THEN CONCAT('Review ', i) END
     , DATEADD(HOUR, i * 7, CAST('2025-07-01' AS DATETIME2(0)))
FROM #seq WHERE i <= 300;

-- Lịch sử trạng thái suy từ trạng thái hiện tại của đơn hàng.
INSERT INTO audit.order_status_history (id, order_id, old_status, new_status, changed_by, changed_at)
SELECT ROW_NUMBER() OVER (ORDER BY h.order_id, h.changed_at), h.order_id, h.old_status, h.new_status, h.changed_by, h.changed_at
FROM (
    SELECT id AS order_id, CAST(NULL AS VARCHAR(20)) AS old_status, 'new' AS new_status, CAST(NULL AS INT) AS changed_by, ordered_at AS changed_at FROM orders
    UNION ALL
    SELECT id, 'new', 'paid', 1 + id % 40, DATEADD(HOUR, 1, ordered_at) FROM orders WHERE status IN ('paid', 'shipped')
    UNION ALL
    SELECT id, 'paid', 'shipped', 1 + id % 40, DATEADD(DAY, 1, ordered_at) FROM orders WHERE status = 'shipped'
    UNION ALL
    SELECT id, 'new', 'cancelled', NULL, DATEADD(HOUR, 2, ordered_at) FROM orders WHERE status = 'cancelled'
) h;

DROP TABLE #seq;
GO

-- CREATE VIEW phải là câu lệnh duy nhất trong batch.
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
GO

CREATE VIEW v_product_stock AS
SELECT p.id
     , p.sku
     , p.name
     , (SELECT COUNT(*) FROM product_categories pc WHERE pc.product_id = p.id) AS categories
     , COALESCE((SELECT SUM(i.qty) FROM inventory i WHERE i.product_id = p.id), 0) AS stock_total
     -- AVG của cột số nguyên trả số nguyên nên đổi sang DECIMAL trước.
     , (SELECT CAST(AVG(CAST(r.rating AS DECIMAL(5,2))) AS DECIMAL(5,2)) FROM reviews r WHERE r.product_id = p.id) AS avg_rating
FROM products p;
GO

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
GO
