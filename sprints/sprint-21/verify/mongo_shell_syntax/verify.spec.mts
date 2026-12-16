// Verify sprint-21, branch SP-21/mongo_shell_syntax. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/mongo_shell_syntax node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  annotatedShot,
  expect,
  hideToasts,
  type Note,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;
type View = 'grid' | 'tree' | 'json';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const FIXTURE_DB = 'e2e_mss';
// HINT mới của Rust (plan.md §4.1.4), đứng cuối mọi lỗi đọc lệnh.
const HINT = 'a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({})';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const MONGO = {
  profile: 'VF MSS MongoDB',
  container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo',
  port: process.env.MONGO_PORT ?? '10034',
};

// Database riêng của branch, tạo lại mỗi lần chạy; collection `items` rỗng để database hiện trong combobox.
const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
d.dropDatabase();
d.createCollection('items');
print('ok');
`;

/** null khi container healthy và tạo dữ liệu xong, ngược lại là lý do BLOCKED. */
function prepareMongo(): string | null {
  const health = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', MONGO.container], {
    encoding: 'utf8',
  });
  if (health.error) return `BLOCKED: không chạy được docker (${health.error.message})`;
  const status = health.stdout.trim();
  if (status !== 'healthy')
    return `BLOCKED: container ${MONGO.container} chưa healthy (${status || health.stderr.trim()})`;
  const r = spawnSync(
    'docker',
    [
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
    { encoding: 'utf8' }
  );
  return r.status === 0 ? null : `BLOCKED: tạo dữ liệu trên ${MONGO.container} lỗi: ${r.stderr || r.stdout}`;
}

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const editorOf = (page: Page) => page.locator('.cm-content').filter({ visible: true }).first();

// Chế độ xem MongoDB (R10): DOM theo hợp đồng plan/mongo_redis_connect.md F20–F22.
const mongoView = (scope: Page | Locator, kind: View) =>
  scope.locator(`[data-mongo-view="${kind}"]`).filter({ visible: true }).first();
const viewSwitch = (scope: Page | Locator) => scope.locator('[data-mongo-switch]').filter({ visible: true }).first();
const gridRow = (grid: Locator, row: number) => grid.locator(`[data-row="${row}"]`);
const gridCell = (grid: Locator, row: number, path: string) => gridRow(grid, row).locator(`[data-path="${path}"]`);
const treeItem = (tree: Locator, doc: number, path: string) =>
  tree.locator(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);

async function switchView(scope: Page | Locator, kind: View) {
  await viewSwitch(scope)
    .getByText(t(TS, `mongo.view.${kind}`), { exact: true })
    .click();
  await expect(viewSwitch(scope).getByRole('radio', { name: t(TS, `mongo.view.${kind}`), exact: true })).toBeChecked();
  await expect(mongoView(scope, kind)).toBeVisible();
}

/** Mở rộng node Tree (bấm vùng chevron) nếu đang thu gọn. */
async function openNode(item: Locator) {
  if ((await item.getAttribute('aria-expanded')) !== 'true') await item.locator('[data-toggle]').click();
  await expect(item).toHaveAttribute('aria-expanded', 'true');
}

/** Tạo hồ sơ MongoDB của branch nếu chưa có (database trống, user root), kết nối và mở cây. */
async function ensureProfile(page: Page) {
  await switchMode(page, 'sql');
  await hideToasts(page);
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
  if ((await card(page, MONGO.profile).count()) === 0) {
    await button(page, NAV, 'tooltip.createProfile').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
    await page.getByRole('option', { name: t(MODAL, 'form.dbType.mongodb'), exact: true }).click();
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(MONGO.profile);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') }).fill(MONGO.port);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.usernameOptional') }).fill('root');
    await dialog.locator('input[type="password"]').fill(DB_PASSWORD);
    await button(dialog, MODAL, 'form.button.create').click();
    await expect(dialog).toBeHidden();
  }
  const c = card(page, MONGO.profile);
  await expect(c).toBeVisible();
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  const collapse = c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true });
  if ((await expand.count()) === 0 && (await collapse.count()) === 0) await c.dblclick();
  await expect(expand.or(collapse)).toBeVisible({ timeout: 30_000 });
}

/** Tab SQL mới gắn hồ sơ của branch và database e2e_mss; trả về editor. */
async function openTab(page: Page) {
  await button(page, 'common', 'tab.add').click();
  const combos = page.locator('[aria-haspopup="listbox"]:visible');
  await combos.first().click();
  await page.getByRole('option').filter({ hasText: MONGO.profile }).first().click();
  await expect(combos).toHaveCount(2);
  await combos.nth(1).click();
  await page.getByRole('option', { name: FIXTURE_DB, exact: true }).click();
  return editorOf(page);
}

/** Thay nội dung editor bằng `text` rồi Execute. */
async function run(page: Page, editor: Locator, text: string) {
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  await button(page, TAB, 'tooltip.execute').click();
}

/** Chờ dòng `text` của kết quả (mở tab Messages khi kết quả có tab), trả về dòng đầu tiên khớp. */
async function expectMessage(page: Page, text: string | RegExp) {
  const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
  const line = page.getByText(text).first();
  await expect(messages.or(line).first()).toBeVisible({ timeout: 30_000 });
  if (await messages.isVisible()) await messages.click();
  await expect(line).toBeVisible({ timeout: 30_000 });
  return line;
}

test.describe('Cú pháp mongosh và kiểu số (N8, N20, Q47)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;
  test.beforeAll(() => {
    test.setTimeout(180_000);
    blocked = prepareMongo();
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(120_000);
  });

  test('VF-MSS-01 mongosh insertMany, find + sort + limit, countDocuments; JSON runCommand như cũ', async ({
    page,
  }) => {
    await ensureProfile(page);
    const editor = await openTab(page);

    // Khoá không nháy, nháy đơn, dấu phẩy cuối và chú thích.
    await run(
      page,
      editor,
      "db.items.insertMany([\n  {_id: 1, name: 'a', n: -7},\n  {_id: 2, name: 'b', n: 7},\n  {_id: 3, name: 'c', n: 1.5}, // ba document\n]);"
    );
    const inserted = await expectMessage(page, t(TAB, 'message.rowsAffected', { n: 3 }));
    await shot(page, 'VF-MSS-01', [
      { target: editor, text: '1. Gõ db.items.insertMany([...]) rồi Execute' },
      { target: inserted, text: '2. 3 row(s) affected', place: 'top' },
    ]);

    await run(page, editor, 'db.items.find({n: {$gt: 0}}).sort({name: -1}).limit(10)');
    const grid = mongoView(page, 'grid');
    await expect(grid.locator('[data-row]')).toHaveCount(2, { timeout: 30_000 });
    await expect(gridCell(grid, 0, 'name')).toHaveText('c');
    await expect(gridCell(grid, 1, 'name')).toHaveText('b');
    await shot(page, 'VF-MSS-01-find', [
      { target: editor, text: '1. find({n: {$gt: 0}}).sort({name: -1}).limit(10)' },
      { target: gridCell(grid, 0, 'name'), text: '2. 2 hàng, name giảm dần: c rồi b' },
    ]);

    await run(page, editor, "db.getCollection('items').countDocuments({n: {$gt: 0}})");
    await expect(gridCell(mongoView(page, 'grid'), 0, 'n')).toHaveText('2', { timeout: 30_000 });
    await shot(page, 'VF-MSS-01-count', [
      { target: gridCell(mongoView(page, 'grid'), 0, 'n'), text: '1. getCollection(...).countDocuments → n = 2' },
    ]);

    // Hồi quy: lệnh JSON runCommand chạy như trước.
    await run(page, editor, '{"find": "items", "filter": {"_id": {"$in": [1, 2]}}, "sort": {"_id": 1}}');
    const json = mongoView(page, 'grid');
    await expect(json.locator('[data-row]')).toHaveCount(2, { timeout: 30_000 });
    await expect(gridCell(json, 0, 'name')).toHaveText('a');
    await shot(page, 'VF-MSS-01-json', [
      { target: gridCell(json, 0, 'name'), text: '1. Lệnh JSON find cũ: 2 hàng a, b' },
    ]);
  });

  test('VF-MSS-02 Q47: -7 là Int32 qua JSON và mongosh; 3000000000 Int64 (JSON) / Double (mongosh)', async ({
    page,
  }) => {
    await ensureProfile(page);
    const editor = await openTab(page);
    await run(
      page,
      editor,
      [
        '{"insert": "types", "documents": [{"_id": 1, "neg": -7, "pos": 7, "big": 3000000000, "dbl": 2.0}]}',
        "db.types.insertOne({_id: 2, neg: -7, pos: 7, big: 3000000000, dbl: 2.5, long: NumberLong('-7'), at: ISODate('2024-01-02T03:04:05Z')})",
      ].join('\n')
    );
    await expectMessage(page, t(TAB, 'message.rowsAffected', { n: 1 }));

    await run(page, editor, 'db.types.find().sort({_id: 1})');
    await expect(mongoView(page, 'grid').locator('[data-row]')).toHaveCount(2, { timeout: 30_000 });
    await switchView(page, 'tree');
    const tree = mongoView(page, 'tree');
    const expected: [number, string, string][] = [
      [0, 'neg', 'Int32'],
      [0, 'pos', 'Int32'],
      [0, 'big', 'Int64'],
      [0, 'dbl', 'Double'],
      [1, 'neg', 'Int32'],
      [1, 'pos', 'Int32'],
      [1, 'big', 'Double'],
      [1, 'dbl', 'Double'],
      [1, 'long', 'Int64'],
      [1, 'at', 'Date'],
    ];
    for (const doc of [0, 1]) await openNode(treeItem(tree, doc, ''));
    for (const [doc, path, type] of expected) {
      await expect(treeItem(tree, doc, path).locator('[data-type]'), `${doc}.${path}`).toHaveText(type);
    }
    await expect(treeItem(tree, 0, 'neg').locator('[data-value]')).toHaveText('-7');
    await expect(treeItem(tree, 1, 'at').locator('[data-value]')).toHaveText('2024-01-02T03:04:05.000Z');
    await shot(page, 'VF-MSS-02', [
      {
        target: treeItem(tree, 0, 'neg').locator('[data-type]'),
        text: '1. JSON: neg = -7 kiểu Int32 (Q47)',
        place: 'left',
      },
      {
        target: treeItem(tree, 0, 'big').locator('[data-type]'),
        text: '2. JSON: 3000000000 kiểu Int64',
        place: 'left',
      },
    ]);
    // Khung kết quả chỉ đủ chỗ cho một document: cuộn tới dòng cuối của document 2 rồi chụp ảnh riêng.
    await treeItem(tree, 1, 'at').scrollIntoViewIfNeeded();
    for (const path of ['neg', 'big', 'at']) await expect(treeItem(tree, 1, path)).toBeInViewport({ ratio: 1 });
    await shot(page, 'VF-MSS-02-mongosh', [
      { target: treeItem(tree, 1, 'neg').locator('[data-type]'), text: '3. mongosh: -7 kiểu Int32', place: 'left' },
      {
        target: treeItem(tree, 1, 'big').locator('[data-type]'),
        text: '4. mongosh: 3000000000 kiểu Double',
        place: 'left',
      },
    ]);
  });

  test('VF-MSS-03 lỗi đọc lệnh: lệnh trước vẫn chạy, lỗi có dòng/cột và gợi ý hai cú pháp', async ({ page }) => {
    await ensureProfile(page);
    const editor = await openTab(page);
    // Dòng 3: "db.items." dài 9 ký tự nên tên method bắt đầu ở cột 10.
    await run(page, editor, '{"ping": 1}\n\ndb.items.fooBar({})');
    const error = await expectMessage(page, /unsupported method fooBar/);
    await expect(error).toContainText(`at line 3 column 10 (${HINT})`);
    await expect(page.getByText(new RegExp(escapeRe(`(${HINT})`))).first()).toBeVisible();
    await shot(page, 'VF-MSS-03', [
      { target: editor, text: '1. {"ping": 1} rồi dòng 3 gọi method không hỗ trợ' },
      {
        target: error,
        text: '2. Lỗi: unsupported method fooBar ... at line 3 column 10 (gợi ý JSON và mongosh)',
        place: 'top',
      },
    ]);
  });

  test('VF-MSS-04 dọn hồ sơ MongoDB của branch', async ({ page }) => {
    await switchMode(page, 'sql');
    const c = card(page, MONGO.profile);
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
  });
});
