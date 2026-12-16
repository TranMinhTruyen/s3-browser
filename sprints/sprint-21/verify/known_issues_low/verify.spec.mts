// Verify sprint-21, branch SP-21/known_issues_low (PR #65). Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/known_issues_low node_modules/.bin/playwright test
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
import { dropBucket, hasS3, s3Env, seedBucket } from '../../../../frontend/e2e/s3.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const DB_FILE = join(OUT, 'data', 'kil.sqlite');
const PROFILE = 'VF KIL SQLite';
const USERS = 25_000; // hơn một trang 10.000 dòng: cursor tab Data còn mở giữa các trang

// Không dùng mode serial: 1 worker chạy theo thứ tự file, một case lỗi không làm các case sau bị bỏ qua.

test.beforeAll(() => {
  mkdirSync(dirname(DB_FILE), { recursive: true });
  try {
    rmSync(DB_FILE, { force: true });
  } catch {
    // File còn bị app lần chạy trước giữ: dùng lại dữ liệu cũ (không ảnh hưởng mong đợi).
    return;
  }
  const db = new DatabaseSync(DB_FILE);
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT);
    CREATE VIEW active_users AS SELECT id, name FROM users WHERE id % 2 = 0;
    CREATE INDEX idx_users_name ON users (name);
    CREATE TABLE audit (user_id INTEGER, at TEXT);
    CREATE TRIGGER trg_users_insert AFTER INSERT ON users BEGIN INSERT INTO audit VALUES (new.id, 'now'); END;
    WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${USERS})
    INSERT INTO users (id, name, email) SELECT i, 'user-' || i, 'user' || i || '@example.test' FROM n;
  `);
  db.close();
});

const shot = (page: Page, id: string) => page.screenshot({ path: join(OUT, `${id}.png`) });
const card = (page: Page) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: PROFILE });
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();
const nextRow = (row: Locator) => row.locator('xpath=..').locator('xpath=following-sibling::div[1]');
const message = (key: string, n: string) => new RegExp(`^${escapeRe(t(TAB, key, { n }))}`);

async function setSize(page: Page, size: 'small' | 'medium' | 'large') {
  await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
  await page.reload();
}

/** Tạo hồ sơ SQLite nếu chưa có, kết nối, mở cây; trả về hàng database main. */
async function ensureTree(page: Page) {
  await switchMode(page, 'sql');
  await hideToasts(page);
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
  if ((await card(page).count()) === 0) {
    await page.getByRole('button', { name: t(NAV, 'tooltip.createProfile'), exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
    await page.getByRole('option', { name: t(MODAL, 'form.dbType.sqlite'), exact: true }).click();
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(PROFILE);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(DB_FILE);
    await dialog.getByRole('button', { name: t(MODAL, 'form.button.create'), exact: true }).click();
    await expect(dialog).toBeHidden();
  }
  const c = card(page);
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  const collapse = c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true });
  if ((await expand.count()) === 0 && (await collapse.count()) === 0) await c.dblclick();
  await expect(expand.or(collapse)).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  // SQLite: `main` là node schema; DbTreeRow chỉ gắn data-database cho node database nên tìm theo class row + chữ.
  const main = page
    .locator('div[class*="_row_"]')
    .filter({ hasText: /^main$/ })
    .first();
  await expect(main).toBeVisible();
  return main;
}

/** Mở nhóm Tables (nếu đang đóng) rồi mở tab dữ liệu của bảng users. */
async function openUsers(page: Page, main: Locator) {
  const tables = after(main, t(NAV, 'tree.tables'));
  if (!(await after(tables, 'users').isVisible())) await tables.dblclick();
  await after(tables, 'users').dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true });
  await expect(data.getByText(t(TS, 'loadedRows', { total: (10_000).toLocaleString('en-US') }))).toBeVisible({
    timeout: 30_000,
  });
  return data;
}

/** Tab SQL mới, chọn hồ sơ, chạy câu lệnh. */
async function runInNewTab(page: Page, sql: string) {
  await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: PROFILE }).first().click();
  await page.locator('.cm-content').filter({ visible: true }).first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(sql);
  await page.getByRole('button', { name: t(TAB, 'tooltip.execute'), exact: true }).click();
}

/** Phần tử hàng ảo (absolute + translateY) có toạ độ hoặc chiều cao lẻ pixel. */
function fractional(page: Page) {
  return page.evaluate(() => {
    const bad: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[style*="translateY"]')) {
      if (!el.offsetParent || el.style.position !== 'absolute') continue;
      const y = Number(/translateY\((-?[\d.]+)px\)/.exec(el.style.transform)?.[1] ?? 0);
      const h = el.style.height.endsWith('px') ? Number.parseFloat(el.style.height) : 0;
      if (!Number.isInteger(y) || !Number.isInteger(h)) bad.push(`${el.className || el.tagName}: y=${y} h=${h}`);
    }
    return bad;
  });
}

test('VF-KIL-01 (N1) ghi SQLite trong lúc tab Data còn cursor mở không bị khoá', async ({ page }) => {
  test.setTimeout(120_000);
  const main = await ensureTree(page);
  const data = await openUsers(page, main);
  await runInNewTab(page, "INSERT INTO users (name, email) VALUES ('vf-kil', 'vf-kil@example.test')");
  const started = Date.now(); // tính từ lúc bấm Run, không gồm thao tác chọn tab/hồ sơ
  await expect(page.getByText(message('message.rowsAffected', '1')).first()).toBeVisible({ timeout: 3_000 });
  expect(Date.now() - started, 'INSERT phải xong dưới 3 giây').toBeLessThan(3_000);

  await page.getByRole('tab', { name: /users/ }).first().click();
  await data.getByLabel(t(TS, 'fetchAll')).check();
  await expect(data.getByText(new RegExp(`^${escapeRe(t(TS, 'loadedRows', { total: '25,00' }))}\\d$`))).toBeVisible({
    timeout: 60_000,
  });
  await shot(page, 'VF-KIL-01');
});

test('VF-KIL-02 (N1) câu SQL lỗi dài có ký tự nhiều byte bị cắt đúng ranh giới UTF-8', async ({ page }) => {
  await ensureTree(page);
  await runInNewTab(page, `SELEC '${'ệ'.repeat(300)}`);
  // 500 byte: "SELEC '" (7 byte) + 164 x "ệ" (3 byte) = 499 byte; không được có ký tự U+FFFD.
  const expected = `SELEC '${'ệ'.repeat(164)}`;
  await expect(page.getByText(expected, { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('�')).toHaveCount(0);
  await shot(page, 'VF-KIL-02');

  await runInNewTab(page, 'SELEC 1; SELECT 2');
  await expect(page.getByText('SELEC 1;', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await shot(page, 'VF-KIL-02-multi');
});

test('VF-KIL-03 (F1 hồi quy) cây SQLite: thứ tự nhóm, mở/đóng, Refresh giữ trạng thái mở', async ({ page }) => {
  const main = await ensureTree(page);
  const tables = after(main, t(NAV, 'tree.tables'));
  if (await after(tables, 'users').isVisible()) await tables.dblclick();
  await expect(after(tables, 'users')).toBeHidden();
  // Khi các nhóm đều đóng: Tables → Views → Indexes → Triggers liền nhau.
  await expect(nextRow(main)).toHaveText(t(NAV, 'tree.tables'));
  await expect(nextRow(tables)).toHaveText(t(NAV, 'tree.views'));
  await expect(nextRow(after(main, t(NAV, 'tree.views')))).toHaveText(t(NAV, 'tree.indexes'));
  await expect(nextRow(after(main, t(NAV, 'tree.indexes')))).toHaveText(t(NAV, 'tree.triggers'));

  await tables.dblclick();
  await expect(after(tables, 'users')).toBeVisible();
  await expect(after(tables, 'audit')).toBeVisible();
  await card(page).click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.refresh'), exact: true }).click();
  await expect(after(tables, 'users')).toBeVisible({ timeout: 15_000 });
  await shot(page, 'VF-KIL-03');
});

test('VF-KIL-05 (F2) danh sách ảo bên SQL không lệch pixel ở cỡ small và large', async ({ page }) => {
  test.setTimeout(120_000);
  for (const size of ['small', 'large'] as const) {
    await setSize(page, size);
    const main = await ensureTree(page);
    await openUsers(page, main);
    await expect.poll(() => fractional(page), { message: `hàng ảo lệch pixel ở cỡ ${size}` }).toEqual([]);
    await shot(page, `VF-KIL-05-${size}`);
  }
});

test('VF-KIL-99 dọn: ngắt kết nối và xoá hồ sơ SQLite', async ({ page }) => {
  await switchMode(page, 'sql');
  await expect(
    card(page)
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
  if ((await card(page).count()) === 0) return;
  await card(page).click({ button: 'right' });
  const disconnect = page.getByRole('menuitem', { name: t(NAV, 'contextMenu.disconnect'), exact: true });
  if (await disconnect.isVisible()) {
    await disconnect.click();
    await card(page).click({ button: 'right' });
  }
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
  await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
  await expect(card(page)).toHaveCount(0);
});

test.describe('S3 (cần MinIO)', () => {
  const S3_PROFILE = 'VF KIL MinIO';
  const BUCKET = `vf-kil-${Date.now()}`;
  // Đủ nhiều object để danh sách object phải cuộn ảo.
  const OBJECTS = Object.fromEntries(
    Array.from({ length: 60 }, (_, i) => [`file-${String(i).padStart(3, '0')}.txt`, `v${i}`])
  );
  const CONNECT = 'pages/s3/modals/connectModal';
  const PROFILES = 'pages/s3/connectionProfiles';
  const TABLAYOUT = 'pages/s3/tabLayout';
  const s3Card = (page: Page) => page.locator('.mantine-Card-root', { hasText: S3_PROFILE });

  test.beforeAll(async () => {
    if (hasS3) await seedBucket(BUCKET, OBJECTS);
  });
  test.afterAll(async () => {
    if (hasS3) await dropBucket(BUCKET, Object.keys(OBJECTS));
  });

  test('VF-KIL-06 (F2) danh sách hồ sơ, bucket, object S3 không lệch pixel ở cỡ small và large', async ({ page }) => {
    test.skip(!hasS3, 'BLOCKED: cần E2E_S3_ENDPOINT, E2E_S3_ACCESS_KEY, E2E_S3_SECRET_KEY (MinIO profile s3).');
    test.setTimeout(120_000);
    const form = (key: string) => t(CONNECT, `form.label.${key}`);
    await switchMode(page, 's3');
    await page.getByRole('button', { name: t(PROFILES, 'tooltip.createProfile'), exact: true }).click();
    await page.getByText('MinIO', { exact: true }).click();
    await page.getByRole('textbox', { name: form('name'), exact: true }).fill(S3_PROFILE);
    await page.getByRole('textbox', { name: form('endpoint') }).fill(s3Env.endpoint);
    await page.locator('button', { hasText: t('pages/s3/components/inputs', 'regionCombobox.placeholder') }).click();
    await page
      .getByRole('option', { name: new RegExp(s3Env.region) })
      .first()
      .click();
    await page.getByRole('textbox', { name: form('accessKey') }).fill(s3Env.accessKey);
    await page.getByLabel(form('secretKey'), { exact: true }).fill(s3Env.secretKey);
    await page.getByLabel(form('savePassword')).check();
    await page.getByRole('button', { name: t(CONNECT, 'form.button.createProfile'), exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    for (const size of ['small', 'large'] as const) {
      await setSize(page, size);
      await switchMode(page, 's3');
      await hideToasts(page);
      await expect(s3Card(page)).toBeVisible();
      await expect.poll(() => fractional(page), { message: `hồ sơ S3 lệch pixel ở cỡ ${size}` }).toEqual([]);
      const panel = page.getByRole('tabpanel');
      await panel.locator('[aria-haspopup="listbox"]').first().click();
      await page.getByRole('option', { name: S3_PROFILE }).click();
      await panel.getByRole('button', { name: t(TABLAYOUT, 'tooltip.connect'), exact: true }).click();
      await expect(panel.getByText(BUCKET, { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => fractional(page), { message: `bucket lệch pixel ở cỡ ${size}` }).toEqual([]);
      await panel.getByText(BUCKET, { exact: true }).click();
      await expect(panel.getByText('file-000.txt', { exact: true })).toBeVisible();
      await expect.poll(() => fractional(page), { message: `object lệch pixel ở cỡ ${size}` }).toEqual([]);
      await shot(page, `VF-KIL-06-${size}`);
    }

    await page.reload();
    await switchMode(page, 's3');
    await s3Card(page).getByText(S3_PROFILE, { exact: true }).click({ button: 'right' });
    const disconnect = page.getByRole('menuitem', { name: t(PROFILES, 'contextMenu.disconnect'), exact: true });
    if (await disconnect.isVisible()) {
      await disconnect.click();
      await s3Card(page).getByText(S3_PROFILE, { exact: true }).click({ button: 'right' });
    }
    await page.getByRole('menuitem', { name: t(PROFILES, 'contextMenu.delete'), exact: true }).click();
    await page.getByRole('button', { name: t('common', 'button.OK'), exact: true }).click();
    await expect(s3Card(page)).toHaveCount(0);
  });
});
