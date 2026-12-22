// Verify sprint-22, branch SP-22/design_base. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/design_base node_modules/.bin/playwright test
import { mkdirSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { annotatedShot, expect, switchMode, t, test } from '../../../../frontend/e2e/fixtures.ts';
import { dropBucket, hasS3, s3Env, seedBucket } from '../../../../frontend/e2e/s3.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;
type Scope = Page | Locator;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const RUN = Date.now().toString(36);
const S3_PROFILE = `VF DSB ${RUN}`;
const DB_PROFILE = `VF DSB DB ${RUN}`;
const S3_BUCKET = `zz-vf-dsb-${RUN}`;
const OBJECT_KEY = 'layout.txt';
const SEEDED_BUCKETS = new Set<string>();
const COMMON = 'common';
const SETTING = 'components/modals/settingModal';
const CONNECTIONS = 'pages/s3/connectionProfiles';
const CONNECT = 'pages/s3/modals/connectModal';
const S3_INPUTS = 'pages/s3/components/inputs';
const TAB = 'pages/s3/tabLayout';
const BUCKET = 'pages/s3/bucket/page';
const OBJECT = 'pages/s3/object/page';
const DELETE_BUCKET = 'pages/s3/modals/deleteBucketModal';
const DELETE_CONFIRM = 'pages/s3/modals/deleteConfirmModal';
const HISTORY = 'pages/s3/modals/historyModal';
const MFA = 'pages/s3/modals/credentialExpiring';
const SQL_NAV = 'pages/sql/sqlNavbar';
const DB_MODAL = 'pages/sql/modals/dbProfileModal';
const TABLE = 'pages/sql/tableStructure';
const SETTINGS_CANCELS = [
  { namespace: COMMON, key: 'button.cancel' },
  { namespace: SETTING, key: 'button.cancel' },
  { namespace: SETTING, key: 'unsaved.button.back' },
] as const;

const button = (scope: Scope, namespace: string, key: string, lang = 'en') =>
  scope.getByRole('button', { name: t(namespace, key, {}, lang), exact: true });

const dialog = (page: Page) => page.getByRole('dialog').last();

// Nút xác nhận có nhãn "Delete (n)"; neo đầu chuỗi để không khớp tiêu đề hay nút khác.
const deleteConfirmButton = (scope: Scope) =>
  scope.getByRole('button', { name: new RegExp(`^${t(DELETE_CONFIRM, 'delete')} \\(\\d+\\)$`) });

const shot = (page: Page, id: string, target: Locator, text: string) =>
  annotatedShot(page, join(OUT, `${id}.png`), [{ target, text: `1. ${text}` }]);

const setSize = async (scope: Scope, index: number, lang = 'en') => {
  const slider = scope.getByRole('slider', { name: t(SETTING, 'label.size', {}, lang) });
  await slider.press('Home');
  for (let i = 0; i < index; i += 1) await slider.press('ArrowRight');
};

const dangerColors = (page: Page) =>
  page.evaluate(() =>
    ['--ds-danger', '--mantine-color-red-filled', '--mantine-color-red-6'].flatMap(token => {
      const probe = document.createElement('span');
      probe.style.setProperty('color', `var(${token})`);
      if (!probe.style.color) return [];
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color ? [color] : [];
    })
  );

const expectOutlinedNotRed = async (page: Page, action: Locator, dialogBox: Locator, checkLeft: boolean) => {
  await expect(action).toBeVisible();
  const [style, colors, actionBox, modalBox] = await Promise.all([
    action.evaluate(el => {
      const css = getComputedStyle(el);
      return {
        borderWidth: Number.parseFloat(css.borderWidth),
        borderStyle: css.borderStyle,
        color: css.color,
        background: css.backgroundColor,
        border: css.borderColor,
      };
    }),
    dangerColors(page),
    action.boundingBox(),
    dialogBox.boundingBox(),
  ]);
  expect(style.borderWidth).toBeGreaterThan(0);
  expect(style.borderStyle).not.toBe('none');
  expect(colors).not.toContain(style.color);
  expect(colors).not.toContain(style.background);
  expect(colors).not.toContain(style.border);
  if (checkLeft && actionBox && modalBox) {
    expect(actionBox.x + actionBox.width / 2).toBeLessThan(modalBox.x + modalBox.width / 2);
  }
};

const findCancelOrBack = async (scope: Scope) => {
  for (const candidate of SETTINGS_CANCELS) {
    const action = button(scope, candidate.namespace, candidate.key);
    if (await action.count()) return action;
  }
  return undefined;
};

const inspectModal = async (
  page: Page,
  id: string,
  label: string,
  options: { cancel?: Locator; close?: Locator; cancelIsLeft?: boolean } = {}
) => {
  const current = dialog(page);
  await expect(current).toBeVisible();
  const noOverflow = await current.evaluate(el => el.scrollWidth <= el.clientWidth);
  expect(noOverflow, `${id}: modal không được cuộn ngang`).toBe(true);
  if (options.cancel) await expectOutlinedNotRed(page, options.cancel, current, options.cancelIsLeft ?? true);
  if (options.close) await expectOutlinedNotRed(page, options.close, current, false);
  await shot(page, id, current, `Kiểm tra bố cục ${label}`);
  return current;
};

const closeWith = async (page: Page, current: Locator, action?: Locator) => {
  if (action) await action.click();
  else await page.keyboard.press('Escape');
  await expect(current).toBeHidden();
};

const readDbEnv = () => {
  const path = join(HERE, '..', '..', '..', '..', 'test-env', 'db', 'db.env');
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter(line => /^[A-Z0-9_]+=/.test(line))
      .map(line => {
        const split = line.indexOf('=');
        return [line.slice(0, split), line.slice(split + 1)];
      })
  );
};

