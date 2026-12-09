// Verify sprint-21, branch SP-21/sql_connect_modal (R8). Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/sql_connect_modal node_modules/.bin/playwright test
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
  type Note,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;

const NAV = 'pages/sql/sqlNavbar';
const MODAL = 'pages/sql/modals/dbProfileModal';
const MSG = 'messages/ipcMessage';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'scm.sqlite');

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const WRONG_PASSWORD = 'wrong-password';
const POSTGRES = {
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
  user: 'postgres',
};
const PG_PROFILE = 'VF SCM PostgreSQL';
const SQLITE_PROFILE = 'VF SCM SQLite';
const CREATE_PROFILE = 'VF SCM Create';

/** null khi container healthy, ngược lại là lý do BLOCKED. */
function health(container: string): string | null {
  const r = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', container], { encoding: 'utf8' });
  if (r.error) return `BLOCKED: không chạy được docker (${r.error.message})`;
  const status = r.stdout.trim();
  return status === 'healthy' ? null : `BLOCKED: container ${container} chưa healthy (${status || r.stderr.trim()})`;
}

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const textbox = (dialog: Locator, key: string) => dialog.getByRole('textbox', { name: t(MODAL, `form.label.${key}`) });
const passwordBox = (dialog: Locator) => dialog.locator('input[type="password"]');
const savePassword = (dialog: Locator) => dialog.getByRole('checkbox', { name: t(MODAL, 'form.label.savePassword') });
const testButton = (dialog: Locator) => button(dialog, MODAL, 'form.button.testConnection');
const connectButton = (dialog: Locator) => button(dialog, 'common', 'button.connect');
const toastConnected = (page: Page, name: string) => page.getByText(t(NAV, 'toast.connected', { name })).first();
// DBE016 có tham số database/host/port; chỉ so phần chữ cố định trước "[" để không phụ thuộc cách FE in tham số.
const DBE016_PREFIX = t(MSG, 'db.DBE016').split('[')[0].trim();
const connectError = (page: Page) => page.getByText(DBE016_PREFIX).first();
// Nút PlugZap ở thanh nút SQL (aria-label = tooltip). Thanh nút nằm trước danh sách hồ sơ trong DOM nên lấy phần tử đầu.
const plugZap = (page: Page) => page.getByRole('button', { name: t(NAV, 'tooltip.connect'), exact: true }).first();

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

async function openConnectModal(page: Page) {
  await waitProfiles(page);
  await plugZap(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(t(MODAL, 'title.connect'), { exact: true })).toBeVisible();
  return dialog;
}

async function chooseType(page: Page, dialog: Locator, kind: string) {
  await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
}

/** Điền form PostgreSQL của test-env (database để trống: dùng `postgres`). */
async function fillPostgres(page: Page, dialog: Locator, name: string, password: string) {
  await chooseType(page, dialog, 'postgresql');
  await textbox(dialog, 'name').fill(name);
  await textbox(dialog, 'host').fill(DB_HOST);
  await textbox(dialog, 'port').fill(POSTGRES.port);
  await textbox(dialog, 'username').fill(POSTGRES.user);
  await passwordBox(dialog).fill(password);
}

/** Nút mở/đóng cây chỉ có khi hồ sơ đang kết nối. */
const treeToggle = (page: Page, name: string) =>
  card(page, name)
    .getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })
    .or(card(page, name).getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));

const menuItem = (page: Page, key: string) =>
  page.getByRole('menuitem', { name: t(NAV, `contextMenu.${key}`), exact: true });

/**
 * Mở menu chuột phải và chờ menu hiện (mục Delete luôn có) rồi mới hỏi mục Disconnect.
 * `isVisible()` không chờ, gọi ngay sau right-click sẽ trả false khi menu chưa kịp render.
 */
async function openMenu(page: Page, target: Locator) {
  await target.click({ button: 'right' });
  await menuItem(page, 'delete').waitFor({ state: 'visible', timeout: 10_000 });
  return menuItem(page, 'disconnect');
}

async function disconnect(page: Page, name: string) {
  const item = await openMenu(page, card(page, name));
  if (await item.isVisible()) await item.click();
  else await page.keyboard.press('Escape');
  await expect(treeToggle(page, name)).toHaveCount(0, { timeout: 15_000 });
}

/**
 * Xoá hồ sơ theo tên nếu có. Hồ sơ đang kết nối thì ngắt trước: Delete trên hồ sơ đang kết nối
 * hiện 2 confirm liên tiếp (ngắt C000003 rồi xoá C000002), nên luôn ngắt riêng để chỉ còn 1 confirm.
 */
