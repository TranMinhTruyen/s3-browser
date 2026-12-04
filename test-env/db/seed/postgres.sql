-- Dữ liệu mẫu cho PostgreSQL (database demo được script tạo), nạp bằng `sh scripts/test-env.sh seed`.
-- Cùng cấu trúc với mysql.sql; các giá trị được tạo có thể lặp lại và không phải dữ liệu thật.
CREATE TABLE customers (
    id         int PRIMARY KEY
  , name       varchar(100) NOT NULL
  , email      varchar(150) NOT NULL UNIQUE
  , country    char(2)      NOT NULL
  , is_active  boolean      NOT NULL
  , note       text
  , created_at timestamp    NOT NULL
);

CREATE TABLE products (
    id        int PRIMARY KEY
  , sku       varchar(20)   NOT NULL UNIQUE
  , name      varchar(100)  NOT NULL
  , price     numeric(10,2) NOT NULL
  , stock     int           NOT NULL
  , attrs     jsonb
  , thumbnail bytea
);

CREATE TABLE orders (
    id          int PRIMARY KEY
  , customer_id int           NOT NULL REFERENCES customers (id)
  , status      varchar(20)   NOT NULL
  , ordered_at  timestamp     NOT NULL
  , total       numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX orders_customer_id_idx ON orders (customer_id);

CREATE TABLE order_items (
    order_id   int           NOT NULL REFERENCES orders (id)
  , product_id int           NOT NULL REFERENCES products (id)
  , qty        int           NOT NULL
  , unit_price numeric(10,2) NOT NULL
  , PRIMARY KEY (order_id, product_id)
);

CREATE TABLE events (
    id         bigint PRIMARY KEY
  , kind       varchar(20) NOT NULL
  , payload    jsonb       NOT NULL
  , created_at timestamptz NOT NULL
);

INSERT INTO customers
SELECT i
     , 'Customer ' || i
     , 'customer' || i || '@example.com'
     , (ARRAY['VN', 'US', 'JP', 'DE', 'FR', 'GB'])[1 + i % 6]
     , i % 7 <> 0
     , CASE WHEN i % 5 = 0 THEN 'Note for customer ' || i END
     , timestamp '2025-01-01' + i * interval '13 hours'
FROM generate_series(1, 200) i;

INSERT INTO products
SELECT i
     , 'SKU-' || lpad(i::text, 4, '0')
     , 'Product ' || i
     , 5 + i * 37 % 500 + (i % 100) / 100.0
     , i * 7 % 120
     , CASE WHEN i % 4 <> 0 THEN jsonb_build_object('color', (ARRAY['red', 'green', 'blue'])[1 + i % 3], 'weightKg', i / 10.0) END
     , int4send(i)
FROM generate_series(1, 50) i;

INSERT INTO orders (id, customer_id, status, ordered_at)
SELECT i
     , 1 + i * 7 % 200
     , (ARRAY['new', 'paid', 'shipped', 'cancelled'])[1 + i % 4]
     , timestamp '2025-06-01' + i * interval '3 hours'
FROM generate_series(1, 2000) i;

-- Mỗi đơn hàng có từ 1 đến 3 sản phẩm khác nhau.
INSERT INTO order_items
SELECT o, p.id, 1 + (o + k) % 5, p.price
FROM generate_series(1, 2000) o
CROSS JOIN generate_series(1, 3) k
JOIN products p ON p.id = 1 + (o + k * 17) % 50
WHERE k <= 1 + o % 3;

UPDATE orders o
SET total = s.total
FROM (SELECT order_id, sum(qty * unit_price) AS total FROM order_items GROUP BY order_id) s
WHERE s.order_id = o.id;

INSERT INTO events
SELECT i
     , (ARRAY['login', 'logout', 'view', 'click', 'purchase'])[1 + i % 5]
     , jsonb_build_object('seq', i)
     , timestamptz '2025-01-01 00:00:00+00' + i * interval '1 minute'
FROM generate_series(1, 10000) i;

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
GROUP BY o.id, c.name;

-- ---------------------------------------------------------------- Quan hệ mở rộng (cùng cấu trúc ở mọi DB SQL)
-- Đủ các kiểu quan hệ để thử cây object, khoá ngoại và sơ đồ quan hệ:
--   1-1: customer_profiles (khoá chính cũng là khoá ngoại), shipments.order_id UNIQUE
--   1-n: addresses; n-n: product_categories, inventory (bảng nối có thêm cột)
--   tự tham chiếu: categories (cây 3 tầng), departments.parent_id, employees.manager_id
--   vòng khoá ngoại: departments.head_employee_id <-> employees.department_id
--   khoá ngoại kép: stock_movements (warehouse_id, product_id) -> inventory
--   ON DELETE CASCADE / SET NULL / RESTRICT; schema khác: audit.order_status_history
--   view nối nhiều bảng: v_product_stock, v_employees
CREATE TABLE categories (
    id        int PRIMARY KEY
  , parent_id int         REFERENCES categories (id) ON DELETE CASCADE
  , name      varchar(50) NOT NULL
);

CREATE TABLE product_categories (
    product_id  int NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , category_id int NOT NULL REFERENCES categories (id) ON DELETE CASCADE
  , PRIMARY KEY (product_id, category_id)
);
CREATE INDEX product_categories_category_id_idx ON product_categories (category_id);

CREATE TABLE customer_profiles (
    customer_id int PRIMARY KEY REFERENCES customers (id) ON DELETE CASCADE
  , birthday    date        NOT NULL
  , phone       varchar(20)
);

CREATE TABLE addresses (
    id          int PRIMARY KEY
  , customer_id int          NOT NULL REFERENCES customers (id) ON DELETE CASCADE
  , kind        varchar(10)  NOT NULL CHECK (kind IN ('home', 'work'))
  , line1       varchar(100) NOT NULL
  , city        varchar(50)  NOT NULL
);
CREATE INDEX addresses_customer_id_idx ON addresses (customer_id);

CREATE TABLE shipments (
    id         int PRIMARY KEY
  , order_id   int         NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE
  , address_id int         REFERENCES addresses (id) ON DELETE SET NULL
  , carrier    varchar(20) NOT NULL
  , shipped_at timestamp   NOT NULL
);

CREATE TABLE departments (
    id               int PRIMARY KEY
  , parent_id        int         REFERENCES departments (id) ON DELETE RESTRICT
  , name             varchar(50) NOT NULL
  , head_employee_id int -- khoá ngoại tới employees thêm sau (vòng)
);

CREATE TABLE employees (
    id            int PRIMARY KEY
  , department_id int          NOT NULL REFERENCES departments (id) ON DELETE RESTRICT
  , manager_id    int          REFERENCES employees (id) ON DELETE SET NULL
  , name          varchar(100) NOT NULL
  , email         varchar(150) NOT NULL UNIQUE
  , hired_on      date         NOT NULL
);
CREATE INDEX employees_department_id_idx ON employees (department_id);
CREATE INDEX employees_manager_id_idx ON employees (manager_id);

ALTER TABLE departments ADD CONSTRAINT departments_head_employee_id_fkey
    FOREIGN KEY (head_employee_id) REFERENCES employees (id) ON DELETE SET NULL;

CREATE TABLE warehouses (
    id   int PRIMARY KEY
  , code varchar(10) NOT NULL UNIQUE
  , city varchar(50) NOT NULL
);

CREATE TABLE inventory (
    warehouse_id int NOT NULL REFERENCES warehouses (id) ON DELETE CASCADE
  , product_id   int NOT NULL REFERENCES products (id) ON DELETE RESTRICT
  , qty          int NOT NULL CHECK (qty >= 0)
  , PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE stock_movements (
    id           int PRIMARY KEY
  , warehouse_id int       NOT NULL
  , product_id   int       NOT NULL
  , employee_id  int       REFERENCES employees (id) ON DELETE SET NULL
  , qty_change   int       NOT NULL
  , moved_at     timestamp NOT NULL
  , FOREIGN KEY (warehouse_id, product_id) REFERENCES inventory (warehouse_id, product_id) ON DELETE CASCADE
);

CREATE TABLE reviews (
    id          int PRIMARY KEY
  , product_id  int       NOT NULL REFERENCES products (id) ON DELETE CASCADE
  , customer_id int       REFERENCES customers (id) ON DELETE SET NULL
  , rating      smallint  NOT NULL CHECK (rating BETWEEN 1 AND 5)
  , body        text
  , created_at  timestamp NOT NULL
);

CREATE SCHEMA audit;
CREATE TABLE audit.order_status_history (
    id         int PRIMARY KEY
  , order_id   int         NOT NULL REFERENCES orders (id) ON DELETE CASCADE
  , old_status varchar(20)
  , new_status varchar(20) NOT NULL
  , changed_by int         REFERENCES employees (id) ON DELETE SET NULL
  , changed_at timestamp   NOT NULL
);

-- Cây danh mục: 1-4 gốc, 5-12 con của gốc, 13-20 cháu.
INSERT INTO categories
SELECT i, CASE WHEN i <= 4 THEN NULL WHEN i <= 12 THEN 1 + (i - 5) % 4 ELSE i - 8 END, 'Category ' || i
FROM generate_series(1, 20) i;

-- Mỗi sản phẩm thuộc 1 danh mục con hoặc cháu, sản phẩm chia hết cho 3 thuộc thêm 1 danh mục gốc.
INSERT INTO product_categories
SELECT p, 5 + p % 16 FROM generate_series(1, 50) p
UNION ALL
SELECT p, 1 + p % 4 FROM generate_series(1, 50) p WHERE p % 3 = 0;

-- 1-1 tuỳ chọn: khách hàng chia hết cho 3 không có hồ sơ.
INSERT INTO customer_profiles
SELECT i, date '1970-01-01' + i * 97, CASE WHEN i % 4 <> 0 THEN '+84-90-' || lpad(i::text, 4, '0') END
FROM generate_series(1, 200) i
WHERE i % 3 <> 0;

-- Mọi khách hàng có địa chỉ nhà (id lẻ), khách hàng chẵn có thêm địa chỉ công ty (id chẵn).
INSERT INTO addresses
SELECT 2 * c - 2 + k
     , c
     , CASE k WHEN 1 THEN 'home' ELSE 'work' END
     , (c * 7 + k) || ' Main Street'
     , (ARRAY['Ha Noi', 'Ho Chi Minh', 'Da Nang', 'Tokyo', 'Berlin'])[1 + c % 5]
FROM generate_series(1, 200) c
CROSS JOIN generate_series(1, 2) k
WHERE k = 1 OR c % 2 = 0;

-- Đơn đã giao có một lần giao; vài lần giao không còn địa chỉ (như sau ON DELETE SET NULL).
INSERT INTO shipments
SELECT id
     , id
     , CASE WHEN id % 10 <> 2 THEN 2 * customer_id - 1 END
     , (ARRAY['DHL', 'FedEx', 'VNPost'])[1 + id % 3]
     , ordered_at + interval '1 day'
FROM orders
WHERE status = 'shipped';

INSERT INTO departments (id, parent_id, name) VALUES
    (1, NULL, 'Head office'), (2, 1, 'Sales'), (3, 1, 'Operations')
  , (4, 2, 'Online sales'), (5, 3, 'Warehouse'), (6, 3, 'Support');

INSERT INTO employees
SELECT i
     , 1 + i % 6
     , CASE WHEN i > 1 THEN greatest(1, i / 4) END
     , 'Employee ' || i
     , 'employee' || i || '@example.com'
     , date '2020-01-01' + i * 30
FROM generate_series(1, 40) i;

-- Trưởng phòng là một nhân viên của chính phòng đó.
UPDATE departments SET head_employee_id = CASE WHEN id = 1 THEN 6 ELSE id - 1 END;

INSERT INTO warehouses VALUES (1, 'SGN', 'Ho Chi Minh'), (2, 'HAN', 'Ha Noi'), (3, 'DAD', 'Da Nang');

-- Không phải kho nào cũng có mọi sản phẩm.
INSERT INTO inventory
SELECT w, p, p * w * 13 % 200
FROM generate_series(1, 3) w
CROSS JOIN generate_series(1, 50) p
WHERE (p + w) % 5 <> 0;

-- 4 lần nhập/xuất cho mỗi dòng tồn kho; vài lần không ghi nhân viên.
INSERT INTO stock_movements
SELECT row_number() OVER (ORDER BY i.warehouse_id, i.product_id, k)
     , i.warehouse_id
     , i.product_id
     , CASE WHEN (i.product_id + k) % 10 <> 0 THEN 1 + i.product_id * k % 40 END
     , CASE WHEN k % 2 = 1 THEN 10 * k ELSE -3 * k END
     , timestamp '2025-03-01' + (i.product_id * 4 + k) * interval '5 hours'
FROM inventory i
CROSS JOIN generate_series(1, 4) k;

INSERT INTO reviews
SELECT i
     , 1 + i * 3 % 50
     , CASE WHEN i % 9 <> 0 THEN 1 + i * 11 % 200 END
     , 1 + i % 5
     , CASE WHEN i % 4 <> 0 THEN 'Review ' || i END
     , timestamp '2025-07-01' + i * interval '7 hours'
FROM generate_series(1, 300) i;

-- Lịch sử trạng thái suy từ trạng thái hiện tại của đơn hàng.
INSERT INTO audit.order_status_history (id, order_id, old_status, new_status, changed_by, changed_at)
SELECT row_number() OVER (ORDER BY h.order_id, h.changed_at), h.order_id, h.old_status, h.new_status, h.changed_by, h.changed_at
FROM (
    SELECT id AS order_id, NULL AS old_status, 'new' AS new_status, NULL::int AS changed_by, ordered_at AS changed_at FROM orders
    UNION ALL
    SELECT id, 'new', 'paid', 1 + id % 40, ordered_at + interval '1 hour' FROM orders WHERE status IN ('paid', 'shipped')
    UNION ALL
    SELECT id, 'paid', 'shipped', 1 + id % 40, ordered_at + interval '1 day' FROM orders WHERE status = 'shipped'
    UNION ALL
    SELECT id, 'new', 'cancelled', NULL, ordered_at + interval '2 hours' FROM orders WHERE status = 'cancelled'
) h;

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
