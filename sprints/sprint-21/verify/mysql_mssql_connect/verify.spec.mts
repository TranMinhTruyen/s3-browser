// Verify sprint-21, branch SP-21/mysql_mssql_connect (PR #66). Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/mysql_mssql_connect node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  callBackend,
  DEFAULT_SETTINGS,
  expect,
  hideToasts,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'mmc.sqlite');
const FIXTURE_DB = 'e2e_vf';
const BIG_ROWS = 25_000;

// Chỉ giá trị mặc định của test-env (test-env/db/db.env, docker-compose.yml); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';

type Kind = 'mysql' | 'mariadb' | 'sqlserver';
interface Target {
  kind: Kind;
  base: number;
  profile: string;
  container: string;
  port: string;
  user: string;
  loginDb: string;
  /** Lệnh client chạy trong container, mật khẩu lấy từ env của chính container. */
  client: string;
  countSql: string;
}

const TARGETS: Target[] = [
  {
    kind: 'mysql',
    base: 10,
    profile: 'VF MySQL',
    container: process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql',
    port: process.env.MYSQL_PORT ?? '10030',
    user: 'root',
    loginDb: 'information_schema',
    client: 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N',
    countSql: `SELECT COUNT(*) FROM ${FIXTURE_DB}.big_rows`,
  },
  {
    kind: 'mariadb',
    base: 20,
    profile: 'VF MariaDB',
    container: process.env.E2E_MARIADB_CONTAINER ?? 's3b-test-mariadb',
    port: process.env.MARIADB_PORT ?? '10031',
    user: 'root',
    loginDb: 'information_schema',
    client: 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -N',
    countSql: `SELECT COUNT(*) FROM ${FIXTURE_DB}.big_rows`,
  },
  {
    kind: 'sqlserver',
    base: 30,
    profile: 'VF SQL Server',
    container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql',
    port: process.env.MSSQL_PORT ?? '10033',
    user: 'sa',
    loginDb: 'master',
    client: '/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b -I -h -1',
    countSql: `SET NOCOUNT ON; SELECT COUNT(*) FROM ${FIXTURE_DB}.dbo.big_rows`,
  },
];
const POSTGRES = {
  profile: 'VF PostgreSQL',
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
};

// Bảng chữ số 0..9 nhân chéo 5 lần sinh 1..99.999, lấy 25.000 dòng (hơn một trang 10.000 dòng của Go).
const MYSQL_SETUP = `
DROP DATABASE IF EXISTS ${FIXTURE_DB};
CREATE DATABASE ${FIXTURE_DB};
USE ${FIXTURE_DB};
CREATE TABLE parent (a INT, b INT, label VARCHAR(20) NOT NULL, PRIMARY KEY (a, b),
  CONSTRAINT uq_parent_label UNIQUE (label), CONSTRAINT ck_parent_a CHECK (a >= 0));
CREATE TABLE child (id INT PRIMARY KEY, pa INT, pb INT,
  CONSTRAINT fk_child_parent FOREIGN KEY (pa, pb) REFERENCES parent (a, b) ON DELETE CASCADE);
CREATE INDEX idx_child_pa ON child (pa);
CREATE VIEW v_child AS SELECT id FROM child;
CREATE TRIGGER trg_child_bi BEFORE INSERT ON child FOR EACH ROW SET NEW.pa = NEW.pa;
CREATE TABLE big_rows (id INT PRIMARY KEY, v VARCHAR(30));
INSERT INTO parent VALUES (1, 1, 'p1');
INSERT INTO child VALUES (1, 1, 1);
CREATE TABLE d (x INT);
INSERT INTO d VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9);
INSERT INTO big_rows SELECT n, CONCAT('row-', n) FROM (
  SELECT a.x + b.x * 10 + c.x * 100 + e.x * 1000 + f.x * 10000 + 1 AS n FROM d a, d b, d c, d e, d f
) nums WHERE n <= ${BIG_ROWS};
DROP TABLE d;
`;

