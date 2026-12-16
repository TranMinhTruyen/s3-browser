// Verify sprint-21, branch SP-21/erd_view. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/erd_view node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  annotatedShot,
  callBackend,
  expect,
  hideToasts,
  type Note,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Browser = Page extends { context(): { browser(): infer B } } ? NonNullable<B> : never;
type Locator = ReturnType<Page['locator']>;
type Kind = 'postgresql' | 'mysql' | 'mariadb' | 'sqlserver';

const NAV = 'pages/sql/sqlNavbar';
const MODAL = 'pages/sql/modals/dbProfileModal';
const TS = 'pages/sql/tableStructure';
const ERD = 'pages/erd/erd';
const SETTING = 'components/modals/settingModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'erd.sqlite');
const FIXTURE_DB = 'e2e_erd';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const PG = {
  profile: 'VF ERD PostgreSQL',
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
};
const SQLITE_PROFILE = 'VF ERD SQLite';

const PG_ADMIN = `DROP DATABASE IF EXISTS ${FIXTURE_DB} WITH (FORCE);\nCREATE DATABASE ${FIXTURE_DB};\n`;
// 7 bảng của public + audit.logs (bảng ngoài schema) và 5 khoá ngoại: 2 cột, tự tham chiếu, sang schema khác.
const PG_SETUP = `
CREATE TABLE customers (id integer PRIMARY KEY, full_name text);
CREATE TABLE orders (id integer PRIMARY KEY, customer_id integer, total numeric(10,2),
  CONSTRAINT fk_orders_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE CASCADE);
CREATE TABLE order_items (order_id integer, line_no integer, product text, PRIMARY KEY (order_id, line_no),
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders (id));
CREATE TABLE order_notes (order_id integer, line_no integer, note text,
  CONSTRAINT fk_notes_item FOREIGN KEY (order_id, line_no) REFERENCES order_items (order_id, line_no) ON DELETE CASCADE);
CREATE TABLE employees (id integer PRIMARY KEY, manager_id integer,
  CONSTRAINT fk_employees_manager FOREIGN KEY (manager_id) REFERENCES employees (id));
CREATE SCHEMA audit;
CREATE TABLE audit.logs (id integer PRIMARY KEY, message text);
CREATE TABLE log_refs (id integer PRIMARY KEY, log_id integer,
  CONSTRAINT fk_logrefs_log FOREIGN KEY (log_id) REFERENCES audit.logs (id));
CREATE TABLE shipments (id integer PRIMARY KEY, customer_ref integer, label text);
`;
const PUBLIC_TABLES = ['customers', 'orders', 'order_items', 'order_notes', 'employees', 'log_refs', 'shipments'];
const FK_NAMES = ['fk_orders_customer', 'fk_items_order', 'fk_notes_item', 'fk_employees_manager', 'fk_logrefs_log'];
// Chữ rút gọn có chủ ý (tên khoá ngoại, kiểu dữ liệu dài) được bỏ qua khi kiểm cắt chữ.
// Số đường nối: 4 khoá ngoại 1 cột + 2 cặp cột của fk_notes_item.
const EDGE_COUNT = 6;
const ALLOW_CLIPPED = [...FK_NAMES, 'integer', 'text', 'numeric(10,2)'];

// MySQL, MariaDB, SQL Server: parent(id) và child(id, parent_id), chưa có khoá ngoại.
const MYSQL_SETUP = `
DROP DATABASE IF EXISTS ${FIXTURE_DB};
CREATE DATABASE ${FIXTURE_DB};
USE ${FIXTURE_DB};
CREATE TABLE parent (id INT PRIMARY KEY, name VARCHAR(50));
CREATE TABLE child (id INT PRIMARY KEY, parent_id INT) ENGINE=InnoDB;
`;
const MSSQL_SETUP = `
IF DB_ID('${FIXTURE_DB}') IS NOT NULL BEGIN ALTER DATABASE ${FIXTURE_DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${FIXTURE_DB}; END
GO
CREATE DATABASE ${FIXTURE_DB}
GO
USE ${FIXTURE_DB}
GO
CREATE TABLE dbo.parent (id INT PRIMARY KEY, name NVARCHAR(50));
CREATE TABLE dbo.child (id INT PRIMARY KEY, parent_id INT);
GO
`;
const MYSQL_CLIENT = 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N';
const MARIADB_CLIENT = 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -N';
const MSSQL_CLIENT = '/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b -I -h -1';

const FK_NAME_NEW = 'fk_vf_child_parent';
const ENGINES = [
  {
    title: 'MySQL',
    kind: 'mysql' as const,
    profile: 'VF ERD MySQL',
    container: process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql',
    port: process.env.MYSQL_PORT ?? '10030',
    user: 'root',
    client: MYSQL_CLIENT,
    setup: MYSQL_SETUP,
    drop: `DROP DATABASE IF EXISTS ${FIXTURE_DB};`,
    check: `SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='${FIXTURE_DB}' AND CONSTRAINT_NAME='${FK_NAME_NEW}';`,
    shot: 'VF-ERD-06-01',
  },
  {
    title: 'MariaDB',
    kind: 'mariadb' as const,
    profile: 'VF ERD MariaDB',
    container: process.env.E2E_MARIADB_CONTAINER ?? 's3b-test-mariadb',
    port: process.env.MARIADB_PORT ?? '10031',
    user: 'root',
    client: MARIADB_CLIENT,
    setup: MYSQL_SETUP,
    drop: `DROP DATABASE IF EXISTS ${FIXTURE_DB};`,
    check: `SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='${FIXTURE_DB}' AND CONSTRAINT_NAME='${FK_NAME_NEW}';`,
    shot: 'VF-ERD-06-02',
  },
  {
    title: 'SQL Server',
    kind: 'sqlserver' as const,
    profile: 'VF ERD SQL Server',
    container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql',
    port: process.env.MSSQL_PORT ?? '10033',
    user: 'sa',
    client: MSSQL_CLIENT,
    setup: MSSQL_SETUP,
    drop: `IF DB_ID('${FIXTURE_DB}') IS NOT NULL BEGIN ALTER DATABASE ${FIXTURE_DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${FIXTURE_DB}; END\nGO\n`,
    check: `SET NOCOUNT ON;\nSELECT delete_referential_action_desc FROM ${FIXTURE_DB}.sys.foreign_keys WHERE name='${FK_NAME_NEW}';\nGO\n`,
    shot: 'VF-ERD-06-03',
  },
];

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

