// Verify sprint-23, branch SP-23/db_objects, R11. Kịch bản: objects.scenario.md.
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Page } from '@playwright/test';
import { expect, t, test } from '../../../../frontend/e2e/fixtures.ts';
import {
  card,
  expandTo,
  mongosh,
  mysql,
  NAV,
  OUT,
  openDb,
  openProfile,
  profileInput,
  psql,
  redisReady,
  removeProfiles,
  shot,
  sqlcmd,
  TAB,
} from './helpers.mts';

const PREFIX = 'VF DBO Obj';
const DB = 'e2e_dbo';
const SQLITE_FILE = join(OUT, 'data', 'dbo_objects.db');
const STRUCT = 'pages/sql/tableStructure';
/** Dung lượng theo `formatFileSize`: dưới 1024 hiện `bytes`. */
const SIZE = /\d (bytes|KiB|MiB|GiB)/;

const PG_SETUP = `
DROP DATABASE IF EXISTS ${DB} WITH (FORCE);
CREATE DATABASE ${DB};
\\c ${DB}
CREATE TABLE public.customers (id int);
CREATE TABLE public.orders (id int);
COMMENT ON TABLE public.orders IS 'Đơn hàng';
INSERT INTO public.orders SELECT generate_series(1, 50);
CREATE SCHEMA sales;
CREATE TABLE sales.invoices (id int);
CREATE TABLE sales.refunds (id int);
ANALYZE;
`;

const fill = (table: string, rows: number) =>
  `INSERT INTO ${table} (id, payload) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${rows}) SELECT i, REPEAT('x', 200) FROM n;`;
const MYSQL_SETUP = `
DROP DATABASE IF EXISTS ${DB};
CREATE DATABASE ${DB} CHARACTER SET utf8mb4;
USE ${DB};
SET SESSION cte_max_recursion_depth = 100000;
CREATE TABLE customers (id int PRIMARY KEY, payload varchar(255)) COMMENT 'Khách hàng';
CREATE TABLE events (id int PRIMARY KEY, payload varchar(255)) COMMENT 'Sự kiện';
CREATE TABLE tags (id int PRIMARY KEY, payload varchar(255));
${fill('customers', 2000)}
${fill('events', 20000)}
${fill('tags', 2)}
ANALYZE TABLE customers, events, tags;
`;

const MONGO_SETUP = `
const d = db.getSiblingDB('${DB}');
d.dropDatabase();
d.users.insertMany([1, 2, 3].map(i => ({ _id: i })));
d.logs.insertMany([1, 2, 3, 4, 5].map(i => ({ _id: i })));
`;

const MSSQL_DROP = `IF DB_ID('${DB}') IS NOT NULL BEGIN ALTER DATABASE ${DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${DB}; END`;

const blocked: Record<'pg' | 'mysql' | 'mssql' | 'mongo' | 'redis', string | null> = {
  pg: null,
  mysql: null,
  mssql: null,
  mongo: null,
  redis: null,
};
const skipIf = (...services: (keyof typeof blocked)[]) => {
  const reason = services.map(s => blocked[s]).find(Boolean);
  test.skip(!!reason, reason ?? '');
};

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  await removeProfiles(browser, PREFIX);
  mkdirSync(join(OUT, 'data'), { recursive: true });
  rmSync(SQLITE_FILE, { force: true });
  const lite = new DatabaseSync(SQLITE_FILE);
  lite.exec(`
    CREATE TABLE items (id INTEGER PRIMARY KEY);
    CREATE TABLE "nothing" (id INTEGER PRIMARY KEY);
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1234) INSERT INTO items SELECT i FROM n;
  `);
  lite.close();
  blocked.pg = psql(PG_SETUP);
  blocked.mysql = mysql(MYSQL_SETUP);
  blocked.mssql =
    sqlcmd('master', MSSQL_DROP) ??
    sqlcmd('master', `CREATE DATABASE ${DB}`) ??
    sqlcmd(
      DB,
      'CREATE TABLE dbo.items (id int); CREATE TABLE dbo.stock (id int); INSERT INTO dbo.stock VALUES (1), (2)'
    );
  blocked.mongo = mongosh(MONGO_SETUP);
  blocked.redis = redisReady();
});

