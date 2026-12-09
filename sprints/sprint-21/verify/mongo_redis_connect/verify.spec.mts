// Verify sprint-21, branch SP-21/mongo_redis_connect. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/mongo_redis_connect node_modules/.bin/playwright test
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
type Kind = 'mongodb' | 'redis' | 'postgresql' | 'sqlserver';
type View = 'grid' | 'tree' | 'json';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'mrc.sqlite');
const FIXTURE_DB = 'e2e_vf';
const BIG_DOCS = 12_000; // hơn một trang 10.000 dòng của Go
const BIG_ROWS = 25_000;

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const MONGO = {
  profile: 'VF MongoDB',
  container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo',
  port: process.env.MONGO_PORT ?? '10034',
};
const REDIS = {
  profile: 'VF Redis',
  container: process.env.E2E_REDIS_CONTAINER ?? 's3b-test-redis',
  port: process.env.REDIS_PORT ?? '10035',
};
const POSTGRES = {
  profile: 'VF MRC PostgreSQL',
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
};
const MSSQL = {
  profile: 'VF MRC SQL Server',
  container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql',
  port: process.env.MSSQL_PORT ?? '10033',
};

const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
if (
  d.big_docs.countDocuments() !== ${BIG_DOCS} ||
  d.long_doc.countDocuments() !== 1 ||
  d.typed_docs.countDocuments() !== 2 ||
  !d.getCollectionNames().includes('empty_docs') ||
  d.empty_docs.countDocuments() !== 0
) {
  d.dropDatabase();
  d.big_docs.insertMany(Array.from({ length: ${BIG_DOCS} }, (_, i) => ({ n: i + 1, label: 'doc-' + (i + 1), tags: ['a', 'b'] })));
  const long = { _id: 'long' };
  for (let i = 1; i <= 40; i++) long['field' + String(i).padStart(2, '0')] = 'value ' + i;
  d.long_doc.insertOne(long);
  d.createView('v_docs', 'big_docs', [{ $match: { n: { $lte: 10 } } }]);
  // R10: document lồng, mảng và đủ kiểu Int32/Int64/Double/Date (thứ tự khoá cố định cho Grid/Tree).
  d.typed_docs.insertMany([
    {
      _id: { productId: NumberInt(1), categoryId: NumberInt(6) },
      name: 'alpha',
      qty: NumberInt(5),
      meta: { color: 'red', size: { w: NumberInt(2), h: NumberInt(3) } },
      tags: ['x', 'y', 'z'],
      big: NumberLong('9007199254740993'),
      price: 1.5,
      at: ISODate('2024-01-02T03:04:05.678Z'),
    },
    {
      _id: { productId: NumberInt(2), categoryId: NumberInt(7) },
      name: 'beta',
      qty: NumberInt(8),
      meta: { color: 'blue' },
      tags: ['x'],
      big: NumberLong('2'),
      price: 2.25,
      at: ISODate('2024-02-03T00:00:00Z'),
    },
  ]);
  // R10 Q41: collection rỗng (chưa có cột) để thêm field ở Tree.
  d.createCollection('empty_docs');
}
print('ok');
`;

const PG_SETUP = `
DO $$
DECLARE
  rebuild boolean := to_regclass('public.e2e_vf_rows') IS NULL;
BEGIN
  -- PL/pgSQL chỉ lập kế hoạch câu count(*) khi tới nhánh này, nên không lỗi khi bảng chưa có.
  IF NOT rebuild THEN
    rebuild := (SELECT count(*) FROM public.e2e_vf_rows) <> ${BIG_ROWS};
  END IF;
  IF rebuild THEN
    DROP TABLE IF EXISTS public.e2e_vf_rows;
    CREATE TABLE public.e2e_vf_rows (id INT PRIMARY KEY, v TEXT);
    INSERT INTO public.e2e_vf_rows SELECT g, 'row-' || g FROM generate_series(1, ${BIG_ROWS}) g;
  END IF;
END $$;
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

/** Chạy bước tạo dữ liệu; trả lý do BLOCKED khi container không sẵn sàng hoặc lệnh lỗi. */
function prepare(container: string, args: string[], input?: string): string | null {
  const down = health(container);
  if (down) return down;
  const r = docker(args, input);
  return r.status === 0 ? null : `BLOCKED: tạo dữ liệu trên ${container} lỗi: ${r.stderr || r.stdout}`;
}

const prepareMongo = () =>
  prepare(MONGO.container, [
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
  ]);
const prepareRedis = () =>
  prepare(
    REDIS.container,
    ['exec', '-i', '-e', `REDISCLI_AUTH=${DB_PASSWORD}`, REDIS.container, 'redis-cli'],
    'SELECT 0\nSET e2e:vf hello-db0\nSELECT 3\nSET e2e:vf hello-db3\n'
  );
const preparePostgres = () =>
  prepare(
    POSTGRES.container,
    [
      'exec',
      '-i',
      '-e',
      `PGPASSWORD=${DB_PASSWORD}`,
      POSTGRES.container,
      'psql',
      '-h',
      'localhost',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    PG_SETUP
  );

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const treeRows = (page: Page, text: RegExp) => page.locator('div[class*="_row_"]').filter({ hasText: text });
const DIMMED = 'var(--mantine-color-dimmed)';
const READY = 'var(--mantine-color-violet-6)';
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const loaded = (n: number) => t(TS, 'loadedRows', { total: n.toLocaleString('en-US') });

/** Hàng ảo đầu tiên sau `row` có chữ đúng bằng `text`, trả về div nội dung của hàng đó. */
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();
const nextRow = (row: Locator) => row.locator('xpath=..').locator('xpath=following-sibling::div[1]');

async function expandTo(row: Locator, child: string) {
  await expect(row).toBeVisible();
  if (!(await after(row, child).isVisible())) await row.dblclick();
  await expect(after(row, child)).toBeVisible({ timeout: 15_000 });
}

const comboboxByLabel = (scope: Page | Locator, label: string) => scope.getByRole('combobox', { name: label });
const portBox = (dialog: Locator) => dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') });
const databaseBox = (dialog: Locator) => dialog.getByRole('textbox', { name: t(MODAL, 'form.label.database') });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });

async function setSize(page: Page, size: 'small' | 'medium' | 'large') {
  await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
  await page.reload();
}