const psql = (db: string, ...extra: string[]) => [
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
  ...extra,
];
const preparePostgres = () =>
  prepare(PG.container, [
    { args: psql('postgres'), input: PG_ADMIN },
    { args: psql(FIXTURE_DB), input: PG_SETUP },
  ]);
const dropPostgres = () => docker(psql('postgres'), `DROP DATABASE IF EXISTS ${FIXTURE_DB} WITH (FORCE);`);
/** Số constraint khoá ngoại tên `name` trong database thử nghiệm PostgreSQL. */
const pgFkCount = (name: string) =>
  docker(
    psql(FIXTURE_DB, '-t', '-A', '-c', `SELECT count(*) FROM pg_constraint WHERE contype='f' AND conname='${name}'`)
  ).stdout.trim();

/** Ngắt kết nối mọi hồ sơ VF ERD đang nối: tránh để app giữ kết nối tới database sắp bị DROP khi worker mới chạy lại beforeAll. */
async function releaseConnections(browser: Browser) {
  const page = await browser.newPage();
  await page.goto('/');
  const all = await callBackend<{ dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] }>(
    page,
    'DbHandler',
    'GetAllDbProfile'
  );
  const { dbProfiles = [], connectedIds = [] } = all.body ?? {};
  for (const p of dbProfiles)
    if (p.name.startsWith('VF ERD ') && connectedIds.includes(p.id))
      await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
  await page.close();
}