const DB_ENV = readDbEnv();
const DB_HOST = process.env.E2E_DB_HOST ?? process.env.DB_HOST ?? DB_ENV.DB_HOST ?? '127.0.0.1';
const DB_PORT = Number(process.env.E2E_MYSQL_PORT ?? process.env.MYSQL_PORT ?? DB_ENV.MYSQL_PORT ?? '10030');
const DB_USER = process.env.E2E_MYSQL_USER ?? process.env.MYSQL_USER ?? DB_ENV.MYSQL_USER ?? 'root';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? process.env.DB_PASSWORD ?? DB_ENV.DB_PASSWORD ?? '';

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
    socket.once('close', () => clearTimeout(timer));
  });

const createS3Profile = async (page: Page, name: string) => {
  await button(page, CONNECTIONS, 'tooltip.createProfile').click();
  const current = dialog(page);
  await page.getByText('MinIO', { exact: true }).click();
  await current.getByLabel(t(CONNECT, 'form.label.name'), { exact: true }).fill(name);
  await current.getByRole('textbox', { name: t(CONNECT, 'form.label.endpoint'), exact: false }).fill(s3Env.endpoint);
  const authType = current.getByRole('combobox', { name: t(CONNECT, 'form.label.authType') });
  await authType.click();
  await page.getByRole('option', { name: t(CONNECT, 'authType.static.label'), exact: true }).click();
  await current.getByRole('button', { name: t(S3_INPUTS, 'regionCombobox.label'), exact: false }).click();
  await page
    .getByRole('option')
    .filter({ hasText: `[${s3Env.region}]` })
    .click();
  await current.getByRole('textbox', { name: t(CONNECT, 'form.label.accessKey'), exact: false }).fill(s3Env.accessKey);
  await current.getByLabel(t(CONNECT, 'form.label.secretKey'), { exact: true }).fill(s3Env.secretKey);
  await current.getByRole('checkbox', { name: t(CONNECT, 'form.label.savePassword') }).check();
  await button(current, CONNECT, 'form.button.createProfile').click();
  await expect(current).toBeHidden();
};

const s3ProfileCard = (page: Page, name: string) =>
  page.locator('[data-profile-key]').filter({ has: page.getByText(name, { exact: true }) });

const dbProfileCard = (page: Page, name: string) =>
  page.locator('[data-profile-key]').filter({ has: page.getByText(name, { exact: true }) });

