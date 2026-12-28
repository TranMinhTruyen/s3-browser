import { spawnSync } from 'node:child_process';
import { createCipheriv, pbkdf2Sync, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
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

const DIR = dirname(fileURLToPath(import.meta.url));
const OUT = join(DIR, 'out');
const ROOT = join(DIR, '../../../..');
const RUN = Date.now().toString(36);
const PREFIX = 'VF DOC';
const TMP = mkdtempSync(join(tmpdir(), 's3b-vf-doc-'));

const DB_HOST = process.env.DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.DB_PASSWORD ?? 'S3bTest2026';
const PG_PORT = Number(process.env.POSTGRES_PORT ?? 10032);
const MONGO_PORT = Number(process.env.MONGO_PORT ?? 10034);
const NOAUTH_PORT = Number(process.env.E2E_NOAUTH_MONGO_PORT ?? 10099);
const MONGO_CONTAINER = process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo';
const MONGO_DB = 'vf_doc';
const FILE_PASSWORD = 'VfDocFake2026';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const DBM = 'pages/sql/modals/dbProfileModal';
const EXP = 'pages/s3/modals/exportProfileModal';
const IMP = 'pages/s3/modals/importPasswordModal';
const MSG = 'messages/ipcMessage';
const S3TAB = 'pages/s3/tabLayout';

const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Chuỗi i18n còn tham số `{x}` thành regex khớp mọi giá trị. */
const like = (ns: string, key: string, params: Record<string, string> = {}) =>
  new RegExp(escapeRe(t(ns, key, params)).replace(/\\\{\w+\\\}/g, '.+'));
const fieldLabel = (ns: string, key: string) => new RegExp(`^${escapeRe(t(ns, key))}( \\*)?$`);

const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const card = (page: Page, name: string) =>
  page
    .locator('[data-profile-key]')
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();
const dialog = (page: Page) => page.getByRole('dialog').last();
const toasts = (page: Page) => page.locator('[data-sonner-toast]');
const noToast = (page: Page) => expect(toasts(page)).toHaveCount(0, { timeout: 20_000 });
const menuItem = (page: Page, key: string) =>
  page.getByRole('menuitem', { name: t(NAV, `contextMenu.${key}`), exact: true });
const editorOf = (page: Page) => page.locator('.cm-content:visible').first();
const fontSizeOf = async (page: Page) =>
  Number.parseFloat(await editorOf(page).evaluate(el => getComputedStyle(el).fontSize));

/** Che đường dẫn máy (file tạm chứa tên người dùng) trước khi chụp. */
const maskPaths = (page: Page) =>
  page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      const masked = text.replace(/(?<![a-z])[a-z]:[\\/].*|\/(home|Users)\/.*/gi, '[đã che đường dẫn]');
      if (masked !== text) node.textContent = masked;
    }
  });

async function shot(page: Page, name: string, notes: Note[]) {
  await maskPaths(page);
  for (const { target } of notes) {
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport({ ratio: 1 });
  }
  await annotatedShot(page, join(OUT, `${name}.png`), notes);
}

const reachable = (port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host: DB_HOST, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1_500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

type Saved = { dbProfiles?: { id: string; name: string }[] };

async function cleanProfiles(page: Page) {
  const { body } = await callBackend(page, 'DbHandler', 'GetAllDbProfile');
  for (const { id, name } of (body as Saved).dbProfiles ?? []) {
    if (!name.startsWith(PREFIX)) continue;
    await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: id });
    await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id, name, config: {} });
  }
}

async function createProfile(page: Page, name: string, provider: string, config: object, secret = '') {
  const input = { name, provider, config, secret };
  expect((await callBackend(page, 'DbHandler', 'CreateDbProfile', input)).result).toBeTruthy();
}

const netConfig = (port: number, database: string, username: string, sslMode: string) => ({
  host: DB_HOST,
  port,
  database,
  username,
  sslMode,
});

function sqliteFile(name: string) {
  const path = join(TMP, `${name}-${RUN}-${randomBytes(3).toString('hex')}.db`);
  const db = new DatabaseSync(path);
  db.exec("CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO people VALUES (1,'An'),(2,'Binh')");
  db.close();
  return path;
}

/** Tải lại app ở chế độ SQL; chờ danh sách profile hiện. */
async function openSql(page: Page) {
  await page.reload();
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

/** Chọn profile cho tab SQL đang mở. */
async function pickProfile(page: Page, name: string) {
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: name }).first().click();
}