async function openCreateModal(page: Page) {
  await switchMode(page, 'sql');
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

async function chooseType(page: Page, dialog: Locator, kind: string) {
  await comboboxByLabel(dialog, t(MODAL, 'form.label.dbType')).click();
  await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
}

async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

/** Tạo hồ sơ mạng nếu chưa có (database để trống; `user` rỗng thì bỏ trống ô username). */
async function ensureNetworkProfile(page: Page, kind: Kind, name: string, port: string, user: string) {
  await waitProfiles(page);
  if ((await card(page, name).count()) === 0) {
    const dialog = await openCreateModal(page);
    await chooseType(page, dialog, kind);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await portBox(dialog).fill(port);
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
  const dialog = await openCreateModal(page);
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

async function openDb(page: Page, pid: string, db: string) {
  const row = dbRow(page, pid, db);
  await expect(row).toBeVisible({ timeout: 30_000 });
  if ((await strokes(row)).includes(DIMMED)) await row.dblclick();
  await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
  return row;
}

/** Mở tab Data của object `name` trong nhóm `groupRow` (chờ `Loaded rows: <first>`); trả về panel Data. */
async function openData(page: Page, groupRow: Locator, name: string, first = 10_000) {
  await expandTo(groupRow, name);
  await after(groupRow, name).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await expect(data.getByText(loaded(first))).toBeVisible({ timeout: 30_000 });
  return data;
}

async function openMongoCollection(page: Page, name: string, first = 10_000) {
  await hideToasts(page);
  await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
  const pid = await ensureTree(page, MONGO.profile);
  const db = await openDb(page, pid, FIXTURE_DB);
  return openData(page, after(db, t(NAV, 'tree.collections')), name, first);
}

// Chế độ xem MongoDB (R10): DOM theo hợp đồng plan/mongo_redis_connect.md F20–F22.
const mongoView = (scope: Page | Locator, kind: View) =>
  scope.locator(`[data-mongo-view="${kind}"]`).filter({ visible: true }).first();
const viewSwitch = (scope: Page | Locator) => scope.locator('[data-mongo-switch]').filter({ visible: true }).first();
const viewRadio = (scope: Page | Locator, kind: View) =>
  viewSwitch(scope).getByRole('radio', { name: t(TS, `mongo.view.${kind}`), exact: true });

async function switchView(scope: Page | Locator, kind: View) {
  await viewSwitch(scope)
    .getByText(t(TS, `mongo.view.${kind}`), { exact: true })
    .click();
  await expect(viewRadio(scope, kind)).toBeChecked();
  await expect(mongoView(scope, kind)).toBeVisible();
}

const headerCell = (grid: Locator, path: string) => grid.locator(`[data-hcol][data-path="${path}"]`);
const gridRow = (grid: Locator, row: number) => grid.locator(`[data-row="${row}"]`);
const gridCell = (grid: Locator, row: number, path: string) => gridRow(grid, row).locator(`[data-path="${path}"]`);
const treeItem = (tree: Locator, doc: number, path: string) =>
  tree.locator(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);
const summary = (kind: 'document' | 'array', count: number) =>
  t(TS, kind === 'document' ? 'mongo.documentSummary' : 'mongo.arraySummary', { count });
const changedRows = (scope: Locator, total: number) =>
  scope.getByText(t(TS, 'edit.changedRows', { total }), { exact: true });

/** Bấm nút mở rộng/thu gọn ở tiêu đề cột `path` của Grid. */
async function toggleColumn(grid: Locator, path: string, action: 'expand' | 'collapse') {
  await headerCell(grid, path)
    .getByRole('button', { name: t(TS, `mongo.${action}`), exact: true })
    .click();
}

/** Nút mở rộng/thu gọn trong ô (Q39=C), chỉ hiện khi hover hàng hoặc hàng được chọn. */
const cellToggle = (grid: Locator, row: number, path: string) =>
  gridCell(grid, row, path).locator('[data-cell-toggle]');

/** Bấm nút "+" dưới node Document `parent` của document `doc` (Q41=B); trả về form thêm field. */
async function openAddForm(tree: Locator, doc: number, parent: string) {
  await tree.locator(`[data-add-field][data-doc="${doc}"][data-path="${parent}"]`).click();
  const form = tree.locator('[data-add-form]');
  await expect(form).toBeVisible();
  return form;
}

/** Điền tên, kiểu (khác String thì chọn trong Select), giá trị rồi Enter. */
async function submitAddForm(page: Page, form: Locator, name: string, type: string, value: string | null) {
  const nameBox = form.getByRole('textbox', { name: t(TS, 'mongo.fieldName'), exact: true });
  await nameBox.fill(name);
  if (type !== 'String') {
    await form.getByRole('combobox', { name: t(TS, 'mongo.fieldType'), exact: true }).click();
    await page.getByRole('option', { name: type, exact: true }).click();
  }
  if (value === null) {
    await nameBox.press('Enter');
    return;
  }
  const valueBox = form.getByRole('textbox', { name: t(TS, 'mongo.fieldValue'), exact: true });
  await valueBox.fill(value);
  await valueBox.press('Enter');
}

const deleteFieldItem = (page: Page) => page.getByRole('menuitem', { name: t(TS, 'mongo.deleteField'), exact: true });

/** Mở rộng node Tree (bấm vùng chevron) nếu đang thu gọn. */
async function openNode(item: Locator) {
  if ((await item.getAttribute('aria-expanded')) !== 'true') await item.locator('[data-toggle]').click();
  await expect(item).toHaveAttribute('aria-expanded', 'true');
}

/** Hộp `inner` nằm trọn trong `outer` (sai số 0,5px). */
async function expectInside(inner: Locator, outer: Locator, what: string) {
  const a = await inner.boundingBox();
  const b = await outer.boundingBox();
  if (!a || !b) throw new Error(`không đo được ${what}`);
  const inside =
    a.x >= b.x - 0.5 &&
    a.y >= b.y - 0.5 &&
    a.x + a.width <= b.x + b.width + 0.5 &&
    a.y + a.height <= b.y + b.height + 0.5;
  expect(inside, what).toBe(true);
}

/** 5 phần tử đầu (hàng/node/khung) không chồng nhau theo chiều dọc. */
async function expectNoOverlap(items: Locator, what: string) {
  await expect(items.nth(4)).toBeVisible();
  const boxes = await items.evaluateAll(els => els.slice(0, 5).map(el => el.getBoundingClientRect().toJSON()));
  for (let i = 0; i + 1 < boxes.length; i++) {
    expect(boxes[i].bottom, `${what}: ${i} chồng ${i + 1}`).toBeLessThanOrEqual(boxes[i + 1].top + 0.5);
  }
  return boxes as { top: number; bottom: number; height: number }[];
}

/** Tab SQL mới: chọn hồ sơ, chọn database (khi có), gõ lệnh rồi chạy; trả về editor. */
async function runInNewTab(page: Page, profile: string, database: string | null, text: string) {
  await button(page, 'common', 'tab.add').click();
  const combos = page.locator('[aria-haspopup="listbox"]:visible');
  await combos.first().click();
  await page.getByRole('option').filter({ hasText: profile }).first().click();
  if (database) {
    await expect(combos).toHaveCount(2);
    await combos.nth(1).click();
    await page.getByRole('option', { name: database, exact: true }).click();
  }
  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  await button(page, TAB, 'tooltip.execute').click();
  return editor;
}

/** Chờ message số dòng bị ảnh hưởng (mở tab Messages nếu kết quả có tab). */
async function expectAffected(page: Page, n: number) {
  const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
  await expect(messages.or(page.getByText(t(TAB, 'message.rowsAffected', { n }))).first()).toBeVisible({
    timeout: 30_000,
  });
  if (await messages.isVisible()) await messages.click();
  const line = page.getByText(t(TAB, 'message.rowsAffected', { n })).first();
  await expect(line).toBeVisible();
  return line;
}

/** Ctrl+Q trên editor MongoDB/Redis: chữ giữ nguyên, không toast định dạng. */
async function expectNoFormat(page: Page, editor: Locator, text: string) {
  await editor.click();
  await page.keyboard.press('Control+q');
  await expect(editor).toHaveText(text);
  await expect(page.getByText(t(TAB, 'toast.formatAll'), { exact: true })).toHaveCount(0);
}

async function deleteProfile(page: Page, name: string) {
  const c = card(page, name);
  if ((await c.count()) === 0) return;
  await c.click({ button: 'right' });
  const disconnect = page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true });
  if (await disconnect.isVisible()) {
    await disconnect.click();
    await c.click({ button: 'right' });
  }
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
  await button(page, 'common', 'button.OK').click();
  await expect(c).toHaveCount(0);
}

/** Cuộn khung danh sách chứa `inner` xuống đáy. */
const scrollListToEnd = (inner: Locator) =>
  inner.evaluate(el => {
    let p = el.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY)))
      p = p.parentElement;
    if (p) p.scrollTop = p.scrollHeight;
  });

