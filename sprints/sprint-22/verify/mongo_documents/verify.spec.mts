// Verify sprint-22, branch SP-22/mongo_documents. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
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

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'mgd.db');
const FIXTURE_DB = 'e2e_mgd';
const PG_TABLE = 'e2e_mgd_people';
const MANY = 10_050;
const HINT = 'a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({})';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const MONGO = { name: 'VF MGD Mongo', container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo' };
const PG = { name: 'VF MGD PG', container: process.env.E2E_PG_CONTAINER ?? 's3b-test-postgres' };
const SQLITE = { name: 'VF MGD SQLite' };
const PROFILES = {
  [MONGO.name]: {
    provider: 'mongodb',
    config: {
      host: DB_HOST,
      port: Number(process.env.MONGO_PORT ?? 10034),
      database: 'admin',
      username: 'root',
      sslMode: 'disable',
    },
    secret: DB_PASSWORD,
  },
  [PG.name]: {
    provider: 'postgres',
    config: {
      host: DB_HOST,
      port: Number(process.env.POSTGRES_PORT ?? 10032),
      database: 's3b',
      username: 'postgres',
      sslMode: 'prefer',
    },
    secret: DB_PASSWORD,
  },
  [SQLITE.name]: { provider: 'sqlite', config: { filePath: SQLITE_FILE, readOnly: true }, secret: '' },
};

const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
d.dropDatabase();
d.items.insertMany([1, 2, 3].map(i => ({
  _id: i, name: 'n' + i, info: { city: 'Hue', geo: { lat: i } }, tags: ['x', 'y'],
})));
d.many.insertMany(Array.from({ length: ${MANY} }, (_, i) => ({ _id: i, meta: { n: i } })));
d.createCollection('nums');
print('ok');
`;
const PG_SETUP = `
DROP TABLE IF EXISTS public.${PG_TABLE};
CREATE TABLE public.${PG_TABLE} (id int PRIMARY KEY, name text);
INSERT INTO public.${PG_TABLE} VALUES (1, 'a'), (2, 'b'), (3, 'c');
`;

function docker(container: string, args: string[], input?: string): string | null {
  const health = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', container], { encoding: 'utf8' });
  if (health.error) return `BLOCKED: không chạy được docker (${health.error.message})`;
  if (health.stdout.trim() !== 'healthy') return `BLOCKED: container ${container} chưa healthy`;
  const r = spawnSync('docker', ['exec', '-i', container, ...args], { encoding: 'utf8', input });
  return r.status === 0 ? null : `BLOCKED: tạo dữ liệu trên ${container} lỗi: ${r.stderr || r.stdout}`;
}

function prepare(): string | null {
  mkdirSync(dirname(SQLITE_FILE), { recursive: true });
  rmSync(SQLITE_FILE, { force: true });
  const lite = new DatabaseSync(SQLITE_FILE);
  lite.exec("CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO people VALUES (1, 'a'), (2, 'b')");
  lite.close();
  const auth = ['-u', 'root', '-p', DB_PASSWORD, '--authenticationDatabase', 'admin'];
  return (
    docker(MONGO.container, ['mongosh', '--quiet', ...auth, '--eval', MONGO_SETUP]) ??
    docker(PG.container, ['psql', '-U', 'postgres', '-d', 's3b', '-v', 'ON_ERROR_STOP=1'], PG_SETUP)
  );
}

type Saved = { dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] };
const savedProfiles = async (page: Page) => (await callBackend<Saved>(page, 'DbHandler', 'GetAllDbProfile')).body ?? {};

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });

/** Tạo hồ sơ qua backend nếu chưa có, tải lại app, kết nối và mở cây; trả về profile key. */
async function openProfile(page: Page, name: string) {
  const { dbProfiles = [] } = await savedProfiles(page);
  if (!dbProfiles.some(p => p.name === name)) {
    const input = { name, ...PROFILES[name] };
    expect((await callBackend(page, 'DbHandler', 'CreateDbProfile', input)).result).toBeTruthy();
  }
  await page.reload();
  await switchMode(page, 'sql');
  await hideToasts(page);
  const c = card(page, name);
  await expect(c).toBeVisible();
  const expand = button(c, NAV, 'tree.expand');
  const toggle = expand.or(button(c, NAV, 'tree.collapse'));
  if ((await toggle.count()) === 0) await c.dblclick();
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  return (await c.getAttribute('data-profile-key')) ?? '';
}

/** Hàng ảo đầu tiên của cây sidebar sau `row` có chữ đúng bằng `text`. */
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();

async function expandTo(row: Locator, child: string) {
  await expect(row).toBeVisible({ timeout: 15_000 });
  if (!(await after(row, child).isVisible())) await row.dblclick();
  await expect(after(row, child)).toBeVisible({ timeout: 15_000 });
}

/** Mở tab Data của `name` trong nhóm `group`, chờ số hàng đã tải; trả về panel Data. */
async function openData(page: Page, group: Locator, name: string, rows: number) {
  await expandTo(group, name);
  await after(group, name).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await expect(data.getByText(t(TS, 'loadedRows', { total: rows.toLocaleString('en-US') }))).toBeVisible({
    timeout: 30_000,
  });
  return data;
}

async function openDb(page: Page, pid: string, name: string) {
  const row = page.locator(`[data-profile-key="${pid}"][data-database="${name}"]`);
  await expect(row).toBeVisible({ timeout: 30_000 });
  const strokes = () => row.locator('svg').evaluateAll(all => all.map(svg => svg.getAttribute('stroke') ?? ''));
  if ((await strokes()).includes('var(--mantine-color-dimmed)')) await row.dblclick();
  await expect.poll(strokes, { timeout: 30_000 }).toContain('var(--mantine-color-violet-6)');
  return row;
}

async function openCollection(page: Page, name: string, rows: number) {
  const db = await openDb(page, await openProfile(page, MONGO.name), FIXTURE_DB);
  return openData(page, after(db, t(NAV, 'tree.collections')), name, rows);
}

async function openPgTable(page: Page) {
  const db = await openDb(page, await openProfile(page, PG.name), 's3b');
  const schema = after(db, 'public');
  await expandTo(schema, t(NAV, 'tree.tables'));
  return openData(page, after(schema, t(NAV, 'tree.tables')), PG_TABLE, 3);
}

async function openSqliteTable(page: Page) {
  await openProfile(page, SQLITE.name);
  const main = page
    .locator('div[class*="_row_"]')
    .filter({ hasText: /^main$/ })
    .first();
  await expandTo(main, t(NAV, 'tree.tables'));
  return openData(page, after(main, t(NAV, 'tree.tables')), 'people', 2);
}

const view = (data: Locator, kind: 'grid' | 'tree' | 'json') => data.locator(`[data-mongo-view="${kind}"]`);
const treeItem = (tree: Locator, doc: number, path: string) =>
  tree.locator(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);

async function switchView(data: Locator, kind: 'grid' | 'tree' | 'json') {
  const label = t(TS, `mongo.view.${kind}`);
  await data.locator('[data-mongo-switch]').getByText(label, { exact: true }).click();
  await expect(data.getByRole('radio', { name: label, exact: true })).toBeChecked();
  await expect(view(data, kind)).toBeVisible();
}

async function hoverTooltip(page: Page, target: Locator, text: string) {
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  // Nút khoá vẫn hiện tooltip (span bọc ngoài); force để Playwright không chờ nút bật.
  await target.hover({ force: true });
  const tip = page.getByRole('tooltip').filter({ hasText: new RegExp(`^${escapeRe(text)}$`) });
  await expect(tip).toBeVisible();
  return tip;
}

/** Toolbar Data toàn icon, đúng thứ tự, mỗi nút có tooltip; chụp một ảnh đang rê nút cuối. */
async function checkToolbar(page: Page, data: Locator, keys: string[], id: string) {
  const notes: Note[] = [];
  let tip: Locator | undefined;
  let left = 0;
  for (const [i, key] of keys.entries()) {
    const label = t(TS, `edit.${key}`);
    const btn = button(data, TS, `edit.${key}`);
    await expect(btn.locator('svg').first()).toBeVisible();
    expect((await btn.innerText()).trim(), `${label}: chỉ có icon`).toBe('');
    const x = (await btn.boundingBox())?.x ?? 0;
    expect(x, `${label}: đúng thứ tự`).toBeGreaterThan(left);
    left = x;
    tip = await hoverTooltip(page, btn, label);
    notes.push({ target: btn, text: `${i + 1}. ${label}`, zoom: i === 0, place: i % 2 ? 'top' : 'bottom' });
  }
  notes[0].detail = `Mong đợi: icon, không chữ, có tooltip\nThực tế: ${keys.length}/${keys.length} nút đạt`;
  if (tip) notes.push({ target: tip, text: 'Tooltip khi rê nút cuối' });
  await shot(page, id, notes);
}

const SQL_KEYS = ['refresh', 'addRow', 'deleteRow', 'commit', 'rollback', 'fitColumns'];

const indexCell = (scope: Locator, row: number) => scope.locator(`[data-row="${row}"] [data-col="-1"]`);
const rowColors = (row: Locator) =>
  row.evaluate(el => [el, ...el.children].map(c => getComputedStyle(c).backgroundColor).join('|'));

/** Bấm số hàng 2 lần: chọn rồi bỏ chọn (nút Delete row và màu nền hàng). */
async function toggleRow(page: Page, data: Locator, grid: Locator, id: string) {
  const remove = button(data, TS, 'edit.deleteRow');
  const row = grid.locator('[data-row="1"]');
  await page.mouse.move(0, 0);
  const plain = await rowColors(row);
  await expect(remove).toBeDisabled();
  await indexCell(grid, 1).click();
  await page.mouse.move(0, 0);
  await expect(remove).toBeEnabled();
  await expect.poll(() => rowColors(row)).not.toBe(plain);
  await shot(page, `${id}-selected`, [
    { target: indexCell(grid, 1), text: '1. Bấm số hàng 2: hàng được chọn', zoom: true },
    { target: remove, text: '2. Delete row bật', detail: 'Mong đợi: bật\nThực tế: bật', place: 'bottom' },
  ]);
  await indexCell(grid, 1).click();
  await page.mouse.move(0, 0);
  await expect(remove).toBeDisabled();
  await expect.poll(() => rowColors(row)).toBe(plain);
  await shot(page, `${id}-cleared`, [
    { target: indexCell(grid, 1), text: '1. Bấm lần hai: bỏ chọn, nền như ban đầu', zoom: true },
    { target: remove, text: '2. Delete row khoá', detail: 'Mong đợi: khoá\nThực tế: khoá', place: 'bottom' },
  ]);
}

test.describe('Toolbar icon, bỏ chọn, Expand/Collapse All, lỗi dòng (R4, R8, R13)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;

  test.beforeAll(() => {
    test.setTimeout(180_000);
    blocked = prepare();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(180_000);
  });
  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await page.goto('/');
    const { dbProfiles = [], connectedIds = [] } = await savedProfiles(page);
    for (const p of dbProfiles.filter(x => x.name in PROFILES)) {
      if (connectedIds.includes(p.id)) await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
      await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
    }
    await page.close();
  });

  test('VF-MGD-01 toolbar toàn icon có tooltip; SQLite chỉ đọc khoá Commit', async ({ page }) => {
    await checkToolbar(page, await openPgTable(page), SQL_KEYS, 'VF-MGD-01-pg');

    const items = await openCollection(page, 'items', 3);
    await expect(button(items, TS, 'edit.fitColumns')).toHaveCount(0);
    await checkToolbar(page, items, SQL_KEYS.slice(0, 5), 'VF-MGD-01-mongo');

    const lite = await openSqliteTable(page);
    const commit = button(lite, TS, 'edit.commit');
    await expect(commit).toBeDisabled();
    const tip = await hoverTooltip(page, commit, t(TS, 'edit.commitReadOnly'));
    await shot(page, 'VF-MGD-01-readonly', [
      { target: commit, text: '1. Hồ sơ SQLite chỉ đọc: Commit khoá', zoom: true },
      {
        target: tip,
        text: '2. Tooltip',
        detail: `Mong đợi: báo read-only\nThực tế: ${await tip.innerText()}`,
        place: 'bottom',
      },
    ]);
  });

  test('VF-MGD-02 Tree: bấm lại document thì bỏ chọn; double click giá trị vẫn giữ chọn', async ({ page }) => {
    const data = await openCollection(page, 'items', 3);
    await switchView(data, 'tree');
    const tree = view(data, 'tree');
    const doc = treeItem(tree, 0, '');
    const remove = button(data, TS, 'edit.deleteRow');

    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    await expect(remove).toBeEnabled();
    await shot(page, 'VF-MGD-02-selected', [
      { target: doc, text: '1. Bấm document: xanh', zoom: true, place: 'bottom' },
      { target: remove, text: '2. Delete row bật', place: 'bottom' },
    ]);

    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'false');
    await expect(remove).toBeDisabled();
    await page.mouse.move(0, 0);
    await shot(page, 'VF-MGD-02-cleared', [
      {
        target: doc,
        text: '1. Bấm lại: hết xanh',
        detail: 'Mong đợi: không chọn\nThực tế: aria-selected=false',
        zoom: true,
        place: 'bottom',
      },
      { target: remove, text: '2. Delete row khoá', place: 'bottom' },
    ]);

    await doc.locator('[data-toggle]').click();
    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    const value = treeItem(tree, 0, 'name').locator('[data-value]');
    await value.dblclick();
    const input = treeItem(tree, 0, 'name').locator('[data-value][data-editing] input');
    await expect(input).toBeVisible();
    // Bỏ chọn bị hoãn 250 ms: chờ quá mốc đó rồi mới kiểm document còn được chọn.
    await page.waitForTimeout(600);
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    await expect(input).toBeVisible();
    await shot(page, 'VF-MGD-02-edit', [
      { target: input, text: '1. Double click giá trị name: vào ô sửa', zoom: true },
      {
        target: doc,
        text: '2. Document vẫn xanh',
        detail: 'Mong đợi: còn chọn\nThực tế: aria-selected=true (sau 600 ms)',
        place: 'bottom',
      },
    ]);
    await input.press('Escape');
  });

  test('VF-MGD-03 lưới SQL và Mongo Grid: bấm số hàng hai lần thì bỏ chọn', async ({ page }) => {
    const pg = await openPgTable(page);
    await toggleRow(page, pg, pg, 'VF-MGD-03-sql');
    const items = await openCollection(page, 'items', 3);
    await toggleRow(page, items, view(items, 'grid'), 'VF-MGD-03-mongo');
  });

  test('VF-MGD-04 Expand All / Collapse All ở Tree và Grid; JSON không có nút', async ({ page }) => {
    const data = await openCollection(page, 'many', 10_000);
    await switchView(data, 'tree');
    const tree = view(data, 'tree');
    const expandAll = button(data, TS, 'mongo.expandAll');
    const collapseAll = button(data, TS, 'mongo.collapseAll');
    const scroll = (end: boolean) =>
      tree.evaluate((el, toEnd) => {
        el.scrollTop = toEnd ? el.scrollHeight : 0;
      }, end);
    const root = (doc: number) => treeItem(tree, doc, '');

    await expandAll.click();
    await expect(treeItem(tree, 0, 'meta.n')).toBeVisible();
    await root(0).locator('[data-toggle]').click();
    await expect(root(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(root(1)).toHaveAttribute('aria-expanded', 'true');

    const last = MANY - 1;
    await expect
      .poll(
        async () => {
          await scroll(true);
          return root(last).count();
        },
        { timeout: 60_000 }
      )
      .toBe(1);
    await scroll(true);
    await expect(data.getByText(t(TS, 'loadedRows', { total: MANY.toLocaleString('en-US') }))).toBeVisible();
    await expect(root(last)).toHaveAttribute('aria-expanded', 'true');
    await expect(treeItem(tree, last, 'meta.n')).toBeVisible();
    await shot(page, 'VF-MGD-04-loaded', [
      {
        target: root(last),
        text: '1. Document tải thêm mở sẵn',
        detail: `Mong đợi: mở (document ${MANY})\nThực tế: aria-expanded=true`,
        zoom: true,
      },
      { target: treeItem(tree, last, 'meta.n'), text: '2. Cả node con meta.n cũng mở', place: 'top' },
    ]);

    await scroll(false);
    await expect(root(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(root(1)).toHaveAttribute('aria-expanded', 'true');
    await shot(page, 'VF-MGD-04-kept', [
      {
        target: root(0),
        text: '1. Document đã đóng vẫn đóng sau khi tải thêm',
        detail: 'Mong đợi: đóng\nThực tế: aria-expanded=false',
        zoom: true,
      },
      { target: root(1), text: '2. Document 2 vẫn mở', place: 'bottom' },
      { target: expandAll, text: '3. Expand all', place: 'top' },
      { target: collapseAll, text: '4. Collapse all', place: 'left' },
    ]);

    await collapseAll.click();
    await scroll(false);
    await expect(root(1)).toHaveAttribute('aria-expanded', 'false');
    await expect(tree.locator('[role="treeitem"][aria-expanded="true"]')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-collapsed', [
      { target: collapseAll, text: '1. Bấm Collapse all', place: 'left' },
      { target: root(0), text: '2. Mọi document đóng', detail: 'Mong đợi: 0 node mở\nThực tế: 0 node mở' },
    ]);

    const items = await openCollection(page, 'items', 3);
    const grid = view(items, 'grid');
    const head = (path: string) => grid.locator(`[data-hcol][data-path="${path}"]`);
    await expect(head('info')).toBeVisible();
    await expect(head('info.city')).toHaveCount(0);
    await button(items, TS, 'mongo.expandAll').click();
    for (const path of ['info.city', 'info.geo', 'info.geo.lat']) await expect(head(path)).toBeVisible();
    await expect(head('tags.0')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-grid', [
      { target: head('info.city'), text: '1. Cột Document info đã mở', zoom: true, place: 'bottom' },
      { target: head('info.geo.lat'), text: '2. Cột Document lồng info.geo cũng mở', place: 'top' },
      { target: head('tags'), text: '3. Cột Array tags không tự mở', place: 'bottom' },
    ]);
    await button(items, TS, 'mongo.collapseAll').click();
    await expect(head('info.city')).toHaveCount(0);

    await switchView(items, 'json');
    await expect(button(items, TS, 'mongo.expandAll')).toHaveCount(0);
    await expect(button(items, TS, 'mongo.collapseAll')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-json', [
      {
        target: items.locator('[data-mongo-switch]'),
        text: 'Chế độ JSON: không có nút Expand/Collapse all',
        detail: 'Mong đợi: 0 nút\nThực tế: 0 nút',
        zoom: true,
        place: 'left',
      },
    ]);
  });

  test('VF-MGD-05 lỗi ghi đúng dòng 2; insertMany 100.000 số chạy xong, đếm đủ', async ({ page }) => {
    test.setTimeout(300_000);
    await openProfile(page, MONGO.name);
    await button(page, 'common', 'tab.add').click();
    const combos = page.locator('[aria-haspopup="listbox"]:visible');
    await combos.first().click();
    await page.getByRole('option').filter({ hasText: MONGO.name }).first().click();
    await expect(combos).toHaveCount(2);
    await combos.nth(1).click();
    await page.getByRole('option', { name: FIXTURE_DB, exact: true }).click();
    const editor = page.locator('.cm-content').filter({ visible: true }).first();
    const run = async (text: string) => {
      await editor.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(text);
      await button(page, TAB, 'tooltip.execute').click();
    };
    const message = async (text: string | RegExp) => {
      const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
      const line = page.getByText(text).first();
      await expect(messages.or(line).first()).toBeVisible({ timeout: 120_000 });
      if (await messages.isVisible()) await messages.click();
      await expect(line).toBeVisible({ timeout: 120_000 });
      return line;
    };

    await run('\ndb.runCommand({})');
    const error = await message(/empty command/);
    await expect(error).toContainText(`empty command at line 2 column 1 (${HINT})`);
    await shot(page, 'VF-MGD-05-line', [
      { target: editor, text: '1. db.runCommand({}) ở dòng 2', zoom: true },
      {
        target: error,
        text: '2. Lỗi ghi dòng 2',
        detail: `Mong đợi: at line 2 column 1\nThực tế: ${(await error.innerText()).match(/at line \d+ column \d+/)?.[0]}`,
        place: 'top',
      },
    ]);

    const docs = Array.from({ length: 100_000 }, (_, i) => `{_id:${i},n:${i}}`).join(',');
    await run(`db.nums.insertMany([${docs}])`);
    const inserted = await message(/100,?000 row\(s\) affected/);
    await shot(page, 'VF-MGD-05-insert', [
      {
        target: inserted,
        text: '1. insertMany 100.000 số chạy xong',
        detail: `Mong đợi: 100000\nThực tế: ${await inserted.innerText()}`,
        place: 'top',
      },
    ]);

    await run('db.nums.countDocuments()');
    const count = page.locator('[data-mongo-view="grid"]').filter({ visible: true }).locator('[data-row="0"]');
    const n = count.locator('[data-path="n"]');
    await expect(n).toHaveText('100000', { timeout: 60_000 });
    await shot(page, 'VF-MGD-05-count', [
      {
        target: n,
        text: '2. countDocuments: đủ',
        detail: `Mong đợi: 100000\nThực tế: ${await n.innerText()}`,
        zoom: true,
      },
    ]);
  });

  test('VF-MGD-06 bảng SQL không có hai nút Expand/Collapse all', async ({ page }) => {
    const data = await openPgTable(page);
    await expect(button(data, TS, 'edit.fitColumns')).toBeVisible();
    await expect(button(data, TS, 'mongo.expandAll')).toHaveCount(0);
    await expect(button(data, TS, 'mongo.collapseAll')).toHaveCount(0);
    await expect(data.locator('[data-mongo-switch]')).toHaveCount(0);
    await shot(page, 'VF-MGD-06', [
      {
        target: button(data, TS, 'edit.fitColumns'),
        text: 'Bảng PostgreSQL: toolbar SQL, không có Expand/Collapse all',
        detail: 'Mong đợi: 0 nút\nThực tế: 0 nút',
      },
      { target: data.locator('[data-hcol]').first(), text: 'Lưới SQL', place: 'bottom' },
    ]);
  });
});
