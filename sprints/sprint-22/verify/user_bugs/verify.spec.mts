// Verify sprint-22, branch SP-22/user_bugs. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/user_bugs node_modules/.bin/playwright test
import { mkdirSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  annotatedShot,
  callBackend,
  expect,
  hideToasts,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;
type Scope = Page | Locator;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const RUN = Date.now().toString(36);
const NAME_PREFIX = 'VF UBG';
const CONNECT = 'pages/s3/modals/connectModal';
const CONNECTIONS = 'pages/s3/connectionProfiles';
const TAB_S3 = 'pages/s3/tabLayout';
const SQL_NAV = 'pages/sql/sqlNavbar';
const DB_MODAL = 'pages/sql/modals/dbProfileModal';
const SQL_TAB = 'pages/sql/sqlTab';
const ERD = 'pages/erd/erd';
const MAX_TABS = 100;

const readDbEnv = () =>
  Object.fromEntries(
    readFileSync(join(HERE, '..', '..', '..', '..', 'test-env', 'db', 'db.env'), 'utf8')
      .split(/\r?\n/)
      .filter(line => /^[A-Z0-9_]+=/.test(line))
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  );
const DB_ENV = readDbEnv();
const DB_HOST = process.env.E2E_DB_HOST ?? DB_ENV.DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? DB_ENV.DB_PASSWORD ?? '';
const DB_NAME = DB_ENV.DB_NAME ?? 's3b';
const PG = { port: Number(DB_ENV.POSTGRES_PORT ?? 10032), user: DB_ENV.POSTGRES_USER ?? 'postgres' };
// MongoDB không bật xác thực: container tạm ở scenario.md §Chuẩn bị (test-env/db bắt buộc mật khẩu).
const MONGO_OPEN_PORT = Number(process.env.E2E_NOAUTH_MONGO_PORT ?? 10099);

const button = (scope: Scope, namespace: string, key: string) =>
  scope.getByRole('button', { name: t(namespace, key), exact: true });
const dialog = (page: Page) => page.getByRole('dialog').last();
const card = (page: Page, name: string) =>
  page
    .locator('[data-profile-key]')
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();
const errorToast = (page: Page) => page.locator('[data-sonner-toast][data-type="error"]');
const shot = (page: Page, id: string, target: Locator, text: string) =>
  annotatedShot(page, join(OUT, `${id}.png`), [{ target, text: `1. ${text}` }]);

const tcpAvailable = (host: string, port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 1_500);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });
    socket.once('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

/** Tạo profile mạng ở chế độ SQL; không điền mật khẩu và không lưu (tới modal Connect mới nhập). */
const createNetProfile = async (
  page: Page,
  name: string,
  type: 'postgresql' | 'mongodb',
  conn: { port: number; user: string; database: string }
) => {
  await switchMode(page, 'sql');
  await button(page, SQL_NAV, 'tooltip.createProfile').click();
  const current = dialog(page);
  await current.getByRole('combobox', { name: t(DB_MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(DB_MODAL, `form.dbType.${type}`), exact: true }).click();
  await current.getByLabel(t(DB_MODAL, 'form.label.name'), { exact: false }).fill(name);
  await current.getByLabel(t(DB_MODAL, 'form.label.host'), { exact: false }).fill(DB_HOST);
  await current.getByLabel(t(DB_MODAL, 'form.label.port'), { exact: false }).fill(String(conn.port));
  await current.getByLabel(t(DB_MODAL, 'form.label.database'), { exact: true }).fill(conn.database);
  if (conn.user) await current.getByLabel(t(DB_MODAL, 'form.label.username'), { exact: false }).fill(conn.user);
  await button(current, DB_MODAL, 'form.button.create').click();
  await expect(current).toBeHidden();
};

const connectedToast = (page: Page, name: string) => page.getByText(t(SQL_NAV, 'toast.connected', { name }));

/** Double-click thẻ → modal Connect (profile chưa lưu mật khẩu); điền `password` rồi bấm Connect. */
const connectViaModal = async (page: Page, name: string, password: string) => {
  await card(page, name).dblclick();
  const current = dialog(page);
  await expect(current).toBeVisible();
  if (password) await current.getByLabel(t(DB_MODAL, 'form.label.password'), { exact: true }).fill(password);
  await current.getByRole('button', { name: t('common', 'button.connect'), exact: true }).click();
  await expect(current).toBeHidden({ timeout: 30_000 });
  await expect(connectedToast(page, name).first()).toBeVisible();
};

const disconnect = async (page: Page, name: string) => {
  await card(page, name).click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(SQL_NAV, 'contextMenu.disconnect'), exact: true }).click();
  await expect(page.getByText(t(SQL_NAV, 'toast.disconnected', { name })).first()).toBeVisible();
};

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));
// Ngắt mọi profile VF UBG đang nối để lần chạy sau không giữ kết nối cũ.
test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  const all = await callBackend<{ dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] }>(
    page,
    'DbHandler',
    'GetAllDbProfile'
  );
  const { dbProfiles = [], connectedIds = [] } = all.body ?? {};
  for (const p of dbProfiles)
    if (p.name.startsWith(NAME_PREFIX) && connectedIds.includes(p.id))
      await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
  await page.close();
});