test.afterAll(async ({ browser }) => {
  await removeProfiles(browser, PREFIX);
  psql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE);`);
  mysql(`DROP DATABASE IF EXISTS ${DB};`);
  sqlcmd('master', MSSQL_DROP);
  mongosh(`db.getSiblingDB('${DB}').dropDatabase()`);
  rmSync(SQLITE_FILE, { force: true });
});

/** Mở tab cố định Objects; trả về các phần tử của màn hình. */
async function openObjects(page: Page) {
  const tab = page.getByRole('tab', { name: t(TAB, 'objects.title'), exact: true });
  await tab.click();
  const panel = page.getByRole('tabpanel', { name: t(TAB, 'objects.title'), exact: true });
  const grid = panel.getByRole('grid');
  return {
    tab,
    panel,
    grid,
    /** Ô tên của từng hàng, theo thứ tự hiển thị. */
    names: grid.locator('[role="gridcell"]:first-child'),
    header: (key: string) => grid.getByRole('columnheader', { name: t(TAB, `objects.${key}`), exact: true }),
    row: (name: string) => grid.getByRole('row').filter({ has: page.getByRole('gridcell', { name, exact: true }) }),
    total: (shown: number, total: number) =>
      panel.getByText(t(TAB, 'objects.total', { shown, total }), { exact: true }),
  };
}

test('VF-DBO-03 PostgreSQL 2 schema: cột Schema khi chọn database, chỉ bảng public khi chọn schema; SQL Server dbo', async ({
  page,
}) => {
  skipIf('pg', 'mssql');
  const key = await openProfile(page, profileInput.postgres(`${PREFIX} PG`, DB));
  const db = await openDb(page, key, DB);
  const schema = await expandTo(db, 'public');
  await db.click();
  let view = await openObjects(page);
  await expect(view.header('schema')).toBeVisible();
  await expect(view.names).toHaveText(['customers', 'orders', 'invoices', 'refunds']);
  await expect(view.total(4, 4)).toBeVisible();
  await shot(page, 'VF-DBO-03-01', [
    { target: db, text: `Chọn database ${DB}` },
    { target: view.header('schema'), text: 'Có cột "Schema"' },
    {
      target: view.row('orders'),
      text: 'Bảng public.orders',
      detail: `Thực tế: ${await view.row('orders').innerText()}`,
    },
    { target: view.row('invoices'), text: 'Bảng sales.invoices' },
    { target: view.total(4, 4), text: 'Tổng số bảng', detail: 'Mong đợi: 4 / 4 (cả hai schema)', zoom: true },
  ]);

  await schema.click();
  await expect(view.names).toHaveText(['customers', 'orders']);
  await expect(view.header('schema')).toHaveCount(0);
  await expect(view.total(2, 2)).toBeVisible();
  await shot(page, 'VF-DBO-03-02', [
    { target: schema, text: 'Chọn schema public' },
    { target: view.row('customers'), text: 'Bảng public.customers' },
    { target: view.row('orders'), text: 'Bảng public.orders' },
    { target: view.total(2, 2), text: 'Chỉ bảng của public', detail: 'Mong đợi: 2 / 2, không có cột Schema' },
  ]);

  const msKey = await openProfile(page, profileInput.sqlserver(`${PREFIX} MSSQL`));
  const msDb = await openDb(page, msKey, DB);
  const dbo = await expandTo(msDb, 'dbo');
  await dbo.click();
  view = await openObjects(page);
  await expect(view.names).toHaveText(['items', 'stock']);
  await shot(page, 'VF-DBO-03-03', [
    { target: dbo, text: 'SQL Server: chọn schema dbo' },
    { target: view.row('items'), text: 'Bảng dbo.items' },
    { target: view.row('stock'), text: 'Bảng dbo.stock', detail: `Thực tế: ${await view.row('stock').innerText()}` },
  ]);
});

test('VF-DBO-04 MySQL: comment, số dòng, dung lượng; sắp theo dung lượng; tìm; double click mở bảng', async ({
  page,
}) => {
  skipIf('mysql');
  const key = await openProfile(page, profileInput.mysql(`${PREFIX} MySQL`, DB));
  const db = await openDb(page, key, DB);
  await db.click();
  const view = await openObjects(page);
  await expect(view.names).toHaveText(['customers', 'events', 'tags']);
  const cells = view.row('events').getByRole('gridcell');
  // Cột: tên, số dòng, dung lượng, comment.
  await expect(cells).toHaveCount(4);
  await expect(cells.nth(1)).toHaveText(/\d/);
  await expect(cells.nth(2)).toHaveText(SIZE);
  await expect(cells.nth(3)).toHaveText('Sự kiện');
  await shot(page, 'VF-DBO-04-01', [
    {
      target: cells.nth(1),
      text: 'Số dòng ước lượng của events',
      detail: `Thực tế: ${await cells.nth(1).innerText()}`,
    },
    { target: cells.nth(2), text: 'Dung lượng của events', detail: `Thực tế: ${await cells.nth(2).innerText()}` },
    { target: cells.nth(3), text: 'Comment của events', detail: 'Mong đợi: Sự kiện' },
    {
      target: view.row('tags').getByRole('gridcell').nth(3),
      text: 'Bảng không có comment',
      detail: 'Mong đợi: —',
      zoom: true,
    },
  ]);

  const size = view.header('size');
  const sorts = [
    { order: ['tags', 'customers', 'events'], sort: 'ascending', id: 'VF-DBO-04-02' },
    { order: ['events', 'customers', 'tags'], sort: 'descending', id: 'VF-DBO-04-03' },
  ];
  for (const { order, sort, id } of sorts) {
    await size.getByRole('button').click();
    await expect(size).toHaveAttribute('aria-sort', sort);
    await expect(view.names).toHaveText(order);
    await shot(page, id, [
      { target: size, text: 'Bấm tiêu đề "Size"', detail: `Mong đợi: aria-sort ${sort}`, zoom: true },
      {
        target: view.row(order[0]),
        text: 'Hàng đầu sau khi sắp',
        detail: `Mong đợi: ${order.join(', ')}\nThực tế: ${(await view.names.allInnerTexts()).join(', ')}`,
      },
    ]);
  }

  const search = view.panel.getByRole('searchbox', { name: t(TAB, 'objects.search'), exact: true });
  await search.fill('EVE');
  await expect(view.names).toHaveText(['events']);
  await expect(view.total(1, 3)).toBeVisible();
  await shot(page, 'VF-DBO-04-04', [
    { target: search, text: 'Tìm "EVE" (chữ hoa)' },
    { target: view.row('events'), text: 'Chỉ còn bảng events' },
    { target: view.total(1, 3), text: 'Số bảng đang hiện', detail: 'Mong đợi: 1 / 3', zoom: true },
  ]);

  await view.row('events').getByRole('gridcell').first().dblclick();
  const opened = page.getByRole('tab', { selected: true }).filter({ hasText: 'events' });
  const data = page.getByRole('tab', { name: t(STRUCT, 'tab.data'), exact: true });
  const column = page.getByRole('tab', { name: t(STRUCT, 'tab.column'), exact: true });
  await expect(opened).toBeVisible();
  await expect(data).toBeVisible();
  await expect(column).toBeVisible();
  await shot(page, 'VF-DBO-04-05', [
    { target: opened, text: 'Double click events: mở tab của bảng' },
    { target: data, text: 'Tab "Data" của cấu trúc bảng' },
    { target: column, text: 'Tab "Column" của cấu trúc bảng' },
  ]);
});

test('VF-DBO-05 SQLite chưa ANALYZE: số dòng "—", bấm đếm ra số đúng', async ({ page }) => {
  await openProfile(page, profileInput.sqlite(`${PREFIX} SQLite`, SQLITE_FILE));
  const main = page.locator('[data-schema="main"]');
  await expect(main).toBeVisible({ timeout: 30_000 });
  await main.click();
  const view = await openObjects(page);
  await expect(view.names).toHaveText(['items', 'nothing']);
  await expect(view.header('size')).toHaveCount(0);
  await expect(view.header('comment')).toHaveCount(0);
  const rows = (name: string) => view.row(name).getByRole('gridcell').nth(1);
  const count = (name: string) => view.row(name).getByRole('button', { name: t(TAB, 'objects.count'), exact: true });
  await expect(rows('items')).toHaveText('—');
  await expect(rows('nothing')).toHaveText('—');
  await shot(page, 'VF-DBO-05-01', [
    { target: rows('items'), text: 'Số dòng của items trước khi đếm', detail: 'Mong đợi: —', zoom: true },
    { target: count('items'), text: 'Nút "Count the exact number of rows"', zoom: true },
  ]);

  await count('items').click();
  await expect(rows('items')).toHaveText((1234).toLocaleString('en-US'));
  await count('nothing').click();
  await expect(rows('nothing')).toHaveText('0');
  await rows('items').getByText('1,234', { exact: true }).hover();
  const exact = page.getByRole('tooltip').filter({ hasText: t(TAB, 'objects.exact') });
  await expect(exact).toBeVisible();
  await shot(page, 'VF-DBO-05-02', [
    {
      target: rows('items'),
      text: 'items sau khi đếm',
      detail: `Mong đợi: 1,234\nThực tế: ${await rows('items').innerText()}`,
    },
    {
      target: rows('nothing'),
      text: 'nothing sau khi đếm',
      detail: `Mong đợi: 0\nThực tế: ${await rows('nothing').innerText()}`,
    },
    { target: exact, text: 'Tooltip của số đã đếm', detail: `Mong đợi: ${t(TAB, 'objects.exact')}` },
  ]);
});

test('VF-DBO-06 tab SQL đang chạy pg_sleep vẫn xong khi sang Objects; ngắt kết nối thì Objects hết dữ liệu', async ({
  page,
}) => {
  skipIf('pg');
  const name = `${PREFIX} PG sleep`;
  const key = await openProfile(page, profileInput.postgres(name, DB));
  const db = await openDb(page, key, DB);
  await db.click();

  await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
  const sqlTab = page.getByRole('tab', { selected: true }).first();
  const sqlTabId = await sqlTab.getAttribute('id');
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: name }).first().click();
  const run = page.getByRole('button', { name: t(TAB, 'tooltip.execute'), exact: true });
  const cancel = page.getByRole('button', { name: t(TAB, 'tooltip.cancel'), exact: true });
  await expect(run).toBeEnabled();
  const editor = page.locator('.cm-content:visible').first();
  await editor.click();
  await page.keyboard.press('Control+a');
  const sql = 'SELECT pg_sleep(5)';
  await page.keyboard.insertText(sql);
  await run.click();
  await expect(cancel).toBeVisible();

  // Tab SQL đang chọn lại database của hồ sơ trên cây, rồi mới sang Objects.
  await db.click();
  let view = await openObjects(page);
  await expect(view.names).toHaveText(['customers', 'orders', 'invoices', 'refunds']);
  await shot(page, 'VF-DBO-06-01', [
    { target: view.tab, text: 'Sang tab Objects khi query đang chạy' },
    { target: view.row('orders'), text: 'Danh sách bảng tải được' },
  ]);

  await page.locator(`[id="${sqlTabId}"]`).click();
  await expect(editor).toContainText(sql);
  const done = page.getByText(t(STRUCT, 'loadedRows', { total: '1' }), { exact: true }).filter({ visible: true });
  await expect(done).toBeVisible({ timeout: 20_000 });
  await expect(run).toBeEnabled();
  await expect(cancel).toHaveCount(0);
  await shot(page, 'VF-DBO-06-02', [
    {
      target: editor,
      text: 'Quay lại tab SQL: chữ còn',
      detail: `Mong đợi: ${sql}\nThực tế: ${await editor.innerText()}`,
    },
    { target: done, text: 'Query chạy xong, có 1 hàng' },
    { target: run, text: 'Nút "Run SQL" bấm được lại' },
  ]);

  view = await openObjects(page);
  await expect(view.names).toHaveCount(4);
  await card(page, name).click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true }).click();
  const empty = view.panel.getByText(t(TAB, 'objects.noSelection'), { exact: true });
  await expect(empty).toBeVisible();
  await expect(view.grid).toHaveCount(0);
  await shot(page, 'VF-DBO-06-03', [
    { target: card(page, name), text: 'Đã ngắt kết nối hồ sơ' },
    { target: empty, text: 'Objects không còn dữ liệu', detail: `Thực tế: ${await empty.innerText()}` },
  ]);
});

test('VF-DBO-07 MongoDB: collection có số dòng và dung lượng; Redis: "Redis has no tables."', async ({ page }) => {
  skipIf('mongo', 'redis');
  const key = await openProfile(page, profileInput.mongodb(`${PREFIX} Mongo`));
  const db = await openDb(page, key, DB);
  await db.click();
  const view = await openObjects(page);
  await expect(view.names).toHaveText(['logs', 'users']);
  await expect(view.header('comment')).toHaveCount(0);
  for (const [name, total] of [
    ['logs', '5'],
    ['users', '3'],
  ]) {
    await expect(view.row(name).getByRole('gridcell').nth(1)).toHaveText(total);
    await expect(view.row(name).getByRole('gridcell').nth(2)).toHaveText(SIZE);
  }
  await shot(page, 'VF-DBO-07-01', [
    {
      target: view.row('logs'),
      text: 'Collection logs',
      detail: `Mong đợi: 5 dòng, có dung lượng\nThực tế: ${await view.row('logs').innerText()}`,
    },
    {
      target: view.row('users'),
      text: 'Collection users',
      detail: `Mong đợi: 3 dòng, có dung lượng\nThực tế: ${await view.row('users').innerText()}`,
    },
  ]);

  await openProfile(page, profileInput.redis(`${PREFIX} Redis`));
  const db0 = page.getByText('db0', { exact: true });
  await db0.click();
  const redis = await openObjects(page);
  const message = redis.panel.getByText(t(TAB, 'objects.unsupported'), { exact: true });
  await expect(message).toBeVisible();
  await expect(redis.grid).toHaveCount(0);
  await shot(page, 'VF-DBO-07-02', [
    { target: db0, text: 'Chọn db0 của Redis' },
    {
      target: message,
      text: 'Màn hình Objects của Redis',
      detail: `Mong đợi: Redis has no tables.\nThực tế: ${await message.innerText()}`,
    },
  ]);
});