const MSSQL_SETUP = `
IF DB_ID('${FIXTURE_DB}') IS NOT NULL BEGIN ALTER DATABASE ${FIXTURE_DB} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${FIXTURE_DB}; END
GO
CREATE DATABASE ${FIXTURE_DB}
GO
USE ${FIXTURE_DB}
GO
CREATE SCHEMA sales
GO
CREATE TABLE dbo.parent (a INT NOT NULL, b INT NOT NULL, label NVARCHAR(20) NOT NULL,
  CONSTRAINT pk_parent PRIMARY KEY (a, b), CONSTRAINT uq_parent_label UNIQUE (label), CONSTRAINT ck_parent_a CHECK (a >= 0));
CREATE TABLE sales.child (id INT PRIMARY KEY, pa INT, pb INT,
  CONSTRAINT fk_child_parent FOREIGN KEY (pa, pb) REFERENCES dbo.parent (a, b) ON DELETE CASCADE);
CREATE INDEX idx_child_pa ON sales.child (pa);
CREATE TABLE dbo.big_rows (id INT PRIMARY KEY, v NVARCHAR(30));
INSERT INTO dbo.parent VALUES (1, 1, N'p1');
INSERT INTO sales.child VALUES (1, 1, 1);
WITH d(x) AS (SELECT x FROM (VALUES (0), (1), (2), (3), (4), (5), (6), (7), (8), (9)) v(x)),
nums AS (SELECT a.x + b.x * 10 + c.x * 100 + e.x * 1000 + f.x * 10000 + 1 AS n
  FROM d a CROSS JOIN d b CROSS JOIN d c CROSS JOIN d e CROSS JOIN d f)
INSERT INTO dbo.big_rows SELECT n, CONCAT('row-', n) FROM nums WHERE n <= ${BIG_ROWS};
GO
CREATE VIEW sales.v_child AS SELECT id FROM sales.child
GO
CREATE TRIGGER sales.trg_child_ins ON sales.child AFTER INSERT AS SET NOCOUNT ON
GO
`;

/** Chạy client trong container, SQL đưa vào stdin. */
function dockerSql(container: string, client: string, sql: string) {
  return spawnSync('docker', ['exec', '-i', container, 'sh', '-c', client], { input: sql, encoding: 'utf8' });
}

/** null khi container healthy, ngược lại là lý do BLOCKED. */
function health(container: string): string | null {
  const r = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', container], { encoding: 'utf8' });
  if (r.error) return `BLOCKED: không chạy được docker (${r.error.message})`;
  const status = r.stdout.trim();
  return status === 'healthy' ? null : `BLOCKED: container ${container} chưa healthy (${status || r.stderr.trim()})`;
}

/** Tạo database e2e_vf; giữ nguyên nếu đã có đủ 25.000 dòng big_rows. */
function prepare(target: Target): string | null {
  const down = health(target.container);
  if (down) return down;
  if (dockerSql(target.container, target.client, target.countSql).stdout?.trim() === String(BIG_ROWS)) return null;
  const setup = target.kind === 'sqlserver' ? MSSQL_SETUP : MYSQL_SETUP;
  const r = dockerSql(target.container, target.client, setup);
  return r.status === 0 ? null : `BLOCKED: tạo ${FIXTURE_DB} trên ${target.container} lỗi: ${r.stderr || r.stdout}`;
}

const shot = (page: Page, id: string) => page.screenshot({ path: join(OUT, `${id}.png`) });
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const DIMMED = 'var(--mantine-color-dimmed)';
const READY = 'var(--mantine-color-violet-6)';
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Hàng ảo (wrapper) đầu tiên sau `row` có chữ đúng bằng `text`, trả về div nội dung của hàng đó. */
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();
/** Hàng ngay sau `row` trong cây. */
const nextRow = (row: Locator) => row.locator('xpath=..').locator('xpath=following-sibling::div[1]');

/** Double-click `row` để mở nhóm/schema khi `child` chưa hiện ngay sau nó. */
async function expandTo(row: Locator, child: string) {
  await expect(row).toBeVisible();
  if (!(await after(row, child).isVisible())) await row.dblclick();
  await expect(after(row, child)).toBeVisible({ timeout: 15_000 });
}

