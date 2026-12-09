// Verify sprint-21, branch SP-21/table_data_commit. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/table_data_commit node_modules/.bin/playwright test
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'tdc.sqlite');
const BIG_ROWS = 25_000; // hơn một trang 10.000 dòng của Go: tab SELECT còn giữ cursor
const PROFILE = 'VF TDC SQLite';
// Trước N14 lệnh ghi chờ busy_timeout 5 giây rồi lỗi; sau N14 phải xong trước mốc này.
const WRITE_LIMIT_MS = 4_500;

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });

async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

async function createSqliteProfile(page: Page) {
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(MODAL, 'form.dbType.sqlite'), exact: true }).click();
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(PROFILE);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(SQLITE_FILE);
  await button(dialog, MODAL, 'form.button.create').click();
  await expect(dialog).toBeHidden();
}

/** Kết nối hồ sơ (double-click card) và chờ nút mở/đóng cây xuất hiện. */
async function connect(page: Page) {
  const c = card(page, PROFILE);
  await c.dblclick();
  const toggle = c
    .getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })
    .or(c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));
  await expect(toggle).toBeVisible({ timeout: 30_000 });
}

/** Tab SQL mới: chọn hồ sơ, gõ lệnh; trả về nút Execute (chưa bấm) để đo thời gian từ lúc bấm. */
async function prepareTab(page: Page, text: string) {
  await button(page, 'common', 'tab.add').click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: PROFILE }).first().click();
  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  return button(page, TAB, 'tooltip.execute');
}

async function deleteProfile(page: Page) {
  const c = card(page, PROFILE);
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

test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('SQLite WAL (N14, rủi ro #20)', () => {
  test('VF-TDC-01 tab SQL giữ cursor 25.000 dòng, UPDATE ở tab khác xong ngay, không database is locked', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await waitProfiles(page);
    await deleteProfile(page);
    for (const suffix of ['', '-wal', '-shm']) rmSync(SQLITE_FILE + suffix, { force: true });
    const seed = new DatabaseSync(SQLITE_FILE);
    seed.exec(`CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${BIG_ROWS})
      INSERT INTO items SELECT i, 'item-' || i FROM n;`);
    seed.close();
    await hideToasts(page);
    await createSqliteProfile(page);
    await connect(page);

    // Tab 1: kết quả lớn hơn một trang nên connection của tab giữ read transaction.
    await (await prepareTab(page, 'SELECT id, name FROM items ORDER BY id')).click();
    const first = page.locator('[data-row="0"]').filter({ visible: true }).first();
    await expect(first).toContainText('item-1', { timeout: 30_000 });

    // Tab 2: lệnh ghi trên connection khác cùng file.
    const execute = await prepareTab(page, "UPDATE items SET name = 'changed-' || id WHERE id <= 5");
    const started = Date.now();
    await execute.click();
    const affectedText = t(TAB, 'message.rowsAffected', { n: 5 });
    const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
    await expect(messages.or(page.getByText(affectedText)).first()).toBeVisible({ timeout: WRITE_LIMIT_MS });
    const elapsed = Date.now() - started;
    if (await messages.isVisible()) await messages.click();
    const affected = page.getByText(affectedText).first();
    await expect(affected).toBeVisible();
    expect(elapsed).toBeLessThan(WRITE_LIMIT_MS);
    await expect(page.getByText(/database is locked/i)).toHaveCount(0);
    await shot(page, 'VF-TDC-01', [
      { target: affected, text: `1. UPDATE ở tab 2 xong sau ${elapsed} ms, tab 1 vẫn giữ cursor` },
    ]);

    // Ngắt mọi connection: SQLite checkpoint và xoá -wal; file đã ở WAL, dữ liệu đã ghi.
    await deleteProfile(page);
    await expect.poll(() => existsSync(`${SQLITE_FILE}-wal`), { timeout: 15_000 }).toBe(false);
    const check = new DatabaseSync(SQLITE_FILE);
    const mode = check.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
    const row = check.prepare('SELECT name FROM items WHERE id = 1').get() as { name: string };
    check.close();
    expect(mode.journal_mode).toBe('wal');
    expect(row.name).toBe('changed-1');
  });
});