async function typeSql(page: Page, text: string) {
  await editorOf(page).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(text);
  await page.keyboard.press('Escape');
}

test('VF-DOC-01 nút lịch sử tải chỉ có ở chế độ S3; tab S3 có ô chọn hồ sơ, Connect và Add tab', async ({ page }) => {
  await page.reload();
  await switchMode(page, 's3');
  const history = button(page, 'pages/s3/modals/historyModal', 'title');
  const settings = button(page, 'components/modals/settingModal', 'title');
  const add = button(page, 'common', 'tab.add').filter({ visible: true });
  const panel = page.getByRole('tabpanel').filter({ visible: true }).first();
  const profiles = panel.locator('[aria-haspopup="listbox"]').first();
  const connect = button(panel, S3TAB, 'tooltip.connect').first();
  await expect(history).toBeVisible();
  await expect(profiles).toBeVisible();
  await expect(connect).toBeVisible();
  await expect(connect).toBeDisabled();
  await expect(add).toBeVisible();
  await shot(page, 'VF-DOC-01-s3', [
    {
      target: history,
      text: '1. Nút lịch sử tải ở chế độ S3',
      detail: 'Mong đợi: có\nThực tế: hiện',
      zoom: true,
      place: 'bottom',
    },
    { target: profiles, text: '2. Ô chọn hồ sơ góc trên trái của tab' },
    { target: connect, text: '3. Connect cạnh ô chọn (khoá khi chưa chọn)', zoom: true, place: 'bottom' },
    { target: add, text: '4. Add tab', place: 'bottom' },
  ]);

  await switchMode(page, 'sql');
  await expect(history).toHaveCount(0);
  await expect(settings).toBeVisible();
  await shot(page, 'VF-DOC-01-sql-titlebar', [
    {
      target: settings,
      text: '1. Chế độ SQL: còn Settings, không có nút lịch sử tải',
      detail: 'Mong đợi: 0 nút lịch sử\nThực tế: 0',
      zoom: true,
      place: 'bottom',
    },
  ]);
});

test('VF-DOC-01 tối đa 100 tab S3: bấm thêm báo toast, đóng tab thì mở lại được', async ({ page }) => {
  test.setTimeout(300_000);
  await page.reload();
  await switchMode(page, 's3');
  const add = button(page, 'common', 'tab.add');
  const tabs = page.getByRole('tab');
  // Chờ tab mặc định hiện rồi mới đếm.
  await tabs.first().waitFor();
  for (let i = await tabs.count(); i < 100; i += 1) await add.click();
  await expect(tabs).toHaveCount(100);
  await add.click();
  const toast = page.getByText(t(S3TAB, 'toast.tabLimit', { max: 100 }), { exact: true });
  await expect(toast).toHaveCount(1);
  await shot(page, 'VF-DOC-01-tablimit', [
    {
      target: toast,
      text: '1. Toast giới hạn 100 tab',
      detail: 'Mong đợi: vẫn 100 tab, báo đóng bớt tab\nThực tế: 100 tab, 1 toast',
      zoom: true,
    },
  ]);
  await expect(tabs).toHaveCount(100);

  await hideToasts(page);
  const close = button(page, 'common', 'tab.close');
  await close.last().click();
  await expect(tabs).toHaveCount(99);
  await add.click();
  await expect(tabs).toHaveCount(100);
  // Trả app về ít tab để case sau không phải chịu 100 tab đã nhớ.
  for (let n = 100; n > 1; n -= 1) await close.last().click();
  await expect(tabs).toHaveCount(1);
  await page.waitForTimeout(1_500);
});