test('VF-UBG-01 thêm tab S3 thứ 101 báo giới hạn, vẫn 100 tab', async ({ page }) => {
  test.setTimeout(180_000);
  await switchMode(page, 's3');
  const add = page.getByRole('button', { name: t('common', 'tab.add'), exact: true });
  const tabs = page.getByRole('tab');
  // Chờ tab mặc định hiện rồi mới đếm: đếm sớm ra 0 làm bấm dư một lần, toast thứ hai chồng lên và ảnh chụp lỗi.
  await tabs.first().waitFor();
  const start = await tabs.count();
  for (let i = start; i < MAX_TABS; i += 1) await add.click();
  await expect(tabs).toHaveCount(MAX_TABS);
  await add.click();
  const message = t(TAB_S3, 'toast.tabLimit', { max: MAX_TABS });
  const toast = page.getByText(message, { exact: true });
  await expect(toast).toHaveCount(1);
  // Chụp ngay khi toast còn hiện: sonner tự gỡ toast sau vài giây, ảnh chụp muộn thì hộp viền rỗng (Infinity/NaN).
  await shot(page, 'VF-UBG-01', toast, 'Toast giới hạn, vẫn 100 tab');
  await expect(tabs).toHaveCount(MAX_TABS);
});

test('VF-UBG-02 MongoDB không mật khẩu: lần kết nối lại không mở modal', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(
    !(await tcpAvailable(DB_HOST, MONGO_OPEN_PORT)),
    'BLOCKED: cần MongoDB không xác thực (scenario.md §Chuẩn bị).'
  );
  const name = `${NAME_PREFIX} MG ${RUN}`;
  await createNetProfile(page, name, 'mongodb', { port: MONGO_OPEN_PORT, user: '', database: 'admin' });
  await connectViaModal(page, name, '');
  await expect(connectedToast(page, name)).toHaveCount(0, { timeout: 15_000 });
  await disconnect(page, name);
  await expect(page.getByText(t(SQL_NAV, 'toast.disconnected', { name }))).toHaveCount(0, { timeout: 15_000 });
  await card(page, name).dblclick();
  await expect(connectedToast(page, name).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await shot(page, 'VF-UBG-02', connectedToast(page, name).first(), 'Nối thẳng, không có modal');
});

test('VF-UBG-03 PostgreSQL không lưu mật khẩu: kết nối lại vẫn mở modal', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!(await tcpAvailable(DB_HOST, PG.port)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  const name = `${NAME_PREFIX} PG ${RUN}`;
  await createNetProfile(page, name, 'postgresql', { port: PG.port, user: PG.user, database: DB_NAME });
  await connectViaModal(page, name, DB_PASSWORD);
  await expect(connectedToast(page, name)).toHaveCount(0, { timeout: 15_000 });
  await disconnect(page, name);
  await card(page, name).dblclick();
  const current = dialog(page);
  await expect(current).toBeVisible();
  await expect(current.getByLabel(t(DB_MODAL, 'form.label.password'), { exact: true })).toBeVisible();
  await shot(page, 'VF-UBG-03', current, 'Modal vẫn hỏi mật khẩu');
});

