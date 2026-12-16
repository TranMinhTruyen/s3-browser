// Verify sprint-21, branch SP-21/query_file_types. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/query_file_types node_modules/.bin/playwright test
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
type Locator = ReturnType<Page['locator']>;

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const DATA = join(OUT, 'data');
const SQLITE_FILE = join(DATA, 'qft.sqlite');
const PROFILE = 'VF QFT SQLite';
// Nội dung một dòng, không xuống dòng: ghi lại không đổi EOL nên so được nguyên văn.
const FILES: Record<string, string> = {
  'q.sql': 'SELECT id FROM t ORDER BY id',
  'q.js': 'db.items.find({})',
  'q.mongodb': '{"ping": 1}',
  'q.redis': 'PING',
  'q.txt': 'GET k',
};
const EDITED_JS = 'db.items.find({ "a": 1 })';

interface ReadBody {
  content: string;
  encoding: string;
  bom: boolean;
  eol: string;
  stamp: string;
}
interface SavedTab {
  id: string;
  profileId: string | null;
  file?: { path: string };
}

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true }).filter({ visible: true });
const menuItem = (page: Page, key: string) =>
  page.getByRole('menuitem', { name: t(NAV, `contextMenu.${key}`), exact: true });
const treeToggle = (page: Page, name: string) =>
  card(page, name)
    .getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })
    .or(card(page, name).getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));
const tabLabel = (page: Page, name: string) => page.getByText(name, { exact: true }).first();
const unsavedMark = (page: Page) => page.getByRole('img', { name: t(TAB, 'title.unsaved'), exact: true });
const editor = (page: Page) => page.locator('.cm-content').filter({ visible: true }).first();
// Phần cố định của toast file không còn tồn tại, ví dụ "file(s) no longer exist".
const missingText = t(TAB, 'toast.filesMissing', { count: 0, names: '' }).replace(/^0 /, '').split('.')[0];

/** Ghi lại các file query mẫu (UTF-8 không BOM) trong out/data. */
function writeQueryFiles(names: string[]) {
  mkdirSync(DATA, { recursive: true });
  for (const name of names) writeFileSync(join(DATA, name), FILES[name], 'utf8');
}

/**
 * Ghi bố cục SQL gồm một tab cho mỗi file (chưa gắn hồ sơ), file đọc qua s3b_file.dll để có stamp thật,
 * rồi tải lại và vào chế độ SQL để workspace khôi phục các tab này.
 */
async function restoreFileTabs(page: Page, names: string[], active: string) {
  writeQueryFiles(names);
  const tabs = [];
  for (const name of names) {
    const path = join(DATA, name);
    const read = await callBackend<ReadBody>(page, 'DbHandler', 'ReadSqlFile', { path });
    expect(read.result, `ReadSqlFile ${name}`).toBe(true);
    const { content, encoding, bom, eol, stamp } = read.body;
    tabs.push({
      id: `vf-qft-${name}`,
      profileId: null,
      query: content,
      file: { path, encoding, bom, eol, stamp, dirty: false },
    });
  }
  const saved = await callBackend(page, 'SettingHandler', 'SaveSqlTabState', {
    tabs,
    activeTab: `vf-qft-${active}`,
  });
  expect(saved.result).toBe(true);
  await page.reload();
  await switchMode(page, 'sql');
  await hideToasts(page);
  for (const name of names) await expect(tabLabel(page, name)).toBeVisible({ timeout: 15_000 });
}

/** Tải lại ở chế độ S3 (workspace SQL không mount nên không tự lưu) rồi xoá bố cục SQL đã ghi. */
async function clearWorkspace(page: Page) {
  await page.goto('/');
  await callBackend(page, 'SettingHandler', 'SaveSqlTabState', { tabs: [], activeTab: '' });
}

async function createSqliteProfile(page: Page, name: string, file: string) {
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(MODAL, 'form.dbType.sqlite'), exact: true }).click();
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(file);
  await button(dialog, MODAL, 'form.button.create').click();
  await expect(dialog).toBeHidden();
  await expect(card(page, name)).toBeVisible();
}

/** Mở menu chuột phải và chờ menu hiện (mục Delete luôn có) rồi mới hỏi mục Disconnect. */
async function openMenu(page: Page, target: Locator) {
  await target.click({ button: 'right' });
  await menuItem(page, 'delete').waitFor({ state: 'visible', timeout: 10_000 });
  return menuItem(page, 'disconnect');
}