test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('form hồ sơ MongoDB, Redis (F5, B3)', () => {
  test('VF-MRC-01 Select có MongoDB, Redis; cổng, nhãn username và mô tả database theo loại', async ({ page }) => {
    const dialog = await openCreateModal(page);
    const type = comboboxByLabel(dialog, t(MODAL, 'form.label.dbType'));
    await type.click();
    const names = ['postgresql', 'mysql', 'mariadb', 'sqlserver', 'sqlite', 'mongodb', 'redis'].map(k =>
      t(MODAL, `form.dbType.${k}`)
    );
    await expect(page.getByRole('option')).toHaveText(names);
    await type.click();

    const optional = dialog.getByRole('textbox', { name: t(MODAL, 'form.label.usernameOptional'), exact: true });
    await chooseType(page, dialog, 'mongodb');
    await expect(portBox(dialog)).toHaveValue('27017');
    await expect(optional).toBeVisible();
    await expect(dialog.getByText(t(MODAL, 'form.description.databaseMongo'), { exact: true })).toBeVisible();

    await chooseType(page, dialog, 'redis');
    await expect(portBox(dialog)).toHaveValue('6379');
    await expect(optional).toBeVisible();
    const redisHint = dialog.getByText(t(MODAL, 'form.description.databaseRedis'), { exact: true });
    await expect(redisHint).toBeVisible();
    await shot(page, 'VF-MRC-01', [
      { target: type, text: '1. Chọn Redis trong Database type' },
      { target: portBox(dialog), text: '2. Cổng mặc định 6379' },
      { target: optional, text: '3. Username (optional)' },
      { target: redisHint, text: '4. Mô tả database số của Redis', place: 'bottom' },
    ]);

    await chooseType(page, dialog, 'mysql');
    await expect(portBox(dialog)).toHaveValue('3306');
    await expect(dialog.getByRole('textbox', { name: t(MODAL, 'form.label.username'), exact: true })).toBeVisible();
    await expect(optional).toHaveCount(0);
  });

  test('VF-MRC-02 Redis database phải là số 0..65535; MongoDB lưu được khi không có username', async ({ page }) => {
    const dialog = await openCreateModal(page);
    await chooseType(page, dialog, 'redis');
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill('VF MRC invalid');
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    for (const value of ['x', '70000']) {
      await databaseBox(dialog).fill(value);
      await button(dialog, MODAL, 'form.button.create').click();
      await expect(dialog).toBeVisible();
      await expect(databaseBox(dialog)).toHaveAttribute('aria-invalid', 'true');
    }
    await shot(page, 'VF-MRC-02', [
      { target: databaseBox(dialog), text: '1. Database "70000" bị báo lỗi phạm vi' },
      { target: button(dialog, MODAL, 'form.button.create'), text: '2. Create không đóng modal', place: 'left' },
    ]);
    await button(dialog, 'common', 'button.cancel').click();
    await expect(dialog).toBeHidden();

    const name = 'VF MRC Mongo nouser';
    await deleteProfile(page, name);
    const mongo = await openCreateModal(page);
    await chooseType(page, mongo, 'mongodb');
    await mongo.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await mongo.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await button(mongo, MODAL, 'form.button.create').click();
    await expect(mongo).toBeHidden();
    await expect(page.getByText(t(MODAL, 'toast.created', { name })).first()).toBeVisible();
    await expect(card(page, name)).toBeVisible();
    await deleteProfile(page, name);
  });

  test('VF-MRC-03 mô tả database Redis không bị cắt ở 3 cỡ giao diện', async ({ page }) => {
    for (const size of ['small', 'medium', 'large'] as const) {
      await setSize(page, size);
      const dialog = await openCreateModal(page);
      await chooseType(page, dialog, 'redis');
      const hint = dialog.getByText(t(MODAL, 'form.description.databaseRedis'), { exact: true });
      await expect(hint).toBeVisible();
      expect(await hint.evaluate(el => el.scrollWidth <= el.clientWidth), `mô tả bị cắt ở cỡ ${size}`).toBe(true);
      const overflow = await dialog.evaluate(el => {
        const body = el.querySelector<HTMLElement>('.mantine-Modal-body') ?? el;
        return body.scrollWidth - body.clientWidth;
      });
      expect(overflow, `dialog tràn ngang ở cỡ ${size}`).toBeLessThanOrEqual(0);
      await shot(page, `VF-MRC-03-${size}`, [{ target: hint, text: `1. Cỡ ${size}: mô tả xuống dòng, đủ chữ` }]);
      await button(dialog, 'common', 'button.cancel').click();
      await expect(dialog).toBeHidden();
    }
  });
});