const connectS3Profile = async (page: Page, profileName: string, bucketName: string) => {
  const profileCard = s3ProfileCard(page, profileName);
  await expect(profileCard).toHaveCount(1);
  await profileCard.dblclick();
  const connectButton = page.getByRole('main').getByRole('button', { name: t(TAB, 'tooltip.connect'), exact: true });
  const tabActionGroup = connectButton.locator('..').locator('..');
  const profilePicker = tabActionGroup.locator('button[aria-haspopup="listbox"]');
  await expect(profilePicker).toHaveCount(1);
  await profilePicker.click();
  await page.getByPlaceholder(t(TAB, 'search.placeholderProfile'), { exact: true }).fill(profileName);
  await page.getByRole('option', { name: profileName, exact: true }).click();
  await expect(profilePicker).toContainText(profileName);
  await expect(page.getByText(bucketName, { exact: true })).toBeVisible();
};

const createDbProfile = async (page: Page, name: string) => {
  await switchMode(page, 'sql');
  await button(page, SQL_NAV, 'tooltip.createProfile').click();
  const current = dialog(page);
  const type = current.getByRole('combobox', { name: t(DB_MODAL, 'form.label.dbType') });
  await type.click();
  await page.getByRole('option', { name: t(DB_MODAL, 'form.dbType.mysql'), exact: true }).click();
  await current.getByLabel(t(DB_MODAL, 'form.label.name'), { exact: false }).fill(name);
  await current.getByLabel(t(DB_MODAL, 'form.label.host'), { exact: false }).fill(DB_HOST);
  await current.getByLabel(t(DB_MODAL, 'form.label.port'), { exact: false }).fill(String(DB_PORT));
  await current.getByLabel(t(DB_MODAL, 'form.label.database'), { exact: true }).fill('demo');
  await current.getByLabel(t(DB_MODAL, 'form.label.username'), { exact: false }).fill(DB_USER);
  await current.getByLabel(t(DB_MODAL, 'form.label.password'), { exact: true }).fill(DB_PASSWORD);
  await button(current, DB_MODAL, 'form.button.create').click();
  await expect(current).toBeHidden();
  const profileCard = dbProfileCard(page, name);
  await expect(profileCard).toHaveCount(1);
  await profileCard.dblclick();
  const expandTree = profileCard.getByRole('button', { name: t(SQL_NAV, 'tree.expand'), exact: true });
  await expect(expandTree).toBeVisible();
  await expandTree.click();
  // Thẻ và hàng cây là các div ngang cấp trong cùng danh sách ảo (DbProfiles.tsx): thẻ -> div bọc -> danh sách.
  const profileKey = await profileCard.getAttribute('data-profile-key');
  expect(profileKey).toBeTruthy();
  const treeList = profileCard.locator('xpath=../..');
  const database = treeList.locator(`[data-profile-key="${profileKey}"][data-database="demo"]`);
  const tables = treeList.getByText(t(SQL_NAV, 'tree.tables'), { exact: true });
  const orders = treeList.getByText('orders', { exact: true });
  await expect(database).toBeVisible();
  // Double-click lần đầu chỉ mở database (DbTreeRow); khi đã ready, double-click tiếp mới bung nhánh.
  await expect(async () => {
    if (!(await tables.isVisible())) await database.dblclick();
    await expect(tables).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect(async () => {
    if (!(await orders.isVisible())) await tables.dblclick();
    await expect(orders).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await orders.dblclick();
  // Cột seed của orders: id(0), customer_id(1), status(2), ordered_at(3), total(4).
  await expect(page.locator('[data-row="0"] [data-col="3"]')).toBeVisible();
};

const openBucket = async (page: Page, name: string) => {
  await page.getByText(name, { exact: true }).click();
  await expect(page.getByText(OBJECT_KEY, { exact: true })).toBeVisible();
};

// Chỉ chọn checkbox của hàng object cần xoá (div trong cùng chứa cả tên object lẫn checkbox).
const selectObject = async (page: Page, key: string) => {
  const row = page
    .locator('div')
    .filter({ has: page.getByText(key, { exact: true }) })
    .filter({ has: page.getByRole('checkbox') })
    .last();
  await row.getByRole('checkbox').check();
};

const openBucketMenu = async (page: Page, actionName: string) => {
  await page
    .getByRole('button', { name: t(BUCKET, 'tooltip.moreActions'), exact: true })
    .last()
    .click();
  await page.getByRole('menuitem', { name: actionName, exact: true }).click();
};

const openS3ProfileMenu = async (page: Page, name: string, action: string) => {
  const profileCard = s3ProfileCard(page, name);
  await expect(profileCard).toHaveCount(1);
  await profileCard.click({ button: 'right' });
  await page.getByRole('menuitem', { name: action, exact: true }).click();
};

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));
test.afterAll(async () => {
  if (hasS3) {
    await Promise.all([...SEEDED_BUCKETS].map(bucket => dropBucket(bucket, [OBJECT_KEY])));
  }
});

test.describe.configure({ mode: 'serial' });

test('VF-DSB-01 thanh tiêu đề giữ màu theo theme và nút đóng đỏ khi rê chuột', async ({ page }) => {
  const banner = page.getByRole('banner');
  const close = button(banner, COMMON, 'window.close');
  const variants = [t(SETTING, 'option.theme.light'), t(SETTING, 'option.theme.dark')] as const;
  const sizes = [
    ['nhỏ', 0],
    ['vừa', 1],
    ['lớn', 2],
  ] as const;
  let image = 1;

  for (const themeName of variants) {
    for (const [sizeName, index] of sizes) {
      await button(page, SETTING, 'title').click();
      const settings = dialog(page);
      const themePicker = settings.getByRole('combobox', { name: t(SETTING, 'label.theme') });
      await themePicker.click();
      await page.getByRole('option', { name: themeName, exact: true }).click();
      await setSize(settings, index);
      await button(settings, SETTING, 'button.apply').click();

      const nav = banner.locator('div').first();
      await expect(nav).toHaveCSS('background-color', 'rgb(0, 0, 0)');
      await expect(banner.getByText(t(COMMON, 'appName'), { exact: true })).toHaveCSS('color', 'rgb(255, 255, 255)');
      await closeWith(page, settings, button(settings, COMMON, 'button.close'));
      await close.hover();
      const [actual, expected] = await Promise.all([
        close.evaluate(el => getComputedStyle(el).backgroundColor),
        page.evaluate(() => {
          const probe = document.createElement('span');
          probe.style.backgroundColor = 'var(--mantine-color-red-filled)';
          document.body.append(probe);
          const color = getComputedStyle(probe).backgroundColor;
          probe.remove();
          return color;
        }),
      ]);
      expect(actual).toBe(expected);
      await page.mouse.move(0, 0);
      await shot(
        page,
        `VF-DSB-01-${String(image).padStart(2, '0')}`,
        close,
        `Thanh tiêu đề ${themeName}, cỡ ${sizeName}`
      );
      image += 1;
    }
  }
});

test('VF-DSB-03 nút lịch sử chỉ xuất hiện ở chế độ S3', async ({ page }) => {
  const history = button(page, HISTORY, 'title');
  await expect(history).toBeVisible();
  await shot(page, 'VF-DSB-03-01', page.getByRole('banner'), 'Thanh điều hướng ở chế độ S3');

  await switchMode(page, 'sql');
  await expect(history).toHaveCount(0);
  const settings = button(page, SETTING, 'title');
  const minimise = button(page, COMMON, 'window.minimise');
  const [settingsBox, minimiseBox] = await Promise.all([settings.boundingBox(), minimise.boundingBox()]);
  expect(settingsBox).not.toBeNull();
  expect(minimiseBox).not.toBeNull();
  expect(minimiseBox!.x - (settingsBox!.x + settingsBox!.width)).toBeLessThanOrEqual(64);
  await shot(page, 'VF-DSB-03-02', page.getByRole('banner'), 'SQL без nút lịch sử, Settings nằm sát nút cửa sổ');

  await switchMode(page, 's3');
  await expect(history).toBeVisible();
});

test('VF-DSB-04 hộp thoại cài đặt chưa lưu không chồng tiêu đề và nút đóng', async ({ page }) => {
  await button(page, SETTING, 'title').click();
  let settings = dialog(page);
  await settings.getByRole('combobox', { name: t(SETTING, 'label.language') }).click();
  await page.getByRole('option', { name: 'Tiếng Việt', exact: true }).click();
  await button(settings, SETTING, 'button.save', 'vi').click();
  await expect(settings).toBeHidden();

  const sizes = [
    ['nhỏ', 0],
    ['vừa', 1],
    ['lớn', 2],
  ] as const;
  for (const [sizeName, index] of sizes) {
    await button(page, SETTING, 'title', 'vi').click();
    settings = dialog(page);
    await setSize(settings, index, 'vi');
    await button(settings, SETTING, 'button.apply', 'vi').click();
    const themePicker = settings.getByRole('combobox', { name: t(SETTING, 'label.theme', {}, 'vi') });
    await themePicker.click();
    await page.getByRole('option', { name: t(SETTING, 'option.theme.dark', {}, 'vi'), exact: true }).click();
    await button(settings, COMMON, 'window.close', 'vi').click();

    const unsaved = dialog(page);
    const heading = unsaved.getByRole('heading', { name: t(SETTING, 'unsaved.title', {}, 'vi') });
    const close = button(unsaved, COMMON, 'button.close', 'vi');
    const icon = unsaved.locator('svg').first();
    await expect(heading).toBeVisible();
    await expect(icon).toBeVisible();
    const [headingBox, iconBox, closeBox] = await Promise.all([
      heading.boundingBox(),
      icon.boundingBox(),
      close.boundingBox(),
    ]);
    expect(headingBox).not.toBeNull();
    expect(iconBox).not.toBeNull();
    expect(closeBox).not.toBeNull();
    expect(Math.abs(iconBox!.y + iconBox!.height / 2 - (headingBox!.y + headingBox!.height / 2))).toBeLessThanOrEqual(
      12
    );
    expect(headingBox!.x + headingBox!.width).toBeLessThan(closeBox!.x);
    await shot(page, `VF-DSB-04-0${index + 1}`, unsaved, `Cài đặt chưa được lưu, cỡ ${sizeName}`);
    await button(unsaved, SETTING, 'unsaved.button.discard', 'vi').click();
    await expect(unsaved).toBeHidden();
  }
});

test('VF-DSB-05 15 modal UI không cuộn ngang và dùng footer đúng vị trí', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  test.skip(!(await tcpAvailable(DB_HOST, DB_PORT)), 'BLOCKED: cần Docker profile db và MySQL seed test-env.');

  SEEDED_BUCKETS.add(S3_BUCKET);
  await seedBucket(S3_BUCKET, { [OBJECT_KEY]: 'S3Browser modal layout fixture' });
  await createS3Profile(page, S3_PROFILE);
  await switchMode(page, 's3');
  await connectS3Profile(page, S3_PROFILE, S3_BUCKET);

  // 01 ConfirmModal — xoá profile thử nghiệm rồi huỷ để giữ fixture cho các route tiếp theo.
  await openS3ProfileMenu(page, S3_PROFILE, t(CONNECTIONS, 'contextMenu.delete'));
  let current = dialog(page);
  let cancel: Locator | undefined = button(current, COMMON, 'button.cancel');
  await inspectModal(page, 'VF-DSB-05-01', 'ConfirmModal', { cancel });
  await closeWith(page, current, cancel);

  // 02 DateTimePickerModal — mở từ ô ordered_at trong bảng MySQL seed.
  await createDbProfile(page, DB_PROFILE);
  const dateCell = page.locator('[data-row="0"] [data-col="3"]');
  await dateCell.dblclick();
  await button(page, TABLE, 'edit.pickDateTime').click();
  current = dialog(page);
  cancel = (await button(current, COMMON, 'button.cancel').count())
    ? button(current, COMMON, 'button.cancel')
    : undefined;
  await inspectModal(page, 'VF-DSB-05-02', 'DateTimePickerModal', { cancel });
  await closeWith(page, current, cancel);

  // 03 SettingModal.
  await button(page, SETTING, 'title').click();
  current = dialog(page);
  cancel = button(current, SETTING, 'button.cancel');
  await inspectModal(page, 'VF-DSB-05-03', 'SettingModal', { cancel });
  await closeWith(page, current, cancel);

  // 04 UnsavedSettingModal.
  await button(page, SETTING, 'title').click();
  current = dialog(page);
  const themePicker = current.getByRole('combobox', { name: t(SETTING, 'label.theme') });
  await themePicker.click();
  await page.getByRole('option', { name: t(SETTING, 'option.theme.dark'), exact: true }).click();
  await button(current, COMMON, 'button.close').click();
  current = dialog(page);
  cancel = button(current, SETTING, 'unsaved.button.back');
  await inspectModal(page, 'VF-DSB-05-04', 'UnsavedSettingModal', { cancel });
  // `current` là locator lười (dialog cuối), nên kiểm đúng hộp "chưa lưu" theo tiêu đề thay vì closeWith.
  await cancel.click();
  await expect(page.getByRole('heading', { name: t(SETTING, 'unsaved.title') })).toBeHidden();
  await button(page, SETTING, 'button.cancel').click();

  // 05 BucketPolicyModal.
  await switchMode(page, 's3');
  await openBucketMenu(page, t(BUCKET, 'menu.editPolicy'));
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-05', 'BucketPolicyModal', { cancel });
  await closeWith(page, current, cancel);

  // 06 CreateBucketModal.
  await button(page, TAB, 'tooltip.createBucket').click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-06', 'CreateBucketModal', { cancel });
  await closeWith(page, current, cancel);

  // 07 DeleteBucketModal.
  await openBucketMenu(page, t(BUCKET, 'menu.delete'));
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-07', 'DeleteBucketModal', { cancel });
  await closeWith(page, current, cancel);

  // 08 ConnectModal.
  // Nút kết nối của thanh profile: div sâu nhất chứa cả nút tạo profile lẫn nút kết nối (tránh nút trong tab).
  const connectBtn = button(page, CONNECTIONS, 'tooltip.connect');
  await page
    .locator('div')
    .filter({ has: button(page, CONNECTIONS, 'tooltip.createProfile') })
    .filter({ has: connectBtn })
    .last()
    .getByRole('button', { name: t(CONNECTIONS, 'tooltip.connect'), exact: true })
    .click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-08', 'ConnectModal', { cancel });
  await closeWith(page, current, cancel);

  // 09 DeleteConfirmModal, then 10 DeleteResultModal.
  await openBucket(page, S3_BUCKET);
  await selectObject(page, OBJECT_KEY);
  await button(page, OBJECT, 'tooltip.deleteSelected').click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-09', 'DeleteConfirmModal', { cancel });
  const deleteObject = deleteConfirmButton(current);
  await deleteObject.click();
  current = dialog(page);
  await inspectModal(page, 'VF-DSB-05-10', 'DeleteResultModal');
  await button(current, COMMON, 'button.OK').click();

  // 11 HistoryModal.
  await button(page, HISTORY, 'title').click();
  current = dialog(page);
  // Nút Close ở chân modal (nút X của tiêu đề cũng tên Close, đứng trước trong DOM).
  const closeHistory = button(current, COMMON, 'button.close').last();
  await inspectModal(page, 'VF-DSB-05-11', 'HistoryModal', { close: closeHistory });
  await closeWith(page, current, closeHistory);

  // 12 ExportProfileModal. Chỉ mở modal, không thực hiện xuất file.
  await openS3ProfileMenu(page, S3_PROFILE, t(CONNECTIONS, 'contextMenu.export'));
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-12', 'ExportProfileModal', { cancel });
  await closeWith(page, current, cancel);

  // 13 UploadPickerModal. Dừng trước nút mở hộp thoại file native.
  await button(page, TAB, 'tooltip.upload').click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-13', 'UploadPickerModal', { cancel });
  await closeWith(page, current, cancel);

  // 14 DbProfileModal — route UI đã dùng để kết nối DB; mở lại để chụp modal tạo profile.
  await switchMode(page, 'sql');
  await button(page, SQL_NAV, 'tooltip.createProfile').click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-14', 'DbProfileModal', { cancel });
  await closeWith(page, current, cancel);

  // 15 SqlFileChoiceModal — tạo nội dung chưa lưu rồi đóng tab SQL.
  await button(page, COMMON, 'tab.add').click();
  await page.getByRole('textbox').last().fill('select 1;');
  await button(page, COMMON, 'tab.close').last().click();
  current = dialog(page);
  cancel = await findCancelOrBack(current);
  await inspectModal(page, 'VF-DSB-05-15', 'SqlFileChoiceModal', { cancel });
  await closeWith(page, current, cancel);
});

test('VF-DSB-06 nút Xoá đỏ và phân biệt rõ với Huỷ', async ({ page }) => {
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  const bucket = `${S3_BUCKET}-delete`;
  await seedBucket(bucket, { [OBJECT_KEY]: 'S3Browser delete button fixture' });
  try {
    await createS3Profile(page, `${S3_PROFILE} delete`);
    await switchMode(page, 's3');
    await connectS3Profile(page, `${S3_PROFILE} delete`, bucket);

    // Xác nhận xoá bucket.
    await openBucketMenu(page, t(BUCKET, 'menu.delete'));
    let current = dialog(page);
    let cancel = await findCancelOrBack(current);
    const deleteBucket = button(current, DELETE_BUCKET, 'delete');
    // Nút Delete bị disabled (xám) tới khi nhập đúng tên bucket.
    await expect(deleteBucket).toBeDisabled();
    await current.getByRole('textbox').fill(bucket);
    await expect(deleteBucket).toBeEnabled();
    await inspectModal(page, 'VF-DSB-06-01', 'hộp xác nhận xoá bucket', { cancel });
    const [deleteStyle, cancelStyle, reds] = await Promise.all([
      deleteBucket.evaluate(el => {
        const css = getComputedStyle(el);
        return { color: css.color, background: css.backgroundColor };
      }),
      cancel!.evaluate(el => {
        const css = getComputedStyle(el);
        return { color: css.color, background: css.backgroundColor };
      }),
      dangerColors(page),
    ]);
    expect(reds).toContain(deleteStyle.background);
    expect(deleteStyle.background).not.toBe(cancelStyle.background);
    expect(deleteStyle.color).not.toBe(cancelStyle.color);
    await closeWith(page, current, cancel);

    // Xác nhận xoá object.
    await openBucket(page, bucket);
    await selectObject(page, OBJECT_KEY);
    await button(page, OBJECT, 'tooltip.deleteSelected').click();
    current = dialog(page);
    cancel = await findCancelOrBack(current);
    await inspectModal(page, 'VF-DSB-06-02', 'hộp xác nhận xoá object', { cancel });
    const deleteObject = deleteConfirmButton(current);
    await expect(deleteObject).toBeEnabled();
    const [objectDeleteStyle, objectCancelStyle, objectReds] = await Promise.all([
      deleteObject.evaluate(el => {
        const css = getComputedStyle(el);
        return { color: css.color, background: css.backgroundColor };
      }),
      cancel!.evaluate(el => {
        const css = getComputedStyle(el);
        return { color: css.color, background: css.backgroundColor };
      }),
      dangerColors(page),
    ]);
    expect(objectReds).toContain(objectDeleteStyle.background);
    expect(objectDeleteStyle.background).not.toBe(objectCancelStyle.background);
    expect(objectDeleteStyle.color).not.toBe(objectCancelStyle.color);
    await closeWith(page, current, cancel);
  } finally {
    await dropBucket(bucket, [OBJECT_KEY]);
  }
});

// Giả lập sự kiện backend `bucket:credential-expiring`: chỉ kiểm giao diện MfaCodeModal, không cần S3/DB/MFA thật.
test('VF-DSB-08 modal nhập mã MFA không cuộn ngang và nút Huỷ đúng kiểu', async ({ page }) => {
  // useCredentialExpiring gắn listener khi App mount; chờ thanh tiêu đề hiện rồi phát đúng một lần
  // (sự kiện phát trước khi có listener sẽ bị bỏ, phát lặp sẽ mở hai modal).
  await expect(page.getByRole('banner')).toBeVisible();
  await page.evaluate(() => {
    const wails = (window as unknown as { _wails: { dispatchWailsEvent: (event: unknown) => void } })._wails;
    wails.dispatchWailsEvent({
      name: 'bucket:credential-expiring',
      data: {
        connectionId: 'vf-dsb-mfa',
        profileName: 'VF DSB MFA',
        authType: 'assumeRole',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
    });
  });

  const current = dialog(page);
  await expect(current.getByRole('heading', { name: t(MFA, 'mfa.title') })).toBeVisible();
  await expect(current.getByLabel(t(MFA, 'mfa.label.mfaCode'), { exact: false })).toBeVisible();
  const cancel = button(current, COMMON, 'button.cancel');
  await inspectModal(page, 'VF-DSB-08-01', 'MfaCodeModal', { cancel });
  await cancel.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
