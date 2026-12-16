// Verify sprint-21, branch SP-21/sql_editor_hints. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/sql_editor_hints node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  annotatedShot,
  callBackend,
  DEFAULT_SETTINGS,
  expect,
  hideToasts,
  type Note,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;
type Kind = 'postgresql' | 'mysql' | 'sqlserver' | 'mongodb' | 'redis';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'seh.sqlite');
const FIXTURE_DB = 'e2e_seh';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const PG = {
  profile: 'VF SEH PostgreSQL',
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
};
const MYSQL = {
  profile: 'VF SEH MySQL',
  container: process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql',
  port: process.env.MYSQL_PORT ?? '10030',
};
const MSSQL = {
  profile: 'VF SEH SQL Server',
  container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql',
  port: process.env.MSSQL_PORT ?? '10033',
};
const MONGO = {
  profile: 'VF SEH MongoDB',
  container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo',
  port: process.env.MONGO_PORT ?? '10034',
};
const REDIS = {
  profile: 'VF SEH Redis',
  container: process.env.E2E_REDIS_CONTAINER ?? 's3b-test-redis',
  port: process.env.REDIS_PORT ?? '10035',
};
const SQLITE_PROFILE = 'VF SEH SQLite';

const PG_ADMIN = `DROP DATABASE IF EXISTS ${FIXTURE_DB} WITH (FORCE);\nCREATE DATABASE ${FIXTURE_DB};\n`;
const PG_SETUP = `
CREATE TABLE customers (id integer PRIMARY KEY, full_name text);
CREATE TABLE orders (id integer PRIMARY KEY, customer_id integer REFERENCES customers (id), total numeric(10,2));
CREATE SCHEMA audit;
CREATE TABLE audit.logs (id integer);
CREATE TABLE "Order Items" (id integer);
`;
const MYSQL_SETUP = `
DROP DATABASE IF EXISTS ${FIXTURE_DB};
CREATE DATABASE ${FIXTURE_DB};
USE ${FIXTURE_DB};
CREATE TABLE customers (id INT PRIMARY KEY, full_name VARCHAR(100));
CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT, total DECIMAL(10,2),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id));
`;
const MSSQL_SETUP = `
IF DB_ID('${FIXTURE_DB}') IS NOT NULL BEGIN ALTER DATABASE ${FIXTURE_DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${FIXTURE_DB}; END
GO
CREATE DATABASE ${FIXTURE_DB}
GO
USE ${FIXTURE_DB}
GO
CREATE TABLE dbo.customers (id INT PRIMARY KEY, full_name NVARCHAR(100));
CREATE TABLE dbo.orders (id INT PRIMARY KEY, customer_id INT REFERENCES dbo.customers (id), total DECIMAL(10,2));
GO
`;
const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
d.dropDatabase();
d.items.insertMany([
  { _id: ObjectId('65a000000000000000000001'), qty: 1 },
  { _id: ObjectId('65a000000000000000000002'), qty: 2 },
]);
d.getCollection('a').insertOne({ x: 1 });
d.getCollection('a.b').insertOne({ x: 1 });
print('ok');
`;

function docker(args: string[], input?: string) {
  return spawnSync('docker', args, { input, encoding: 'utf8' });
}

/** null khi container healthy, ngược lại là lý do BLOCKED. */
function health(container: string): string | null {
  const r = docker(['inspect', '-f', '{{.State.Health.Status}}', container]);
  if (r.error) return `BLOCKED: không chạy được docker (${r.error.message})`;
  const status = r.stdout.trim();
  return status === 'healthy' ? null : `BLOCKED: container ${container} chưa healthy (${status || r.stderr.trim()})`;
}

/** Chạy các bước tạo dữ liệu theo thứ tự; trả lý do BLOCKED khi container chưa sẵn sàng hoặc một bước lỗi. */
function prepare(container: string, steps: { args: string[]; input?: string }[]): string | null {
  const down = health(container);
  if (down) return down;
  for (const step of steps) {
    const r = docker(step.args, step.input);
    if (r.status !== 0) return `BLOCKED: tạo dữ liệu trên ${container} lỗi: ${r.stderr || r.stdout}`;
  }
  return null;
}

const psql = (db: string) => [
  'exec',
  '-i',
  '-e',
  `PGPASSWORD=${DB_PASSWORD}`,
  PG.container,
  'psql',
  '-h',
  'localhost',
  '-U',
  'postgres',
  '-d',
  db,
  '-v',
  'ON_ERROR_STOP=1',
];
const preparePostgres = () =>
  prepare(PG.container, [
    { args: psql('postgres'), input: PG_ADMIN },
    { args: psql(FIXTURE_DB), input: PG_SETUP },
  ]);
const prepareMysql = () =>
  prepare(MYSQL.container, [
    {
      args: ['exec', '-i', MYSQL.container, 'sh', '-c', 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N'],
      input: MYSQL_SETUP,
    },
  ]);
const prepareMssql = () =>
  prepare(MSSQL.container, [
    {
      args: [
        'exec',
        '-i',
        MSSQL.container,
        'sh',
        '-c',
        '/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b -I -h -1',
      ],
      input: MSSQL_SETUP,
    },
  ]);
const prepareMongo = () =>
  prepare(MONGO.container, [
    {
      args: [
        'exec',
        MONGO.container,
        'mongosh',
        '--quiet',
        '-u',
        'root',
        '-p',
        DB_PASSWORD,
        '--authenticationDatabase',
        'admin',
        '--eval',
        MONGO_SETUP,
      ],
    },
  ]);
const prepareRedis = () => health(REDIS.container);

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const DIMMED = 'var(--mantine-color-dimmed)';
const READY = 'var(--mantine-color-violet-6)';
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const editorOf = (page: Page) => page.locator('.cm-content').filter({ visible: true }).first();
const errorToast = (page: Page) => page.locator('[data-sonner-toast][data-type="error"]');

// Popup gợi ý của CodeMirror (gắn vào document.body).
const popup = (page: Page) => page.locator('.cm-tooltip-autocomplete').filter({ visible: true }).first();
/** Dòng gợi ý có nhãn `label` (so khớp cả chuỗi; `ci` bỏ phân biệt hoa thường cho từ khoá SQL). */
const option = (page: Page, label: string, ci = false) =>
  popup(page)
    .locator('[role="option"]')
    .filter({
      has: page.locator('.cm-completionLabel', { hasText: new RegExp(`^${escapeRe(label)}$`, ci ? 'i' : '') }),
    });
const detailOf = (opt: Locator) => opt.locator('.cm-completionDetail');

/** Gõ từng phím (popup chỉ tự mở khi gõ thật) sau khi xoá hết nội dung editor. */
async function typeFresh(page: Page, editor: Locator, text: string) {
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(text, { delay: 40 });
}

/** Gõ lại `text` cho tới khi `check` đạt: metadata nạp bất đồng bộ nên lần gõ đầu có thể chưa có gợi ý. */
async function typeUntil(page: Page, editor: Locator, text: string, check: () => Promise<void>) {
  await expect(async () => {
    await typeFresh(page, editor, text);
    await check();
  }).toPass({ timeout: 45_000, intervals: [1_000] });
}

/** Chờ đủ lâu để popup (nếu có) kịp mở rồi kiểm không có popup nào. */
async function expectNoPopup(page: Page) {
  await page.waitForTimeout(1_500);
  await expect(page.locator('.cm-tooltip-autocomplete').filter({ visible: true })).toHaveCount(0);
}

async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await hideToasts(page);
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

async function chooseType(page: Page, dialog: Locator, kind: string) {
  await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
}

/** Tạo hồ sơ mạng nếu chưa có (database để trống; `user` rỗng thì bỏ trống ô username). */
async function ensureNetworkProfile(page: Page, kind: Kind, name: string, port: string, user: string) {
  await waitProfiles(page);
  if ((await card(page, name).count()) === 0) {
    await button(page, NAV, 'tooltip.createProfile').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await chooseType(page, dialog, kind);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') }).fill(port);
    if (user) {
      const optional = kind === 'mongodb' || kind === 'redis';
      await dialog
        .getByRole('textbox', { name: t(MODAL, optional ? 'form.label.usernameOptional' : 'form.label.username') })
        .fill(user);
    }
    await dialog.locator('input[type="password"]').fill(DB_PASSWORD);
    await button(dialog, MODAL, 'form.button.create').click();
    await expect(dialog).toBeHidden();
  }
  await expect(card(page, name)).toBeVisible();
}

async function ensureSqliteProfile(page: Page, name: string) {
  await waitProfiles(page);
  if ((await card(page, name).count()) > 0) return;
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await chooseType(page, dialog, 'sqlite');
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(SQLITE_FILE);
  await button(dialog, MODAL, 'form.button.create').click();
  await expect(dialog).toBeHidden();
}

/** Kết nối (nếu chưa) và mở cây của hồ sơ; trả về profile key. */
async function ensureTree(page: Page, name: string) {
  const c = card(page, name);
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  const collapse = c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true });
  if ((await expand.count()) === 0 && (await collapse.count()) === 0) await c.dblclick();
  await expect(expand.or(collapse)).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  const pid = await c.getAttribute('data-profile-key');
  if (!pid) throw new Error(`card ${name} không có data-profile-key`);
  return pid;
}

/** Tab SQL mới gắn hồ sơ `profile` (và database `db` nếu có ô chọn database); trả về editor. */
async function openTab(page: Page, profile: string, db?: string) {
  await button(page, 'common', 'tab.add').click();
  const combos = page.locator('[aria-haspopup="listbox"]:visible');
  await combos.first().click();
  await page.getByRole('option').filter({ hasText: profile }).first().click();
  if (db) {
    await expect(combos).toHaveCount(2);
    await combos.nth(1).click();
    await page.getByRole('option', { name: db, exact: true }).click();
  }
  return editorOf(page);
}

/** Thay nội dung editor bằng `text` rồi Execute. */
async function run(page: Page, editor: Locator, text: string) {
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  await button(page, TAB, 'tooltip.execute').click();
}

const mongoGrid = (page: Page) => page.locator('[data-mongo-view="grid"]').filter({ visible: true }).first();
const gridCell = (grid: Locator, row: number, path: string) =>
  grid.locator(`[data-row="${row}"]`).locator(`[data-path="${path}"]`);

// SQL: PostgreSQL (01, 06, 07, 08)
test.describe('Gợi ý SQL trên PostgreSQL (R7)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;
  test.beforeAll(() => {
    test.setTimeout(180_000);
    blocked = preparePostgres();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(150_000);
  });

  /** Tab PostgreSQL trên database e2e_seh (khác database đăng nhập của hồ sơ). */
  async function openPgTab(page: Page) {
    await ensureNetworkProfile(page, 'postgresql', PG.profile, PG.port, 'postgres');
    const pid = await ensureTree(page, PG.profile);
    const editor = await openTab(page, PG.profile, FIXTURE_DB);
    return { pid, editor };
  }

  test('VF-SEH-01 PostgreSQL: cột kèm kiểu qua alias, schema audit, tên có dấu cách được bọc nháy kép', async ({
    page,
  }) => {
    const { editor } = await openPgTab(page);

    await typeUntil(page, editor, 'select * from orders o where o.', async () => {
      await expect(option(page, 'id')).toBeVisible({ timeout: 3_000 });
    });
    for (const [name, type] of [
      ['id', 'integer'],
      ['customer_id', 'integer'],
      ['total', 'numeric(10,2)'],
    ]) {
      await expect(option(page, name)).toBeVisible();
      await expect(detailOf(option(page, name))).toHaveText(type);
    }
    await shot(page, 'VF-SEH-01-01', [
      { target: editor, text: '1. Gõ select * from orders o where o.' },
      { target: popup(page), text: '2. Popup: id, customer_id, total kèm kiểu integer, numeric(10,2)', place: 'right' },
    ]);

    await typeFresh(page, editor, 'select * from audit.');
    await expect(option(page, 'logs')).toBeVisible();
    await shot(page, 'VF-SEH-01-02', [
      { target: editor, text: '3. Gõ select * from audit.' },
      { target: option(page, 'logs'), text: '4. Popup có bảng logs của schema audit', place: 'right' },
    ]);

    await typeFresh(page, editor, 'select * from Order');
    const items = option(page, 'Order Items');
    await expect(items).toBeVisible();
    await shot(page, 'VF-SEH-01-03', [
      { target: editor, text: '5. Gõ select * from Order' },
      { target: items, text: '6. Chọn Order Items', place: 'right' },
    ]);
    await items.click();
    await expect(editor).toContainText('"Order Items"');
    await shot(page, 'VF-SEH-01-04', [
      { target: editor, text: '7. Editor chèn "Order Items" có nháy kép', place: 'bottom' },
    ]);
  });

  test('VF-SEH-06 PostgreSQL: đóng database đang dùng vẫn đóng, vẫn có keyword; mở lại thì có bảng', async ({
    page,
  }) => {
    const { pid, editor } = await openPgTab(page);
    const row = dbRow(page, pid, FIXTURE_DB);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
    await typeUntil(page, editor, 'select * from ord', async () => {
      await expect(option(page, 'orders')).toBeVisible({ timeout: 3_000 });
    });

    await row.click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.closeDatabase'), exact: true }).click();
    await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(DIMMED);
    // Tab vẫn dùng database này nhưng không được tự mở lại.
    await page.waitForTimeout(3_000);
    expect(await strokes(row)).toContain(DIMMED);
    expect(await strokes(row)).not.toContain(READY);

    await typeFresh(page, editor, 'sel');
    await expect(option(page, 'select', true)).toBeVisible();
    await expect(errorToast(page)).toHaveCount(0);
    await shot(page, 'VF-SEH-06-01', [
      { target: row, text: '1. Database e2e_seh đã đóng, sau 3 giây vẫn đóng', place: 'right' },
      { target: option(page, 'select', true), text: '2. Gõ sel vẫn gợi ý select', place: 'right' },
    ]);

    await row.dblclick();
    await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
    await typeUntil(page, editor, 'select * from ord', async () => {
      await expect(option(page, 'orders')).toBeVisible({ timeout: 3_000 });
    });
    await shot(page, 'VF-SEH-06-02', [
      { target: row, text: '3. Mở lại database e2e_seh', place: 'right' },
      { target: option(page, 'orders'), text: '4. Gõ select * from ord có orders', place: 'right' },
    ]);
  });

  test('VF-SEH-07 PostgreSQL: bảng tạo ngoài app chỉ có gợi ý sau khi Refresh profile', async ({ page }) => {
    const { editor } = await openPgTab(page);
    await typeUntil(page, editor, 'select * from ord', async () => {
      await expect(option(page, 'orders')).toBeVisible({ timeout: 3_000 });
    });

    const created = docker(psql(FIXTURE_DB), 'CREATE TABLE made_outside (id integer);\n');
    expect(created.status, created.stderr).toBe(0);

    await typeFresh(page, editor, 'select * from made');
    // Popup vẫn có thể hiện keyword lang-sql khớp mờ "made": chỉ kiểm không có made_outside.
    await page.waitForTimeout(1_500);
    await expect(option(page, 'made_outside')).toHaveCount(0);
    await shot(page, 'VF-SEH-07-01', [
      { target: editor, text: '1. Bảng made_outside tạo ngoài app: gõ select * from made chưa có gợi ý' },
    ]);

    await card(page, PG.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.refresh'), exact: true }).click();
    await typeUntil(page, editor, 'select * from made', async () => {
      await expect(option(page, 'made_outside')).toBeVisible({ timeout: 3_000 });
    });
    await shot(page, 'VF-SEH-07-02', [
      { target: editor, text: '2. Sau Refresh profile, gõ lại select * from made' },
      { target: option(page, 'made_outside'), text: '3. Popup có made_outside', place: 'right' },
    ]);
  });

  test('VF-SEH-08 popup gợi ý cột nằm trọn khung nhìn ở 3 cỡ giao diện và 2 theme', async ({ page }) => {
    const combos: ['small' | 'medium' | 'large', 'light' | 'dark'][] = [
      ['small', 'light'],
      ['medium', 'light'],
      ['large', 'light'],
      ['small', 'dark'],
      ['medium', 'dark'],
      ['large', 'dark'],
    ];
    for (const [index, [size, theme]] of combos.entries()) {
      await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size, theme });
      await page.reload();
      const { editor } = await openPgTab(page);
      await typeUntil(page, editor, 'select * from orders o where o.', async () => {
        await expect(option(page, 'total')).toBeVisible({ timeout: 3_000 });
      });
      await expect(popup(page), `${size}/${theme}`).toBeInViewport({ ratio: 1 });
      // Tên cột và kiểu nằm cạnh nhau, không đè lên nhau.
      for (const name of ['id', 'customer_id', 'total']) {
        const label = await option(page, name).locator('.cm-completionLabel').boundingBox();
        const detail = await detailOf(option(page, name)).boundingBox();
        expect(label, `${size}/${theme} ${name}`).not.toBeNull();
        expect(detail, `${size}/${theme} ${name}`).not.toBeNull();
        expect(label!.x + label!.width, `${size}/${theme} ${name}`).toBeLessThanOrEqual(detail!.x + 1);
      }
      await shot(page, `VF-SEH-08-0${index + 1}`, [
        { target: popup(page), text: `1. Popup ở cỡ ${size}, theme ${theme}`, place: 'right' },
      ]);
    }
  });
});

// SQL: SQLite (02), tự chứa, không cần Docker
test('VF-SEH-02 SQLite: bảng tạo bằng câu DDL có gợi ý ngay, không cần Refresh', async ({ page }) => {
  test.setTimeout(150_000);
  mkdirSync(join(OUT, 'data'), { recursive: true });
  rmSync(SQLITE_FILE, { force: true });
  const file = new DatabaseSync(SQLITE_FILE);
  file.exec('CREATE TABLE base (id INTEGER)');
  file.close();

  await ensureSqliteProfile(page, SQLITE_PROFILE);
  await ensureTree(page, SQLITE_PROFILE);
  const editor = await openTab(page, SQLITE_PROFILE);
  await run(page, editor, 'CREATE TABLE t_hint (id INTEGER, note TEXT)');

  await typeUntil(page, editor, 'select * from t_hi', async () => {
    await expect(option(page, 't_hint')).toBeVisible({ timeout: 3_000 });
  });
  await shot(page, 'VF-SEH-02-01', [
    { target: editor, text: '1. Sau CREATE TABLE t_hint, gõ select * from t_hi' },
    { target: option(page, 't_hint'), text: '2. Popup có t_hint', place: 'right' },
  ]);

  await typeUntil(page, editor, 'select t_hint.', async () => {
    await expect(option(page, 'note')).toBeVisible({ timeout: 3_000 });
  });
  await expect(detailOf(option(page, 'note'))).toHaveText('TEXT');
  await shot(page, 'VF-SEH-02-02', [
    { target: editor, text: '3. Gõ select t_hint.' },
    { target: option(page, 'note'), text: '4. Popup có cột note kiểu TEXT', place: 'right' },
  ]);
});

// SQL: MySQL và SQL Server (03)
test.describe('Gợi ý SQL trên MySQL và SQL Server (R7)', () => {
  let blocked: string | null = null;
  test.beforeAll(() => {
    test.setTimeout(240_000);
    blocked = prepareMysql() ?? prepareMssql();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(180_000);
  });

  test('VF-SEH-03 MySQL: cột kèm kiểu qua alias; SQL Server: bảng của schema dbo', async ({ page }) => {
    await ensureNetworkProfile(page, 'mysql', MYSQL.profile, MYSQL.port, 'root');
    await ensureTree(page, MYSQL.profile);
    const mysqlEditor = await openTab(page, MYSQL.profile, FIXTURE_DB);
    await typeUntil(page, mysqlEditor, 'select * from orders o where o.', async () => {
      await expect(option(page, 'id')).toBeVisible({ timeout: 3_000 });
    });
    for (const name of ['id', 'customer_id', 'total']) {
      await expect(option(page, name)).toBeVisible();
      await expect(detailOf(option(page, name))).not.toHaveText('');
    }
    await expect(detailOf(option(page, 'id'))).toHaveText(/int/i);
    await expect(detailOf(option(page, 'total'))).toHaveText(/decimal/i);
    await shot(page, 'VF-SEH-03-01', [
      { target: mysqlEditor, text: '1. MySQL: gõ select * from orders o where o.' },
      { target: popup(page), text: '2. Popup: id, customer_id, total kèm kiểu', place: 'right' },
    ]);

    await ensureNetworkProfile(page, 'sqlserver', MSSQL.profile, MSSQL.port, 'sa');
    await ensureTree(page, MSSQL.profile);
    const mssqlEditor = await openTab(page, MSSQL.profile, FIXTURE_DB);
    await typeUntil(page, mssqlEditor, 'select * from dbo.', async () => {
      await expect(option(page, 'customers')).toBeVisible({ timeout: 3_000 });
    });
    await expect(option(page, 'orders')).toBeVisible();
    await shot(page, 'VF-SEH-03-02', [
      { target: mssqlEditor, text: '3. SQL Server: gõ select * from dbo.' },
      { target: popup(page), text: '4. Popup: customers, orders', place: 'right' },
    ]);
  });
});

// MongoDB (04, 09, 10)
test.describe('Gợi ý MongoDB (R7, Q10, Q12, Q77)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;
  test.beforeAll(() => {
    test.setTimeout(180_000);
    blocked = prepareMongo();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(150_000);
  });

  async function openMongoTab(page: Page) {
    await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
    await ensureTree(page, MONGO.profile);
    return openTab(page, MONGO.profile, FIXTURE_DB);
  }

  test('VF-SEH-04 MongoDB: collection sau db., method collection sau db.<c>., chạy được find đã chọn', async ({
    page,
  }) => {
    const editor = await openMongoTab(page);
    await typeUntil(page, editor, 'db.', async () => {
      await expect(option(page, 'items')).toBeVisible({ timeout: 3_000 });
    });
    await expect(option(page, 'a')).toBeVisible();
    await expect(option(page, 'runCommand')).toBeVisible();
    await shot(page, 'VF-SEH-04-01', [
      { target: editor, text: '1. Gõ db.' },
      { target: popup(page), text: '2. Popup: items, a, runCommand', place: 'right' },
    ]);

    await typeFresh(page, editor, 'db.items.');
    await expect(option(page, 'find')).toBeVisible();
    await expect(option(page, 'insertOne')).toBeVisible();
    await expect(option(page, 'drop')).toBeVisible();
    await expect(option(page, 'function')).toHaveCount(0);
    await shot(page, 'VF-SEH-04-02', [
      { target: editor, text: '3. Gõ db.items.' },
      { target: popup(page), text: '4. Popup: find, insertOne, drop, không có keyword JS', place: 'right' },
    ]);

    await typeFresh(page, editor, 'db.a.');
    await expect(option(page, 'b')).toBeVisible();
    await expect(option(page, 'find')).toBeVisible();
    await option(page, 'find').click();
    await page.keyboard.type('({})', { delay: 40 });
    await button(page, TAB, 'tooltip.execute').click();
    const first = mongoGrid(page).locator('[data-row="0"]');
    await expect(first).toBeVisible({ timeout: 30_000 });
    await expect(errorToast(page)).toHaveCount(0);
    await shot(page, 'VF-SEH-04-03', [
      { target: editor, text: '5. db.a. gợi ý b và find; chọn find rồi gõ ({}), Execute' },
      { target: first, text: '6. Chạy không lỗi, trả document của a', place: 'bottom' },
    ]);
  });

  test('VF-SEH-09 MongoDB: method con trỏ sau find(...), chọn sort + limit chạy đúng', async ({ page }) => {
    const editor = await openMongoTab(page);
    await typeUntil(page, editor, 'db.items.find({ qty: { $gt: 0 } }).', async () => {
      await expect(option(page, 'sort')).toBeVisible({ timeout: 3_000 });
    });
    for (const name of ['sort', 'limit', 'skip', 'projection', 'batchSize']) {
      await expect(option(page, name)).toBeVisible();
    }
    await expect(popup(page).locator('[role="option"]')).toHaveCount(5);
    await shot(page, 'VF-SEH-09-01', [
      { target: editor, text: '1. Gõ db.items.find({ qty: { $gt: 0 } }).' },
      { target: popup(page), text: '2. Popup đúng 5 method con trỏ', place: 'right' },
    ]);

    await option(page, 'sort').click();
    await page.keyboard.type('({ qty: -1 })', { delay: 40 });
    await page.keyboard.press('Enter');
    await page.keyboard.type('.li', { delay: 40 });
    await expect(option(page, 'limit')).toBeVisible();
    await option(page, 'limit').click();
    await page.keyboard.type('(1)', { delay: 40 });
    await button(page, TAB, 'tooltip.execute').click();
    const grid = mongoGrid(page);
    await expect(grid.locator('[data-row]')).toHaveCount(1, { timeout: 30_000 });
    await expect(gridCell(grid, 0, 'qty')).toHaveText('2');
    await shot(page, 'VF-SEH-09-02', [
      { target: editor, text: '3. Chọn sort, gõ ({ qty: -1 }), xuống dòng, .li, chọn limit, gõ (1), Execute' },
      { target: gridCell(grid, 0, 'qty'), text: '4. 1 document có qty 2', place: 'bottom' },
    ]);

    await typeFresh(page, editor, 'db.items.findOne({}).');
    await expectNoPopup(page);
    await shot(page, 'VF-SEH-09-03', [{ target: editor, text: '5. db.items.findOne({}). không có popup' }]);
  });

  test('VF-SEH-10 MongoDB: hàm giá trị trong đối số, không gợi ý ở tên khoá và trong chuỗi', async ({ page }) => {
    const editor = await openMongoTab(page);
    await typeUntil(page, editor, 'db.items.find({ _id: Obj', async () => {
      await expect(option(page, 'ObjectId')).toBeVisible({ timeout: 3_000 });
    });
    await shot(page, 'VF-SEH-10-01', [
      { target: editor, text: '1. Gõ db.items.find({ _id: Obj' },
      { target: option(page, 'ObjectId'), text: '2. Popup có ObjectId', place: 'right' },
    ]);
    await option(page, 'ObjectId').click();
    await page.keyboard.type('("65a000000000000000000001") })', { delay: 40 });
    await button(page, TAB, 'tooltip.execute').click();
    const grid = mongoGrid(page);
    await expect(grid.locator('[data-row]')).toHaveCount(1, { timeout: 30_000 });
    await expect(gridCell(grid, 0, 'qty')).toHaveText('1');
    await shot(page, 'VF-SEH-10-02', [
      { target: editor, text: '3. Chọn ObjectId, gõ ("65a000000000000000000001") }), Execute' },
      { target: gridCell(grid, 0, 'qty'), text: '4. 1 document có qty 1', place: 'bottom' },
    ]);

    await typeFresh(page, editor, 'db.items.find({ Obj');
    await expectNoPopup(page);
    await typeFresh(page, editor, 'db.items.find({ a: "Obj');
    await expectNoPopup(page);
    await shot(page, 'VF-SEH-10-03', [
      { target: editor, text: '5. db.items.find({ a: "Obj (trong chuỗi) và ({ Obj (tên khoá) không có popup)' },
    ]);
  });
});

// Redis (05)
test.describe('Gợi ý Redis (R7)', () => {
  let blocked: string | null = null;
  test.beforeAll(() => {
    blocked = prepareRedis();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
  });

  test('VF-SEH-05 Redis: tên lệnh kèm cú pháp ở db 1, lệnh hai từ, không gợi ý key', async ({ page }) => {
    await ensureNetworkProfile(page, 'redis', REDIS.profile, REDIS.port, '');
    await ensureTree(page, REDIS.profile);
    const editor = await openTab(page, REDIS.profile, 'db1');

    await typeUntil(page, editor, 'HS', async () => {
      await expect(option(page, 'HSET')).toBeVisible({ timeout: 3_000 });
    });
    await expect(detailOf(option(page, 'HSET'))).toContainText('HSET key field value');
    await shot(page, 'VF-SEH-05-01', [
      { target: editor, text: '1. Tab chọn db1, gõ HS' },
      { target: option(page, 'HSET'), text: '2. Popup HSET kèm cú pháp', place: 'right' },
    ]);

    await typeFresh(page, editor, 'CONFIG ');
    await expect(option(page, 'CONFIG GET')).toBeVisible();
    await shot(page, 'VF-SEH-05-02', [
      { target: editor, text: '3. Gõ CONFIG (có dấu cách)' },
      { target: option(page, 'CONFIG GET'), text: '4. Popup CONFIG GET', place: 'right' },
    ]);

    await typeFresh(page, editor, 'GET de');
    await expectNoPopup(page);
    await expect(errorToast(page)).toHaveCount(0);
    await shot(page, 'VF-SEH-05-03', [{ target: editor, text: '5. GET de: không có popup, không có toast lỗi' }]);
  });
});
