// Hàm dùng chung cho kịch bản verify của SP-23/db_objects.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Browser, Locator, Page } from '@playwright/test';
import {
  annotatedShot,
  callBackend,
  expect,
  hideToasts,
  type Note,
  switchMode,
  t,
} from '../../../../frontend/e2e/fixtures.ts';

export const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
export const NAV = 'pages/sql/sqlNavbar';
export const TAB = 'pages/sql/sqlTab';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';

const server = (envPort: string, port: number, database: string, username: string, sslMode: string) => ({
  host: DB_HOST,
  port: Number(process.env[envPort] ?? port),
  database,
  username,
  sslMode,
});

/** Đầu vào CreateDbProfile theo provider; `database` là database đăng nhập. */
export const profileInput = {
  postgres: (name: string, database: string) => ({
    name,
    provider: 'postgres',
    config: server('POSTGRES_PORT', 10032, database, 'postgres', 'prefer'),
    secret: DB_PASSWORD,
  }),
  mysql: (name: string, database: string) => ({
    name,
    provider: 'mysql',
    config: server('MYSQL_PORT', 10030, database, 'root', 'disable'),
    secret: DB_PASSWORD,
  }),
  sqlserver: (name: string) => ({
    name,
    provider: 'sqlserver',
    config: server('MSSQL_PORT', 10033, 'master', 'sa', 'prefer'),
    secret: DB_PASSWORD,
  }),
  mongodb: (name: string) => ({
    name,
    provider: 'mongodb',
    config: server('MONGO_PORT', 10034, 'admin', 'root', 'disable'),
    secret: DB_PASSWORD,
  }),
  redis: (name: string) => ({
    name,
    provider: 'redis',
    config: server('REDIS_PORT', 10035, '', '', 'disable'),
    secret: DB_PASSWORD,
  }),
  sqlite: (name: string, filePath: string) => ({ name, provider: 'sqlite', config: { filePath }, secret: '' }),
};

/** Chạy lệnh trong container test-env; trả lý do BLOCKED hoặc null. */
function docker(container: string, args: string[], input?: string): string | null {
  const health = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', container], { encoding: 'utf8' });
  if (health.error) return `BLOCKED: không chạy được docker (${health.error.message})`;
  if (health.stdout.trim() !== 'healthy') return `BLOCKED: container ${container} chưa healthy`;
  const r = spawnSync('docker', ['exec', '-i', container, ...args], { encoding: 'utf8', input });
  return r.status === 0 ? null : `BLOCKED: tạo dữ liệu trên ${container} lỗi: ${r.stderr || r.stdout}`;
}

export const psql = (script: string) =>
  docker(
    process.env.E2E_PG_CONTAINER ?? 's3b-test-postgres',
    ['psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    script
  );
export const mysql = (script: string) =>
  docker(
    process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql',
    ['mysql', '-uroot', `-p${DB_PASSWORD}`, '--default-character-set=utf8mb4'],
    script
  );
export const sqlcmd = (database: string, sql: string) =>
  docker(process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql', [
    '/opt/mssql-tools18/bin/sqlcmd',
    '-C',
    '-b',
    '-S',
    'localhost',
    '-U',
    'sa',
    '-P',
    DB_PASSWORD,
    '-d',
    database,
    '-Q',
    sql,
  ]);
export const mongosh = (script: string) =>
  docker(process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo', [
    'mongosh',
    '--quiet',
    '-u',
    'root',
    '-p',
    DB_PASSWORD,
    '--authenticationDatabase',
    'admin',
    '--eval',
    script,
  ]);
export const redisReady = () => docker(process.env.E2E_REDIS_CONTAINER ?? 's3b-test-redis', ['redis-cli', '--version']);

type Saved = { dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] };
const savedProfiles = async (page: Page) => (await callBackend<Saved>(page, 'DbHandler', 'GetAllDbProfile')).body ?? {};

/** Ngắt và xoá mọi hồ sơ có tên bắt đầu bằng `prefix`. */
export async function removeProfiles(browser: Browser, prefix: string) {
  const page = await browser.newPage();
  await page.goto('/');
  const { dbProfiles = [], connectedIds = [] } = await savedProfiles(page);
  for (const p of dbProfiles.filter(x => x.name.startsWith(prefix))) {
    if (connectedIds.includes(p.id)) await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
    await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
  }
  await page.close();
}

export const card = (page: Page, name: string) =>
  page.locator('.mantine-Card-root[data-profile-key]').filter({ has: page.getByText(name, { exact: true }) });

/** Tạo hồ sơ qua backend nếu chưa có, tải lại app, kết nối và mở cây; trả về profile key. */
export async function openProfile(page: Page, input: { name: string }) {
  const { dbProfiles = [] } = await savedProfiles(page);
  if (!dbProfiles.some(p => p.name === input.name)) {
    expect((await callBackend(page, 'DbHandler', 'CreateDbProfile', input)).result).toBeTruthy();
  }
  await page.reload();
  await switchMode(page, 'sql');
  await hideToasts(page);
  const c = card(page, input.name);
  await expect(c).toBeVisible();
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  const toggle = expand.or(c.getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));
  if ((await toggle.count()) === 0) await c.dblclick();
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  return (await c.getAttribute('data-profile-key')) ?? '';
}

/** Hàng ảo đầu tiên của cây sidebar sau `row` có chữ đúng bằng `text`. */
export const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${text}$`) })
    .first()
    .locator('xpath=./div')
    .first();

/** Mở node `row` (nếu đang đóng) tới khi thấy node con `child`; trả về node con. */
export async function expandTo(row: Locator, child: string) {
  await expect(row).toBeVisible({ timeout: 30_000 });
  const target = after(row, child);
  if (!(await target.isVisible())) await row.dblclick();
  await expect(target).toBeVisible({ timeout: 30_000 });
  return target;
}

/** Node database đã mở xong (icon hết mờ). */
export async function openDb(page: Page, profileKey: string, name: string) {
  const row = page.locator(`[data-profile-key="${profileKey}"][data-database="${name}"]`);
  await expect(row).toBeVisible({ timeout: 30_000 });
  const icon = row.locator('svg').last();
  if ((await icon.getAttribute('opacity')) === '0.5') await row.dblclick();
  await expect.poll(() => icon.getAttribute('opacity'), { timeout: 30_000 }).not.toBe('0.5');
  return row;
}

/** Thay đường dẫn máy đang hiện (thẻ SQLite, tooltip) trước khi chụp; ảnh không được lộ đường dẫn. */
const maskPaths = (page: Page) =>
  page.evaluate(() => {
    const path = /(?<![a-z])[a-z]:[\\/].*|\/(home|Users)\/.*/gi;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const masked = node.data.replace(path, '[đã che đường dẫn]');
      if (masked !== node.data) node.data = masked;
    }
  });

export async function shot(page: Page, id: string, notes: Note[]) {
  await maskPaths(page);
  for (const { target } of notes) {
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport({ ratio: 1 });
  }
  await annotatedShot(page, join(OUT, `${id}.png`), notes);
}