test.describe('MongoDB (N4, F6, F7)', () => {
  let blocked: string | null = null;
  test.beforeAll(() => {
    test.setTimeout(180_000);
    blocked = prepareMongo();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
  });

  test('VF-MRC-04 kết nối MongoDB: cây database → Collections/Views, không có system.*', async ({ page }) => {
    await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
    const c = card(page, MONGO.profile);
    await expect(c.getByText(t(NAV, 'dbType.mongodb'), { exact: true })).toBeVisible();
    await c.dblclick();
    await expect(page.getByText(t(NAV, 'toast.connected', { name: MONGO.profile })).first()).toBeVisible({
      timeout: 30_000,
    });
    await hideToasts(page);
    const pid = await ensureTree(page, MONGO.profile);
    await expect.poll(() => strokes(dbRow(page, pid, 'admin')), { timeout: 30_000 }).toContain(READY);
    const db = await openDb(page, pid, FIXTURE_DB);
    await expect(nextRow(db)).toHaveText(t(NAV, 'tree.collections'));
    const collections = after(db, t(NAV, 'tree.collections'));
    await expandTo(collections, 'big_docs');
    await expect(after(collections, 'long_doc')).toBeVisible();
    const views = after(db, t(NAV, 'tree.views'));
    await expandTo(views, 'v_docs');
    await expect(treeRows(page, /^system\./)).toHaveCount(0);
    await shot(page, 'VF-MRC-04', [
      { target: db, text: '1. Double-click database e2e_vf' },
      { target: collections, text: '2. Nhóm Collections ngay dưới database' },
      { target: after(views, 'v_docs'), text: '3. View v_docs, không có system.views' },
    ]);
  });

  test('VF-MRC-05 tab Data collection: Grid mặc định, nút sửa, tải trang sau, Fetch all, Refresh, JSON', async ({
    page,
  }) => {
    const data = await openMongoCollection(page, 'big_docs');
    await expect(page.getByRole('tab', { name: t(TS, 'tab.data'), exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: t(TS, 'tab.column'), exact: true })).toHaveCount(0);
    const grid = mongoView(data, 'grid');
    await expect(grid).toBeVisible();
    await expect(viewRadio(data, 'grid')).toBeChecked();
    for (const path of ['_id', 'n', 'label', 'tags']) await expect(headerCell(grid, path), path).toBeVisible();
    await expect(gridRow(grid, 0)).toBeVisible();
    for (const key of ['edit.addRow', 'edit.deleteRow', 'edit.rollback']) {
      await expect(button(data, TS, key), key).toBeVisible();
    }
    await expect(button(data, TS, 'edit.commit')).toBeDisabled();
    await expect(button(data, TS, 'edit.fitColumns')).toHaveCount(0);
    const refresh = button(data, TS, 'edit.refresh');
    const fetchAll = data.getByLabel(t(TS, 'fetchAll'));
    await expect(refresh).toBeVisible();
    await expect(fetchAll).toBeVisible();
    await shot(page, 'VF-MRC-05', [
      { target: page.getByRole('tab', { name: t(TS, 'tab.data'), exact: true }), text: '1. Chỉ có tab Data' },
      { target: headerCell(grid, '_id'), text: '2. Mặc định Grid: cột _id, n, label, tags' },
      { target: button(data, TS, 'edit.commit'), text: '3. Có nút sửa, Commit khoá, không Fit', place: 'bottom' },
      { target: viewSwitch(data), text: '4. Nút chuyển Grid/Tree/JSON góc dưới phải', place: 'left' },
    ]);

    await expect
      .poll(
        async () => {
          await scrollListToEnd(gridRow(grid, 0));
          return data.getByText(loaded(BIG_DOCS)).isVisible();
        },
        { timeout: 60_000 }
      )
      .toBe(true);
    await refresh.click();
    await expect(data.getByText(loaded(10_000))).toBeVisible({ timeout: 30_000 });
    await expect(fetchAll).not.toBeChecked();
    await fetchAll.check();
    await expect(data.getByText(loaded(BIG_DOCS))).toBeVisible({ timeout: 60_000 });

    await switchView(data, 'json');
    const frames = mongoView(data, 'json').locator('textarea');
    await expect(frames.first()).toHaveValue(/^\{\n {2}"_id": /);
    await shot(page, 'VF-MRC-05-json', [
      { target: viewSwitch(data), text: '1. Chọn JSON', place: 'left' },
      { target: frames.first(), text: '2. Mỗi document một khung JSON thụt lề' },
    ]);
  });

  test('VF-MRC-06 tab SQL MongoDB: Grid mặc định, JSON, khung dài cuộn trong khung, Ctrl+Q không đổi lệnh', async ({
    page,
  }) => {
    await hideToasts(page);
    await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
    await ensureTree(page, MONGO.profile);
    const find = '{"find": "big_docs", "filter": {"n": {"$lte": 3}}}';
    const editor = await runInNewTab(page, MONGO.profile, FIXTURE_DB, find);
    const grid = mongoView(page, 'grid');
    await expect(grid.locator('[data-row]')).toHaveCount(3, { timeout: 30_000 });
    await expect(viewRadio(page, 'grid')).toBeChecked();
    await expect(button(page, TAB, 'result.fitColumns')).toHaveCount(0);
    await expectNoFormat(page, editor, find);
    await shot(page, 'VF-MRC-06', [
      { target: editor, text: '1. Chạy find trên e2e_vf, rồi Ctrl+Q: lệnh giữ nguyên' },
      { target: grid, text: '2. Mặc định Grid, 3 hàng, không có Fit columns' },
    ]);
    await switchView(page, 'json');
    const frames = mongoView(page, 'json').locator('textarea');
    await expect(frames).toHaveCount(3);
    await shot(page, 'VF-MRC-06-json', [{ target: frames.first(), text: '1. JSON: 3 khung, mỗi document một khung' }]);

    // Chạy lệnh mới: chế độ xem về Grid (Q37=A).
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText('{"find": "long_doc"}');
    await button(page, TAB, 'tooltip.execute').click();
    await expect(mongoView(page, 'grid').locator('[data-row]')).toHaveCount(1, { timeout: 30_000 });
    await expect(viewRadio(page, 'grid')).toBeChecked();
    await switchView(page, 'json');
    const long = mongoView(page, 'json').locator('textarea');
    await expect(long).toHaveCount(1);
    await expect(long).toHaveValue(/"field40": "value 40"/);
    const size = await long.evaluate(el => {
      const style = getComputedStyle(el);
      const inner = el.clientHeight - Number.parseFloat(style.paddingTop) - Number.parseFloat(style.paddingBottom);
      return { lines: inner / Number.parseFloat(style.lineHeight), scrolls: el.scrollHeight > el.clientHeight + 1 };
    });
    expect(size.lines, 'khung JSON dài cao khoảng 15 dòng').toBeGreaterThanOrEqual(14);
    expect(size.lines, 'khung JSON dài cao khoảng 15 dòng').toBeLessThanOrEqual(16);
    expect(size.scrolls, 'khung JSON dài cuộn trong khung').toBe(true);
    await shot(page, 'VF-MRC-06-long', [{ target: long, text: '1. Document 40 field: khung 15 dòng, có thanh cuộn' }]);
  });

  test('VF-MRC-07 Grid, Tree, JSON không chồng nhau ở 3 cỡ giao diện', async ({ page }) => {
    for (const size of ['small', 'medium', 'large'] as const) {
      await setSize(page, size);
      const data = await openMongoCollection(page, 'big_docs');
      // Tab đã mở ở vòng trước giữ chế độ của tab: đưa về Grid trước khi đo.
      await switchView(data, 'grid');
      const grid = mongoView(data, 'grid');
      const rows = await expectNoOverlap(grid.locator('[data-row]'), `hàng Grid ở cỡ ${size}`);
      for (const [i, b] of rows.entries()) {
        expect(Math.abs(b.height - Math.round(b.height)), `hàng ${i} cao số nguyên px ở cỡ ${size}`).toBeLessThan(0.01);
      }
      const tagsHead = headerCell(grid, 'tags');
      const expandTags = tagsHead.getByRole('button', { name: t(TS, 'mongo.expand'), exact: true });
      await expectInside(expandTags, tagsHead, `nút mở rộng tags trong ô tiêu đề ở cỡ ${size}`);
      const tagsCell = gridCell(grid, 0, 'tags');
      await tagsCell.hover();
      await expect(cellToggle(grid, 0, 'tags')).toBeVisible();
      await expectInside(cellToggle(grid, 0, 'tags'), tagsCell, `nút mở rộng trong ô tags hàng 0 ở cỡ ${size}`);
      await shot(page, `VF-MRC-07-${size}`, [
        { target: grid.locator('[data-row]').nth(0), text: `1. Cỡ ${size}: hàng Grid không chồng` },
        { target: expandTags, text: '2. Nút mở rộng nằm trong ô tiêu đề tags', place: 'bottom' },
        { target: cellToggle(grid, 0, 'tags'), text: '3. Hover hàng: nút trong ô nằm trọn trong ô', place: 'right' },
      ]);

      await switchView(data, 'tree');
      const tree = mongoView(data, 'tree');
      const roots = tree.locator('[role="treeitem"][aria-level="1"]');
      await expectNoOverlap(roots, `node gốc Tree ở cỡ ${size}`);
      await expectInside(roots.first().locator('[data-type]'), tree, `cột kiểu node 1 trong khung cây ở cỡ ${size}`);
      await shot(page, `VF-MRC-07-${size}-tree`, [
        { target: roots.first(), text: `1. Cỡ ${size}: node gốc không chồng` },
        { target: roots.first().locator('[data-type]'), text: '2. Cột kiểu trong khung', place: 'left' },
      ]);

      await switchView(data, 'json');
      const frames = mongoView(data, 'json').locator('textarea');
      await expectNoOverlap(frames, `khung JSON ở cỡ ${size}`);
      const overflow = await frames.first().evaluate(el => {
        let p = el.parentElement;
        while (p && !/auto|scroll/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
        return p ? p.scrollWidth - p.clientWidth : 0;
      });
      expect(overflow, `danh sách JSON tràn ngang ở cỡ ${size}`).toBeLessThanOrEqual(0);
      await shot(page, `VF-MRC-07-${size}-json`, [
        { target: frames.nth(0), text: `1. Cỡ ${size}: khung 1` },
        { target: frames.nth(1), text: '2. Khung 2 nằm dưới, không chồng', place: 'left' },
      ]);
    }
  });

  test('VF-MRC-14 Grid typed_docs: mở rộng/thu gọn cột Document và Array theo từng cấp', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    const grid = mongoView(data, 'grid');
    await expect(gridCell(grid, 0, '_id')).toHaveText(summary('document', 2));
    await expect(gridCell(grid, 0, 'tags')).toHaveText(summary('array', 3));

    await toggleColumn(grid, '_id', 'expand');
    const idCol = Number(await headerCell(grid, '_id').getAttribute('data-hcol'));
    await expect(headerCell(grid, '_id.productId')).toHaveAttribute('data-hcol', String(idCol + 1));
    await expect(headerCell(grid, '_id.categoryId')).toHaveAttribute('data-hcol', String(idCol + 2));
    await expect(gridCell(grid, 0, '_id.productId')).toHaveText('1');
    await shot(page, 'VF-MRC-14', [
      { target: headerCell(grid, '_id'), text: '1. Bấm mở rộng ở tiêu đề _id', place: 'bottom' },
      { target: headerCell(grid, '_id.productId'), text: '2. Thêm cột _id.productId, _id.categoryId ngay sau' },
    ]);
    await toggleColumn(grid, '_id', 'collapse');
    await expect(headerCell(grid, '_id.productId')).toHaveCount(0);
    await expect(headerCell(grid, '_id.categoryId')).toHaveCount(0);

    await toggleColumn(grid, 'meta', 'expand');
    await expect(headerCell(grid, 'meta.color')).toBeVisible();
    await expect(headerCell(grid, 'meta.size')).toBeVisible();
    await toggleColumn(grid, 'meta.size', 'expand');
    await expect(gridCell(grid, 0, 'meta.size.w')).toHaveText('2');
    await expect(gridCell(grid, 0, 'meta.size.h')).toHaveText('3');
    await shot(page, 'VF-MRC-14-meta', [
      { target: headerCell(grid, 'meta.size'), text: '1. Mở meta rồi meta.size', place: 'bottom' },
      { target: headerCell(grid, 'meta.size.w'), text: '2. Cột cấp 3 meta.size.w, meta.size.h' },
    ]);
    await toggleColumn(grid, 'meta', 'collapse');
    await expect(grid.locator('[data-hcol][data-path^="meta."]')).toHaveCount(0);

    await toggleColumn(grid, 'tags', 'expand');
    for (const i of [0, 1, 2]) await expect(headerCell(grid, `tags.${i}`)).toBeVisible();
    await expect(gridCell(grid, 0, 'tags.2')).toHaveText('z');
    await expect(gridCell(grid, 1, 'tags.1')).toHaveText('');
    await shot(page, 'VF-MRC-14-tags', [
      { target: headerCell(grid, 'tags.0'), text: '1. Mở tags: cột tags.0..tags.2' },
      { target: gridCell(grid, 1, 'tags.1'), text: '2. Document 2 chỉ có 1 phần tử: ô rỗng', place: 'bottom' },
    ]);
  });

  test('VF-MRC-15 Tree typed_docs: node theo document, thụt lề, cột kiểu BSON', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    await expect(tree).toHaveAttribute('role', 'tree');
    const root = treeItem(tree, 0, '');
    await expect(root.locator('[data-value]')).toHaveText(summary('document', 8));
    await openNode(root);
    const types: [string, string][] = [
      ['_id', 'Document'],
      ['name', 'String'],
      ['qty', 'Int32'],
      ['meta', 'Document'],
      ['tags', 'Array'],
      ['big', 'Int64'],
      ['price', 'Double'],
      ['at', 'Date'],
    ];
    for (const [key, type] of types) {
      const item = treeItem(tree, 0, key);
      await expect(item, key).toHaveAttribute('aria-level', '2');
      await expect(item.locator('[data-type]'), key).toHaveText(type);
    }
    await expect(treeItem(tree, 0, '_id').locator('[data-value]')).toHaveText(summary('document', 2));
    await expect(treeItem(tree, 0, 'at').locator('[data-value]')).toHaveText('2024-01-02T03:04:05.678Z');

    const id = treeItem(tree, 0, '_id');
    await openNode(id);
    const productId = treeItem(tree, 0, '_id.productId');
    await expect(productId).toHaveAttribute('aria-level', '3');
    await expect(productId.locator('[data-type]')).toHaveText('Int32');
    await expect(productId.locator('[data-value]')).toHaveText('1');
    const indent = (item: Locator) => item.evaluate(el => Number.parseFloat(getComputedStyle(el).paddingLeft));
    expect(await indent(productId), '_id.productId thụt sâu hơn _id').toBeGreaterThan(await indent(id));
    await shot(page, 'VF-MRC-15', [
      { target: root, text: '1. Node document 1, mở bằng chevron' },
      { target: productId, text: '2. Mở _id: _id.productId thụt lề cấp 3' },
      {
        target: treeItem(tree, 0, 'big').locator('[data-type]'),
        text: '3. Cột kiểu: Int64, Double, Date',
        place: 'left',
      },
    ]);
  });

  test('VF-MRC-16 JSON typed_docs: relaxed đủ chữ số Int64, chuyển lại Grid', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    await switchView(data, 'json');
    const frame = mongoView(data, 'json').locator('textarea').first();
    await expect(frame).toHaveAttribute('readonly', '');
    await expect(frame).toHaveValue(/"qty": 5\b/);
    await expect(frame).toHaveValue(/"big": 9007199254740993\b/);
    await expect(frame).toHaveValue(/"price": 1\.5\b/);
    await expect(frame).toHaveValue(/"\$date": "2024-01-02T03:04:05\.678Z"/);
    await shot(page, 'VF-MRC-16', [
      { target: viewSwitch(data), text: '1. Chọn JSON', place: 'left' },
      { target: frame, text: '2. big = 9007199254740993 đủ chữ số, chỉ đọc' },
    ]);
    await switchView(data, 'grid');
    await expect(gridRow(mongoView(data, 'grid'), 0)).toBeVisible();
  });

  test('VF-MRC-17 tab Data typed_docs: sửa ô ở Grid và Tree, giá trị sai, Add row, Rollback', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    const grid = mongoView(data, 'grid');
    const name = gridCell(grid, 0, 'name');
    await name.dblclick();
    await grid.locator('input').fill('alpha2');
    await page.keyboard.press('Enter');
    await expect(name).toHaveText('alpha2');
    await expect(name).toHaveAttribute('data-edited', 'true');
    await expect(gridRow(grid, 0)).toHaveAttribute('data-state', 'edited');
    await expect(changedRows(data, 1)).toBeVisible();
    await expect(button(data, TS, 'edit.commit')).toBeDisabled();
    await shot(page, 'VF-MRC-17', [
      { target: name, text: '1. Double-click name, gõ alpha2, Enter: ô đánh dấu sửa' },
      { target: changedRows(data, 1), text: '2. Changed rows: 1, Commit vẫn khoá', place: 'bottom' },
    ]);

    // Giá trị sai kiểu Int32: không đổi ô, toast mongo.invalidValue (toast bị ẩn bằng CSS nên kiểm trong DOM).
    const qty = gridCell(grid, 0, 'qty');
    await qty.dblclick();
    await grid.locator('input').fill('abc');
    await page.keyboard.press('Enter');
    await expect(page.getByText(t(TS, 'mongo.invalidValue', { value: 'abc', type: 'Int32' })).first()).toBeAttached();
    await expect(qty).toHaveText('5');

    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    await openNode(treeItem(tree, 0, ''));
    await expect(treeItem(tree, 0, 'name').locator('[data-value]')).toHaveText('alpha2');
    const qtyValue = treeItem(tree, 0, 'qty').locator('[data-value]');
    await qtyValue.dblclick();
    await tree.locator('input').fill('6');
    await page.keyboard.press('Enter');
    await expect(qtyValue).toHaveText('6');
    await expect(changedRows(data, 1)).toBeVisible();
    await shot(page, 'VF-MRC-17-tree', [
      { target: qtyValue, text: '1. Tree: double-click qty, gõ 6, Enter' },
      { target: changedRows(data, 1), text: '2. Vẫn 1 document thay đổi', place: 'bottom' },
    ]);

    await switchView(data, 'json');
    const frame = mongoView(data, 'json').locator('textarea').first();
    await expect(frame).toHaveValue(/"name": "alpha2"/);
    await expect(frame).toHaveValue(/"qty": 6\b/);

    await switchView(data, 'grid');
    await button(data, TS, 'edit.addRow').click();
    await page.keyboard.press('Escape');
    await expect(gridRow(grid, 0)).toHaveAttribute('data-state', 'new');
    await expect(changedRows(data, 2)).toBeVisible();
    await shot(page, 'VF-MRC-17-add', [
      { target: gridRow(grid, 0), text: '1. Add row: document mới ở hàng đầu' },
      { target: changedRows(data, 2), text: '2. Changed rows: 2', place: 'bottom' },
    ]);
    await button(data, TS, 'edit.rollback').click();
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(gridCell(grid, 0, 'name')).toHaveText('alpha');
    await expect(gridCell(grid, 0, 'qty')).toHaveText('5');
  });

  test('VF-MRC-18 tab SQL typed_docs: Grid và Tree chỉ xem, JSON chỉ đọc', async ({ page }) => {
    await hideToasts(page);
    await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
    await ensureTree(page, MONGO.profile);
    await runInNewTab(page, MONGO.profile, FIXTURE_DB, '{"find": "typed_docs"}');
    const grid = mongoView(page, 'grid');
    await expect(grid.locator('[data-row]')).toHaveCount(2, { timeout: 30_000 });
    await gridCell(grid, 0, 'name').dblclick();
    await expect(grid.locator('input')).toHaveCount(0);
    await expect(button(page, TS, 'edit.addRow')).toHaveCount(0);
    await expect(button(page, TS, 'edit.commit')).toHaveCount(0);
    await shot(page, 'VF-MRC-18', [{ target: gridCell(grid, 0, 'name'), text: '1. Double-click ô: không mở ô sửa' }]);

    await switchView(page, 'tree');
    const tree = mongoView(page, 'tree');
    await openNode(treeItem(tree, 0, ''));
    await treeItem(tree, 0, 'qty').locator('[data-value]').dblclick();
    await expect(tree.locator('input')).toHaveCount(0);
    // Q41=B: tab SQL chỉ xem nên không có nút thêm/xoá field.
    await expect(tree.locator('[data-add-field]')).toHaveCount(0);
    await expect(tree.locator('[data-remove-field]')).toHaveCount(0);

    await switchView(page, 'json');
    await expect(mongoView(page, 'json').locator('textarea').first()).toHaveAttribute('readonly', '');
  });

  test('VF-MRC-19 Grid typed_docs: nút mở rộng trong ô (hover) mở/thu gọn cả cột', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    const grid = mongoView(data, 'grid');
    const expandName = t(TS, 'mongo.expand');
    const collapseName = t(TS, 'mongo.collapse');
    await page.mouse.move(0, 0);
    await expect(cellToggle(grid, 1, '_id')).toBeHidden();

    const id0 = gridCell(grid, 0, '_id');
    await id0.hover();
    const toggle0 = cellToggle(grid, 0, '_id');
    await expect(toggle0).toBeVisible();
    await expect(toggle0).toHaveAccessibleName(expandName);
    await expectInside(toggle0, id0, 'nút trong ô _id hàng 0');
    await expect(gridCell(grid, 0, 'name').locator('[data-cell-toggle]')).toHaveCount(0);
    await toggle0.click();
    const idCol = Number(await headerCell(grid, '_id').getAttribute('data-hcol'));
    await expect(headerCell(grid, '_id.productId')).toHaveAttribute('data-hcol', String(idCol + 1));
    await expect(headerCell(grid, '_id.categoryId')).toHaveAttribute('data-hcol', String(idCol + 2));
    await expect(headerCell(grid, '_id').getByRole('button', { name: collapseName, exact: true })).toBeVisible();
    await shot(page, 'VF-MRC-19', [
      { target: toggle0, text: '1. Hover hàng 0, bấm nút mở rộng trong ô _id', place: 'bottom' },
      { target: headerCell(grid, '_id.productId'), text: '2. Cả cột mở: _id.productId, _id.categoryId' },
    ]);

    const id1 = gridCell(grid, 1, '_id');
    await id1.hover();
    const toggle1 = cellToggle(grid, 1, '_id');
    await expect(toggle1).toHaveAccessibleName(collapseName);
    await toggle1.click();
    await expect(headerCell(grid, '_id.productId')).toHaveCount(0);
    await expect(headerCell(grid, '_id.categoryId')).toHaveCount(0);
    await expect(headerCell(grid, '_id').getByRole('button', { name: expandName, exact: true })).toBeVisible();
  });

  test('VF-MRC-20 tab Data typed_docs: thêm/xoá field ở Tree, xoá field ở Grid, Rollback', async ({ page }) => {
    const data = await openMongoCollection(page, 'typed_docs', 2);
    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    await openNode(treeItem(tree, 0, ''));

    const form = await openAddForm(tree, 0, '');
    await submitAddForm(page, form, 'qty', 'String', null);
    await expect(page.getByText(t(TS, 'mongo.fieldExists', { name: 'qty' })).first()).toBeAttached();
    await expect(form).toBeVisible();
    await submitAddForm(page, form, 'rating', 'Int32', '7');
    await expect(form).toHaveCount(0);
    const rating = treeItem(tree, 0, 'rating');
    await expect(rating).toHaveAttribute('aria-level', '2');
    await expect(rating.locator('[data-type]')).toHaveText('Int32');
    await expect(rating.locator('[data-value]')).toHaveText('7');
    await expect(changedRows(data, 1)).toBeVisible();
    await shot(page, 'VF-MRC-20', [
      { target: rating, text: '1. "+" của document 1: thêm rating Int32 = 7' },
      { target: changedRows(data, 1), text: '2. Changed rows: 1', place: 'bottom' },
    ]);

    const nameItem = treeItem(tree, 0, 'name');
    await nameItem.hover();
    await nameItem.getByRole('button', { name: t(TS, 'mongo.deleteField'), exact: true }).click();
    await expect(nameItem).toHaveCount(0);
    await expect(changedRows(data, 1)).toBeVisible();

    await switchView(data, 'json');
    const frame = mongoView(data, 'json').locator('textarea').first();
    await expect(frame).toHaveValue(/"rating": 7\b/);
    await expect(frame).not.toHaveValue(/"name":/);

    await switchView(data, 'grid');
    const grid = mongoView(data, 'grid');
    await expect(headerCell(grid, 'rating')).toBeVisible();
    await expect(gridCell(grid, 0, 'rating')).toHaveText('7');
    await expect(gridCell(grid, 1, 'rating')).toHaveText('');
    await expect(gridCell(grid, 0, 'name')).toHaveText('');

    const price1 = gridCell(grid, 1, 'price');
    await price1.click();
    await price1.click({ button: 'right' });
    await deleteFieldItem(page).click();
    await expect(price1).toHaveText('');
    await expect(changedRows(data, 2)).toBeVisible();
    await shot(page, 'VF-MRC-20-grid', [
      { target: headerCell(grid, 'rating'), text: '1. Field thêm ở Tree thành cột Grid' },
      { target: price1, text: '2. Chuột phải > Delete field: price hàng 2 rỗng', place: 'bottom' },
    ]);

    const id0 = gridCell(grid, 0, '_id');
    await id0.click({ position: { x: 8, y: 8 } });
    await id0.click({ button: 'right', position: { x: 8, y: 8 } });
    await expect(deleteFieldItem(page)).toBeDisabled();
    await page.keyboard.press('Escape');

    await button(data, TS, 'edit.rollback').click();
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(headerCell(grid, 'rating')).toHaveCount(0);
    await expect(gridCell(grid, 0, 'name')).toHaveText('alpha');
    await expect(gridCell(grid, 1, 'price')).toHaveText('2.25');
  });

  test('VF-MRC-21 collection rỗng: Add row, thêm field ở Tree thành cột Grid, Rollback', async ({ page }) => {
    const data = await openMongoCollection(page, 'empty_docs', 0);
    const grid = mongoView(data, 'grid');
    await expect(grid.locator('[data-hcol]')).toHaveCount(0);
    await button(data, TS, 'edit.addRow').click();
    await page.keyboard.press('Escape');
    await expect(changedRows(data, 1)).toBeVisible();

    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    const root = treeItem(tree, 0, '');
    await expect(root).toHaveAttribute('data-state', 'new');
    await openNode(root);
    const form = await openAddForm(tree, 0, '');
    await submitAddForm(page, form, 'title', 'String', 'hello');
    await expect(form).toHaveCount(0);
    const title = treeItem(tree, 0, 'title');
    await expect(title.locator('[data-type]')).toHaveText('String');
    await expect(title.locator('[data-value]')).toHaveText('hello');
    await shot(page, 'VF-MRC-21', [
      { target: root, text: '1. Add row rồi mở document mới ở Tree' },
      { target: title, text: '2. "+": thêm title = hello' },
    ]);

    await switchView(data, 'grid');
    await expect(headerCell(grid, 'title')).toBeVisible();
    await expect(gridCell(grid, 0, 'title')).toHaveText('hello');
    await expect(gridRow(grid, 0)).toHaveAttribute('data-state', 'new');
    await shot(page, 'VF-MRC-21-grid', [{ target: headerCell(grid, 'title'), text: '1. Grid có cột title' }]);

    await button(data, TS, 'edit.rollback').click();
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(grid.locator('[data-row]')).toHaveCount(0);
    await expect(headerCell(grid, 'title')).toHaveCount(0);
  });

  test('VF-MRC-22 R10 vòng 3: form thêm field, nút trong ô, nút xoá field ở 3 cỡ (C2)', async ({ page }) => {
    for (const [size, px] of [
      ['small', 14],
      ['medium', 16],
      ['large', 18],
    ] as const) {
      await setSize(page, size);
      const data = await openMongoCollection(page, 'typed_docs', 2);
      const rowHeight = Math.round((32 * px) / 16);
      await switchView(data, 'tree');
      const tree = mongoView(data, 'tree');
      const root = treeItem(tree, 0, '');
      await openNode(root);

      // (1) Form thêm field: trọn trong hàng cao `rowHeight`, không tràn ngang, Select không bị cắt.
      const form = await openAddForm(tree, 0, '');
      const formRow = form.locator('xpath=..');
      const formBox = await form.boundingBox();
      const rowBox = await formRow.boundingBox();
      if (!formBox || !rowBox) throw new Error('không đo được form thêm field');
      expect(rowBox.height, `hàng chứa form cao ${rowHeight}px ở cỡ ${size}`).toBeLessThanOrEqual(rowHeight + 0.5);
      expect(formBox.height, `form cao tối đa ${rowHeight}px ở cỡ ${size}`).toBeLessThanOrEqual(rowHeight + 0.5);
      for (const child of [
        form.getByRole('textbox', { name: t(TS, 'mongo.fieldName'), exact: true }),
        form.getByRole('textbox', { name: t(TS, 'mongo.fieldValue'), exact: true }),
        form.getByRole('combobox', { name: t(TS, 'mongo.fieldType'), exact: true }),
        form.locator('[data-add-confirm]'),
        form.locator('[data-add-cancel]'),
      ]) {
        await expectInside(child, tree, `thành phần form nằm trong khung cây ở cỡ ${size}`);
        await expectInside(child, formRow, `thành phần form nằm trong hàng ở cỡ ${size}`);
      }
      const treeScroll = await tree.evaluate(el => el.scrollWidth - el.clientWidth);
      expect(treeScroll, `cây tràn ngang ở cỡ ${size}`).toBeLessThanOrEqual(0);
      await page.setViewportSize({ width: 600, height: 800 });
      await expectInside(form.locator('[data-add-cancel]'), tree, `nút Cancel trong khung 600px ở cỡ ${size}`);
      await shot(page, `VF-MRC-22-${size}-form`, [
        { target: form, text: `1. Cỡ ${size}: form thêm field nằm trọn trong hàng ${rowHeight}px, khung 600px` },
      ]);
      await page.setViewportSize({ width: 1920, height: 1080 });
      await form.locator('[data-add-cancel]').click();

      // (3) Nút xoá field hiện khi hover, cột kiểu không bị đẩy.
      const nameItem = treeItem(tree, 0, 'name');
      await page.mouse.move(0, 0);
      const typeBefore = await nameItem.locator('[data-type]').boundingBox();
      await nameItem.hover();
      const remove = nameItem.getByRole('button', { name: t(TS, 'mongo.deleteField'), exact: true });
      await expect(remove).toBeVisible();
      await expectInside(remove, nameItem, `nút xoá field trong hàng ở cỡ ${size}`);
      const typeAfter = await nameItem.locator('[data-type]').boundingBox();
      expect(typeAfter?.x, `cột kiểu không dịch khi hover ở cỡ ${size}`).toBeCloseTo(typeBefore?.x ?? -1, 0);
      await shot(page, `VF-MRC-22-${size}-remove`, [
        { target: remove, text: `1. Cỡ ${size}: nút xoá field khi hover`, place: 'left' },
        { target: nameItem.locator('[data-type]'), text: '2. Cột kiểu không bị đẩy', place: 'bottom' },
      ]);

      // (2) Grid: cột `_id` hẹp nhất, nút trong ô nằm trọn trong ô.
      await switchView(data, 'grid');
      const grid = mongoView(data, 'grid');
      const resizer = headerCell(grid, '_id').locator('[data-resizer]');
      const r = await resizer.boundingBox();
      if (!r) throw new Error('không đo được resizer');
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.mouse.down();
      await page.mouse.move(r.x - 400, r.y + r.height / 2, { steps: 5 });
      await page.mouse.up();
      const id0 = gridCell(grid, 0, '_id');
      await expect
        .poll(async () => (await id0.boundingBox())?.width ?? 999)
        .toBeLessThanOrEqual(Math.round((48 * px) / 16) + 1);
      await id0.hover();
      await expect(cellToggle(grid, 0, '_id')).toBeVisible();
      await expectInside(cellToggle(grid, 0, '_id'), id0, `nút trong ô _id hẹp nhất ở cỡ ${size}`);
      await shot(page, `VF-MRC-22-${size}-cell`, [
        {
          target: cellToggle(grid, 0, '_id'),
          text: `1. Cỡ ${size}: cột _id hẹp nhất, nút nằm trọn trong ô`,
          place: 'bottom',
        },
      ]);
    }
  });

  test('VF-MRC-23 B4: nút mở rộng cột khi đang sửa ô lưu đúng field; B5: Tree ghim node đang sửa', async ({ page }) => {
    await setSize(page, 'medium');
    const data = await openMongoCollection(page, 'typed_docs', 2);
    const grid = mongoView(data, 'grid');
    const price = gridCell(grid, 0, 'price');
    await price.dblclick();
    const editor = grid.locator('[data-editing] input');
    await editor.fill('9');
    await toggleColumn(grid, 'meta', 'expand');
    await expect(headerCell(grid, 'meta.color')).toBeVisible();
    await expect(grid.locator('[data-editing]')).toHaveCount(0);
    await expect(gridCell(grid, 0, 'price')).toHaveText('9.0');
    await expect(gridCell(grid, 0, 'meta.color')).toHaveText('red');
    await expect(changedRows(data, 1)).toBeVisible();
    await shot(page, 'VF-MRC-23-b4', [
      { target: gridCell(grid, 0, 'price'), text: '1. price = 9 đã lưu đúng field', place: 'bottom' },
      { target: gridCell(grid, 0, 'meta.color'), text: '2. meta.color không đổi', place: 'bottom' },
    ]);
    await button(data, TS, 'edit.rollback').click();

    // B5: dùng big_docs để node đang sửa có thể cuộn ra khỏi khung.
    const big = await openMongoCollection(page, 'big_docs');
    await switchView(big, 'tree');
    const tree = mongoView(big, 'tree');
    await openNode(treeItem(tree, 0, ''));
    await treeItem(tree, 0, 'n').locator('[data-value]').dblclick();
    await expect(tree.locator('[data-editing] input')).toHaveCount(1);
    await tree.evaluate(el => {
      el.scrollTop = 20_000;
    });
    await expect
      .poll(async () => Number(await tree.locator('[role="treeitem"][aria-level="1"]').nth(2).getAttribute('data-doc')))
      .toBeGreaterThan(100);
    await expect(tree.locator('[data-editing] input')).toHaveCount(1);
    await tree.evaluate(el => {
      el.scrollTop = 0;
    });
    await tree.locator('[data-editing] input').fill('777');
    await tree.locator('[data-editing] input').press('Enter');
    await expect(treeItem(tree, 0, 'n').locator('[data-value]')).toHaveText('777');
    await button(big, TS, 'edit.rollback').click();
  });
});

