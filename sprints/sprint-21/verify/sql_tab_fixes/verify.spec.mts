// Verify ba lỗi tab SQL sửa thẳng trên SP-21/release. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/sql_tab_fixes node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { annotatedShot, callBackend, expect, switchMode, t, test } from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];

const NAV = 'pages/sql/sqlNavbar';
const MODAL = 'pages/sql/modals/dbProfileModal';
const TAB = 'pages/sql/sqlTab';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
// Giá trị mặc định của test-env (test-env/db/db.env).
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const PROFILE = 'VF STF PostgreSQL';
const MAX_TABS = 100;

const button = (page: Page, ns: string, key: string) =>
  page.getByRole('button', { name: t(ns, key), exact: true }).filter({ visible: true });
const card = (page: Page) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: PROFILE });
const dialog = (page: Page) => page.getByRole('dialog');
const editor = (page: Page) => page.locator('.cm-content').filter({ visible: true }).first();
const toastConnected = (page: Page) => page.getByText(t(NAV, 'toast.connected', { name: PROFILE }));
const runButton = (page: Page) => button(page, TAB, 'tooltip.execute');
// Nút Connect của tab cùng nhãn với nút PlugZap ở thanh bên nên lấy phần tử cuối.
const connectInTab = (page: Page) => button(page, TAB, 'tooltip.connect').last();

test.describe('PostgreSQL không lưu mật khẩu', () => {
  test.beforeEach(async ({ page }) => {
    const r = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', 's3b-test-postgres'], {
      encoding: 'utf8',
    });
    test.skip(r.stdout?.trim() !== 'healthy', 'BLOCKED: container s3b-test-postgres chưa healthy');
    const created = await callBackend<{ id: string }>(page, 'DbHandler', 'CreateDbProfile', {
      name: PROFILE,
      color: '#228be6',
      provider: 'postgres',
      config: {
        host: process.env.E2E_DB_HOST ?? '127.0.0.1',
        port: Number(process.env.POSTGRES_PORT ?? 10032),
        database: '',
        username: 'postgres',
        sslMode: 'prefer',
        caFile: '',
      },
    });
    expect(created).toBeTruthy();
    await page.reload();
    await switchMode(page, 'sql');
    await expect(card(page)).toBeVisible();
    await button(page, 'common', 'tab.add').click();
    await page.locator('[aria-haspopup="listbox"]:visible').first().click();
    await page.getByRole('option').filter({ hasText: PROFILE }).first().click();
  });

  test.afterEach(async ({ page }) => {
    const id = await card(page)
      .first()
      .getAttribute('data-profile-key', { timeout: 5_000 })
      .catch(() => null);
    if (!id) return;
    await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: id }).catch(() => {});
    await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id, name: PROFILE, config: {} });
  });

  test('VF-STF-01 Run SQL hỏi mật khẩu: huỷ thì không chạy, kết nối xong thì chạy tiếp', async ({ page }) => {
    await editor(page).click();
    await page.keyboard.insertText('select 41 as answer_a');
    await runButton(page).click();
    await expect(dialog(page).getByText(t(MODAL, 'title.connect'), { exact: true })).toBeVisible();
    await annotatedShot(page, join(OUT, 'VF-STF-01-modal.png'), [
      {
        target: dialog(page).locator('input[type="password"]'),
        text: '1. Nhấp Run SQL: modal hỏi mật khẩu',
        place: 'right',
      },
    ]);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(runButton(page)).toBeEnabled();
    await expect(page.getByText('answer_a').filter({ visible: true })).toHaveCount(1); // chỉ chữ trong editor

    await runButton(page).click();
    await dialog(page).locator('input[type="password"]').fill(DB_PASSWORD);
    await dialog(page)
      .getByRole('button', { name: t('common', 'button.connect'), exact: true })
      .click();
    await expect(dialog(page)).toBeHidden({ timeout: 30_000 });
    await expect(toastConnected(page)).toHaveCount(1);
    await expect(page.getByText('41', { exact: true }).filter({ visible: true }).first()).toBeVisible({
      timeout: 30_000,
    });
    await annotatedShot(page, join(OUT, 'VF-STF-01.png'), [
      { target: runButton(page), text: '2. Nhập mật khẩu xong, câu SQL tự chạy tiếp', place: 'bottom' },
    ]);
  });

  test('VF-STF-02 Connect của tab hỏi mật khẩu, rồi Run SQL chỉ chạy vùng chọn', async ({ page }) => {
    await connectInTab(page).click();
    await dialog(page).locator('input[type="password"]').fill(DB_PASSWORD);
    await dialog(page)
      .getByRole('button', { name: t('common', 'button.connect'), exact: true })
      .click();
    await expect(dialog(page)).toBeHidden({ timeout: 30_000 });
    await expect(toastConnected(page)).toHaveCount(1);

    await editor(page).click();
    await page.keyboard.insertText('select 1111 as first_q;\nselect 2222 as second_q;');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Shift+Home'); // chọn dòng 2
    await runButton(page).click();
    await expect(page.getByText('2222', { exact: true }).filter({ visible: true }).last()).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole('tab', { name: t(TAB, 'result.title', { n: 1 }), exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: t(TAB, 'result.title', { n: 2 }), exact: true })).toHaveCount(0);
    await annotatedShot(page, join(OUT, 'VF-STF-02.png'), [
      { target: runButton(page), text: 'Chọn dòng 2 rồi nhấp Run SQL: chỉ có Result 1 của dòng 2', place: 'bottom' },
    ]);
  });
});

test('VF-STF-03 nút + dừng ở 100 tab SQL và báo toast', async ({ page }) => {
  test.setTimeout(180_000);
  await switchMode(page, 'sql');
  const tabs = page.locator('[role="tab"]').filter({ visible: true });
  const add = button(page, 'common', 'tab.add');
  const limit = page.getByText(t(TAB, 'toast.tabLimit', { max: MAX_TABS })).first();
  let clicks = 0;
  while (!(await limit.isVisible()) && clicks <= MAX_TABS) {
    await add.click();
    clicks++;
  }
  await expect(limit).toBeVisible();
  const count = await tabs.count();
  await add.click();
  await expect(tabs).toHaveCount(count);
  await annotatedShot(page, join(OUT, 'VF-STF-03.png'), [
    { target: limit, text: `Đủ ${MAX_TABS} tab: nhấp + chỉ báo toast`, place: 'left' },
  ]);
  console.info(`clicks=${clicks} tabs=${count}`);
});
