// Creates the demo SQLite file used by the SQL-mode shots in shots.mjs (customers, orders, order_items, view order_totals).
// The data is fixed (no randomness), so every run gives the same screenshots.
//   node docs/scripts/sql-demo.mjs <target file>
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const FIRST = ['Ava', 'Ben', 'Chloe', 'Dan', 'Emma', 'Finn', 'Grace', 'Hugo', 'Iris', 'Jack'];
const LAST = ['Adams', 'Brown', 'Clark', 'Davis', 'Evans'];
const STATUS = ['paid', 'shipped', 'pending', 'paid', 'cancelled'];
const PRODUCT = ['Keyboard', 'Mouse', 'Monitor', 'Webcam', 'Headset', 'Dock'];
const pad = n => String(n).padStart(2, '0');

/** Creates (replacing any existing file) the demo database: 50 customers, 200 orders, 600 order items. */
export function createDemoDb(path) {
  mkdirSync(dirname(path), { recursive: true });
  for (const suffix of ['', '-wal', '-shm', '-journal']) rmSync(path + suffix, { force: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, created_at TEXT);
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers (id),
      total REAL NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE order_items (
      order_id INTEGER NOT NULL REFERENCES orders (id),
      line_no INTEGER NOT NULL,
      product TEXT NOT NULL,
      qty INTEGER NOT NULL,
      PRIMARY KEY (order_id, line_no)
    );
    CREATE VIEW order_totals AS
      SELECT customer_id, COUNT(*) AS orders, ROUND(SUM(total), 2) AS total FROM orders GROUP BY customer_id;
  `);
  const customer = db.prepare('INSERT INTO customers VALUES (?, ?, ?, ?)');
  const order = db.prepare('INSERT INTO orders VALUES (?, ?, ?, ?)');
  const item = db.prepare('INSERT INTO order_items VALUES (?, ?, ?, ?)');
  db.exec('BEGIN');
  for (let id = 1; id <= 50; id++) {
    const name = `${FIRST[(id - 1) % 10]} ${LAST[(id - 1) % 5]}`;
    customer.run(
      id,
      name,
      `customer${pad(id)}@example.com`,
      `2026-${pad(((id - 1) % 12) + 1)}-${pad(((id * 7) % 28) + 1)}`
    );
  }
  for (let id = 1; id <= 200; id++) {
    order.run(id, ((id * 7) % 50) + 1, 20 + ((id * 37) % 480) + ((id * 13) % 100) / 100, STATUS[id % 5]);
    for (let line = 1; line <= 3; line++) item.run(id, line, PRODUCT[(id + line) % 6], ((id + line) % 4) + 1);
  }
  db.exec('COMMIT');
  db.close();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error('Usage: node sql-demo.mjs <target file>');
    process.exit(1);
  }
  createDemoDb(resolve(process.argv[2]));
}