test.describe('Redis (N4, F6)', () => {
  let blocked: string | null = null;
  test.beforeAll(() => {
    blocked = prepareRedis();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
  });

  test('VF-MRC-08 kết nối Redis: cây db0..db15 là node lá', async ({ page }) => {
    await ensureNetworkProfile(page, 'redis', REDIS.profile, REDIS.port, '');
    const c = card(page, REDIS.profile);
    await expect(c.getByText(t(NAV, 'dbType.redis'), { exact: true })).toBeVisible();
    await c.dblclick();
    await expect(page.getByText(t(NAV, 'toast.connected', { name: REDIS.profile })).first()).toBeVisible({
      timeout: 30_000,
    });
    await hideToasts(page);
    const pid = await ensureTree(page, REDIS.profile);
    const dbs = treeRows(page, /^db\d+$/);
    await expect(dbs).toHaveCount(16, { timeout: 30_000 });
    await expect(dbs.first()).toHaveText('db0');
    await expect(dbs.last()).toHaveText('db15');
    await expect(page.locator(`[data-profile-key="${pid}"][data-database]`)).toHaveCount(0);
    const db1 = treeRows(page, /^db1$/).first();
    await db1.dblclick();
    await expect(nextRow(db1)).toHaveText('db2');
    await shot(page, 'VF-MRC-08', [
      { target: dbs, text: '1. 16 database db0..db15' },
      { target: db1, text: '2. Double-click db1: không mở nhóm con' },
    ]);
  });

  test('VF-MRC-09 tab SQL Redis: chọn db3 rồi GET, kết quả DataGrid, Ctrl+Q không đổi lệnh', async ({ page }) => {
    await hideToasts(page);
    await ensureNetworkProfile(page, 'redis', REDIS.profile, REDIS.port, '');
    await ensureTree(page, REDIS.profile);
    await button(page, 'common', 'tab.add').click();
    const combos = page.locator('[aria-haspopup="listbox"]:visible');
    await combos.first().click();
    await page.getByRole('option').filter({ hasText: REDIS.profile }).first().click();
    await expect(combos).toHaveCount(2);
    await combos.nth(1).click();
    const options = page.getByRole('option');
    await expect(options).toHaveText(Array.from({ length: 16 }, (_, i) => `db${i}`));
    await page.getByRole('option', { name: 'db3', exact: true }).click();
    const command = 'GET e2e:vf';
    const editor = page.locator('.cm-content').filter({ visible: true }).first();
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(command);
    await button(page, TAB, 'tooltip.execute').click();
    const row = page.locator('[data-row="0"]').filter({ visible: true }).first();
    await expect(row).toContainText('hello-db3', { timeout: 30_000 });
    await expect(row).not.toContainText('hello-db0');
    await expectNoFormat(page, editor, command);
    await shot(page, 'VF-MRC-09', [
      { target: combos.nth(1), text: '1. Chọn database db3' },
      { target: editor, text: '2. Chạy GET e2e:vf, Ctrl+Q giữ nguyên lệnh' },
      { target: row, text: '3. Giá trị của db 3 trong DataGrid', place: 'bottom' },
    ]);
  });
});

