// Verify sprint-23, branch SP-23/erd_gpui_trial. Kịch bản: scenario.md (VF-ERG-02, VF-ERG-03 là manual).
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import {
  annotatedShot,
  callBackend,
  expect,
  hideToasts,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const NAV = 'pages/sql/sqlNavbar';
const NAME = 'VF ERG PG';
// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const PORT = Number(process.env.POSTGRES_PORT ?? 10032);
const PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
/** ID của binding DbHandler.HasErdRust trong frontend/bindings (request gọi theo ID, không theo tên). */
const HAS_ERD_RUST_ID = '4033374506';

type Saved = { dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] };
const savedProfiles = async (page: Page) => (await callBackend<Saved>(page, 'DbHandler', 'GetAllDbProfile')).body ?? {};

const reachable = () =>
  new Promise<boolean>(resolve => {
    const socket = connect({ host: HOST, port: PORT, timeout: 3000 });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.once('timeout', () => done(false));
  });

async function removeProfile(page: Page) {
  const { dbProfiles = [], connectedIds = [] } = await savedProfiles(page);
  for (const p of dbProfiles.filter(x => x.name === NAME)) {
    if (connectedIds.includes(p.id)) await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
    await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
  }
}

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  await removeProfile(page);
  await page.close();
});

test('VF-ERG-01 không có exe ERD Rust: menu của schema có "View ERD", không có "View ERD (Rust)"', async ({ page }) => {
  test.skip(!(await reachable()), `BLOCKED: không kết nối được PostgreSQL ${HOST}:${PORT}`);
  await removeProfile(page);
  const created = await callBackend(page, 'DbHandler', 'CreateDbProfile', {
    name: NAME,
    provider: 'postgres',
    config: { host: HOST, port: PORT, database: 'postgres', username: 'postgres', sslMode: 'prefer' },
    secret: PASSWORD,
  });
  expect(created.result).toBeTruthy();
  await page.reload();
  await switchMode(page, 'sql');
  await hideToasts(page);

  const card = page
    .locator('.mantine-Card-root[data-profile-key]')
    .filter({ has: page.getByText(NAME, { exact: true }) });
  await card.dblclick();
  const key = (await card.getAttribute('data-profile-key')) ?? '';
  const database = page.locator(`[data-profile-key="${key}"][data-database="postgres"]`);
  const toggle = card.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  await expect(toggle.or(card.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }))).toBeVisible({
    timeout: 30_000,
  });
  if (await toggle.isVisible()) await toggle.click();
  const schema = page.locator(`[data-profile-key="${key}"][data-schema="public"][data-schema-database="postgres"]`);
  await expect(database).toBeVisible({ timeout: 30_000 });
  if (!(await schema.isVisible())) await database.dblclick();
  await expect(schema).toBeVisible({ timeout: 30_000 });

  // Chờ app nhận câu trả lời HasErdRust rồi mới kiểm mục không có, để không đạt chỉ vì kiểm quá sớm.
  const answered = page.waitForResponse(
    r => r.url().includes('/wails/runtime') && !!r.request().postData()?.includes(HAS_ERD_RUST_ID)
  );
  await schema.click({ button: 'right' });
  const answer = (await (await answered).json()) as { result: boolean; body?: boolean };
  expect(answer.result).toBe(true);
  expect(answer.body ?? false).toBe(false);

  const menu = page.getByRole('menu');
  const viewErd = menu.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErd'), exact: true });
  await expect(viewErd).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErdRust'), exact: true })).toHaveCount(0);
  const items = (await menu.getByRole('menuitem').allInnerTexts()).join(', ');

  await annotatedShot(page, join(OUT, 'VF-ERG-01-01.png'), [
    { target: schema, text: 'Chuột phải vào schema "public"', detail: 'PostgreSQL, database postgres' },
    { target: viewErd, text: 'Có mục "View ERD"', detail: `Mong đợi: có\nThực tế: ${await viewErd.innerText()}` },
    {
      target: menu,
      text: 'Không có mục "View ERD (Rust)"',
      detail: `Mong đợi: không có khi thiếu erd-gpui-trial.exe\nThực tế: HasErdRust = ${answer.body ?? false}; các mục: ${items}`,
    },
  ]);
});