test('VF-DOC-01 bốn nút trên danh sách hồ sơ SQL và menu chuột phải theo trạng thái kết nối', async ({ page }) => {
  await cleanProfiles(page);
  const name = `${PREFIX} menu ${RUN}`;
  await createProfile(page, name, 'sqlite', { filePath: sqliteFile('menu') });
  await openSql(page);

  const keys = ['connect', 'createProfile', 'importProfile', 'refresh'];
  // Vùng chứa trong cùng có cả nút Import và Refresh (mỗi nút có phần tử bọc riêng).
  const group = page
    .locator('div')
    .filter({ has: button(page, NAV, 'tooltip.importProfile') })
    .filter({ has: button(page, NAV, 'tooltip.refresh') })
    .last();
  const buttons = group.getByRole('button');
  await expect(buttons).toHaveCount(keys.length);
  for (const [i, key] of keys.entries()) await expect(buttons.nth(i)).toHaveAccessibleName(t(NAV, `tooltip.${key}`));
  await shot(
    page,
    'VF-DOC-01-header',
    keys.map(
      (key, i): Note => ({
        target: buttons.nth(i),
        text: `${i + 1}. ${t(NAV, `tooltip.${key}`)}`,
        place: 'bottom',
        zoom: i === 2,
      })
    )
  );

  const items = page.getByRole('menuitem');
  const labels = (menu: string[]) => menu.map(key => t(NAV, `contextMenu.${key}`));
  await card(page, name).click({ button: 'right' });
  await expect(items).toHaveText(labels(['connect', 'edit', 'export', 'delete']));
  await shot(page, 'VF-DOC-01-menu-off', [
    {
      target: page.getByRole('menu'),
      text: '1. Menu khi chưa kết nối',
      detail: `Mong đợi: ${labels(['connect', 'edit', 'export', 'delete']).join(', ')}\nThực tế: đúng 4 mục đó`,
    },
  ]);
  await page.keyboard.press('Escape');

  await card(page, name).dblclick();
  await expect(page.getByText(t(NAV, 'toast.connected', { name }))).toBeVisible({ timeout: 30_000 });
  await noToast(page);
  await card(page, name).click({ button: 'right' });
  await expect(items).toHaveText(labels(['disconnect', 'refresh', 'export', 'delete']));
  await shot(page, 'VF-DOC-01-menu-on', [
    {
      target: page.getByRole('menu'),
      text: '1. Menu khi đã kết nối',
      detail: `Mong đợi: ${labels(['disconnect', 'refresh', 'export', 'delete']).join(', ')}\nThực tế: đúng 4 mục đó`,
    },
  ]);
  await cleanProfiles(page);
});

test('VF-DOC-01 Export: hỏi xác nhận khi bỏ mật khẩu, kiểm mật khẩu file, SQLite không có secret', async ({ page }) => {
  await cleanProfiles(page);
  const withSecret = `${PREFIX} export ${RUN}`;
  const noSecret = `${PREFIX} export lite ${RUN}`;
  await createProfile(page, withSecret, 'postgres', netConfig(PG_PORT, 's3b', 'postgres', 'prefer'), FILE_PASSWORD);
  await createProfile(page, noSecret, 'sqlite', { filePath: sqliteFile('export') });
  await openSql(page);

  await card(page, withSecret).click({ button: 'right' });
  await menuItem(page, 'export').click();
  const modal = dialog(page);
  const include = modal.getByRole('checkbox', { name: t(EXP, 'label.includeSecret') });
  const submit = button(modal, EXP, 'button.export');
  await expect(include).not.toBeChecked();
  await submit.click();
  const confirm = dialog(page);
  await expect(confirm).toContainText(t('components/modals/confirmModal', 'confirmCode.C000011', { name: withSecret }));
  await shot(page, 'VF-DOC-01-export-confirm', [
    {
      target: confirm,
      text: '1. Hỏi xác nhận trước khi xuất không kèm mật khẩu',
      detail: 'Mong đợi: có hộp xác nhận\nThực tế: hiện, chưa mở hộp lưu file',
    },
  ]);
  await button(confirm, 'common', 'button.cancel').click();
  await expect(page.getByRole('dialog')).toHaveCount(1);

  await include.check();
  const password = modal.getByLabel(fieldLabel(EXP, 'label.password'));
  const again = modal.getByLabel(fieldLabel(EXP, 'label.confirmPassword'));
  await password.fill('Short12');
  await again.fill('Short13');
  await submit.click();
  const tooShort = modal.getByText(like('messages/validateMessage', 'V000012'));
  const mismatch = modal.getByText(like('messages/validateMessage', 'V000011'));
  await expect(tooShort).toBeVisible();
  await expect(mismatch).toBeVisible();
  await shot(page, 'VF-DOC-01-export-password', [
    {
      target: tooShort,
      text: '1. Mật khẩu file 7 ký tự bị từ chối',
      detail: 'Mong đợi: yêu cầu ≥ 8 ký tự\nThực tế: báo lỗi',
      zoom: true,
    },
    { target: mismatch, text: '2. Xác nhận mật khẩu không khớp', zoom: true },
  ]);
  await button(modal, 'common', 'button.cancel').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await card(page, noSecret).click({ button: 'right' });
  await menuItem(page, 'export').click();
  await expect(include).toBeDisabled();
  const hint = dialog(page).getByText(t(EXP, 'hint.noSavedSecret'), { exact: true });
  await expect(hint).toBeVisible();
  await shot(page, 'VF-DOC-01-export-nosecret', [
    { target: include, text: '1. Ô kèm mật khẩu bị khoá', detail: 'Mong đợi: khoá\nThực tế: disabled', zoom: true },
    { target: hint, text: '2. Chú thích hồ sơ không có mật khẩu đã lưu', zoom: true, place: 'bottom' },
  ]);
  await cleanProfiles(page);
});