test('VF-MRC-10 dọn hồ sơ MongoDB, Redis', async ({ page }) => {
  await waitProfiles(page);
  await hideToasts(page);
  for (const name of [MONGO.profile, REDIS.profile]) await deleteProfile(page, name);
  await shot(page, 'VF-MRC-10', [
    { target: button(page, NAV, 'tooltip.createProfile'), text: '1. Danh sách hồ sơ không còn VF MongoDB, VF Redis' },
  ]);
});

test.describe('hồi quy N13 (đường request Rust) và F7 cho DB SQL', () => {
  test('VF-MRC-11 SQLite: query, rowsAffected, tab Data Fetch all qua actor mới', async ({ page }) => {
    test.setTimeout(120_000);
    const name = 'VF MRC SQLite';
    await waitProfiles(page);
    await deleteProfile(page, name);
    rmSync(SQLITE_FILE, { force: true });
    const db = new DatabaseSync(SQLITE_FILE);
    db.exec(`CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${BIG_ROWS})
      INSERT INTO items SELECT i, 'item-' || i FROM n;`);
    db.close();
    await ensureSqliteProfile(page, name);
    await hideToasts(page);
    await ensureTree(page, name);

    // UPDATE chạy trước: tab SELECT/Data giữ cursor đọc làm lệnh ghi từ tab khác chờ busy_timeout
    // rồi báo "database is locked" (hành vi cũ của SQLite, không thuộc N13).
    await runInNewTab(page, name, null, 'UPDATE items SET name = name WHERE id <= 5');
    const affected = await expectAffected(page, 5);
    await shot(page, 'VF-MRC-11-affected', [{ target: affected, text: '1. UPDATE báo 5 row(s) affected' }]);

    await runInNewTab(page, name, null, 'SELECT id, name FROM items ORDER BY id');
    const row = page.locator('[data-row="0"]').filter({ visible: true }).first();
    await expect(row).toContainText('item-1', { timeout: 30_000 });
    const fit = button(page, TAB, 'result.fitColumns').filter({ visible: true });
    await expect(fit).toBeVisible();
    await shot(page, 'VF-MRC-11', [
      { target: row, text: '1. SELECT trả hàng đầu item-1' },
      { target: fit, text: '2. Kết quả SQL vẫn là DataGrid có Fit columns' },
    ]);

    const main = treeRows(page, /^main$/).first();
    const data = await openData(page, after(main, t(NAV, 'tree.tables')), 'items');
    await expect(button(data, TS, 'edit.addRow')).toBeVisible();
    await expect(button(data, TS, 'edit.fitColumns')).toBeVisible();
    await data.getByLabel(t(TS, 'fetchAll')).check();
    const total = data.getByText(loaded(BIG_ROWS));
    await expect(total).toBeVisible({ timeout: 60_000 });
    await shot(page, 'VF-MRC-11-data', [
      { target: total, text: '1. Fetch all đọc đủ 25.000 dòng qua cursor' },
      { target: button(data, TS, 'edit.addRow'), text: '2. Bảng SQL vẫn có nút sửa', place: 'bottom' },
    ]);
    await deleteProfile(page, name);
  });

  test('VF-MRC-12 PostgreSQL: tab Data Fetch all, UPDATE rowsAffected', async ({ page }) => {
    const blocked = preparePostgres();
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
    await hideToasts(page);
    await ensureNetworkProfile(page, 'postgresql', POSTGRES.profile, POSTGRES.port, 'postgres');
    const pid = await ensureTree(page, POSTGRES.profile);
    const db = await openDb(page, pid, 'postgres');
    const schema = after(db, 'public');
    await expandTo(schema, t(NAV, 'tree.tables'));
    const data = await openData(page, after(schema, t(NAV, 'tree.tables')), 'e2e_vf_rows');
    await data.getByLabel(t(TS, 'fetchAll')).check();
    const total = data.getByText(loaded(BIG_ROWS));
    await expect(total).toBeVisible({ timeout: 60_000 });

    await runInNewTab(page, POSTGRES.profile, 'postgres', 'UPDATE public.e2e_vf_rows SET v = v WHERE id <= 7');
    const affected = await expectAffected(page, 7);
    await shot(page, 'VF-MRC-12', [{ target: affected, text: '1. UPDATE báo 7 row(s) affected' }]);
    await deleteProfile(page, POSTGRES.profile);
  });

  test('VF-MRC-13 SQL Server: batch cuối không có result set vẫn báo rowsAffected (finish_execute)', async ({
    page,
  }) => {
    const blocked = health(MSSQL.container);
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
    await hideToasts(page);
    await ensureNetworkProfile(page, 'sqlserver', MSSQL.profile, MSSQL.port, 'sa');
    await ensureTree(page, MSSQL.profile);
    const editor = await runInNewTab(
      page,
      MSSQL.profile,
      'master',
      'DECLARE @t TABLE (id INT); INSERT INTO @t VALUES (1), (2), (3);'
    );
    const affected = await expectAffected(page, 3);
    await shot(page, 'VF-MRC-13', [
      { target: editor, text: '1. Batch chỉ có DECLARE + INSERT' },
      { target: affected, text: '2. Báo 3 row(s) affected', place: 'bottom' },
    ]);
    await deleteProfile(page, MSSQL.profile);
  });
});