/** Xoá hồ sơ theo tên nếu có; đang kết nối thì ngắt trước để Delete chỉ còn một confirm. */
async function deleteProfile(page: Page, name: string) {
  const c = card(page, name);
  while ((await c.count()) > 0) {
    const one = c.first();
    const item = await openMenu(page, one);
    if (await item.isVisible()) {
      await item.click();
      await expect(menuItem(page, 'delete')).toBeHidden();
      await expect(treeToggle(page, name)).toHaveCount(0, { timeout: 15_000 });
      await openMenu(page, one);
    }
    const before = await c.count();
    await menuItem(page, 'delete').click();
    await button(page, 'common', 'button.OK').click();
    await expect(c).toHaveCount(before - 1);
  }
}

test.describe('File query 5 đuôi (R5: B5, F10)', () => {
  test('VF-QFT-01 workspace khôi phục 5 tab file query chưa gắn hồ sơ, Save tab .js không mở hộp thoại', async ({
    page,
  }) => {
    const names = Object.keys(FILES);
    await restoreFileTabs(page, names, 'q.js');

    // checkMissingFiles chạy ngay sau khi khôi phục: mọi đuôi đều phải được coi là file còn tồn tại.
    await page.waitForTimeout(1_500);
    await expect(page.getByText(missingText)).toHaveCount(0);
    const state = await callBackend<{ sqlTabs?: SavedTab[] }>(page, 'SettingHandler', 'GetTabState');
    const fileTabs = (state.body.sqlTabs ?? []).filter(tab => tab.id.startsWith('vf-qft-'));
    expect(fileTabs).toHaveLength(names.length);
    for (const tab of fileTabs) expect(tab.profileId, `${tab.id} chưa gắn hồ sơ`).toBeNull();
    await shot(page, 'VF-QFT-01', [
      {
        target: tabLabel(page, 'q.sql'),
        text: '1. 5 tab file .sql/.js/.mongodb/.redis/.txt, chưa gắn hồ sơ',
        place: 'bottom',
      },
    ]);

    await tabLabel(page, 'q.js').click();
    await expect(editor(page)).toContainText(FILES['q.js']);
    await editor(page).click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(EDITED_JS);
    await expect(unsavedMark(page)).toHaveCount(1);

    const save = button(page, TAB, 'tooltip.saveFile');
    await save.click();
    // RG-F10-01: tab đã có file → ghi thẳng (SaveSqlFile), không có hộp thoại nào của app.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(unsavedMark(page)).toHaveCount(0, { timeout: 10_000 });
    expect(readFileSync(join(DATA, 'q.js'), 'utf8')).toBe(EDITED_JS);
    await shot(page, 'VF-QFT-01-saved', [
      {
        target: tabLabel(page, 'q.js'),
        text: '2. Sửa tab q.js → Save: không hộp thoại, hết dấu chưa lưu',
        place: 'bottom',
      },
      { target: save, text: '3. Nút Save', place: 'bottom', dx: 120 },
    ]);

    await clearWorkspace(page);
  });

  test('VF-QFT-02 tab mở từ file .sql chạy được với hồ sơ SQLite', async ({ page }) => {
    rmSync(SQLITE_FILE, { force: true });
    mkdirSync(DATA, { recursive: true });
    const seed = new DatabaseSync(SQLITE_FILE);
    seed.exec('CREATE TABLE t (id INTEGER PRIMARY KEY); INSERT INTO t VALUES (1), (2), (3);');
    seed.close();

    await restoreFileTabs(page, ['q.sql'], 'q.sql');
    await deleteProfile(page, PROFILE);
    await createSqliteProfile(page, PROFILE, SQLITE_FILE);

    await tabLabel(page, 'q.sql').click();
    await page.locator('[aria-haspopup="listbox"]:visible').first().click();
    await page.getByRole('option').filter({ hasText: PROFILE }).first().click();
    await button(page, TAB, 'tooltip.execute').click();
    // Sau Execute, tab "Result 1" được chọn; dòng "n row(s) returned" nằm ở tab Messages.
    const messagesTab = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
    await expect(messagesTab).toBeVisible({ timeout: 30_000 });
    await messagesTab.click();
    const returned = page.getByText(
      new RegExp(`^${t(TAB, 'message.rowsReturned', { n: 3 }).replace(/[()+]/g, '\\$&')}`)
    );
    await expect(returned.first()).toBeVisible({ timeout: 30_000 });
    await expect(tabLabel(page, 'q.sql')).toBeVisible();
    await shot(page, 'VF-QFT-02', [
      { target: tabLabel(page, 'q.sql'), text: '1. Tab mở từ q.sql, chọn hồ sơ SQLite', place: 'bottom' },
      { target: returned.first(), text: '2. Execute → 3 row(s) returned', place: 'top' },
    ]);

    await deleteProfile(page, PROFILE);
    await clearWorkspace(page);
  });
});