/** File export mã hoá đúng định dạng của app (PBKDF2-SHA256 + AES-256-GCM, AAD gắn với server). */
function encryptedProfile(name: string) {
  const config = netConfig(PG_PORT, 's3b', 'postgres', 'prefer');
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const iterations = 600_000;
  const cipher = createCipheriv('aes-256-gcm', pbkdf2Sync(FILE_PASSWORD, salt, iterations, 32, 'sha256'), nonce);
  cipher.setAAD(
    Buffer.from(JSON.stringify(['s3browser-db-profile', 'postgres', config.host, config.port, config.username]))
  );
  const data = Buffer.concat([
    cipher.update(JSON.stringify({ password: 'VfDocDbFake' })),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const secret = {
    kdf: 'pbkdf2-sha256',
    iterations,
    salt: salt.toString('base64'),
    nonce: nonce.toString('base64'),
    data: data.toString('base64'),
  };
  return { format: 's3browser-db-profile', version: 1, profile: { name, provider: 'postgres', config }, secret };
}

test('VF-DOC-01 Import: file sai loại, mật khẩu sai/đúng, trùng tên, thiếu file SQLite', async ({ page }) => {
  test.setTimeout(180_000);
  await cleanProfiles(page);
  await openSql(page);

  // Hộp chọn file là native: trả thẳng đường dẫn file giả lập, phần đọc và nhập file vẫn chạy thật ở backend.
  const binding = readFileSync(join(ROOT, 'frontend/bindings/S3Browser/internal/handlers/dbhandler.ts'), 'utf8');
  const methodId = /ChooseDbImportFile\(\)[^]*?ByID\((\d+)\)/.exec(binding)?.[1];
  expect(methodId, 'ID của ChooseDbImportFile trong binding').toBeTruthy();
  let chosen = { path: '', name: '', encrypted: false };
  await page.route('**/wails/runtime', route =>
    route.request().postData()?.includes(`"methodID":${methodId}`)
      ? route.fulfill({ json: { result: true, messageList: [], body: chosen } })
      : route.fallback()
  );
  const importButton = button(page, NAV, 'tooltip.importProfile');
  async function choose(file: string, content: object, encrypted = false) {
    const path = join(TMP, `${file}-${RUN}.json`);
    writeFileSync(path, JSON.stringify(content));
    chosen = { path, name: `${file}.json`, encrypted };
    await noToast(page);
    await importButton.click();
  }
  async function expectToast(name: string, message: string | RegExp, label: string) {
    const toast = page.getByText(message, typeof message === 'string' ? { exact: true } : {}).first();
    await expect(toast).toBeVisible();
    await shot(page, name, [
      {
        target: toast,
        text: `1. ${label}`,
        detail: 'Mong đợi: đúng câu trong hướng dẫn\nThực tế: toast đúng câu',
        zoom: true,
      },
    ]);
  }

  await choose('s3', { format: 's3browser-profile', version: 1, profile: {} });
  await expectToast('VF-DOC-01-import-s3', t(MSG, 'db.DBE031'), 'File hồ sơ S3 bị từ chối');
  await choose('other', { hello: 'world' });
  await expectToast('VF-DOC-01-import-other', t(MSG, 'db.DBE029'), 'File loại khác bị từ chối');

  const name = `${PREFIX} import ${RUN}`;
  await choose('encrypted', encryptedProfile(name), true);
  const modal = dialog(page);
  await expect(modal).toContainText(t(IMP, 'title'));
  const password = modal.getByLabel(fieldLabel(IMP, 'label.password'));
  const submit = button(modal, IMP, 'button.import');
  await password.fill('WrongFake2026');
  await submit.click();
  await expectToast('VF-DOC-01-import-wrongpass', t(MSG, 'db.DBE032'), 'Sai mật khẩu file');
  await expect(card(page, name)).toHaveCount(0);

  await password.fill(FILE_PASSWORD);
  await submit.click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
  await expect(card(page, name)).toBeVisible();
  await expectToast('VF-DOC-01-import-ok', t(MSG, 'db.DBS004', { name }), 'Nhập thành công');
  await card(page, name).click({ button: 'right' });
  await expect(menuItem(page, 'connect')).toBeVisible();
  await expect(menuItem(page, 'disconnect')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await choose('encrypted', encryptedProfile(name), true);
  await password.fill(FILE_PASSWORD);
  await submit.click();
  const copy = `${name} (2)`;
  await expect(card(page, copy)).toBeVisible({ timeout: 30_000 });
  await shot(page, 'VF-DOC-01-import-duplicate', [
    { target: card(page, name), text: '1. Hồ sơ nhập lần đầu, chưa kết nối' },
    {
      target: card(page, copy),
      text: '2. Nhập lại cùng tên thành "(2)"',
      detail: `Mong đợi: ${copy}\nThực tế: thẻ ${copy}`,
      zoom: true,
      place: 'bottom',
    },
  ]);

  const lite = `${PREFIX} import lite ${RUN}`;
  await choose('missing-sqlite', {
    format: 's3browser-db-profile',
    version: 1,
    profile: { name: lite, provider: 'sqlite', config: { filePath: join(TMP, 'vf-doc-missing', 'shop.db') } },
  });
  await expect(card(page, lite)).toBeVisible({ timeout: 30_000 });
  await expectToast('VF-DOC-01-import-missing', like(MSG, 'db.DBW002', { name: lite }), 'Cảnh báo thiếu file SQLite');
  await cleanProfiles(page);
});

test('VF-DOC-01 server không mật khẩu: để trống ở cả hai chỗ, lần sau nối thẳng', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!(await reachable(NOAUTH_PORT)), 'BLOCKED: cần MongoDB không xác thực (scenario.md §Chuẩn bị).');
  await cleanProfiles(page);
  await openSql(page);
  const name = `${PREFIX} open ${RUN}`;

  await button(page, NAV, 'tooltip.createProfile').click();
  const form = dialog(page);
  await form.getByRole('combobox', { name: t(DBM, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(DBM, 'form.dbType.mongodb'), exact: true }).click();
  await form.getByLabel(t(DBM, 'form.label.name')).fill(name);
  await form.getByLabel(t(DBM, 'form.label.host')).fill(DB_HOST);
  await form.getByLabel(t(DBM, 'form.label.port')).fill(String(NOAUTH_PORT));
  await form.getByLabel(t(DBM, 'form.label.database'), { exact: true }).fill('admin');
  const password = form.getByLabel(t(DBM, 'form.label.password'), { exact: true });
  await expect(password).toHaveValue('');
  await shot(page, 'VF-DOC-01-open-form', [{ target: password, text: '1. Password (optional) để trống', zoom: true }]);
  await button(form, DBM, 'form.button.create').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await card(page, name).dblclick();
  const ask = dialog(page);
  await expect(ask).toContainText(t(DBM, 'title.connect'));
  await shot(page, 'VF-DOC-01-open-connect', [
    { target: ask, text: '1. Cửa sổ Connect to database, để trống rồi Connect' },
  ]);
  await button(ask, 'common', 'button.connect').click();
  const connected = page.getByText(t(NAV, 'toast.connected', { name }));
  await expect(connected).toBeVisible({ timeout: 30_000 });
  await noToast(page);
  await card(page, name).click({ button: 'right' });
  await menuItem(page, 'disconnect').click();
  await expect(page.getByText(t(NAV, 'toast.disconnected', { name }))).toBeVisible();
  await noToast(page);
  await card(page, name).dblclick();
  await expect(connected).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot(page, 'VF-DOC-01-open-direct', [
    {
      target: connected,
      text: '1. Lần sau nối thẳng',
      detail: 'Mong đợi: không có cửa sổ mật khẩu\nThực tế: 0 cửa sổ, đã kết nối',
      zoom: true,
    },
  ]);
  await cleanProfiles(page);
});

test('VF-DOC-01 thanh công cụ tab SQL; Run khoá và Ctrl+E không tự kết nối; Cancel execution', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!(await reachable(PG_PORT)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  await cleanProfiles(page);
  const name = `${PREFIX} pg ${RUN}`;
  await createProfile(page, name, 'postgres', netConfig(PG_PORT, 's3b', 'postgres', 'prefer'), DB_PASSWORD);
  await openSql(page);
  await button(page, 'common', 'tab.add').filter({ visible: true }).click();
  await pickProfile(page, name);

  const panel = page.getByRole('tabpanel').filter({ visible: true }).first();
  const combos = page.locator('[aria-haspopup="listbox"]:visible');
  const connect = button(panel, TAB, 'tooltip.connect');
  const run = button(panel, TAB, 'tooltip.execute');
  const encoding = panel.getByRole('button', { name: t(TAB, 'encoding.ariaLabel', { encoding: 'UTF-8' }) });
  const fontSize = page.locator(`input[aria-label="${t(TAB, 'tooltip.fontSize')}"]:visible`);
  const order: [string, Locator][] = [
    ['Open SQL file', button(panel, TAB, 'tooltip.openFile')],
    ['Save', button(panel, TAB, 'tooltip.saveFile')],
    ['More save options', button(panel, TAB, 'tooltip.saveMenu')],
    ['Ô chọn hồ sơ', combos.nth(0)],
    ['Ô chọn database', combos.nth(1)],
    ['Connect', connect],
    ['Run SQL', run],
    ['Encoding', encoding],
    ['Editor font size', fontSize],
  ];
  let left = -1;
  for (const [label, target] of order) {
    await expect(target).toBeVisible();
    const x = (await target.boundingBox())?.x ?? 0;
    expect(x, `${label}: đúng thứ tự từ trái`).toBeGreaterThan(left);
    left = x;
  }
  await expect(connect).toBeEnabled();
  await expect(run).toBeDisabled();
  await shot(
    page,
    'VF-DOC-01-toolbar',
    order.map(
      ([label, target], i): Note => ({
        target,
        text: `${i + 1}. ${label}`,
        place: i % 2 ? 'top' : 'bottom',
        zoom: label === 'Run SQL',
      })
    )
  );

  await typeSql(page, 'SELECT 1');
  await page.keyboard.press('Control+e');
  const warning = page.getByText(t(TAB, 'toast.notConnected', { name }), { exact: true });
  await expect(warning).toHaveCount(1);
  await expect(connect).toBeEnabled();
  await expect(run).toBeDisabled();
  await shot(page, 'VF-DOC-01-notconnected', [
    {
      target: warning,
      text: '1. Ctrl+E chỉ báo cần Connect',
      detail: 'Mong đợi: không tự kết nối\nThực tế: Connect vẫn bật, Run vẫn khoá',
      zoom: true,
    },
  ]);

  await noToast(page);
  await connect.click();
  await expect(run).toBeEnabled({ timeout: 30_000 });
  await editorOf(page).click();
  await page.keyboard.press('Control+e');
  const cell = page.locator('[data-row="0"]:visible [data-col="0"]').first();
  await expect(cell).toHaveText('1');
  await shot(page, 'VF-DOC-01-run', [{ target: cell, text: '1. Sau Connect, Ctrl+E chạy ra kết quả', zoom: true }]);

  await noToast(page);
  await typeSql(page, 'SELECT pg_sleep(30)');
  await run.click();
  const cancel = button(panel, TAB, 'tooltip.cancel');
  await expect(cancel).toBeVisible();
  await shot(page, 'VF-DOC-01-cancel', [
    { target: cancel, text: '1. Cancel execution hiện khi câu lệnh đang chạy', zoom: true, place: 'bottom' },
  ]);
  await cancel.click();
  await expect(cancel).toBeHidden({ timeout: 15_000 });
  await cleanProfiles(page);
});

test('VF-DOC-01 cỡ chữ editor, phím tắt Ctrl +/-/0, Ctrl+lăn chuột và Ctrl+Space', async ({ page }) => {
  test.setTimeout(120_000);
  const reset = () => callBackend(page, 'SettingHandler', 'SetSqlEditorFontSize', 0);
  await reset();
  // Mở tab SQL mới sau mỗi lần tải lại: tab đang nhớ từ case trước có thể không phải editor.
  const freshTab = async () => {
    await openSql(page);
    await button(page, 'common', 'tab.add').filter({ visible: true }).click();
  };
  await freshTab();
  const input = page.locator(`input[aria-label="${t(TAB, 'tooltip.fontSize')}"]:visible`);
  const expectSize = async (size: number) => {
    await expect.poll(() => fontSizeOf(page)).toBe(size);
  };

  // Chưa chỉnh thì đi theo Interface size.
  for (const [size, px] of [
    ['small', 12],
    ['large', 17],
    ['medium', 14],
  ] as const) {
    await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
    await freshTab();
    await expectSize(px);
  }

  await input.click();
  await input.fill('20');
  await input.press('Enter');
  await expectSize(20);
  await button(page, 'common', 'tab.add').filter({ visible: true }).click();
  await expectSize(20);
  await page.waitForTimeout(1_500);
  await freshTab();
  await expectSize(20);
  await shot(page, 'VF-DOC-01-fontsize', [
    {
      target: input,
      text: '1. Editor font size = 20',
      detail: 'Mong đợi: áp cho tab mới và còn sau khi tải lại\nThực tế: editor 20px',
      zoom: true,
      place: 'bottom',
    },
  ]);

  await editorOf(page).click();
  for (const key of ['Control+=', 'Control+Shift+Equal']) {
    const before = await fontSizeOf(page);
    await page.keyboard.press(key);
    await expect.poll(() => fontSizeOf(page), { message: `${key}: to hơn` }).toBeGreaterThan(before);
  }
  const big = await fontSizeOf(page);
  await page.keyboard.press('Control+-');
  await expect.poll(() => fontSizeOf(page), { message: 'Ctrl+-: nhỏ hơn' }).toBeLessThan(big);
  await page.keyboard.press('Control+0');
  await expectSize(14);
  await editorOf(page).hover();
  for (const [delta, sign] of [
    [-100, 1],
    [100, -1],
  ]) {
    const before = await fontSizeOf(page);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, delta);
    await page.keyboard.up('Control');
    await expect.poll(async () => Math.sign((await fontSizeOf(page)) - before), { message: 'Ctrl+lăn' }).toBe(sign);
  }

  await typeSql(page, 'SEL');
  const hints = page.getByRole('listbox', { name: 'Completions' });
  await expect(hints).toBeHidden();
  await page.keyboard.press('Control+Space');
  await expect(hints).toBeVisible();
  await shot(page, 'VF-DOC-01-hints', [{ target: hints, text: '1. Ctrl+Space mở danh sách gợi ý' }]);
  await reset();
});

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

/** Kết nối hồ sơ và mở cây; trả về profile key. */
async function openTree(page: Page, name: string) {
  const c = card(page, name);
  const expand = button(c, NAV, 'tree.expand');
  const toggle = expand.or(button(c, NAV, 'tree.collapse'));
  if ((await toggle.count()) === 0) await c.dblclick();
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  return (await c.getAttribute('data-profile-key')) ?? '';
}

async function openData(page: Page, group: Locator, name: string, rows: number) {
  await expandTo(group, name);
  await after(group, name).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await expect(data.getByText(t(TS, 'loadedRows', { total: String(rows) }))).toBeVisible({ timeout: 30_000 });
  return data;
}

const ICONS = ['refresh', 'addRow', 'deleteRow', 'commit', 'rollback', 'fitColumns'];

/** Nút icon của tab Data theo đúng thứ tự, rồi tới các bộ đếm; chụp một ảnh. */
async function checkDataToolbar(page: Page, data: Locator, keys: string[], rows: number, id: string) {
  const notes: Note[] = [];
  let left = -1;
  for (const [i, key] of keys.entries()) {
    const target = button(data, TS, `edit.${key}`);
    await expect(target.locator('svg').first()).toBeVisible();
    expect((await target.innerText()).trim(), `${key}: chỉ có icon`).toBe('');
    const x = (await target.boundingBox())?.x ?? 0;
    expect(x, `${key}: đúng thứ tự`).toBeGreaterThan(left);
    left = x;
    notes.push({ target, text: `${i + 1}. ${t(TS, `edit.${key}`)}`, place: i % 2 ? 'top' : 'bottom' });
  }
  const counters = [t(TS, 'edit.changedRows', { total: 0 }), t(TS, 'loadedRows', { total: rows }), t(TS, 'fetchAll')];
  for (const text of counters) {
    const target = data.getByText(text, { exact: true });
    await expect(target).toBeVisible();
    const x = (await target.boundingBox())?.x ?? 0;
    expect(x, `${text}: đúng thứ tự`).toBeGreaterThan(left);
    left = x;
    notes.push({ target, text: `${notes.length + 1}. ${text}`, place: 'top' });
  }
  await shot(page, id, notes);
}

test('VF-DOC-01 tab Data của SQLite: sáu nút chỉ có icon, rồi các bộ đếm', async ({ page }) => {
  test.setTimeout(120_000);
  await cleanProfiles(page);
  const name = `${PREFIX} data ${RUN}`;
  await createProfile(page, name, 'sqlite', { filePath: sqliteFile('data') });
  await openSql(page);
  await hideToasts(page);
  await openTree(page, name);
  const main = page
    .locator('div[class*="_row_"]')
    .filter({ hasText: /^main$/ })
    .first();
  await expandTo(main, t(NAV, 'tree.tables'));
  const data = await openData(page, after(main, t(NAV, 'tree.tables')), 'people', 2);
  await checkDataToolbar(page, data, ICONS, 2, 'VF-DOC-01-data-toolbar');
  await cleanProfiles(page);
});

function seedMongo(): string | null {
  const health = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', MONGO_CONTAINER], {
    encoding: 'utf8',
  });
  if (health.stdout?.trim() !== 'healthy') return `BLOCKED: container ${MONGO_CONTAINER} chưa healthy`;
  const js = `const d = db.getSiblingDB('${MONGO_DB}'); d.dropDatabase();
d.items.insertMany([1, 2, 3].map(i => ({ _id: i, info: { city: 'Hue', geo: { lat: i } } })));`;
  const auth = ['-u', 'root', '-p', DB_PASSWORD, '--authenticationDatabase', 'admin'];
  const run = spawnSync('docker', ['exec', '-i', MONGO_CONTAINER, 'mongosh', '--quiet', ...auth, '--eval', js], {
    encoding: 'utf8',
  });
  return run.status === 0 ? null : 'BLOCKED: không nạp được dữ liệu MongoDB';
}