const comboboxByLabel = (scope: Page | Locator, label: string) => scope.getByRole('combobox', { name: label });

async function openCreateModal(page: Page) {
  await switchMode(page, 'sql');
  await page.getByRole('button', { name: t(NAV, 'tooltip.createProfile'), exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function chooseType(page: Page, dialog: Locator, kind: string) {
  await comboboxByLabel(dialog, t(MODAL, 'form.label.dbType')).click();
  await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
}

const portBox = (dialog: Locator) => dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') });

/** Chờ danh sách hồ sơ SQL tải xong (có card hoặc chữ danh sách rỗng). */
async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

/** Tạo hồ sơ mạng (database để trống: dùng database đăng nhập mặc định). */
async function createNetworkProfile(page: Page, kind: Kind | 'postgresql', name: string, port: string, user: string) {
  const dialog = await openCreateModal(page);
  await chooseType(page, dialog, kind);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
  await portBox(dialog).fill(port);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.username') }).fill(user);
  await dialog.locator('input[type="password"]').fill(DB_PASSWORD);
  await dialog.getByRole('button', { name: t(MODAL, 'form.button.create'), exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(t(MODAL, 'toast.created', { name })).first()).toBeVisible();
}

async function ensureNetworkProfile(page: Page, kind: Kind | 'postgresql', name: string, port: string, user: string) {
  await waitProfiles(page);
  if ((await card(page, name).count()) === 0) await createNetworkProfile(page, kind, name, port, user);
  await expect(card(page, name)).toBeVisible();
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

/** Mở database (double-click khi còn mờ) và chờ icon chuyển màu sẵn sàng. */
async function openDb(page: Page, pid: string, db: string) {
  const row = dbRow(page, pid, db);
  await expect(row).toBeVisible({ timeout: 30_000 });
  if ((await strokes(row)).includes(DIMMED)) await row.dblclick();
  await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
  return row;
}

/** Hàng của object trong cây: MySQL/MariaDB phẳng (database → nhóm), SQL Server qua schema. */
async function objectRow(page: Page, target: Target, pid: string, group: string, name: string) {
  const db = await openDb(page, pid, FIXTURE_DB);
  if (target.kind === 'sqlserver') {
    const dbo = after(db, 'dbo');
    await expandTo(dbo, t(NAV, 'tree.tables'));
    const inDbo = ['big_rows', 'parent'].includes(name);
    const schema = inDbo ? dbo : after(db, 'sales');
    await expandTo(schema, t(NAV, 'tree.tables'));
    const groupRow = after(schema, t(NAV, `tree.${group}`));
    await expandTo(groupRow, name);
    return after(groupRow, name);
  }
  const groupRow = after(db, t(NAV, `tree.${group}`));
  await expandTo(groupRow, name);
  return after(groupRow, name);
}

/** Mở tab dữ liệu của bảng từ cây; trả về panel tab Data. */
async function openTable(page: Page, target: Target, pid: string, table: string) {
  await (await objectRow(page, target, pid, 'tables', table)).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true });
  await expect(data).toBeVisible({ timeout: 30_000 });
  return data;
}

const innerTab = (page: Page, key: string) => page.getByRole('tab', { name: t(TS, `tab.${key}`), exact: true });
const innerPanel = (page: Page, key: string) => page.getByRole('tabpanel', { name: t(TS, `tab.${key}`), exact: true });

async function setSize(page: Page, size: 'small' | 'medium' | 'large') {
  await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
  await page.reload();
}

test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('form loại database (F3, Q14)', () => {
  test('VF-MMC-01 ô Database type là Select 7 lựa chọn đúng thứ tự, mặc định PostgreSQL 5432', async ({ page }) => {
    const dialog = await openCreateModal(page);
    const type = comboboxByLabel(dialog, t(MODAL, 'form.label.dbType'));
    await expect(type).toHaveValue(t(MODAL, 'form.dbType.postgresql'));
    await expect(portBox(dialog)).toHaveValue('5432');
    await type.click();
    const names = ['postgresql', 'mysql', 'mariadb', 'sqlserver', 'sqlite', 'mongodb', 'redis'].map(k => t(MODAL, `form.dbType.${k}`));
    await expect(page.getByRole('option')).toHaveText(names);
    await shot(page, 'VF-MMC-01');
  });

  test('VF-MMC-02 đổi loại đặt cổng mặc định và mô tả database tương ứng', async ({ page }) => {
    const dialog = await openCreateModal(page);
    const cases: [string, string, string][] = [
      ['mysql', '3306', 'information_schema'],
      ['mariadb', '3306', 'information_schema'],
      ['sqlserver', '1433', 'master'],
      ['postgresql', '5432', 'postgres'],
    ];
    for (const [kind, port, database] of cases) {
      await chooseType(page, dialog, kind);
      await expect(portBox(dialog)).toHaveValue(port);
      await expect(
        dialog.getByText(t(MODAL, 'form.description.database', { database }), { exact: true })
      ).toBeVisible();
    }
    await chooseType(page, dialog, 'sqlserver');
    await shot(page, 'VF-MMC-02');
  });

  test('VF-MMC-03 cổng người dùng tự nhập được giữ khi đổi loại mạng', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await chooseType(page, dialog, 'mysql');
    await portBox(dialog).fill('13306');
    for (const kind of ['mariadb', 'sqlserver', 'postgresql']) {
      await chooseType(page, dialog, kind);
      await expect(portBox(dialog)).toHaveValue('13306');
    }
    await shot(page, 'VF-MMC-03');
  });

  test('VF-MMC-04 Q14: từ SQLite sang loại mạng', async ({ page }) => {
    const dialog = await openCreateModal(page);
    // Cổng mặc định của một loại mạng → SQLite → loại khác: lấy cổng mặc định của loại mới.
    await chooseType(page, dialog, 'mysql');
    await chooseType(page, dialog, 'sqlite');
    await chooseType(page, dialog, 'sqlserver');
    await expect(portBox(dialog)).toHaveValue('1433');
    // Cổng tự nhập → SQLite → loại khác: giữ cổng.
    await chooseType(page, dialog, 'postgresql');
    await portBox(dialog).fill('15432');
    await chooseType(page, dialog, 'sqlite');
    await chooseType(page, dialog, 'mysql');
    await expect(portBox(dialog)).toHaveValue('15432');
    await dialog.getByRole('button', { name: t('common', 'button.cancel'), exact: true }).click();
    await expect(dialog).toBeHidden();

    // Sửa hồ sơ SQLite đã lưu (chưa kết nối) sang MySQL: cổng 3306.
    rmSync(SQLITE_FILE, { force: true });
    new DatabaseSync(SQLITE_FILE).close();
    const name = 'VF Q14 SQLite';
    const create = await openCreateModal(page);
    await chooseType(page, create, 'sqlite');
    await create.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await create.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(SQLITE_FILE);
    await create.getByRole('button', { name: t(MODAL, 'form.button.create'), exact: true }).click();
    await expect(create).toBeHidden();
    await card(page, name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.edit'), exact: true }).click();
    const edit = page.getByRole('dialog');
    await chooseType(page, edit, 'mysql');
    await expect(portBox(edit)).toHaveValue('3306');
    await shot(page, 'VF-MMC-04');
    await edit.getByRole('button', { name: t('common', 'button.cancel'), exact: true }).click();
    await card(page, name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
    await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
    await expect(card(page, name)).toHaveCount(0);
  });

  test('VF-MMC-05 ô loại database không tràn ở 3 cỡ giao diện', async ({ page }) => {
    for (const size of ['small', 'medium', 'large'] as const) {
      await setSize(page, size);
      const dialog = await openCreateModal(page);
      const type = comboboxByLabel(dialog, t(MODAL, 'form.label.dbType'));
      await type.click();
      const listbox = page.getByRole('listbox').filter({ visible: true });
      await expect(page.getByRole('option')).toHaveCount(7);
      const overflow = await dialog.evaluate(el => {
        const body = el.querySelector<HTMLElement>('.mantine-Modal-body') ?? el;
        return body.scrollWidth - body.clientWidth;
      });
      expect(overflow, `dialog tràn ngang ở cỡ ${size}`).toBeLessThanOrEqual(0);
      const box = await listbox.boundingBox();
      for (const option of await page.getByRole('option').all()) {
        const o = await option.boundingBox();
        expect(
          o && box && o.x >= box.x - 1 && o.x + o.width <= box.x + box.width + 1,
          `option bị cắt ở cỡ ${size}`
        ).toBe(true);
        expect(await option.evaluate(el => el.scrollWidth <= el.clientWidth), `chữ option bị cắt ở cỡ ${size}`).toBe(
          true
        );
      }
      await shot(page, `VF-MMC-05-${size}`);
      // Bấm lại combobox để đóng dropdown (Escape có thể đóng luôn modal).
      await type.click();
      await expect(listbox).toBeHidden();
      await dialog.getByRole('button', { name: t('common', 'button.cancel'), exact: true }).click();
      await expect(dialog).toBeHidden();
    }
  });

  test('VF-MMC-06 thiếu Host thì không tạo được hồ sơ MySQL', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await chooseType(page, dialog, 'mysql');
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill('VF invalid');
    await dialog.getByRole('button', { name: t(MODAL, 'form.button.create'), exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') })).toHaveAttribute(
      'aria-invalid',
      'true'
    );
    await shot(page, 'VF-MMC-06');
  });
});

test.describe('hồi quy SQLite và PostgreSQL', () => {
  test('VF-MMC-07 SQLite: tạo qua Select, cây có main, tab SQL chỉ có ô chọn hồ sơ', async ({ page }) => {
    rmSync(SQLITE_FILE, { force: true });
    const db = new DatabaseSync(SQLITE_FILE);
    db.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items VALUES (1, 'one');");
    db.close();
    const name = 'VF SQLite';
    await waitProfiles(page);
    if ((await card(page, name).count()) === 0) {
      const dialog = await openCreateModal(page);
      await chooseType(page, dialog, 'sqlite');
      await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
      await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(SQLITE_FILE);
      await dialog.getByRole('button', { name: t(MODAL, 'form.button.create'), exact: true }).click();
      await expect(dialog).toBeHidden();
    }
    await hideToasts(page);
    const pid = await ensureTree(page, name);
    // SQLite: `main` là node schema, DbTreeRow chỉ gắn data-database cho node database nên tìm theo class row + chữ.
    const main = page
      .locator('div[class*="_row_"]')
      .filter({ hasText: /^main$/ })
      .first();
    await expect(card(page, name)).toHaveAttribute('data-profile-key', pid);
    await expect(main).toBeVisible();
    await expect(after(main, t(NAV, 'tree.tables'))).toBeVisible();

    await page.locator('[aria-haspopup="listbox"]:visible').first().click();
    await page.getByRole('option').filter({ hasText: name }).first().click();
    await expect(page.locator('[aria-haspopup="listbox"]:visible')).toHaveCount(1);
    await shot(page, 'VF-MMC-07');

    await card(page, name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true }).click();
    await card(page, name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
    await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
    await expect(card(page, name)).toHaveCount(0);
  });

  test('VF-MMC-08 PostgreSQL: kết nối, database postgres mở sẵn', async ({ page }) => {
    const blocked = health(POSTGRES.container);
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
    await ensureNetworkProfile(page, 'postgresql', POSTGRES.profile, POSTGRES.port, 'postgres');
    const pid = await ensureTree(page, POSTGRES.profile);
    await expect.poll(() => strokes(dbRow(page, pid, 'postgres')), { timeout: 30_000 }).toContain(READY);
    await shot(page, 'VF-MMC-08');
    await card(page, POSTGRES.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true }).click();
    await card(page, POSTGRES.profile).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
    await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
    await expect(card(page, POSTGRES.profile)).toHaveCount(0);
  });
});

for (const target of TARGETS) {
  const id = (n: number) => `VF-MMC-${target.base + n}`;
  const flat = target.kind !== 'sqlserver';
  const label = t(NAV, `dbType.${target.kind}`);

  test.describe(`${label} (N2, N3, B2, F4)`, () => {
    let blocked: string | null = null;
    test.beforeAll(() => {
      test.setTimeout(180_000);
      blocked = prepare(target);
    });
    test.beforeEach(async ({ page }) => {
      test.skip(blocked !== null, blocked ?? '');
      test.setTimeout(120_000);
      await ensureNetworkProfile(page, target.kind, target.profile, target.port, target.user);
    });

    test(`${id(1)} tạo hồ sơ ${label} và kết nối`, async ({ page }) => {
      const c = card(page, target.profile);
      await expect(c.getByText(label, { exact: true })).toBeVisible();
      await c.dblclick();
      await expect(page.getByText(t(NAV, 'toast.connected', { name: target.profile })).first()).toBeVisible({
        timeout: 30_000,
      });
      await shot(page, id(1));
    });

    test(`${id(2)} cây: database đăng nhập mở sẵn, ${FIXTURE_DB} mở bằng double-click`, async ({ page }) => {
      await hideToasts(page);
      const pid = await ensureTree(page, target.profile);
      await expect.poll(() => strokes(dbRow(page, pid, target.loginDb)), { timeout: 30_000 }).toContain(READY);
      const db = dbRow(page, pid, FIXTURE_DB);
      await expect(db).toBeVisible();
      await openDb(page, pid, FIXTURE_DB);
      if (flat) {
        await expect(nextRow(db)).toHaveText(t(NAV, 'tree.tables'));
      } else {
        await expect(after(db, 'dbo')).toBeVisible();
        await expect(after(db, 'sales')).toBeVisible();
        await expect(nextRow(db)).not.toHaveText(t(NAV, 'tree.tables'));
      }
      await shot(page, id(2));
    });

    test(`${id(3)} cây: nhóm Tables/Views/Indexes/Triggers đủ object`, async ({ page }) => {
      await hideToasts(page);
      const pid = await ensureTree(page, target.profile);
      const trigger = flat ? 'trg_child_bi' : 'trg_child_ins';
      const expected: [string, string][] = [
        ['tables', 'big_rows'],
        ['tables', 'parent'],
        ['tables', 'child'],
        ['views', 'v_child'],
        ['indexes', 'idx_child_pa'],
        ['triggers', trigger],
      ];
      for (const [group, name] of expected) {
        await expect(await objectRow(page, target, pid, group, name)).toBeVisible();
      }
      await shot(page, id(3));
    });

    test(`${id(4)} tab Data: trang 10.000 dòng, Fetch all, Refresh`, async ({ page }) => {
      await hideToasts(page);
      const pid = await ensureTree(page, target.profile);
      const data = await openTable(page, target, pid, 'big_rows');
      const loaded = (n: number) => t(TS, 'loadedRows', { total: n.toLocaleString('en-US') });
      await expect(data.getByText(loaded(10_000))).toBeVisible({ timeout: 30_000 });
      await expect(data.getByText('row-1', { exact: true })).toBeVisible();
      const fetchAll = data.getByLabel(t(TS, 'fetchAll'));
      await fetchAll.check();
      await expect(data.getByText(loaded(BIG_ROWS))).toBeVisible({ timeout: 60_000 });
      await data.getByRole('button', { name: t(TS, 'edit.refresh'), exact: true }).click();
      await expect(data.getByText(loaded(10_000))).toBeVisible({ timeout: 30_000 });
      await expect(fetchAll).not.toBeChecked();
      await shot(page, id(4));
    });

    test(`${id(5)} tab cấu trúc: Column, Constraint, Source, FK, Index`, async ({ page }) => {
      await hideToasts(page);
      const pid = await ensureTree(page, target.profile);
      await openTable(page, target, pid, 'parent');
      await innerTab(page, 'column').click();
      await expect(innerPanel(page, 'column').getByText('label', { exact: true })).toBeVisible();
      await innerTab(page, 'constraint').click();
      await expect(innerPanel(page, 'constraint').getByText('uq_parent_label', { exact: true })).toBeVisible();
      await expect(innerPanel(page, 'constraint').getByText('ck_parent_a', { exact: true })).toBeVisible();
      await innerTab(page, 'source').click();
      const source = innerPanel(page, 'source');
      if (flat) await expect(source.getByText('CREATE TABLE `parent`')).toBeVisible();
      else await expect(source.getByText(t(TS, 'noSource'), { exact: true })).toBeVisible();
      await shot(page, `${id(5)}-parent`);

      await openTable(page, target, pid, 'child');
      await innerTab(page, 'fk').click();
      const fk = innerPanel(page, 'fk');
      await expect(fk.getByText(flat ? 'parent' : 'dbo.parent', { exact: true })).toBeVisible();
      await expect(fk.getByText('CASCADE', { exact: true }).first()).toBeVisible();
      await innerTab(page, 'index').click();
      await expect(innerPanel(page, 'index').getByText('idx_child_pa', { exact: true })).toBeVisible();
      await shot(page, id(5));
    });

    test(`${id(6)} tab SQL: chọn database ${FIXTURE_DB} rồi chạy truy vấn`, async ({ page }) => {
      await hideToasts(page);
      await ensureTree(page, target.profile);
      await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
      const combos = page.locator('[aria-haspopup="listbox"]:visible');
      await combos.first().click();
      await page.getByRole('option').filter({ hasText: target.profile }).first().click();
      await expect(combos).toHaveCount(2);
      await combos.nth(1).click();
      await page.getByRole('option', { name: FIXTURE_DB, exact: true }).click();
      const sql = flat
        ? 'SELECT DATABASE() AS db, COUNT(*) AS n FROM big_rows'
        : 'SELECT DB_NAME() AS db, COUNT(*) AS n FROM dbo.big_rows';
      await page.locator('.cm-content').filter({ visible: true }).first().click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(sql);
      await page.getByRole('button', { name: t(TAB, 'tooltip.execute'), exact: true }).click();
      const row = page.locator('[data-row="0"]').filter({ visible: true }).first();
      await expect(row).toContainText(FIXTURE_DB, { timeout: 30_000 });
      await expect(row).toContainText(String(BIG_ROWS));
      await shot(page, id(6));
    });

    test(`${id(7)} Ctrl+Q định dạng SQL theo dialect`, async ({ page }) => {
      await ensureTree(page, target.profile);
      await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
      await page.locator('[aria-haspopup="listbox"]:visible').first().click();
      await page.getByRole('option').filter({ hasText: target.profile }).first().click();
      const quoted = flat ? '`v`' : '[v]';
      const editor = page.locator('.cm-content').filter({ visible: true }).first();
      await editor.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(`select id, ${quoted} from big_rows where id = 1`);
      await page.keyboard.press('Control+q');
      await expect(page.getByText(t(TAB, 'toast.formatAll'), { exact: true }).first()).toBeVisible();
      await expect.poll(() => editor.locator('.cm-line').count()).toBeGreaterThan(1);
      await expect(editor).toContainText(quoted);
      await expect(page.getByText(/Cannot format SQL/)).toHaveCount(0);
      await shot(page, id(7));
    });

    test(`${id(8)} Close database từ menu chuột phải`, async ({ page }) => {
      await hideToasts(page);
      const pid = await ensureTree(page, target.profile);
      const db = await openDb(page, pid, FIXTURE_DB);
      await db.click({ button: 'right' });
      await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.closeDatabase'), exact: true }).click();
      await expect.poll(() => strokes(db), { timeout: 15_000 }).toContain(DIMMED);
      await expect(nextRow(db)).not.toHaveText(flat ? t(NAV, 'tree.tables') : 'dbo');
      await shot(page, id(8));
    });

    test(`${id(9)} ngắt kết nối và xoá hồ sơ`, async ({ page }) => {
      const c = card(page, target.profile);
      await c.click({ button: 'right' });
      const disconnect = page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true });
      if (await disconnect.isVisible()) {
        await disconnect.click();
        await c.click({ button: 'right' });
      }
      await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
      await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
      await expect(c).toHaveCount(0);
      await shot(page, id(9));
    });
  });
}