const shell = (container: string, client: string) => ['exec', '-i', container, 'sh', '-c', client];

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const schemaRow = (page: Page, pid: string, schema: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-schema="${schema}"][data-schema-database="${db}"]`);
const DIMMED = 'var(--mantine-color-dimmed)';
const READY = 'var(--mantine-color-violet-6)';
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });

// ---------- Cửa sổ chính: hồ sơ, cây, menu View ERD ----------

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

/** Tạo hồ sơ mạng nếu chưa có (database để trống). */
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
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.username') }).fill(user);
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

async function ensureProfileKey(c: Locator) {
  const pid = await c.getAttribute('data-profile-key');
  if (!pid) throw new Error('card không có data-profile-key');
  return pid;
}

/** Mở database (double-click khi còn mờ) và chờ icon chuyển màu sẵn sàng. */
async function openDb(page: Page, pid: string, db: string) {
  const row = dbRow(page, pid, db);
  await expect(row).toBeVisible({ timeout: 30_000 });
  if ((await strokes(row)).includes(DIMMED)) await row.dblclick();
  await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
  return row;
}

/** Hàng schema của database đã mở; cây chưa bung thì bung bằng double-click database. */
async function openSchemaRow(page: Page, pid: string, db: string, schema: string) {
  const db0 = await openDb(page, pid, db);
  const row = schemaRow(page, pid, schema, db);
  await row.waitFor({ timeout: 3_000 }).catch(() => db0.dblclick());
  await expect(row).toBeVisible({ timeout: 15_000 });
  return row;
}

/** Chuột phải hàng (schema hoặc database phẳng) và chọn View ERD. */
async function clickViewErd(page: Page, row: Locator) {
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErd'), exact: true }).click();
}

// ---------- Cửa sổ ERD (trang thứ hai /?window=erd trong cùng context) ----------

/** Gom warning/error/pageerror của một trang (bỏ banner của Wails ở server mode). */
function watch(p: Page): string[] {
  const errors: string[] = [];
  p.on('console', msg => {
    if ((msg.type() === 'warning' || msg.type() === 'error') && !msg.text().includes('Browser Environment Detected'))
      errors.push(`[${msg.type()}] ${msg.text()}`);
  });
  p.on('pageerror', err => errors.push(`[pageerror] ${err.message}`));
  return errors;
}

type ErdWindow = { erd: Page; errors: string[] };

/** Mở trang ERD sau khi đã bấm View ERD ở trang chính (yêu cầu chờ được lấy một lần khi trang nạp). */
async function openErdWindow(main: Page): Promise<ErdWindow> {
  const erd = await main.context().newPage();
  const errors = watch(erd);
  await erd.goto('/?window=erd');
  return { erd, errors };
}

const erdTitle = (schema: string, lang = 'en') => t(ERD, 'erd.title', { schema }, lang);
const erdTab = (erd: Page, schema: string) => erd.getByRole('tab', { name: erdTitle(schema) });
const nodes = (erd: Page) => erd.locator('.react-flow__node');
/** Bảng trên sơ đồ theo chữ trên header (`audit.logs` cho bảng ngoài schema). */
const erdNode = (erd: Page, name: string) => nodes(erd).filter({ has: erd.getByText(name, { exact: true }) });
const column = (erd: Page, table: string, col: string) => erdNode(erd, table).locator(`[data-column="${col}"]`);
const listRow = (erd: Page, name: string) => erd.locator('button.ds-row', { hasText: new RegExp(`^${name}$`) });
const searchBox = (erd: Page) => erd.getByRole('searchbox', { name: t(ERD, 'erd.search') });
const newFkButton = (erd: Page) => erd.getByRole('button', { name: t(ERD, 'erd.fk.new'), exact: true });
const refreshButton = (erd: Page) => erd.getByRole('button', { name: t(ERD, 'erd.refresh'), exact: true });
const notice = (erd: Page) => erd.getByRole('status');
/** Khối chứa nhãn thuộc tính (nhãn + giá trị) ở panel phải. */
const property = (erd: Page, key: string) => erd.getByText(t(ERD, key), { exact: true }).locator('..');
const fkDialog = (erd: Page) => erd.getByRole('dialog');
/** Các ô chọn ở toolbar: hồ sơ, database, schema (tuỳ loại DB). */
const pickers = (erd: Page) => erd.locator('.ds-bar button[aria-haspopup="listbox"]');
const addTabButton = (erd: Page) => erd.getByRole('button', { name: t('common', 'tab.add'), exact: true });
/** Mở ô chọn rồi chọn mục theo tên. */
async function choose(erd: Page, picker: Locator, name: string) {
  await picker.click();
  await erd.getByRole('option', { name, exact: true }).click();
}

/** Chờ sơ đồ của tab đang hiện nạp xong (có ít nhất một bảng). */
async function waitDiagram(erd: Page) {
  await expect(nodes(erd).first()).toBeVisible({ timeout: 30_000 });
}

/** Mở ERD của schema `public` (PostgreSQL) từ cây ở trang chính rồi mở trang ERD. */
async function openPgErd(main: Page): Promise<ErdWindow & { pid: string }> {
  await ensureNetworkProfile(main, 'postgresql', PG.profile, PG.port, 'postgres');
  const pid = await ensureTree(main, PG.profile);
  await clickViewErd(main, await openSchemaRow(main, pid, FIXTURE_DB, 'public'));
  const win = await openErdWindow(main);
  await expect(erdTab(win.erd, 'public')).toBeVisible({ timeout: 30_000 });
  await waitDiagram(win.erd);
  return { ...win, pid };
}

/** Ghi lại ảnh rồi đóng trang ERD; trang ERD phải không có warning/error trong console. */
async function closeErd({ erd, errors }: ErdWindow) {
  await erd.close();
  expect(errors, 'console of the ERD window must stay clean').toEqual([]);
}

/** Chọn hai cột trong chế độ New Foreign Key. */
async function pickColumns(erd: Page, from: [string, string], to: [string, string]) {
  await newFkButton(erd).click();
  await expect(notice(erd)).toHaveText(t(ERD, 'erd.fk.pickSource'));
  await column(erd, ...from).click();
  await expect(notice(erd)).toHaveText(t(ERD, 'erd.fk.pickTarget'));
  await column(erd, ...to).click();
  await expect(fkDialog(erd)).toBeVisible();
}

// ---------- Case ----------

test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('ERD trên PostgreSQL (R6)', () => {
  // Không serial: các case độc lập (case fail không làm case sau bị skip); chỉ dùng chung database tạo ở beforeAll.
  // VF-ERD-04 thêm một khoá ngoại nên VF-ERD-01 (đếm khoá ngoại) phải chạy trước nó; Playwright chạy theo thứ tự file với 1 worker.
  let blocked: string | null = null;
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await releaseConnections(browser);
    blocked = preparePostgres();
  });
  test.afterAll(() => {
    if (blocked === null) dropPostgres();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(180_000);
  });

  test('VF-ERD-01 PostgreSQL: View ERD ở schema mở tab, đủ bảng và đường khoá ngoại', async ({ page }) => {
    const win = await openPgErd(page);
    const { erd } = win;

    await expect(erd.getByRole('tab')).toHaveCount(1);
    for (const name of PUBLIC_TABLES) await expect(erdNode(erd, name)).toBeVisible();
    // Bảng ngoài schema hiện kèm tên schema.
    await expect(erdNode(erd, 'audit.logs')).toBeVisible();
    await expect(nodes(erd)).toHaveCount(PUBLIC_TABLES.length + 1);
    // Một đường nối cho mỗi cặp cột: fk_notes_item có 2 cột nên 5 khoá ngoại ra 6 đường; danh sách trái đếm theo khoá ngoại.
    await expect(erd.locator('.react-flow__edge')).toHaveCount(EDGE_COUNT);
    await expect(erd.getByText(`${t(ERD, 'erd.foreignKeys')} (${FK_NAMES.length})`, { exact: true })).toBeVisible();
    await shot(erd, 'VF-ERD-01-01', [
      { target: erdTab(erd, 'public'), text: '1. Tab ERD public', place: 'bottom' },
      { target: erdNode(erd, 'orders'), text: '2. Bảng orders; 8 bảng gồm audit.logs ngoài schema' },
      { target: erd.locator('.react-flow__edge').first(), text: '3. Đường khoá ngoại', place: 'bottom' },
    ]);

    // 2 cột, tự tham chiếu, schema khác: chọn từng khoá ngoại trong danh sách rồi đối chiếu panel thuộc tính.
    const cases: [string, string, string, string][] = [
      ['fk_notes_item', 'order_notes.order_id, order_notes.line_no', 'public.order_items', 'order_id, line_no'],
      ['fk_employees_manager', 'employees.manager_id', 'public.employees', 'id'],
      ['fk_logrefs_log', 'log_refs.log_id', 'audit.logs', 'id'],
    ];
    for (const [i, [fk, cols, refTable, refCols]] of cases.entries()) {
      await listRow(erd, fk).click();
      await expect(property(erd, 'erd.columns')).toContainText(cols);
      await expect(property(erd, 'erd.referencedTable')).toContainText(refTable);
      await expect(property(erd, 'erd.referencedColumns')).toContainText(refCols);
      await shot(erd, `VF-ERD-01-0${i + 2}`, [
        { target: listRow(erd, fk), text: `4. Chọn khoá ngoại ${fk}`, place: 'right' },
        { target: property(erd, 'erd.referencedTable'), text: `5. Bảng tham chiếu ${refTable}`, place: 'left' },
      ]);
    }
    await closeErd(win);
  });

  test('VF-ERD-02 PostgreSQL: mở lại schema không thêm tab, schema thứ hai thêm tab, vị trí bảng được giữ', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd, pid } = win;
    await expect(erd.getByRole('tab')).toHaveCount(1);

    // Mở lại cùng schema: vẫn một tab.
    await clickViewErd(page, schemaRow(page, pid, 'public', FIXTURE_DB));
    await page.waitForTimeout(1_500);
    await expect(erd.getByRole('tab')).toHaveCount(1);

    // Schema thứ hai: thêm tab.
    await clickViewErd(page, await openSchemaRow(page, pid, FIXTURE_DB, 'audit'));
    await expect(erd.getByRole('tab')).toHaveCount(2);
    await expect(erdTab(erd, 'audit')).toBeVisible();
    await expect(erdNode(erd, 'logs')).toBeVisible({ timeout: 30_000 });
    await shot(erd, 'VF-ERD-02-01', [
      { target: erdTab(erd, 'public'), text: '1. Mở lại public: vẫn một tab public', place: 'bottom' },
      { target: erdTab(erd, 'audit'), text: '2. Mở audit: thêm tab thứ hai', place: 'bottom' },
    ]);

    // Kéo bảng orders, đổi tab, quay lại: vị trí giữ nguyên.
    await erdTab(erd, 'public').click();
    const orders = erdNode(erd, 'orders');
    await expect(orders).toBeVisible({ timeout: 30_000 });
    const before = await orders.boundingBox();
    if (!before) throw new Error('orders không có bounding box');
    const grab = { x: before.x + before.width / 2, y: before.y + 12 };
    await erd.mouse.move(grab.x, grab.y);
    await erd.mouse.down();
    await erd.mouse.move(grab.x + 60, grab.y + 40, { steps: 5 });
    await erd.mouse.move(grab.x + 140, grab.y + 90, { steps: 5 });
    await erd.mouse.up();
    const moved = await orders.boundingBox();
    if (!moved) throw new Error('orders không có bounding box sau khi kéo');
    expect(Math.abs(moved.x - before.x) + Math.abs(moved.y - before.y)).toBeGreaterThan(100);

    await erdTab(erd, 'audit').click();
    await expect(erdNode(erd, 'logs')).toBeVisible({ timeout: 30_000 });
    await erdTab(erd, 'public').click();
    await expect(orders).toBeVisible({ timeout: 30_000 });
    const back = await orders.boundingBox();
    expect(Math.abs((back?.x ?? 0) - moved.x)).toBeLessThanOrEqual(3);
    expect(Math.abs((back?.y ?? 0) - moved.y)).toBeLessThanOrEqual(3);
    await shot(erd, 'VF-ERD-02-02', [
      { target: orders, text: '3. Kéo orders sang phải, đổi tab rồi quay lại: vị trí giữ nguyên' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-03 PostgreSQL: tìm bảng ở panel trái, chọn bảng và khoá ngoại thì panel phải đúng', async ({ page }) => {
    const win = await openPgErd(page);
    const { erd } = win;

    await searchBox(erd).fill('orders');
    await expect(listRow(erd, 'orders')).toBeVisible();
    await expect(listRow(erd, 'customers')).toHaveCount(0);
    await listRow(erd, 'orders').click();
    await expect(nodes(erd).filter({ has: erd.locator('[data-selected]') })).toHaveCount(1);
    await expect(nodes(erd).filter({ has: erd.locator('[data-selected]') })).toContainText('orders');
    await expect(erd.getByText(`${t(ERD, 'erd.columns')} (3)`, { exact: true })).toBeVisible();
    await expect(property(erd, 'erd.schema')).toContainText('public');
    await shot(erd, 'VF-ERD-03-01', [
      { target: searchBox(erd), text: '1. Gõ orders vào ô tìm', place: 'right' },
      { target: listRow(erd, 'orders'), text: '2. Click orders', place: 'right' },
      { target: erdNode(erd, 'orders'), text: '3. Bảng được chọn, panel phải hiện 3 cột' },
    ]);

    await searchBox(erd).fill('fk_orders_customer');
    await listRow(erd, 'fk_orders_customer').click();
    await expect(property(erd, 'erd.fk.onDelete')).toContainText(/CASCADE/i);
    await expect(property(erd, 'erd.referencedTable')).toContainText('public.customers');
    // Cả hai bảng của khoá ngoại nằm giữa sơ đồ, không chỉ bảng nguồn.
    await expect
      .poll(async () => {
        const [canvas, from, to] = await Promise.all([
          erd.locator('.react-flow').boundingBox(),
          erdNode(erd, 'orders').boundingBox(),
          erdNode(erd, 'customers').boundingBox(),
        ]);
        if (!canvas || !from || !to) return Number.POSITIVE_INFINITY;
        const middle = (start: 'x' | 'y', size: 'width' | 'height') =>
          (Math.min(from[start], to[start]) + Math.max(from[start] + from[size], to[start] + to[size])) / 2 -
          (canvas[start] + canvas[size] / 2);
        return Math.max(Math.abs(middle('x', 'width')), Math.abs(middle('y', 'height')));
      })
      .toBeLessThan(3);
    await shot(erd, 'VF-ERD-03-02', [
      { target: listRow(erd, 'fk_orders_customer'), text: '4. Chọn khoá ngoại fk_orders_customer', place: 'right' },
      { target: property(erd, 'erd.fk.onDelete'), text: '5. ON DELETE = CASCADE', place: 'left' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-04 PostgreSQL: New Foreign Key, chọn hai cột, xem trước có ALTER TABLE, Create tạo constraint', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd } = win;
    const name = 'fk_vf_shipments_customer';
    const edgesBefore = await erd.locator('.react-flow__edge').count();

    await pickColumns(erd, ['shipments', 'customer_ref'], ['customers', 'id']);
    const dialog = fkDialog(erd);
    await dialog.getByRole('textbox', { name: t(ERD, 'erd.fk.constraintName') }).fill(name);
    await expect(dialog).toContainText('ALTER TABLE', { timeout: 15_000 });
    await shot(erd, 'VF-ERD-04-01', [
      { target: dialog.getByRole('textbox', { name: t(ERD, 'erd.fk.constraintName') }), text: '1. Đặt tên constraint' },
      { target: dialog.locator('pre'), text: '2. Xem trước có ALTER TABLE', place: 'top' },
    ]);
    expect(pgFkCount(name)).toBe('0');

    await dialog.getByRole('button', { name: t(ERD, 'erd.fk.create'), exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect(erd.locator('.react-flow__edge')).toHaveCount(edgesBefore + 1, { timeout: 30_000 });
    await expect(listRow(erd, name)).toBeVisible();
    expect(pgFkCount(name)).toBe('1');
    await shot(erd, 'VF-ERD-04-02', [
      { target: erdNode(erd, 'shipments'), text: '3. Create: bảng shipments có đường nối mới tới customers' },
      { target: listRow(erd, name), text: '4. Khoá ngoại mới trong danh sách', place: 'right' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-05 PostgreSQL: cột sai kiểu báo lỗi trong hộp thoại, Esc khi đang chọn cột thì huỷ', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd } = win;
    const name = 'fk_vf_bad_type';

    await pickColumns(erd, ['shipments', 'label'], ['customers', 'id']);
    const dialog = fkDialog(erd);
    const nameBox = dialog.getByRole('textbox', { name: t(ERD, 'erd.fk.constraintName') });
    await nameBox.fill(name);
    await dialog.getByRole('button', { name: t(ERD, 'erd.fk.create'), exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeVisible({ timeout: 30_000 });
    await expect(dialog.getByRole('alert')).not.toHaveText('');
    await expect(dialog).toBeVisible();
    await expect(nameBox).toHaveValue(name);
    await shot(erd, 'VF-ERD-05-01', [
      { target: dialog.getByRole('alert'), text: '1. Lỗi ngay trong hộp thoại', place: 'top' },
      { target: nameBox, text: '2. Tên đã sửa vẫn còn nguyên' },
    ]);
    await button(dialog, 'common', 'button.cancel').click();
    await expect(dialog).toBeHidden();
    expect(pgFkCount(name)).toBe('0');

    // Esc khi đang chọn cột: thoát chế độ nối, không mở hộp thoại.
    await newFkButton(erd).click();
    await column(erd, 'shipments', 'customer_ref').click();
    await expect(notice(erd)).toHaveText(t(ERD, 'erd.fk.pickTarget'));
    await erd.keyboard.press('Escape');
    await erd.keyboard.press('Escape');
    await expect(notice(erd)).toHaveCount(0);
    await expect(newFkButton(erd)).toHaveAttribute('aria-pressed', 'false');
    await expect(fkDialog(erd)).toHaveCount(0);
    await shot(erd, 'VF-ERD-05-02', [
      { target: newFkButton(erd), text: '3. Esc khi đang chọn cột: thoát chế độ nối', place: 'bottom' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-08 PostgreSQL: ngắt kết nối ở trang chính thì ERD còn sơ đồ, nút tắt; kết nối lại thì bật', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd } = win;
    await expect(refreshButton(erd)).toBeEnabled();
    await expect(newFkButton(erd)).toBeEnabled();

    await card(page, PG.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true }).click();
    await expect(notice(erd)).toHaveText(t(ERD, 'erd.disconnected'), { timeout: 30_000 });
    await expect(refreshButton(erd)).toBeDisabled();
    await expect(newFkButton(erd)).toBeDisabled();
    await expect(erdNode(erd, 'orders')).toBeVisible();
    await shot(erd, 'VF-ERD-08-01', [
      { target: notice(erd), text: '1. Thông báo mất kết nối, sơ đồ vẫn còn', place: 'bottom' },
      { target: refreshButton(erd), text: '2. Refresh tắt', place: 'bottom' },
      { target: newFkButton(erd), text: '3. New Foreign Key tắt', place: 'bottom' },
    ]);

    await card(page, PG.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.connect'), exact: true }).click();
    // Connect chỉ mở database chính của hồ sơ: tab ERD của e2e_erd vẫn báo mất kết nối tới khi mở lại database này.
    const c = card(page, PG.profile);
    const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
    const collapse = c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true });
    await expect(expand.or(collapse)).toBeVisible({ timeout: 30_000 });
    if (await expand.isVisible()) await expand.click();
    const row = dbRow(page, await ensureProfileKey(c), FIXTURE_DB);
    await expect(row).toBeVisible({ timeout: 30_000 });
    expect(await strokes(row)).toContain(DIMMED);
    await expect(notice(erd)).toHaveText(t(ERD, 'erd.disconnected'));
    await expect(refreshButton(erd)).toBeDisabled();
    await expect(newFkButton(erd)).toBeDisabled();
    await shot(erd, 'VF-ERD-08-02', [
      {
        target: notice(erd),
        text: '4. Đã Connect nhưng database e2e_erd chưa mở: vẫn báo mất kết nối',
        place: 'bottom',
      },
      { target: row, text: '5. Database e2e_erd còn đóng trên cây', place: 'right' },
    ]);

    await openDb(page, await ensureProfileKey(c), FIXTURE_DB);
    await expect(notice(erd)).toHaveCount(0, { timeout: 30_000 });
    await expect(refreshButton(erd)).toBeEnabled();
    await expect(newFkButton(erd)).toBeEnabled();
    await shot(erd, 'VF-ERD-08-03', [
      { target: refreshButton(erd), text: '6. Mở lại database: Refresh bật', place: 'bottom' },
      { target: newFkButton(erd), text: '7. New Foreign Key bật', place: 'bottom' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-09 PostgreSQL: double click bảng mở tab bảng ở trang chính (chế độ SQL)', async ({ page }) => {
    const win = await openPgErd(page);
    const { erd } = win;

    // Đặt trang chính ở chế độ S3 để thấy việc chuyển sang SQL.
    await switchMode(page, 's3');
    await erdNode(erd, 'orders').getByText('orders', { exact: true }).dblclick();
    const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true });
    await expect(data).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('tab', { name: /orders/ }).first()).toBeVisible();
    await shot(page, 'VF-ERD-09-01', [{ target: data, text: '1. Trang chính sang chế độ SQL, mở tab bảng orders' }]);
    await closeErd(win);
  });

  test('VF-ERD-10 PostgreSQL: theme, cỡ, ngôn ngữ đổi ở trang chính thì ERD đổi theo, 3 cỡ không cắt chữ', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd } = win;
    await expect(erd.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'light');
    await expect(erd.locator('html')).toHaveCSS('font-size', '16px');

    await page.getByRole('button', { name: t(SETTING, 'title'), exact: true }).click();
    const pick = async (labelKey: string, optionText: string, lang = 'en') => {
      await page.getByRole('combobox', { name: t(SETTING, labelKey, {}, lang), exact: true }).click();
      await page.getByRole('option', { name: optionText, exact: true }).click();
    };
    const apply = (lang = 'en') =>
      page.getByRole('button', { name: t(SETTING, 'button.apply', {}, lang), exact: true }).click();

    await pick('label.theme', t(SETTING, 'option.theme.dark'));
    await apply();
    await expect(erd.locator('html')).toHaveAttribute('data-mantine-color-scheme', 'dark');

    // Cỡ giao diện là slider (3 nấc, bắt đầu ở medium): đổi bằng phím mũi tên, mỗi nấc là một lần chọn xong.
    const sizes = [
      ['small', 14, 'ArrowLeft'],
      ['medium', 16, 'ArrowRight'],
      ['large', 18, 'ArrowRight'],
    ] as const;
    const slider = page.getByRole('slider', { name: t(SETTING, 'label.size'), exact: true });
    for (const [i, [size, rootPx, key]] of sizes.entries()) {
      await slider.focus();
      await page.keyboard.press(key);
      await expect(slider).toHaveAttribute('aria-valuenow', String(i));
      await apply();
      await expect(erd.locator('html')).toHaveCSS('font-size', `${rootPx}px`);
      await expect(erdNode(erd, 'orders')).toBeVisible({ timeout: 30_000 });
      await erd.waitForTimeout(800);
      const clipped = await erd.evaluate(allowed => {
        const out: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>('body *')) {
          const text = el.textContent?.trim() ?? '';
          if (!text || el.children.length > 0 || el.clientWidth === 0) continue;
          if (el.scrollWidth > el.clientWidth + 1 && !allowed.includes(text)) out.push(text);
        }
        return out;
      }, ALLOW_CLIPPED);
      expect(clipped, `chữ bị cắt ở cỡ ${size}`).toEqual([]);
      await shot(erd, `VF-ERD-10-0${i + 1}`, [
        { target: erdTab(erd, 'public'), text: `${i + 1}. Theme tối, cỡ ${size}: không cắt chữ`, place: 'bottom' },
      ]);
    }

    await pick('label.language', 'Tiếng Việt');
    await apply('vi');
    await expect(erd.getByRole('tab', { name: erdTitle('public', 'vi') })).toBeVisible({ timeout: 30_000 });
    await expect(erd.getByRole('button', { name: t(ERD, 'erd.refresh', {}, 'vi'), exact: true })).toBeVisible();
    await expect(erd.getByRole('button', { name: t(ERD, 'erd.fk.new', {}, 'vi'), exact: true })).toBeVisible();
    await shot(erd, 'VF-ERD-10-04', [
      {
        target: erd.getByRole('tab', { name: erdTitle('public', 'vi') }),
        text: '4. Ngôn ngữ Tiếng Việt',
        place: 'bottom',
      },
      {
        target: erd.getByRole('button', { name: t(ERD, 'erd.fk.new', {}, 'vi'), exact: true }),
        text: '5. Nút đổi theo ngôn ngữ',
        place: 'bottom',
      },
    ]);
    await page.getByRole('button', { name: t(SETTING, 'button.cancel', {}, 'vi'), exact: true }).click();
    await closeErd(win);
  });

  test('VF-ERD-12 PostgreSQL: nút + thêm tab trống, chọn hồ sơ và database mở sơ đồ, database đã mở thì chuyển tới tab cũ', async ({
    page,
  }) => {
    await ensureNetworkProfile(page, 'postgresql', PG.profile, PG.port, 'postgres');
    const pid = await ensureTree(page, PG.profile);
    // Điều kiện cho bước kiểm cây chính ở cuối: cây đã nạp và e2e_erd đang đóng (các case trước có thể đã mở).
    await expect(dbRow(page, pid, FIXTURE_DB)).toBeVisible({ timeout: 30_000 });
    // Chỉ đóng khi đang mở (qua UI: backend không làm cây chính mờ).
    if ((await strokes(dbRow(page, pid, FIXTURE_DB))).includes(READY)) {
      await dbRow(page, pid, FIXTURE_DB).click({ button: 'right' });
      await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.closeDatabase'), exact: true }).click();
    }
    await expect.poll(() => strokes(dbRow(page, pid, FIXTURE_DB)), { timeout: 30_000 }).toContain(DIMMED);
    // Trang chính tải lại nên cây mờ dù backend còn mở e2e_erd từ case trước, và OpenDatabase của ERD không phát event:
    // đóng thêm ở backend (gọi lại nhiều lần vẫn an toàn) để ERD thật sự phải mở database.
    await callBackend(page, 'DbHandler', 'CloseDatabase', { profileId: pid, database: FIXTURE_DB });
    // Mở thẳng /?window=erd, không có yêu cầu View ERD nào: chưa có tab.
    const win = await openErdWindow(page);
    const { erd } = win;
    await expect(erd.getByText(t(ERD, 'erd.noTab'), { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(erd.getByRole('tab')).toHaveCount(0);
    await expect(pickers(erd)).toHaveCount(0);

    await addTabButton(erd).click();
    await expect(erd.getByRole('tab')).toHaveCount(1);
    await expect(erd.getByRole('tab', { name: t(ERD, 'erd.newTab') })).toBeVisible();
    await expect(erd.getByText(t(ERD, 'erd.picker.hint'), { exact: true })).toBeVisible();
    // Chưa chọn hồ sơ: chỉ có ô hồ sơ, chưa có nút New Foreign Key.
    await expect(pickers(erd)).toHaveCount(1);
    await expect(newFkButton(erd)).toHaveCount(0);
    await shot(erd, 'VF-ERD-12-01', [
      { target: erd.getByRole('tab', { name: t(ERD, 'erd.newTab') }), text: '1. Nút +: tab trống', place: 'bottom' },
      { target: pickers(erd).first(), text: '2. Ô hồ sơ (chưa chọn)', place: 'bottom' },
      { target: erd.getByText(t(ERD, 'erd.picker.hint'), { exact: true }), text: '3. Gợi ý chọn hồ sơ và database' },
    ]);

    // Hồ sơ không ghi database đăng nhập: sau khi chọn hồ sơ phải chọn database, sơ đồ chưa mở.
    await choose(erd, pickers(erd).first(), PG.profile);
    await expect(pickers(erd)).toHaveCount(3);
    await expect(erd.getByText(t(ERD, 'erd.picker.hint'), { exact: true })).toBeVisible();
    await expect(nodes(erd)).toHaveCount(0);

    // Chọn database chưa mở thì ERD tự mở; schema mặc định public.
    await choose(erd, pickers(erd).nth(1), FIXTURE_DB);
    await expect(erdTab(erd, 'public')).toBeVisible({ timeout: 30_000 });
    await waitDiagram(erd);
    await expect(erd.getByRole('tab')).toHaveCount(1);
    await expect(pickers(erd).nth(0)).toContainText(PG.profile);
    await expect(pickers(erd).nth(1)).toContainText(FIXTURE_DB);
    await expect(pickers(erd).nth(2)).toContainText('public');
    // ERD tự mở database: cây trang chính cũng mở nó (SqlWorkspace nghe DbConnectionChanged).
    await expect.poll(() => strokes(dbRow(page, pid, FIXTURE_DB)), { timeout: 30_000 }).toContain(READY);
    await expect(erdNode(erd, 'orders')).toBeVisible();
    await shot(erd, 'VF-ERD-12-02', [
      { target: pickers(erd).nth(1), text: '4. Chọn database e2e_erd', place: 'bottom' },
      { target: pickers(erd).nth(2), text: '5. Schema mặc định public', place: 'bottom' },
      { target: erdTab(erd, 'public'), text: '6. Tab trống thành tab sơ đồ', place: 'bottom' },
    ]);

    // Chọn lại sơ đồ đã mở ở tab khác: chuyển tới tab đó, tab trống tự đóng.
    await addTabButton(erd).click();
    await expect(erd.getByRole('tab')).toHaveCount(2);
    await choose(erd, pickers(erd).first(), PG.profile);
    await choose(erd, pickers(erd).nth(1), FIXTURE_DB);
    await expect(erd.getByRole('tab')).toHaveCount(1, { timeout: 30_000 });
    await expect(erdTab(erd, 'public')).toHaveAttribute('aria-selected', 'true');
    await expect(erd.getByRole('tab', { name: t(ERD, 'erd.newTab') })).toHaveCount(0);
    await waitDiagram(erd);
    await shot(erd, 'VF-ERD-12-03', [
      { target: erdTab(erd, 'public'), text: '7. Sơ đồ đã mở: chuyển về tab public, tab trống đóng', place: 'bottom' },
    ]);
    await closeErd(win);
  });

  test('VF-ERD-13 PostgreSQL: đổi schema rồi database ngay tại tab, hồ sơ ngắt kết nối thì hết trong danh sách', async ({
    page,
  }) => {
    const win = await openPgErd(page);
    const { erd } = win;
    await expect(erd.getByRole('tab')).toHaveCount(1);
    await expect(pickers(erd)).toHaveCount(3);

    // Đổi schema: dùng ô tìm, tab chuyển tại chỗ sang sơ đồ audit.
    await pickers(erd).nth(2).click();
    await erd.getByPlaceholder(t(ERD, 'erd.picker.searchSchema')).fill('aud');
    await expect(erd.getByRole('option', { name: 'public', exact: true })).toHaveCount(0);
    await shot(erd, 'VF-ERD-13-01', [
      {
        target: erd.getByPlaceholder(t(ERD, 'erd.picker.searchSchema')),
        text: '1. Ô tìm schema: gõ aud, còn audit',
        place: 'bottom',
      },
    ]);
    await erd.getByRole('option', { name: 'audit', exact: true }).click();
    await expect(erdTab(erd, 'audit')).toBeVisible({ timeout: 30_000 });
    await expect(erdTab(erd, 'public')).toHaveCount(0);
    await expect(erd.getByRole('tab')).toHaveCount(1);
    await expect(erdNode(erd, 'logs')).toBeVisible({ timeout: 30_000 });
    await expect(pickers(erd).nth(2)).toContainText('audit');

    // Đổi database sang postgres: schema về mặc định public, vẫn một tab, bảng của e2e_erd biến mất.
    await choose(erd, pickers(erd).nth(1), 'postgres');
    await expect(erdTab(erd, 'public')).toBeVisible({ timeout: 30_000 });
    await expect(erd.getByRole('tab')).toHaveCount(1);
    await expect(pickers(erd).nth(1)).toContainText('postgres');
    await expect(erdNode(erd, 'orders')).toHaveCount(0);
    await shot(erd, 'VF-ERD-13-02', [
      { target: pickers(erd).nth(1), text: '2. Đổi database sang postgres', place: 'bottom' },
      { target: erdTab(erd, 'public'), text: '3. Vẫn một tab, schema về public', place: 'bottom' },
    ]);

    // Ngắt kết nối hồ sơ ở trang chính: tab trống mới không còn liệt kê hồ sơ đó.
    await card(page, PG.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true }).click();
    await addTabButton(erd).click();
    await pickers(erd).first().click();
    await expect(erd.getByRole('option', { name: PG.profile, exact: true })).toHaveCount(0, { timeout: 30_000 });
    await shot(erd, 'VF-ERD-13-03', [
      { target: pickers(erd).first(), text: '4. Hồ sơ đã ngắt kết nối không còn trong danh sách', place: 'bottom' },
    ]);
    await erd.keyboard.press('Escape');
    await closeErd(win);
  });
});

for (const engine of ENGINES) {
  test.describe(`ERD trên ${engine.title} (R6)`, () => {
    let blocked: string | null = null;
    test.beforeAll(async ({ browser }) => {
      test.setTimeout(180_000);
      await releaseConnections(browser);
      blocked = prepare(engine.container, [{ args: shell(engine.container, engine.client), input: engine.setup }]);
    });
    test.afterAll(() => {
      if (blocked === null) docker(shell(engine.container, engine.client), engine.drop);
    });
    test.beforeEach(() => {
      test.skip(blocked !== null, blocked ?? '');
      test.setTimeout(180_000);
    });

    test(`VF-ERD-06 ${engine.title}: tạo khoá ngoại ON DELETE CASCADE có trong database`, async ({ page }) => {
      await ensureNetworkProfile(page, engine.kind, engine.profile, engine.port, engine.user);
      const pid = await ensureTree(page, engine.profile);
      // MySQL/MariaDB không có tầng schema: View ERD ở chính database; SQL Server ở schema dbo.
      const row =
        engine.kind === 'sqlserver'
          ? await openSchemaRow(page, pid, FIXTURE_DB, 'dbo')
          : await openDb(page, pid, FIXTURE_DB);
      await clickViewErd(page, row);
      const win = await openErdWindow(page);
      const { erd } = win;
      await expect(erdTab(erd, engine.kind === 'sqlserver' ? 'dbo' : FIXTURE_DB)).toBeVisible({ timeout: 30_000 });
      await waitDiagram(erd);
      await expect(erdNode(erd, 'child')).toBeVisible();

      await pickColumns(erd, ['child', 'parent_id'], ['parent', 'id']);
      const dialog = fkDialog(erd);
      await dialog.getByRole('textbox', { name: t(ERD, 'erd.fk.constraintName') }).fill(FK_NAME_NEW);
      await dialog.getByRole('combobox', { name: t(ERD, 'erd.fk.onDelete'), exact: true }).click();
      await erd.getByRole('option', { name: 'CASCADE', exact: true }).click();
      await expect(dialog).toContainText('CASCADE');
      await shot(erd, engine.shot, [
        {
          target: dialog.getByRole('combobox', { name: t(ERD, 'erd.fk.onDelete'), exact: true }),
          text: '1. ON DELETE = CASCADE',
        },
      ]);
      await dialog.getByRole('button', { name: t(ERD, 'erd.fk.create'), exact: true }).click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });
      await expect(listRow(erd, FK_NAME_NEW)).toBeVisible({ timeout: 30_000 });

      const r = docker(shell(engine.container, engine.client), engine.check);
      expect(r.stdout, r.stderr).toContain('CASCADE');
      await closeErd(win);
    });

    // MySQL/MariaDB không có tầng schema: chỉ có ô hồ sơ và database, database là tiêu đề tab.
    if (engine.kind !== 'sqlserver') {
      test(`VF-ERD-13 ${engine.title}: không có ô schema, chọn hồ sơ và database mở sơ đồ`, async ({ page }) => {
        await ensureNetworkProfile(page, engine.kind, engine.profile, engine.port, engine.user);
        await ensureTree(page, engine.profile);
        const win = await openErdWindow(page);
        const { erd } = win;
        await expect(erd.getByText(t(ERD, 'erd.noTab'), { exact: true })).toBeVisible({ timeout: 30_000 });
        await addTabButton(erd).click();
        await choose(erd, pickers(erd).first(), engine.profile);
        await expect(pickers(erd)).toHaveCount(2);
        await choose(erd, pickers(erd).nth(1), FIXTURE_DB);
        await expect(erdTab(erd, FIXTURE_DB)).toBeVisible({ timeout: 30_000 });
        await waitDiagram(erd);
        await expect(erdNode(erd, 'child')).toBeVisible();
        await expect(pickers(erd)).toHaveCount(2);
        await shot(erd, `VF-ERD-13-0${engine.kind === 'mysql' ? 4 : 5}`, [
          { target: pickers(erd).nth(1), text: '1. Chỉ có ô hồ sơ và database, không có ô schema', place: 'bottom' },
        ]);
        await closeErd(win);
      });
    }
  });
}

test.describe('ERD trên SQLite (R6)', () => {
  test('VF-ERD-07 SQLite: ERD vẽ được, New Foreign Key tắt và có tooltip', async ({ page }) => {
    test.setTimeout(120_000);
    rmSync(SQLITE_FILE, { force: true });
    const db = new DatabaseSync(SQLITE_FILE);
    db.exec(`
      CREATE TABLE parent (id INTEGER PRIMARY KEY, name TEXT);
      CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER, CONSTRAINT fk_child_parent FOREIGN KEY (parent_id) REFERENCES parent (id));
    `);
    db.close();

    await ensureSqliteProfile(page, SQLITE_PROFILE);
    const pid = await ensureTree(page, SQLITE_PROFILE);
    const main = page.locator(`[data-profile-key="${pid}"][data-schema="main"]`);
    await expect(main).toBeVisible({ timeout: 30_000 });
    await clickViewErd(page, main);
    const win = await openErdWindow(page);
    const { erd } = win;
    await expect(erdTab(erd, 'main')).toBeVisible({ timeout: 30_000 });
    await waitDiagram(erd);
    await expect(nodes(erd)).toHaveCount(2);
    await expect(erd.locator('.react-flow__edge')).toHaveCount(1);
    await expect(newFkButton(erd)).toBeDisabled();
    await newFkButton(erd).locator('xpath=..').hover();
    await expect(erd.getByText(t(ERD, 'erd.fk.sqliteUnsupported'), { exact: true })).toBeVisible();
    await shot(erd, 'VF-ERD-07-01', [
      { target: erdNode(erd, 'child'), text: '1. Sơ đồ SQLite có bảng và đường khoá ngoại' },
      { target: newFkButton(erd), text: '2. New Foreign Key tắt, tooltip giải thích', place: 'bottom' },
    ]);
    await closeErd(win);
  });
});