test('VF-UBG-04 ERD PostgreSQL: quay lại tab lỗi sau khi ngắt kết nối có không quá một toast', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!(await tcpAvailable(DB_HOST, PG.port)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  const name = `${NAME_PREFIX} ERD ${RUN}`;
  await createNetProfile(page, name, 'postgresql', { port: PG.port, user: PG.user, database: DB_NAME });
  await connectViaModal(page, name, DB_PASSWORD);

  // Bung cây tới schema public rồi View ERD.
  const profile = card(page, name);
  const key = await profile.getAttribute('data-profile-key');
  await profile.getByRole('button', { name: t(SQL_NAV, 'tree.expand'), exact: true }).click();
  const schema = page.locator(`[data-profile-key="${key}"][data-schema="public"]`).first();
  await expect(async () => {
    if (!(await schema.isVisible()))
      await page.locator(`[data-profile-key="${key}"][data-database="${DB_NAME}"]`).first().dblclick();
    await expect(schema).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 45_000 });
  await schema.click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(SQL_NAV, 'contextMenu.viewErd'), exact: true }).click();

  const erd = await page.context().newPage();
  await erd.goto('/?window=erd');
  const tabs = erd.getByRole('tab');
  await expect(erd.getByRole('tab', { name: t(ERD, 'erd.title', { schema: 'public' }) })).toBeVisible({
    timeout: 30_000,
  });

  // Tab thứ hai mở từ cửa sổ chính cho schema khác: chưa có danh sách schema nên lượt tải database và schema cùng chạy.
  // (Tab trống chọn hồ sơ + database sẽ rơi vào schema public đã mở nên bị gộp, chỉ còn một tab.)
  await page.locator(`[data-profile-key="${key}"][data-schema="s3b_a"]`).first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(SQL_NAV, 'contextMenu.viewErd'), exact: true }).click();
  await expect(erd.getByRole('tab', { name: t(ERD, 'erd.title', { schema: 's3b_a' }) })).toBeVisible({
    timeout: 30_000,
  });
  await expect(tabs).toHaveCount(2);

  await disconnect(page, name);
  await tabs.first().click();
  await expect(errorToast(erd)).toHaveCount(0, { timeout: 20_000 });
  await tabs.nth(1).click();
  const closed = erd.getByText(t(ERD, 'erd.disconnected'));
  // Tab biết đã mất kết nối thì hiện dòng báo, không toast; tab chưa biết thì tối đa một toast.
  await expect(closed.or(errorToast(erd).first())).toBeVisible({ timeout: 15_000 });
  await erd.waitForTimeout(2_000);
  expect(await errorToast(erd).count()).toBeLessThanOrEqual(1);
  if ((await errorToast(erd).count()) === 0) await expect(closed).toBeVisible();
  await shot(
    erd,
    'VF-UBG-04',
    (await errorToast(erd).count()) === 0 ? closed : errorToast(erd).first(),
    'Không quá một toast lỗi, hoặc dòng connection closed'
  );
  await erd.close();
});

test('VF-UBG-05 issuer OIDC có dấu \\ báo lỗi ngay dưới ô, không gửi form', async ({ page }) => {
  await switchMode(page, 's3');
  await button(page, CONNECTIONS, 'tooltip.createProfile').click();
  const current = dialog(page);
  await page.getByText('MinIO', { exact: true }).click();
  await current.getByRole('combobox', { name: t(CONNECT, 'form.label.authType') }).click();
  await page.getByRole('option', { name: t(CONNECT, 'authType.minioOidc.label'), exact: true }).click();
  await current.getByLabel(t(CONNECT, 'form.label.name'), { exact: true }).fill(`${NAME_PREFIX} OIDC ${RUN}`);
  const issuer = current.getByLabel(t(CONNECT, 'form.label.issuerUrl'), { exact: false });
  // Form chỉ kiểm tra khi gửi: nhập issuer có dấu \ rồi bấm Create profile.
  for (const value of ['https://idp.example.com\\evil', 'http://localhost\\evil']) {
    await issuer.fill(value);
    await button(current, CONNECT, 'form.button.createProfile').click();
    await expect(current).toBeVisible();
    await expect(issuer).toHaveAttribute('aria-invalid', 'true');
  }
  await shot(page, 'VF-UBG-05', issuer, 'Issuer có dấu \\ báo lỗi, modal không đóng');
});

test('VF-UBG-06 PostgreSQL: Cancel pg_sleep rồi chạy select 1 ra kết quả, lặp 5 lần', async ({ page }) => {
  test.setTimeout(240_000);
  test.skip(!(await tcpAvailable(DB_HOST, PG.port)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  const name = `${NAME_PREFIX} CANCEL ${RUN}`;
  await createNetProfile(page, name, 'postgresql', { port: PG.port, user: PG.user, database: DB_NAME });
  await connectViaModal(page, name, DB_PASSWORD);
  await hideToasts(page);
  await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: name }).first().click();
  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  const setSql = async (text: string) => {
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(text);
  };
  const run = button(page, SQL_TAB, 'tooltip.execute');
  const cancel = button(page, SQL_TAB, 'tooltip.cancel');
  for (let i = 1; i <= 5; i += 1) {
    await setSql('select pg_sleep(60)');
    await run.click();
    await expect(cancel).toBeVisible();
    await cancel.click();
    await expect(cancel).toBeHidden({ timeout: 15_000 });
    await setSql('select 1');
    await run.click();
    // "Vài giây": kết quả phải hiện trong 10 giây, không đợi hết 60 giây của câu cũ.
    await expect(page.locator('[data-row="0"] [data-col="0"]').filter({ visible: true }).first()).toHaveText('1', {
      timeout: 10_000,
    });
    await expect(errorToast(page)).toHaveCount(0);
  }
  await shot(page, 'VF-UBG-06', run, 'Lần thứ 5: select 1 ra kết quả, không toast lỗi');
});