test('VF-DOC-01 MongoDB: Expand all/Collapse all ở Grid và Tree, JSON không có; không có Fit columns', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const blocked = seedMongo();
  test.skip(blocked !== null, blocked ?? '');
  await cleanProfiles(page);
  const name = `${PREFIX} mongo ${RUN}`;
  await createProfile(page, name, 'mongodb', netConfig(MONGO_PORT, 'admin', 'root', 'disable'), DB_PASSWORD);
  await openSql(page);
  await hideToasts(page);
  const key = await openTree(page, name);
  const db = page.locator(`[data-profile-key="${key}"][data-database="${MONGO_DB}"]`);
  await expect(db).toBeVisible({ timeout: 30_000 });
  // Database chưa mở hiện icon mờ.
  const icon = db.locator('svg').last();
  if ((await icon.getAttribute('opacity')) === '0.5') await db.dblclick();
  await expect.poll(() => icon.getAttribute('opacity'), { timeout: 30_000 }).not.toBe('0.5');
  const data = await openData(page, after(db, t(NAV, 'tree.collections')), 'items', 3);

  await checkDataToolbar(page, data, ICONS.slice(0, -1), 3, 'VF-DOC-01-mongo-toolbar');
  await expect(button(data, TS, 'edit.fitColumns')).toHaveCount(0);

  const expand = button(data, TS, 'mongo.expandAll');
  const collapse = button(data, TS, 'mongo.collapseAll');
  const view = async (kind: 'grid' | 'tree' | 'json') => {
    await data
      .locator('[data-mongo-switch]')
      .getByText(t(TS, `mongo.view.${kind}`), { exact: true })
      .click();
    await expect(data.locator(`[data-mongo-view="${kind}"]`)).toBeVisible();
  };
  const nested = {
    grid: data.locator('[data-mongo-view="grid"] [data-hcol][data-path="info.geo.lat"]'),
    tree: data.locator('[data-mongo-view="tree"] [role="treeitem"][data-doc="0"][data-path="info.geo.lat"]'),
  };
  for (const kind of ['grid', 'tree'] as const) {
    await view(kind);
    await expect(nested[kind]).toHaveCount(0);
    await expand.click();
    await expect(nested[kind]).toBeVisible();
    await shot(page, `VF-DOC-01-mongo-${kind}`, [
      { target: expand, text: '1. Expand all cạnh nút đổi chế độ xem', zoom: true, place: 'top' },
      { target: collapse, text: '2. Collapse all', zoom: true, place: 'left' },
      { target: nested[kind], text: '3. Trường lồng info.geo.lat đã mở', place: 'bottom' },
    ]);
    await collapse.click();
    await expect(nested[kind]).toHaveCount(0);
  }
  await view('json');
  await expect(expand).toHaveCount(0);
  await expect(collapse).toHaveCount(0);
  const switcher = data.locator('[data-mongo-switch]');
  await shot(page, 'VF-DOC-01-mongo-json', [
    {
      target: switcher,
      text: '1. JSON: không có Expand all/Collapse all',
      detail: 'Mong đợi: 0 nút\nThực tế: 0 nút',
      zoom: true,
      place: 'left',
    },
  ]);
  await cleanProfiles(page);
});