async function deleteProfile(page: Page, name: string) {
  const c = card(page, name);
  while ((await c.count()) > 0) {
    const one = c.first();
    const item = await openMenu(page, one);
    if (await item.isVisible()) {
      await item.click();
      await expect(menuItem(page, 'delete')).toBeHidden();
      await expect(one.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })).toHaveCount(0, {
        timeout: 15_000,
      });
      await expect(one.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true })).toHaveCount(0);
      await openMenu(page, one);
    }
    const before = await c.count();
    await menuItem(page, 'delete').click();
    await button(page, 'common', 'button.OK').click();
    await expect(c).toHaveCount(before - 1);
  }
}

function freshSqliteFile() {
  rmSync(SQLITE_FILE, { force: true });
  const db = new DatabaseSync(SQLITE_FILE);
  db.exec("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items VALUES (1, 'one');");
  db.close();
}

test.describe.configure({ mode: 'serial' });
test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('modal Connect (F17, F18)', () => {
  test('VF-SCM-01 nút PlugZap mở modal Connect: Save password bỏ tick, Test connection + Connect; SQLite không có Save password', async ({
    page,
  }) => {
    const dialog = await openConnectModal(page);
    await expect(page.getByText(t(NAV, 'toast.noBackend'))).toHaveCount(0);
    await expect(savePassword(dialog)).toBeVisible();
    await expect(savePassword(dialog)).not.toBeChecked();
    await expect(button(dialog, 'common', 'button.cancel')).toBeVisible();
    await expect(testButton(dialog)).toBeVisible();
    await expect(connectButton(dialog)).toBeVisible();
    await expect(button(dialog, MODAL, 'form.button.create')).toHaveCount(0);
    await shot(page, 'VF-SCM-01', [
      { target: plugZap(page), text: '1. Nhấp nút Connect (PlugZap) trên thanh SQL', place: 'right' },
      { target: savePassword(dialog), text: '2. "Save password" hiện, chưa tick (Q17)', place: 'right' },
      {
        target: testButton(dialog).or(connectButton(dialog)),
        text: '3. Footer có Test connection và Connect',
        place: 'top',
      },
    ]);

    await chooseType(page, dialog, 'sqlite');
    await expect(savePassword(dialog)).toHaveCount(0);
    await expect(textbox(dialog, 'filePath')).toBeVisible();
    await shot(page, 'VF-SCM-01-sqlite', [
      {
        target: textbox(dialog, 'filePath'),
        text: '4. Chọn SQLite: chỉ có ô file, không có "Save password"',
        place: 'top',
      },
    ]);
    await button(dialog, 'common', 'button.cancel').click();
    await expect(dialog).toBeHidden();
  });

  test.describe('PostgreSQL test-env (B7, F16, F17, F18)', () => {
    let blocked: string | null = null;
    test.beforeAll(() => {
      blocked = health(POSTGRES.container);
    });
    test.beforeEach(() => {
      test.skip(blocked !== null, blocked ?? '');
      test.setTimeout(120_000);
    });

    test('VF-SCM-02 Test connection: sai mật khẩu báo DBE016, đúng thì toast thành công, không thêm hồ sơ', async ({
      page,
    }) => {
      await waitProfiles(page);
      await deleteProfile(page, PG_PROFILE);
      const dialog = await openConnectModal(page);
      await fillPostgres(page, dialog, PG_PROFILE, WRONG_PASSWORD);
      await testButton(dialog).click();
      await expect(connectError(page)).toBeVisible({ timeout: 30_000 });
      await expect(dialog).toBeVisible();
      await shot(page, 'VF-SCM-02-wrong', [
        { target: testButton(dialog), text: '1. Mật khẩu sai, nhấp "Test connection"', place: 'top' },
        { target: connectError(page), text: '2. Báo lỗi DBE016, modal vẫn mở', place: 'left' },
      ]);

      await passwordBox(dialog).fill(DB_PASSWORD);
      await testButton(dialog).click();
      const ok = page.getByText(t(MODAL, 'toast.testSucceeded'), { exact: true }).first();
      await expect(ok).toBeVisible({ timeout: 30_000 });
      await expect(dialog).toBeVisible();
      await shot(page, 'VF-SCM-02', [
        { target: testButton(dialog), text: '3. Mật khẩu đúng, nhấp "Test connection"', place: 'top' },
        { target: ok, text: '4. Toast "Connection test succeeded.", modal vẫn mở', place: 'left' },
      ]);
      await button(dialog, 'common', 'button.cancel').click();
      await expect(dialog).toBeHidden();
      await expect(card(page, PG_PROFILE)).toHaveCount(0);
    });

    test('VF-SCM-03 Connect: sai mật khẩu không tạo hồ sơ; đúng mật khẩu, không tick Save password thì tạo hồ sơ đang kết nối', async ({
      page,
    }) => {
      await waitProfiles(page);
      await deleteProfile(page, PG_PROFILE);
      const dialog = await openConnectModal(page);
      await fillPostgres(page, dialog, PG_PROFILE, WRONG_PASSWORD);
      await connectButton(dialog).click();
      await expect(connectError(page)).toBeVisible({ timeout: 30_000 });
      await expect(dialog).toBeVisible();
      await expect(card(page, PG_PROFILE)).toHaveCount(0);
      await shot(page, 'VF-SCM-03-wrong', [
        { target: connectButton(dialog), text: '1. Mật khẩu sai, nhấp "Connect"', place: 'top' },
        { target: connectError(page), text: '2. Báo lỗi DBE016, modal mở, danh sách không thêm hồ sơ', place: 'left' },
      ]);

      await passwordBox(dialog).fill(DB_PASSWORD);
      await expect(savePassword(dialog)).not.toBeChecked();
      await connectButton(dialog).click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });
      await expect(toastConnected(page, PG_PROFILE)).toBeVisible();
      await expect(card(page, PG_PROFILE)).toHaveCount(1);
      await expect(treeToggle(page, PG_PROFILE)).toBeVisible({ timeout: 30_000 });
      await shot(page, 'VF-SCM-03', [
        {
          target: toastConnected(page, PG_PROFILE),
          text: '3. Đúng mật khẩu, không tick Save password: toast "Connected to …"',
          place: 'left',
        },
        { target: card(page, PG_PROFILE), text: '4. Hồ sơ mới trong danh sách, đang kết nối', place: 'right' },
      ]);
      // Ngắt ở backend ngay trên page này (store FE còn biết isConnected). Page mới của VF-SCM-04 không biết
      // kết nối cũ, nên nếu để lại thì Connect ở VF-SCM-04 rơi vào nhánh "đã kết nối" và không lưu mật khẩu.
      await disconnect(page, PG_PROFILE);
    });

    test('VF-SCM-04 hồ sơ chưa lưu mật khẩu: double click mở modal điền sẵn; tick Save password thì lần sau kết nối thẳng', async ({
      page,
    }) => {
      await waitProfiles(page);
      test.skip((await card(page, PG_PROFILE).count()) === 0, `cần hồ sơ ${PG_PROFILE} do VF-SCM-03 tạo`);
      // Backend đã ngắt ở cuối VF-SCM-03; dòng dưới chỉ phòng khi store FE vẫn báo đang kết nối.
      if ((await treeToggle(page, PG_PROFILE).count()) > 0) await disconnect(page, PG_PROFILE);

      await card(page, PG_PROFILE).dblclick();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(t(MODAL, 'title.connect'), { exact: true })).toBeVisible();
      await expect(textbox(dialog, 'name')).toHaveValue(PG_PROFILE);
      await expect(textbox(dialog, 'host')).toHaveValue(DB_HOST);
      await expect(textbox(dialog, 'port')).toHaveValue(POSTGRES.port);
      await expect(textbox(dialog, 'username')).toHaveValue(POSTGRES.user);
      for (const key of ['name', 'host', 'port', 'username', 'database']) {
        await expect(textbox(dialog, key), `ô ${key} phải bị khoá`).toBeDisabled();
      }
      await expect(dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') })).toBeDisabled();
      await expect(passwordBox(dialog)).toBeEnabled();
      await expect(passwordBox(dialog)).toHaveValue('');
      await expect(savePassword(dialog)).toBeEnabled();
      await expect(savePassword(dialog)).not.toBeChecked();

      await passwordBox(dialog).fill(DB_PASSWORD);
      await savePassword(dialog).check();
      await shot(page, 'VF-SCM-04-modal', [
        {
          target: textbox(dialog, 'host'),
          text: '1. Double click hồ sơ: modal Connect điền sẵn, ô cấu hình bị khoá',
          place: 'right',
        },
        { target: passwordBox(dialog), text: '2. Chỉ nhập mật khẩu', place: 'right' },
        { target: savePassword(dialog), text: '3. Tick "Save password", rồi nhấp Connect', place: 'right' },
      ]);
      await connectButton(dialog).click();
      await expect(dialog).toBeHidden({ timeout: 30_000 });
      await expect(toastConnected(page, PG_PROFILE)).toBeVisible();
      await expect(treeToggle(page, PG_PROFILE)).toBeVisible({ timeout: 30_000 });
      await expect(card(page, PG_PROFILE)).toHaveCount(1);

      // Mật khẩu đã lưu: lần sau Connect từ danh sách kết nối thẳng, không mở modal.
      await disconnect(page, PG_PROFILE);
      await card(page, PG_PROFILE).dblclick();
      await expect(treeToggle(page, PG_PROFILE)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await shot(page, 'VF-SCM-04', [
        {
          target: card(page, PG_PROFILE),
          text: '4. Ngắt rồi double click lại: kết nối thẳng, không mở modal',
          place: 'right',
        },
      ]);
      // Ngắt trước khi xoá để chỉ có 1 confirm (xoá hồ sơ đang kết nối hiện thêm confirm ngắt kết nối).
      await disconnect(page, PG_PROFILE);
      await deleteProfile(page, PG_PROFILE);
    });
  });

  test('VF-SCM-05 SQLite: Connect bằng file từ modal, không có Save password; trong danh sách kết nối thẳng như cũ', async ({
    page,
  }) => {
    freshSqliteFile();
    await waitProfiles(page);
    await deleteProfile(page, SQLITE_PROFILE);
    const dialog = await openConnectModal(page);
    await chooseType(page, dialog, 'sqlite');
    await textbox(dialog, 'name').fill(SQLITE_PROFILE);
    await textbox(dialog, 'filePath').fill(SQLITE_FILE);
    await expect(savePassword(dialog)).toHaveCount(0);
    await shot(page, 'VF-SCM-05-modal', [
      {
        target: textbox(dialog, 'filePath'),
        text: '1. Chọn SQLite, nhập file; không có "Save password"',
        place: 'top',
      },
      { target: connectButton(dialog), text: '2. Nhấp Connect', place: 'top' },
    ]);
    await connectButton(dialog).click();
    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect(toastConnected(page, SQLITE_PROFILE)).toBeVisible();
    await expect(treeToggle(page, SQLITE_PROFILE)).toBeVisible({ timeout: 30_000 });

    await disconnect(page, SQLITE_PROFILE);
    await card(page, SQLITE_PROFILE).dblclick();
    await expect(treeToggle(page, SQLITE_PROFILE)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await shot(page, 'VF-SCM-05', [
      {
        target: card(page, SQLITE_PROFILE),
        text: '3. Ngắt rồi double click: SQLite kết nối thẳng, không mở modal',
        place: 'right',
      },
    ]);
    await disconnect(page, SQLITE_PROFILE);
    await deleteProfile(page, SQLITE_PROFILE);
  });

  test('VF-SCM-06 hồi quy Create/Edit: không có Save password, không có Test connection', async ({ page }) => {
    freshSqliteFile();
    await waitProfiles(page);
    await deleteProfile(page, CREATE_PROFILE);
    await button(page, NAV, 'tooltip.createProfile').click();
    const create = page.getByRole('dialog');
    await expect(create.getByText(t(MODAL, 'title.create'), { exact: true })).toBeVisible();
    await expect(savePassword(create)).toHaveCount(0);
    await expect(testButton(create)).toHaveCount(0);
    await expect(connectButton(create)).toHaveCount(0);
    await shot(page, 'VF-SCM-06-create', [
      {
        target: button(create, MODAL, 'form.button.create'),
        text: '1. Create: chỉ Cancel/Create, không Save password, không Test connection',
        place: 'top',
      },
    ]);
    await chooseType(page, create, 'sqlite');
    await textbox(create, 'name').fill(CREATE_PROFILE);
    await textbox(create, 'filePath').fill(SQLITE_FILE);
    await button(create, MODAL, 'form.button.create').click();
    await expect(create).toBeHidden();
    await expect(page.getByText(t(MODAL, 'toast.created', { name: CREATE_PROFILE })).first()).toBeVisible();
    // Create không kết nối.
    await expect(treeToggle(page, CREATE_PROFILE)).toHaveCount(0);

    await openMenu(page, card(page, CREATE_PROFILE));
    await menuItem(page, 'edit').click();
    const edit = page.getByRole('dialog');
    await expect(edit.getByText(t(MODAL, 'title.edit'), { exact: true })).toBeVisible();
    await chooseType(page, edit, 'postgresql');
    await expect(savePassword(edit)).toHaveCount(0);
    await expect(testButton(edit)).toHaveCount(0);
    await expect(connectButton(edit)).toHaveCount(0);
    await expect(button(edit, MODAL, 'form.button.edit')).toBeVisible();
    await shot(page, 'VF-SCM-06', [
      {
        target: button(edit, MODAL, 'form.button.edit'),
        text: '2. Edit (đổi sang PostgreSQL): không Save password, không Test connection',
        place: 'top',
      },
    ]);
    await button(edit, 'common', 'button.cancel').click();
    await expect(edit).toBeHidden();
    await deleteProfile(page, CREATE_PROFILE);
  });

  test('VF-SCM-07 modal Connect không tràn ngang ở 3 cỡ giao diện', async ({ page }) => {
    for (const size of ['small', 'medium', 'large'] as const) {
      await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
      await page.reload();
      const dialog = await openConnectModal(page);
      const overflow = await dialog.evaluate(el => {
        const body = el.querySelector<HTMLElement>('.mantine-Modal-body') ?? el;
        return body.scrollWidth - body.clientWidth;
      });
      expect(overflow, `modal tràn ngang ở cỡ ${size}`).toBeLessThanOrEqual(0);
      const frame = await dialog.boundingBox();
      for (const b of [button(dialog, 'common', 'button.cancel'), testButton(dialog), connectButton(dialog)]) {
        const box = await b.boundingBox();
        expect(
          frame && box && box.x >= frame.x - 1 && box.x + box.width <= frame.x + frame.width + 1,
          `nút footer ra ngoài modal ở cỡ ${size}`
        ).toBe(true);
      }
      await shot(page, `VF-SCM-07-${size}`, [
        {
          target: testButton(dialog).or(connectButton(dialog)),
          text: `1. Cỡ ${size}: footer nằm gọn trong modal`,
          place: 'top',
        },
        { target: savePassword(dialog), text: '2. Ô "Save password" không tràn', place: 'right' },
      ]);
      await button(dialog, 'common', 'button.cancel').click();
      await expect(dialog).toBeHidden();
    }
  });

  test('VF-SCM-08 khung thấp: modal Connect PostgreSQL chỉ cuộn body, header và footer cố định trong khung nhìn', async ({
    page,
  }) => {
    const LOW = { width: 1280, height: 500 };
    // Cỡ large là trường hợp xấu nhất (form cao nhất).
    await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size: 'large' });
    await page.reload();
    await page.setViewportSize(LOW);
    const dialog = await openConnectModal(page);
    await chooseType(page, dialog, 'postgresql');
    const title = dialog.getByText(t(MODAL, 'title.connect'), { exact: true });
    const body = dialog.locator('.mantine-Modal-body');
    const footer = [button(dialog, 'common', 'button.cancel'), testButton(dialog), connectButton(dialog)];

    /** Nút footer nằm trọn trong khung nhìn thấp. */
    const expectFooterInView = async (step: string) => {
      for (const b of footer) {
        const box = await b.boundingBox();
        expect(box && box.y >= 0 && box.y + box.height <= LOW.height, `nút footer ra ngoài khung nhìn (${step})`).toBe(
          true
        );
      }
    };

    // Body phải tự cuộn (form PostgreSQL cao hơn chỗ trống), còn khung modal (role dialog) không cuộn.
    const bodyOverflow = await body.evaluate(el => el.scrollHeight - el.clientHeight);
    expect(bodyOverflow, 'body phải có thanh cuộn ở khung 1280x500').toBeGreaterThan(0);
    expect(
      await dialog.evaluate(el => el.scrollHeight - el.clientHeight),
      'khung modal không được cuộn'
    ).toBeLessThanOrEqual(1);
    await expectFooterInView('trước khi cuộn');
    const titleBefore = await title.boundingBox();

    await body.evaluate(el => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await body.evaluate(el => el.scrollTop), 'body phải cuộn được').toBeGreaterThan(0);
    const titleAfter = await title.boundingBox();
    expect(
      titleBefore && titleAfter && Math.abs(titleAfter.y - titleBefore.y) <= 1 && titleAfter.y >= 0,
      'header phải đứng yên khi body cuộn'
    ).toBe(true);
    await expectFooterInView('sau khi cuộn hết body');

    await shot(page, 'VF-SCM-08', [
      { target: title, text: '1. Khung 1280x500, cỡ large: header đứng yên', place: 'right' },
      { target: body, text: '2. Chỉ body cuộn (đã cuộn xuống cuối)', place: 'left' },
      { target: testButton(dialog).or(connectButton(dialog)), text: '3. Footer luôn trong khung nhìn', place: 'top' },
    ]);
    // Ảnh các case khác chụp ở 1920x1080 (testing.md mục Verify Playwright): đặt lại ngay sau ảnh khung thấp.
    await page.setViewportSize({ width: 1920, height: 1080 });

    await button(dialog, 'common', 'button.cancel').click();
    await expect(dialog).toBeHidden();
  });
});
