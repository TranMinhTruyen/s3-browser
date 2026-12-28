// Verify sprint-22, branch SP-22/mongo_documents. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { Browser, Locator, Page } from '@playwright/test';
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
import { dropBucket, hasS3, s3Env, seedBucket } from '../../../../frontend/e2e/s3.ts';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const ERD = 'pages/erd/erd';
const DBM = 'pages/sql/modals/dbProfileModal';
const SET = 'components/modals/settingModal';
const LAYOUT = 'pages/s3/tabLayout';
const PROFILE_NS = 'pages/s3/connectionProfiles';
const CONNECT = 'pages/s3/modals/connectModal';
const BUCKET_NS = 'pages/s3/bucket/page';
const OBJECT_NS = 'pages/s3/object/page';
const S3 = { name: 'VF MGD MinIO' };
const BUCKET = 'e2e-mgd-verify';
const OBJECTS = { 'docs/readme.txt': 'a', 'keep.txt': 'b' };
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'mgd.db');
const FIXTURE_DB = 'e2e_mgd';
const PG_TABLE = 'e2e_mgd_people';
/** Bảng chỉ để giữ lựa chọn của cây, nằm ngoài các hàng được so màu (VF-MGD-11). */
const PICK_TABLE = 'e2e_mgd_pick';
/** Schema thứ hai để tab ERD trống chọn `public` ra một tab mới (VF-MGD-14). */
const ERD_SCHEMA = 'e2e_mgd_erd';
const MANY = 10_050;
const HINT = 'a command is a JSON document such as {"find": "users"} or a shell call such as db.users.find({})';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const MONGO = { name: 'VF MGD Mongo', container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo' };
const PG = { name: 'VF MGD PG', container: process.env.E2E_PG_CONTAINER ?? 's3b-test-postgres' };
const SQLITE = { name: 'VF MGD SQLite' };
const MYSQL = { name: 'VF MGD MySQL', container: process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql' };
const REDIS = { name: 'VF MGD Redis', container: process.env.E2E_REDIS_CONTAINER ?? 's3b-test-redis' };
// SQL Server nằm ở profile Docker `mssql` riêng (VF-MGD-20).
const MSSQL = { name: 'VF MGD MSSQL', container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql' };
const PROFILES = {
  [MSSQL.name]: {
    provider: 'sqlserver',
    config: {
      host: DB_HOST,
      port: Number(process.env.MSSQL_PORT ?? 10033),
      database: 'master',
      username: 'sa',
      sslMode: 'prefer',
    },
    secret: DB_PASSWORD,
  },
  [MONGO.name]: {
    provider: 'mongodb',
    config: {
      host: DB_HOST,
      port: Number(process.env.MONGO_PORT ?? 10034),
      database: 'admin',
      username: 'root',
      sslMode: 'disable',
    },
    secret: DB_PASSWORD,
  },
  [PG.name]: {
    provider: 'postgres',
    color: '#e8590c',
    config: {
      host: DB_HOST,
      port: Number(process.env.POSTGRES_PORT ?? 10032),
      database: 's3b',
      username: 'postgres',
      sslMode: 'prefer',
    },
    secret: DB_PASSWORD,
  },
  [SQLITE.name]: { provider: 'sqlite', config: { filePath: SQLITE_FILE, readOnly: true }, secret: '' },
  [MYSQL.name]: {
    provider: 'mysql',
    config: {
      host: DB_HOST,
      port: Number(process.env.MYSQL_PORT ?? 10030),
      database: 's3b',
      username: 'root',
      sslMode: 'disable',
    },
    secret: DB_PASSWORD,
  },
  [REDIS.name]: {
    provider: 'redis',
    config: { host: DB_HOST, port: Number(process.env.REDIS_PORT ?? 10035), database: '', sslMode: 'disable' },
    secret: DB_PASSWORD,
  },
};

const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
d.dropDatabase();
d.items.insertMany([1, 2, 3].map(i => ({
  _id: i, name: 'n' + i, info: { city: 'Hue', geo: { lat: i } }, tags: ['x', 'y'],
})));
d.many.insertMany(Array.from({ length: ${MANY} }, (_, i) => ({ _id: i, meta: { n: i } })));
d.createCollection('nums');
d.big.insertMany(Array.from({ length: 10000 }, (_, i) => {
  const doc = { _id: i };
  for (let f = 0; f < 17; f++) doc['f' + f] = 'value ' + i + '-' + f;
  doc.info = { city: 'Hue', geo: { lat: i, lng: i } };
  doc.tags = ['x', 'y'];
  return doc;
}));
print('ok');
`;
const PG_SETUP = `
DROP TABLE IF EXISTS public.${PG_TABLE};
CREATE TABLE public.${PG_TABLE} (id int PRIMARY KEY, name text);
INSERT INTO public.${PG_TABLE} VALUES (1, 'a'), (2, 'b'), (3, 'c');
DROP TABLE IF EXISTS public.${PICK_TABLE};
CREATE TABLE public.${PICK_TABLE} (id int PRIMARY KEY);
CREATE SCHEMA IF NOT EXISTS ${ERD_SCHEMA};
CREATE TABLE IF NOT EXISTS ${ERD_SCHEMA}.items (id int PRIMARY KEY);
`;

const MYSQL_SETUP = `
DROP TABLE IF EXISTS ${PG_TABLE};
CREATE TABLE ${PG_TABLE} (id int PRIMARY KEY, name text);
DROP TABLE IF EXISTS ${PICK_TABLE};
CREATE TABLE ${PICK_TABLE} (id int PRIMARY KEY);
`;

function docker(container: string, args: string[], input?: string): string | null {
  const health = spawnSync('docker', ['inspect', '-f', '{{.State.Health.Status}}', container], { encoding: 'utf8' });
  if (health.error) return `BLOCKED: không chạy được docker (${health.error.message})`;
  if (health.stdout.trim() !== 'healthy') return `BLOCKED: container ${container} chưa healthy`;
  const r = spawnSync('docker', ['exec', '-i', container, ...args], { encoding: 'utf8', input });
  return r.status === 0 ? null : `BLOCKED: tạo dữ liệu trên ${container} lỗi: ${r.stderr || r.stdout}`;
}

function prepare(): string | null {
  mkdirSync(dirname(SQLITE_FILE), { recursive: true });
  rmSync(SQLITE_FILE, { force: true });
  const lite = new DatabaseSync(SQLITE_FILE);
  lite.exec("CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO people VALUES (1, 'a'), (2, 'b')");
  lite.close();
  const auth = ['-u', 'root', '-p', DB_PASSWORD, '--authenticationDatabase', 'admin'];
  return (
    docker(MONGO.container, ['mongosh', '--quiet', ...auth, '--eval', MONGO_SETUP]) ??
    docker(PG.container, ['psql', '-U', 'postgres', '-d', 's3b', '-v', 'ON_ERROR_STOP=1'], PG_SETUP)
  );
}

type SavedS3 = { connectionProfiles?: Record<string, { id: string; name: string }> };
type Saved = { dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] };
const savedProfiles = async (page: Page) => (await callBackend<Saved>(page, 'DbHandler', 'GetAllDbProfile')).body ?? {};

/** Thay mọi đường dẫn máy đang hiện (thẻ SQLite, tooltip, lỗi) trước khi chụp; verify-e2e.md cấm ảnh lộ đường dẫn. */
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
const shot = async (page: Page, id: string, notes: Note[]) => {
  await maskPaths(page);
  await annotatedShot(page, join(OUT, `${id}.png`), notes);
};
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });

/** Tạo hồ sơ qua backend nếu chưa có, tải lại app, kết nối và mở cây; trả về profile key. */
async function openProfile(page: Page, name: string) {
  const { dbProfiles = [] } = await savedProfiles(page);
  if (!dbProfiles.some(p => p.name === name)) {
    const input = { name, ...PROFILES[name] };
    expect((await callBackend(page, 'DbHandler', 'CreateDbProfile', input)).result).toBeTruthy();
  }
  await page.reload();
  await switchMode(page, 'sql');
  await hideToasts(page);
  const c = card(page, name);
  await expect(c).toBeVisible();
  const expand = button(c, NAV, 'tree.expand');
  const toggle = expand.or(button(c, NAV, 'tree.collapse'));
  if ((await toggle.count()) === 0) await c.dblclick();
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  if (await expand.isVisible()) await expand.click();
  return (await c.getAttribute('data-profile-key')) ?? '';
}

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

/** Mở tab Data của `name` trong nhóm `group`, chờ số hàng đã tải; trả về panel Data. */
async function openData(page: Page, group: Locator, name: string, rows: number) {
  await expandTo(group, name);
  await after(group, name).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await expect(data.getByText(t(TS, 'loadedRows', { total: rows.toLocaleString('en-US') }))).toBeVisible({
    timeout: 30_000,
  });
  return data;
}

async function openDb(page: Page, pid: string, name: string) {
  const row = page.locator(`[data-profile-key="${pid}"][data-database="${name}"]`);
  await expect(row).toBeVisible({ timeout: 30_000 });
  const icon = row.locator('svg').last();
  // Database chưa mở hiện icon mờ.
  if ((await icon.getAttribute('opacity')) === '0.5') await row.dblclick();
  await expect.poll(() => icon.getAttribute('opacity'), { timeout: 30_000 }).not.toBe('0.5');
  await expect(icon).toHaveAttribute('stroke', 'var(--ds-kind-database)');
  return row;
}

async function openCollection(page: Page, name: string, rows: number) {
  const db = await openDb(page, await openProfile(page, MONGO.name), FIXTURE_DB);
  return openData(page, after(db, t(NAV, 'tree.collections')), name, rows);
}

async function openPgTable(page: Page) {
  const db = await openDb(page, await openProfile(page, PG.name), 's3b');
  // `s3b` là database đăng nhập, app tự mở: nhấp đúp của `openDb` có thể rơi đúng lúc vừa mở xong và đóng cây.
  await expandTo(db, 'public');
  const schema = after(db, 'public');
  await expandTo(schema, t(NAV, 'tree.tables'));
  return openData(page, after(schema, t(NAV, 'tree.tables')), PG_TABLE, 3);
}

async function openSqliteTable(page: Page) {
  await openProfile(page, SQLITE.name);
  const main = page
    .locator('div[class*="_row_"]')
    .filter({ hasText: /^main$/ })
    .first();
  await expandTo(main, t(NAV, 'tree.tables'));
  return openData(page, after(main, t(NAV, 'tree.tables')), 'people', 2);
}

const view = (data: Locator, kind: 'grid' | 'tree' | 'json') => data.locator(`[data-mongo-view="${kind}"]`);
const treeItem = (tree: Locator, doc: number, path: string) =>
  tree.locator(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);

async function switchView(data: Locator, kind: 'grid' | 'tree' | 'json') {
  const label = t(TS, `mongo.view.${kind}`);
  await data.locator('[data-mongo-switch]').getByText(label, { exact: true }).click();
  await expect(data.getByRole('radio', { name: label, exact: true })).toBeChecked();
  await expect(view(data, kind)).toBeVisible();
}

async function hoverTooltip(page: Page, target: Locator, text: string) {
  await page.mouse.move(0, 0);
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  // Nút khoá vẫn hiện tooltip (span bọc ngoài); force để Playwright không chờ nút bật.
  await target.hover({ force: true });
  const tip = page.getByRole('tooltip').filter({ hasText: new RegExp(`^${escapeRe(text)}$`) });
  await expect(tip).toBeVisible();
  return tip;
}

/** Toolbar Data toàn icon, đúng thứ tự, mỗi nút có tooltip; chụp một ảnh đang rê nút cuối. */
async function checkToolbar(page: Page, data: Locator, keys: string[], id: string) {
  const notes: Note[] = [];
  let tip: Locator | undefined;
  let left = 0;
  for (const [i, key] of keys.entries()) {
    const label = t(TS, `edit.${key}`);
    const btn = button(data, TS, `edit.${key}`);
    await expect(btn.locator('svg').first()).toBeVisible();
    expect((await btn.innerText()).trim(), `${label}: chỉ có icon`).toBe('');
    const x = (await btn.boundingBox())?.x ?? 0;
    expect(x, `${label}: đúng thứ tự`).toBeGreaterThan(left);
    left = x;
    tip = await hoverTooltip(page, btn, label);
    notes.push({ target: btn, text: `${i + 1}. ${label}`, zoom: i === 0, place: i % 2 ? 'top' : 'bottom' });
  }
  notes[0].detail = `Mong đợi: icon, không chữ, có tooltip\nThực tế: ${keys.length}/${keys.length} nút đạt`;
  if (tip) notes.push({ target: tip, text: 'Tooltip khi rê nút cuối' });
  await shot(page, id, notes);
}

const SQL_KEYS = ['refresh', 'addRow', 'deleteRow', 'commit', 'rollback', 'fitColumns'];

const indexCell = (scope: Locator, row: number) => scope.locator(`[data-row="${row}"] [data-col="-1"]`);
const rowColors = (row: Locator) =>
  row.evaluate(el => [el, ...el.children].map(c => getComputedStyle(c).backgroundColor).join('|'));

/** Bấm số hàng 2 lần: chọn rồi bỏ chọn (nút Delete row và màu nền hàng). */
async function toggleRow(page: Page, data: Locator, grid: Locator, id: string) {
  const remove = button(data, TS, 'edit.deleteRow');
  const row = grid.locator('[data-row="1"]');
  await page.mouse.move(0, 0);
  const plain = await rowColors(row);
  await expect(remove).toBeDisabled();
  await indexCell(grid, 1).click();
  await page.mouse.move(0, 0);
  await expect(remove).toBeEnabled();
  await expect.poll(() => rowColors(row)).not.toBe(plain);
  await shot(page, `${id}-selected`, [
    { target: indexCell(grid, 1), text: '1. Bấm số hàng 2: hàng được chọn', zoom: true },
    { target: remove, text: '2. Delete row bật', detail: 'Mong đợi: bật\nThực tế: bật', place: 'bottom' },
  ]);
  await indexCell(grid, 1).click();
  await page.mouse.move(0, 0);
  await expect(remove).toBeDisabled();
  await expect.poll(() => rowColors(row)).toBe(plain);
  await shot(page, `${id}-cleared`, [
    { target: indexCell(grid, 1), text: '1. Bấm lần hai: bỏ chọn, nền như ban đầu', zoom: true },
    { target: remove, text: '2. Delete row khoá', detail: 'Mong đợi: khoá\nThực tế: khoá', place: 'bottom' },
  ]);
}

const saveSettings = (page: Page, patch: { theme?: string; size?: string }) =>
  callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, ...patch });

/** Thời gian (ms) từ lúc click tới sau khung vẽ kế tiếp. */
const timeClick = (target: Locator) =>
  target.evaluate(async el => {
    const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    await new Promise(r => setTimeout(r, 300));
    await frame();
    const start = performance.now();
    (el as HTMLElement).click();
    await frame();
    const ms = performance.now() - start;
    await new Promise(r => setTimeout(r, 200));
    return Math.round(ms);
  });

/** Cuộn 240 khung, mỗi khung `step` px; trả khung dài nhất và số khung > 50 ms. */
const scrollFrames = (tree: Locator, step: number) =>
  tree.evaluate(async (root, px) => {
    const el = [root, ...root.querySelectorAll<HTMLElement>('*')].find(
      n => n.scrollHeight > n.clientHeight + 100 && /auto|scroll/.test(getComputedStyle(n).overflowY)
    ) as HTMLElement;
    el.scrollTop = 0;
    await new Promise(r => setTimeout(r, 500));
    const deltas: number[] = [];
    let prev = await new Promise<number>(r => requestAnimationFrame(r));
    for (let i = 0; i < 240; i++) {
      el.scrollTop += px;
      const now = await new Promise<number>(r => requestAnimationFrame(r));
      deltas.push(now - prev);
      prev = now;
    }
    el.scrollTop = 0;
    return { max: Math.round(Math.max(...deltas)), over50: deltas.filter(d => d > 50).length };
  }, step);

type Frames = Awaited<ReturnType<typeof scrollFrames>>;
type Run = { expand: number; close: number; open: number; slow: Frames; fast: Frames };

type Tone = 'blue' | 'green' | 'red' | 'gray' | 'none';
const TONES: Record<Tone, string> = {
  blue: 'xanh dương',
  green: 'xanh lá',
  red: 'đỏ',
  gray: 'xám',
  none: 'không nền',
};

/** Nền của nút so với màu `filled` của `tone` (hoặc trong suốt) và tương phản chữ/nền. */
const paint = (target: Locator, tone: Tone) =>
  target.evaluate((el, name) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
    const rgba = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    };
    const lum = (color: number[]) => {
      const [r, g, b] = color.slice(0, 3).map(v => (v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const style = getComputedStyle(el);
    const bg = rgba(style.backgroundColor);
    if (name === 'none') return { ok: bg[3] === 0, actual: style.backgroundColor, ratio: 0 };
    const probe = el.appendChild(document.createElement('span'));
    probe.style.backgroundColor = `var(--mantine-color-${name}-filled)`;
    const want = rgba(getComputedStyle(probe).backgroundColor);
    probe.remove();
    const [low, high] = [lum(rgba(style.color)), lum(bg)].sort((a, b) => a - b);
    return { ok: String(bg) === String(want), actual: style.backgroundColor, ratio: (high + 0.05) / (low + 0.05) };
  }, tone);

/** Kiểm màu từng nút (tương phản ≥ 4,5:1 với nút có nền) rồi chụp một ảnh khoanh đủ các nút. */
async function checkColors(page: Page, id: string, checks: [Locator, Tone, string][]) {
  await page.mouse.move(0, 0);
  const notes: Note[] = [];
  for (const [i, [target, tone, name]] of checks.entries()) {
    await expect(target).toBeVisible({ timeout: 15_000 });
    if (tone !== 'none') await expect(target).toBeEnabled();
    await expect.poll(async () => (await paint(target, tone)).ok, { message: `${name}: ${TONES[tone]}` }).toBe(true);
    const { actual, ratio } = await paint(target, tone);
    if (tone !== 'none') expect(ratio, `${name}: tương phản`).toBeGreaterThanOrEqual(4.5);
    const contrast = tone === 'none' ? '' : `, ${ratio.toFixed(2)}:1`;
    notes.push({
      target,
      text: `${i + 1}. ${name}: ${TONES[tone]}`,
      detail: `Mong đợi: ${TONES[tone]}\nThực tế: ${actual}${contrast}`,
      zoom: i === 0,
      place: i % 2 ? 'top' : 'bottom',
    });
  }
  await shot(page, id, notes);
}

/** Mục đang bật của SegmentedControl: chữ trắng, miếng nền xanh dương nằm đúng dưới mục đó. */
async function checkSegment(page: Page, root: Locator, active: string, id: string) {
  await page.mouse.move(0, 0);
  const label = root
    .locator('.mantine-SegmentedControl-label')
    .filter({ hasText: new RegExp(`^${escapeRe(active)}$`) });
  const indicator = root.locator('.mantine-SegmentedControl-indicator');
  await expect(label).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect.poll(async () => (await paint(indicator, 'blue')).ok).toBe(true);
  await expect
    .poll(async () => Math.abs(((await indicator.boundingBox())?.x ?? 0) - ((await label.boundingBox())?.x ?? 99)))
    .toBeLessThanOrEqual(2);
  await shot(page, id, [{ target: label, text: `Đang bật "${active}": xanh dương, chữ trắng`, zoom: true }]);
}

/** Vạch màu và ô trạng thái sát mép thẻ, không có khe. */
async function checkCard(page: Page, profile: Locator, id: string) {
  await expect(profile).toBeVisible();
  const gap = await profile.evaluate(el => {
    const box = el.getBoundingClientRect();
    const status = (el.firstElementChild as HTMLElement).getBoundingClientRect();
    const stripe = getComputedStyle(el, '::before');
    return {
      left: status.left - box.left - el.clientLeft,
      top: status.top - box.top - el.clientTop,
      bottom: box.bottom - el.clientTop - status.bottom,
      stripe: `${stripe.left} ${stripe.width} ${stripe.backgroundColor}`,
    };
  });
  for (const side of [gap.left, gap.top, gap.bottom]) expect(Math.abs(side)).toBeLessThanOrEqual(0.5);
  expect(gap.stripe).toMatch(/^0px [1-9]/);
  await shot(page, id, [
    {
      target: profile,
      text: 'Vạch màu và ô trạng thái không có khe',
      detail: `Mong đợi: khe ≤ 0,5px\nThực tế: trái ${gap.left}, trên ${gap.top}, dưới ${gap.bottom}`,
      zoom: true,
      place: 'right',
    },
  ]);
}

/** Dải kéo sidebar: trong suốt, rê chuột thì xanh, kéo 100px thì sidebar rộng thêm. */
async function checkSplitter(page: Page, id: string) {
  const handle = page.locator('.ds-split').filter({ visible: true }).first();
  await page.mouse.move(0, 0);
  await expect.poll(async () => (await paint(handle, 'none')).ok).toBe(true);
  const before = (await handle.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  await page.mouse.move(x, y);
  const accent = await handle.evaluate(el => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.backgroundColor = 'var(--ds-accent)';
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return color;
  });
  await expect(handle).toHaveCSS('background-color', accent);
  await shot(page, `${id}-hover`, [
    { target: handle, text: 'Rê chuột vào dải sidebar: xanh', detail: `Thực tế: ${accent}` },
  ]);
  await page.mouse.down();
  await page.mouse.move(x + 100, y, { steps: 10 });
  await page.mouse.up();
  const moved = async () => ((await handle.boundingBox())?.x ?? 0) - before.x;
  await expect.poll(moved).toBeGreaterThanOrEqual(90);
  expect(await moved()).toBeLessThanOrEqual(110);
  await shot(page, `${id}-dragged`, [
    {
      target: handle,
      text: 'Kéo 100px: sidebar rộng thêm',
      detail: `Mong đợi: +100px\nThực tế: +${Math.round(await moved())}px`,
    },
  ]);
}

/** Màu icon theo loại và màu chữ của một hàng trong cây. */
async function kindColors(row: Locator, kind: string) {
  const icon = row.locator('svg').last();
  await expect(icon).toHaveAttribute('stroke', `var(--ds-kind-${kind})`);
  return icon.evaluate(el => ({
    icon: getComputedStyle(el).stroke,
    text: getComputedStyle(el.closest('.ds-row') ?? (el.parentElement as Element)).color,
  }));
}

/** Tạo hồ sơ MinIO qua giao diện nếu chưa có, chọn và kết nối; trả về panel và thẻ bucket thử. */
async function openS3(page: Page) {
  await switchMode(page, 's3');
  await hideToasts(page);
  const { body } = await callBackend<SavedS3>(page, 'ProfileHandler', 'GetAllConnectionProfile');
  if (!Object.values(body?.connectionProfiles ?? {}).some(p => p.name === S3.name)) {
    const form = (key: string) => t(CONNECT, `form.label.${key}`);
    await button(page, PROFILE_NS, 'tooltip.createProfile').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('MinIO', { exact: true }).click();
    await dialog.getByRole('textbox', { name: form('name') }).fill(S3.name);
    await dialog.getByRole('textbox', { name: form('endpoint') }).fill(s3Env.endpoint);
    await dialog.locator('button', { hasText: t('pages/s3/components/inputs', 'regionCombobox.placeholder') }).click();
    await page
      .getByRole('option', { name: new RegExp(escapeRe(s3Env.region)) })
      .first()
      .click();
    await dialog.getByRole('textbox', { name: form('accessKey') }).fill(s3Env.accessKey);
    await dialog.getByLabel(form('secretKey'), { exact: true }).fill(s3Env.secretKey);
    await dialog.getByLabel(form('savePassword')).check();
    await button(dialog, CONNECT, 'form.button.createProfile').click();
    await expect(dialog).toBeHidden();
  }
  const panel = page.getByRole('tabpanel').filter({ visible: true }).first();
  await panel.locator('[aria-haspopup="listbox"]').first().click();
  await page.getByRole('option').filter({ hasText: S3.name }).first().click();
  const connect = button(panel, LAYOUT, 'tooltip.connect');
  if (await connect.isEnabled()) await connect.click();
  const bucket = panel.locator('.mantine-Card-root', { hasText: BUCKET });
  await expect(bucket).toBeVisible({ timeout: 30_000 });
  return { panel, bucket };
}

// ---------- Dải tab S3, SQL, ERD (VF-MGD-14, VF-MGD-15) ----------

const addTabButton = (scope: Page | Locator) => button(scope, 'common', 'tab.add');
/** Dải tab trang (có nút +) đang hiện; không lẫn với dải tab Data/Structure hay kết quả truy vấn. */
const tabStrip = (page: Page) =>
  page
    .getByRole('tablist')
    .filter({ has: addTabButton(page) })
    .filter({ visible: true });
const tabIdsOf = (tabs: Locator) => tabs.evaluateAll(list => list.map(el => el.id));
const box = async (target: Locator) => (await target.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };

/** Trang ERD mới trong cùng context; warning/error trên trang được gom để kiểm khi đóng. */
async function openErd(main: Page) {
  const erd = await main.context().newPage();
  const errors: string[] = [];
  erd.on('console', msg => {
    if ((msg.type() === 'warning' || msg.type() === 'error') && !msg.text().includes('Browser Environment Detected'))
      errors.push(`[${msg.type()}] ${msg.text()}`);
  });
  erd.on('pageerror', err => errors.push(`[pageerror] ${err.message}`));
  await erd.goto('/?window=erd');
  await hideToasts(erd);
  await expect(addTabButton(erd)).toBeVisible({ timeout: 30_000 });
  const close = async () => {
    await erd.close();
    expect(errors, 'console cửa sổ ERD phải sạch').toEqual([]);
  };
  return { erd, close };
}

/** Thêm hoặc đóng tab (từ cuối) tới khi dải có đúng `count` tab; app hỏi trước khi đóng thì đồng ý, tab SQL chưa lưu thì không lưu. */
async function setTabs(page: Page, count: number) {
  const strip = tabStrip(page);
  const tabs = strip.getByRole('tab');
  await expect(addTabButton(strip)).toBeVisible();
  for (let n = await tabs.count(); n > count; n--) {
    await button(tabs.nth(n - 1), 'common', 'tab.close').click();
    const dialog = page.getByRole('dialog');
    await expect.poll(async () => (await tabs.count()) < n || (await dialog.isVisible())).toBe(true);
    if (await dialog.isVisible()) {
      await button(dialog, 'common', 'button.OK')
        .or(button(dialog, TAB, 'fileChoice.dontSave'))
        .click();
      await expect(dialog).toBeHidden();
    }
    await expect(tabs).toHaveCount(n - 1);
  }
  for (let n = await tabs.count(); n < count; n++) {
    await addTabButton(strip).click();
    await expect(tabs).toHaveCount(n + 1);
  }
  return tabs;
}

/** Cạnh trái, phải của tab đang chọn: `true` = đi thẳng (chân cong bị cắt bằng clip-path của ::after). */
const straightEdges = (tab: Locator) =>
  tab.evaluate(el => {
    const clip = getComputedStyle(el, '::after').clipPath;
    const inner = /^inset\((.*)\)$/.exec(clip)?.[1] ?? '';
    const parts = inner.split(' ').map(Number.parseFloat);
    if (!inner || parts.some(Number.isNaN)) throw new Error(`clip-path không đọc được: ${clip}`);
    const [top, right = top, , left = right] = parts;
    return { left: left > 0, right: right > 0 };
  });

const edgeText = (e: { left: boolean; right: boolean }) =>
  `trái ${e.left ? 'thẳng' : 'cong'}, phải ${e.right ? 'thẳng' : 'cong'}`;

/** Cỡ ô chân cong (px) của tab đang chọn hoặc ảnh kéo; chân thò ra ngoài hộp tab `foot - 1`. */
const footSize = (tab: Locator) => tab.evaluate(el => -Number.parseFloat(getComputedStyle(el, '::after').right));

/** UI-18: khoảng từ tab cuối đang chọn tới nút đứng sau vừa đủ chân cong; chân không đè nút, không bị dải cắt. */
async function checkEndGap(strip: Locator, tab: Locator, next: Locator, label: string) {
  const foot = await footSize(tab);
  const tabBox = await box(tab);
  const right = tabBox.x + tabBox.width;
  const gap = (await box(next)).x - right;
  const clip = await strip.evaluate(el => (el.firstElementChild as HTMLElement).getBoundingClientRect().right);
  const tip = right + foot - 1;
  expect(gap, `${label}: chân cong không đè nút`).toBeGreaterThanOrEqual(foot - 1.5);
  expect(gap, `${label}: khoảng trống không rộng hơn chân cong`).toBeLessThanOrEqual(foot + 0.5);
  expect(tip, `${label}: khung cuộn không cắt chân`).toBeLessThanOrEqual(clip + 0.5);
  return `Mong đợi: khoảng ${foot - 1}–${foot}px, mũi chân ≤ mép khung cuộn\nThực tế: ${gap.toFixed(1)}px, ${tip.toFixed(1)} ≤ ${clip.toFixed(1)}`;
}

/** Chọn tab, kiểm hai cạnh; có `id` thì chụp ảnh, kèm các ghi chú `more`. */
async function checkEdges(
  page: Page,
  tab: Locator,
  left: boolean,
  right: boolean,
  label: string,
  id?: string,
  more: Note[] = []
) {
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  await page.mouse.move(0, 0);
  const want = { left, right };
  await expect.poll(() => straightEdges(tab), { message: label }).toEqual(want);
  if (!id) return;
  const actual = edgeText(await straightEdges(tab));
  await shot(page, id, [
    {
      target: tab,
      text: label,
      detail: `Mong đợi: ${edgeText(want)}\nThực tế: ${actual}`,
      zoom: true,
      place: 'bottom',
    },
    ...more,
  ]);
}

/** Kéo `from` tới đúng chỗ `to`, giữ nguyên nút chuột (chưa thả). */
async function holdDrag(page: Page, from: Locator, to: Locator) {
  const a = await box(from);
  const b = await box(to);
  const x = a.x + a.width / 2;
  const y = a.y + a.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  const end = { x: x + b.x - a.x, y };
  await page.mouse.move(end.x, end.y, { steps: 20 });
  return end;
}

/** Giữ kéo 1 giây, rê thêm qua nút +: không tooltip nào; chụp, thả, hai tab phải đổi chỗ. */
async function checkDrag(page: Page, from: Locator, to: Locator, id: string) {
  const tabs = tabStrip(page).getByRole('tab');
  const tips = page.getByRole('tooltip').filter({ visible: true });
  const before = await tabIdsOf(tabs);
  const fromId = await from.getAttribute('id');
  const toId = await to.getAttribute('id');
  const end = await holdDrag(page, from, to);
  await page.waitForTimeout(1_000);
  await expect(tips).toHaveCount(0);
  const add = await box(addTabButton(tabStrip(page)));
  await page.mouse.move(add.x + add.width / 2, add.y + add.height / 2, { steps: 10 });
  await page.waitForTimeout(1_000);
  await expect(tips).toHaveCount(0);
  // Về đúng điểm đã kéo tới; đo lại ô của `to` lúc này sẽ ra chỗ đã dịch của nó.
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.waitForTimeout(1_000);
  const count = await tips.count();
  expect(count, 'không tooltip khi đang kéo').toBe(0);
  await shot(page, id, [
    {
      target: tabStrip(page),
      text: 'Đang giữ kéo tab: không tooltip',
      detail: `Mong đợi: 0 tooltip\nThực tế: ${count}`,
      place: 'bottom',
    },
  ]);
  await page.mouse.up();
  const want = before.map(x => (x === fromId ? toId : x === toId ? fromId : x));
  await expect.poll(() => tabIdsOf(tabs), { message: 'thả thì hai tab đổi chỗ' }).toEqual(want);
}

/** Đếm mỗi khung hình số tab có nhãn trống; gọi hàm trả về để dừng và lấy kết quả. */
async function watchLabels(page: Page) {
  const state = await page.evaluateHandle(() => {
    const seen = { frames: 0, empty: 0, stop: false };
    const tick = () => {
      for (const tab of document.querySelectorAll<HTMLElement>('[role="tab"]')) if (!tab.innerText.trim()) seen.empty++;
      seen.frames++;
      if (!seen.stop) requestAnimationFrame(tick);
    };
    tick();
    return seen;
  });
  return () =>
    state.evaluate(seen => {
      seen.stop = true;
      return { frames: seen.frames, empty: seen.empty };
    });
}

/** Nền tab đang chọn, nền thanh công cụ ERD và đáy phần nối của tab so với mép trên thanh công cụ. */
const erdJoin = (tab: Locator) =>
  tab.evaluate(el => {
    const bar = document.querySelector('.ds-bar') as HTMLElement;
    const join = Number.parseFloat(getComputedStyle(el, '::before').height);
    return {
      tab: getComputedStyle(el).backgroundColor,
      bar: getComputedStyle(bar).backgroundColor,
      // Phần nối bắt đầu ngay trên viền dưới 1px của tab.
      gap: bar.getBoundingClientRect().top - (el.getBoundingClientRect().bottom - 1 + join),
    };
  });

async function checkErdTabs(page: Page, theme: string, size: string) {
  const id = `VF-MGD-14-${theme}-${size}`;
  await saveSettings(page, { theme, size });
  await openPgTable(page);
  const sqlTab = tabStrip(page).getByRole('tab', { selected: true });
  const sqlBg = await sqlTab.evaluate(el => getComputedStyle(el).backgroundColor);
  await shot(page, `${id}-sql`, [
    { target: sqlTab, text: 'Tab đang chọn của SQL', detail: `Nền: ${sqlBg}`, zoom: true, place: 'bottom' },
  ]);

  const pid = (await card(page, PG.name).getAttribute('data-profile-key')) ?? '';
  const schema = page.locator(`[data-profile-key="${pid}"][data-schema="${ERD_SCHEMA}"]`);
  await schema.click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErd'), exact: true }).click();
  const { erd, close } = await openErd(page);
  const tabs = tabStrip(erd).getByRole('tab');
  const first = tabs.first();
  await expect(first).toHaveText(t(ERD, 'erd.title', { schema: ERD_SCHEMA }), { timeout: 30_000 });
  await expect(button(erd, ERD, 'erd.refresh')).toBeEnabled({ timeout: 30_000 });
  await erd.mouse.move(0, 0);

  await expect.poll(async () => (await erdJoin(first)).tab, { message: 'cùng màu nền với SQL' }).toBe(sqlBg);
  const join = await erdJoin(first);
  expect(join.bar, 'thanh công cụ cùng nền tab').toBe(join.tab);
  expect(join.gap, 'phần nối chạm thanh công cụ').toBeLessThanOrEqual(0.5);
  await expect.poll(async () => (await straightEdges(first)).left, { message: 'cạnh trái tab đầu thẳng' }).toBe(true);
  await shot(erd, `${id}-erd`, [
    {
      target: first,
      text: '1. Tab ERD đang chọn: nền như SQL, cạnh trái thẳng',
      detail: `Mong đợi: nền ${sqlBg}, trái thẳng\nThực tế: ${join.tab}, ${edgeText(await straightEdges(first))}`,
      zoom: true,
      place: 'bottom',
    },
    {
      target: erd.locator('.ds-bar'),
      text: '2. Thanh công cụ liền với tab',
      detail: `Mong đợi: cùng nền, không khe\nThực tế: ${join.bar}, khe ${join.gap.toFixed(2)}px`,
      place: 'bottom',
    },
  ]);

  // Tab trống chọn hồ sơ (database s3b, schema public): id tab đổi, nhãn không được trống ở khung hình nào.
  const labels = await watchLabels(erd);
  await addTabButton(tabStrip(erd)).click();
  await expect(tabs).toHaveCount(2);
  await erd.locator('button[aria-haspopup="listbox"]').first().click();
  await erd.getByRole('option').filter({ hasText: PG.name }).first().click();
  const picked = tabs.nth(1);
  await expect(picked).toHaveText(t(ERD, 'erd.title', { schema: 'public' }), { timeout: 30_000 });
  await expect(button(erd, ERD, 'erd.refresh')).toBeEnabled({ timeout: 30_000 });
  await erd.waitForTimeout(500);
  const seen = await labels();
  expect(seen.frames).toBeGreaterThan(1);
  expect(seen.empty, 'khung hình có nhãn tab trống').toBe(0);
  await expect(tabs).toHaveCount(2);
  await shot(erd, `${id}-label`, [
    {
      target: picked,
      text: 'Tab trống đã chọn schema public',
      detail: `Mong đợi: không khung hình nào nhãn trống\nThực tế: ${seen.empty}/${seen.frames} khung`,
      place: 'bottom',
    },
  ]);

  // Kéo khi tooltip của nhãn đang mở.
  await first.getByText(t(ERD, 'erd.title', { schema: ERD_SCHEMA }), { exact: true }).hover();
  const tip = erd.getByRole('tooltip').filter({ visible: true });
  await expect(tip).toContainText(ERD_SCHEMA);
  await shot(erd, `${id}-tooltip`, [{ target: tip, text: 'Tooltip nhãn đang mở trước khi kéo', place: 'bottom' }]);
  await checkDrag(erd, first, picked, `${id}-drag`);
  await erd.mouse.move(0, 0);
  await expect(tip).toHaveCount(0);
  const moved = tabs.nth(1);
  await moved.getByText(t(ERD, 'erd.title', { schema: ERD_SCHEMA }), { exact: true }).hover();
  await expect(tip).toContainText(ERD_SCHEMA);
  await shot(erd, `${id}-dropped`, [
    { target: moved, text: '1. Đã đổi chỗ sang vị trí thứ hai', place: 'bottom' },
    { target: tip, text: '2. Rê lại: có tooltip', detail: `Thực tế: ${await tip.innerText()}`, place: 'bottom' },
  ]);
  await close();

  // Kéo tab SQL cũng không tooltip.
  // Kéo tab truy vấn mới cuối cùng trọn sang chỗ tab mới kề trước nên hai tab chắc chắn đổi chỗ.
  const sqlTabs = tabStrip(page).getByRole('tab');
  const had = await sqlTabs.count();
  const n = had + 2;
  await setTabs(page, n);
  await expect(sqlTabs.nth(n - 1)).toHaveAttribute('aria-selected', 'true');
  await checkDrag(page, sqlTabs.nth(n - 1), sqlTabs.nth(n - 2), `${id}-sql-drag`);
}

/** Thu hẹp cửa sổ có chủ ý (dải tràn với ít tab) và thêm tab tới khi có mũi tên cuộn; trả mũi tên phải. */
async function overflowStrip(page: Page) {
  const strip = tabStrip(page);
  const tabs = strip.getByRole('tab');
  await page.setViewportSize({ width: 1000, height: 1080 });
  const toRight = button(strip, 'common', 'tab.scrollRight');
  for (let n = await tabs.count(); n < 20 && !(await toRight.isVisible()); n++) {
    await addTabButton(strip).click();
    await expect(tabs).toHaveCount(n + 1);
    await page.waitForTimeout(250);
  }
  await expect(toRight).toBeVisible();
  return toRight;
}

/** Toàn bộ kiểm cạnh của một dải (S3, SQL hoặc ERD) đang có ba tab; trả chiều cao dải và khoảng cách tới nút +. */
async function checkStrip(page: Page, id: string, full: boolean) {
  const strip = tabStrip(page);
  const tabs = await setTabs(page, 3);
  const only = (name: string) => (full ? `${id}-${name}` : undefined);

  await checkEdges(page, tabs.nth(0), true, false, 'Tab đầu', only('first'));
  await checkEdges(page, tabs.nth(1), false, false, 'Tab giữa', only('middle'));
  const add = addTabButton(strip);
  const addX = (await box(add)).x;
  await checkEdges(page, tabs.nth(2), false, false, 'Tab cuối');
  await page.waitForTimeout(300);
  const addGap = await checkEndGap(strip, tabs.nth(2), add, 'không tràn, nút +');
  expect(Math.abs((await box(add)).x - addX), 'nút + đứng yên khi đổi tab chọn').toBeLessThanOrEqual(0.5);
  await checkEdges(page, tabs.nth(2), false, false, '1. Tab cuối: đủ hai chân', `${id}-last`, [
    {
      target: add,
      text: '2. Khoảng trống vừa đủ chân cong, không đè nút +',
      detail: addGap,
      zoom: true,
      place: 'bottom',
    },
  ]);
  const last = await box(tabs.nth(2));
  const size = { height: (await box(strip)).height, gap: (await box(add)).x - last.x - last.width };

  await setTabs(page, 1);
  await checkEdges(page, tabs.first(), true, false, 'Còn một tab', only('single'));

  await setTabs(page, 4);
  await checkEdges(page, tabs.nth(3), false, false, 'Tab vừa thêm là tab cuối');
  await checkEdges(page, tabs.nth(2), false, false, 'Tab cuối cũ thành tab giữa');
  await setTabs(page, 3);
  await checkEdges(page, tabs.nth(2), false, false, 'Đóng tab cuối: tab cuối mới', only('closed'));

  const order = await tabIdsOf(tabs);
  await holdDrag(page, tabs.nth(0), tabs.nth(2));
  await page.mouse.up();
  // dnd-kit nuốt click trong 50 ms sau khi thả.
  await page.waitForTimeout(100);
  await expect.poll(() => tabIdsOf(tabs)).toEqual([order[1], order[2], order[0]]);
  await checkEdges(page, tabs.nth(2), false, false, 'Tab khác kéo xuống cuối', only('dragged'));

  const toRight = await overflowStrip(page);
  const end = tabs.last();
  await end.click();
  for (let i = 0; i < 20 && (await toRight.isEnabled()); i++) {
    await toRight.click();
    await page.waitForTimeout(400);
  }
  await expect(toRight).toBeDisabled();
  await page.mouse.move(0, 0);
  await expect.poll(() => straightEdges(end), { message: 'tràn: đủ hai chân' }).toEqual({ left: false, right: false });
  const arrow = button(strip, 'common', 'tab.scrollLeft');
  const arrowGap = await checkEndGap(strip, end, arrow, 'tràn, nút cuộn');
  await shot(page, `${id}-overflow`, [
    {
      target: end,
      text: '1. Tràn, cuộn hết phải: tab cuối đủ hai chân, chân phải không bị cắt',
      detail: `Mong đợi: trái cong, phải cong\nThực tế: ${edgeText(await straightEdges(end))}`,
      zoom: true,
      place: 'bottom',
    },
    {
      target: arrow,
      text: '2. Khoảng trống vừa đủ chân cong, không đè nút cuộn',
      detail: arrowGap,
      zoom: true,
      place: 'bottom',
    },
  ]);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await setTabs(page, 3);
  return size;
}

// ---------- Kéo tab: ảnh kéo, chặn ở mép, đổi chỗ (VF-MGD-16, VF-MGD-17) ----------
// Trang có thể sập sau khoảng 13 lượt kéo dài: mỗi trang (tính từ lần tải lại) kéo tối đa 8 lượt.

const dragPicture = (page: Page) => page.locator('[data-tab-drag-picture] [data-active]');
// Id tab ERD theo schema là chuỗi JSON có dấu nháy kép: phải escape trong selector.
const tabById = (page: Page, id: string) => page.locator(`[id=${JSON.stringify(id)}]`);
const px = (n: number) => n.toFixed(1);

/** Chụp khi đang giữ kéo. Ảnh phóng to có thể phát `resize` làm dnd-kit huỷ lượt kéo: chặn sự kiện trong lúc chụp. */
async function shotHeld(page: Page, id: string, notes: Note[]) {
  const block = await page.evaluateHandle(() => {
    const stop = (event: Event) => event.stopImmediatePropagation();
    window.addEventListener('resize', stop, true);
    return () => window.removeEventListener('resize', stop, true);
  });
  await shot(page, id, notes);
  await page.waitForTimeout(200);
  await block.evaluate(off => off());
  await expect(page.locator('[data-tab-drag-shield]'), 'chụp ảnh không được làm huỷ lượt kéo').toHaveCount(1);
}

/** Đưa dải về ba tab, chọn tab cuối (tab sắp kéo chưa chọn) và chờ tab đứng yên. */
async function threeTabs(page: Page) {
  const tabs = await setTabs(page, 3);
  await tabs.nth(2).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  return { tabs, order: await tabIdsOf(tabs) };
}

/** Nhấn vào giữa tab, giữ nút chuột; trả hàm rê ngang cách điểm nhấn `dx` px. */
async function press(page: Page, tab: Locator) {
  const from = await box(tab);
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  return (dx: number, steps = 5) => {
    const right = (page.viewportSize()?.width ?? 1920) - 1;
    return page.mouse.move(Math.min(Math.max(x + dx, 1), right), y, { steps });
  };
}

/** Chờ ảnh kéo biến mất và dnd-kit thôi nuốt click. */
async function settled(page: Page) {
  await expect(dragPicture(page)).toHaveCount(0);
  await page.waitForTimeout(100);
}

async function cancelDrag(page: Page) {
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await settled(page);
}

/** Màu, phần nối xuống nội dung và vị trí dọc của một tab (tab thật hoặc ảnh kéo). */
const tabLook = (tab: Locator) =>
  tab.evaluate(el => {
    const style = getComputedStyle(el);
    const join = getComputedStyle(el, '::before');
    const rect = el.getBoundingClientRect();
    return {
      colors: [style.backgroundColor, style.color, join.backgroundColor].join(' | '),
      y: rect.top,
      height: rect.height,
      join: Number.parseFloat(join.height),
    };
  });

/** Gọi trước khi kéo `tab`; hàm trả về kiểm nội dung đã đổi sang tab đó (ERD không có panel: so chữ trong `main`). */
async function watchContent(page: Page, tab: Locator, erd: boolean) {
  if (!erd) {
    const panel = tabById(page, (await tab.getAttribute('aria-controls')) ?? '');
    await expect(panel).toBeHidden();
    return () => expect(panel, 'nội dung của tab đang kéo hiện ra').toBeVisible();
  }
  const main = page.getByRole('main');
  const before = await main.innerText();
  return () => expect.poll(() => main.innerText(), { message: 'nội dung đổi theo tab đang kéo' }).not.toBe(before);
}

/** VF-MGD-16 trên một dải: kéo tab giữa (giữ, quá đầu, quá cuối), kéo nhanh quá cuối, kéo trên dải tràn. Ba lượt. */
async function checkDragStrip(page: Page, id: string, full: boolean, erd: boolean) {
  const strip = tabStrip(page);
  const tabs = await setTabs(page, 3);
  await tabs.nth(0).click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  const order = await tabIdsOf(tabs);
  const first = await box(tabs.nth(0));
  const last = await box(tabs.nth(2));
  const lastRight = last.x + last.width;
  const add = await box(addTabButton(strip));
  const selected = await tabLook(tabs.nth(0));
  const picture = dragPicture(page);
  const rightOfPicture = async () => {
    const b = await box(picture);
    return b.x + b.width;
  };

  // Lượt 1: tab giữa chưa chọn.
  const mid = tabById(page, order[1]);
  await expect(mid).toHaveAttribute('aria-selected', 'false');
  const switched = await watchContent(page, mid, erd);
  const move = await press(page, mid);
  await move(20);
  await expect(mid, 'kéo là chọn ngay').toHaveAttribute('aria-selected', 'true');
  await switched();
  await page.waitForTimeout(300);
  const look = await tabLook(picture);
  expect(look.colors, 'ảnh kéo cùng màu tab đang chọn').toBe(selected.colors);
  expect(Math.abs(look.y - selected.y), 'cùng mép trên').toBeLessThanOrEqual(1);
  expect(Math.abs(look.height - selected.height), 'cùng chiều cao').toBeLessThanOrEqual(1);
  expect(look.join, 'phần nối xuống nội dung').toBe(selected.join);
  expect(look.join).toBeGreaterThan(0);
  await expect.poll(() => straightEdges(picture), { message: 'đủ hai chân' }).toEqual({ left: false, right: false });
  await shotHeld(page, `${id}-mid`, [
    {
      target: picture,
      text: 'Đang giữ tab giữa: được chọn ngay, nội dung đổi theo, liền nội dung, đủ hai chân',
      detail: `Mong đợi: y ${px(selected.y)}, cao ${px(selected.height)}, nối ${selected.join}px, màu như tab chọn\nThực tế: y ${px(look.y)}, cao ${px(look.height)}, nối ${look.join}px, ${look.colors === selected.colors ? 'trùng màu' : 'khác màu'}`,
      zoom: true,
      place: 'bottom',
    },
  ]);

  await move(-1920, 10);
  await expect
    .poll(async () => Math.abs((await box(picture)).x - first.x), { message: 'quá đầu: dừng ở chỗ tab đầu' })
    .toBeLessThanOrEqual(1);
  await expect
    .poll(() => straightEdges(picture), { message: 'quá đầu: cạnh trái thẳng' })
    .toEqual({ left: true, right: false });
  if (full) {
    const at = await box(picture);
    await shotHeld(page, `${id}-start`, [
      {
        target: picture,
        text: 'Kéo quá đầu dải: dừng ở chỗ tab đầu, cạnh trái thẳng, không đè viền trái',
        detail: `Mong đợi: x = ${px(first.x)} (±1px)\nThực tế: x = ${px(at.x)}, ${edgeText(await straightEdges(picture))}`,
        zoom: true,
        place: 'bottom',
      },
    ]);
  }

  await move(1920, 10);
  await expect
    .poll(async () => Math.abs((await rightOfPicture()) - lastRight), { message: 'quá cuối: dừng ở chỗ tab cuối' })
    .toBeLessThanOrEqual(1);
  // UI-17: ảnh kéo ở cuối dải giữ chân phải như tab cuối đang chọn.
  await expect
    .poll(() => straightEdges(picture), { message: 'quá cuối: đủ hai chân' })
    .toEqual({ left: false, right: false });
  const right = await rightOfPicture();
  const tip = right + (await footSize(picture)) - 1;
  expect(tip, 'chân ảnh kéo không đè nút +').toBeLessThanOrEqual(add.x + 1.5);
  await shotHeld(page, `${id}-end`, [
    {
      target: picture,
      text: '1. Kéo quá cuối dải: dừng ở chỗ tab cuối, đủ chân phải',
      detail: `Mong đợi: mép phải = ${px(lastRight)} (±1px)\nThực tế: ${px(right)}, ${edgeText(await straightEdges(picture))}`,
      zoom: true,
      place: 'bottom',
    },
    {
      target: addTabButton(strip),
      text: '2. Chân cong không đè nút +',
      detail: `Mong đợi: mũi chân ≤ mép nút\nThực tế: ${px(tip)} ≤ ${px(add.x)}`,
      place: 'right',
    },
  ]);
  await cancelDrag(page);
  expect(await tabIdsOf(tabs), 'Esc: thứ tự cũ').toEqual(order);
  await expect(mid, 'Esc: tab vẫn được chọn').toHaveAttribute('aria-selected', 'true');

  // Lượt 2: kéo thật nhanh tab đầu quá cuối rồi thả (bước đầu chỉ kích hoạt kéo nên cần vài bước).
  const fast = await press(page, tabById(page, order[0]));
  await fast(1920, 3);
  await page.mouse.up();
  await settled(page);
  await expect
    .poll(() => tabIdsOf(tabs), { message: 'kéo nhanh quá cuối: vào vị trí cuối' })
    .toEqual([order[1], order[2], order[0]]);
  if (full) {
    await shot(page, `${id}-fast`, [
      {
        target: tabById(page, order[0]),
        text: 'Kéo nhanh quá cuối rồi thả: tab vào vị trí cuối',
        detail: 'Mong đợi: tab đầu cũ đứng cuối\nThực tế: đứng cuối',
        place: 'bottom',
      },
    ]);
  }

  // Lượt 3: dải tràn.
  await overflowStrip(page);
  await tabs.last().click();
  await page.waitForTimeout(500);
  const many = await tabIdsOf(tabs);
  const frame = await strip.evaluate(el => {
    const view = el.firstElementChild as HTMLElement;
    const rect = view.getBoundingClientRect();
    const foot = Number.parseFloat(getComputedStyle(view.firstElementChild as HTMLElement).paddingLeft);
    return { left: rect.left + foot, right: rect.right - foot };
  });
  const scroll = await press(page, tabs.last());
  await scroll(-20);
  await scroll(-1000, 10);
  await expect
    .poll(async () => Math.abs((await box(picture)).x - frame.left), { message: 'tràn: dừng ở mép trái khung cuộn' })
    .toBeLessThanOrEqual(1);
  const left = (await box(picture)).x;
  await scroll(1000, 10);
  await expect
    .poll(async () => Math.abs((await rightOfPicture()) - frame.right), { message: 'tràn: dừng ở mép phải khung cuộn' })
    .toBeLessThanOrEqual(1);
  const end = await rightOfPicture();
  const arrow = button(strip, 'common', 'tab.scrollLeft');
  const arrowX = (await box(arrow)).x;
  expect(end + (await footSize(picture)) - 1, 'tràn: chân ảnh kéo không đè mũi tên').toBeLessThanOrEqual(arrowX + 1.5);
  if (full) {
    await shotHeld(page, `${id}-overflow`, [
      {
        target: picture,
        text: '1. Dải tràn: ảnh kéo dừng ở mép khung cuộn',
        detail: `Mong đợi: trái ${px(frame.left)}, phải ${px(frame.right)} (±1px)\nThực tế: trái ${px(left)}, phải ${px(end)}`,
        zoom: true,
        place: 'bottom',
      },
      {
        target: arrow,
        text: '2. Ảnh kéo và chân cong không đè mũi tên cuộn',
        detail: `Mong đợi: mũi chân ≤ mép mũi tên\nThực tế: mép ảnh ${px(end)}, mũi tên ${px(arrowX)}`,
        place: 'bottom',
      },
    ]);
  }
  await cancelDrag(page);
  expect(await tabIdsOf(tabs), 'Esc: thứ tự cũ').toEqual(many);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await setTabs(page, 3);
}

/** Cửa sổ ERD mở từ schema của case: tab đầu là sơ đồ, khác nội dung tab trống. */
async function openErdSchema(page: Page) {
  await openPgTable(page);
  const pid = (await card(page, PG.name).getAttribute('data-profile-key')) ?? '';
  await page.locator(`[data-profile-key="${pid}"][data-schema="${ERD_SCHEMA}"]`).click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErd'), exact: true }).click();
  const view = await openErd(page);
  await expect(button(view.erd, ERD, 'erd.refresh')).toBeEnabled({ timeout: 30_000 });
  return view;
}

/** Ba tab; tab đầu chưa chọn sắp được kéo sang tab giữa. `dxAt(r)`: rê bao xa thì ảnh kéo phủ tỷ lệ `r` ô tab giữa. */
async function prepareSwap(page: Page) {
  const { tabs, order } = await threeTabs(page);
  const a = tabById(page, order[0]);
  const b = tabById(page, order[1]);
  const aBox = await box(a);
  const bBox = await box(b);
  // Ô nhận của tab là khung bọc ngoài cùng (hai cấp trên role="tab").
  const cell = b.locator('xpath=../..');
  const slot = await box(cell);
  const dxAt = (ratio: number) => slot.x - aBox.x - aBox.width + ratio * slot.width;
  const cover = async () => ((await box(dragPicture(page))).x + aBox.width - slot.x) / slot.width;
  const bX = async () => (await box(b)).x;
  const yielded = () => expect.poll(bX, { message: 'tab bên nhường chỗ' }).toBeLessThan(bBox.x - aBox.width / 2);
  const back = () =>
    expect.poll(async () => Math.abs((await bX()) - bBox.x), { message: 'tab bên trả chỗ' }).toBeLessThanOrEqual(0.5);
  // Chỗ `a` sẽ vào khi đổi: mép phải trùng mép phải cũ của `b` (nhãn hai tab có thể rộng khác nhau).
  const target = bBox.x + bBox.width - aBox.width;
  return { tabs, order, a, b, aBox, bBox, cell, target, dxAt, cover, bX, yielded, back };
}

/** Lượt kéo kiểm ngưỡng 50%, rung tay, trả chỗ và Esc. */
async function checkThreshold(page: Page) {
  const id = 'VF-MGD-17';
  const { tabs, order, a, b, aBox, bBox, cell, dxAt, cover, bX, yielded, back } = await prepareSwap(page);
  await expect(a).toHaveAttribute('aria-selected', 'false');
  const move = await press(page, a);
  const percent = async () => `${px((await cover()) * 100)}%`;
  const note = async (name: string, text: string, expected: string, actual: string) =>
    shotHeld(page, `${id}-${name}`, [
      {
        target: dragPicture(page),
        text: '1. Ảnh tab đang kéo',
        detail: `Phủ tab bên: ${await percent()}`,
        place: 'bottom',
      },
      { target: b, text: `2. ${text}`, detail: `Mong đợi: ${expected}\nThực tế: ${actual}`, place: 'right' },
    ]);

  await move(dxAt(0.45));
  await page.waitForTimeout(400);
  expect(Math.abs((await cover()) - 0.45), 'đang phủ 45%').toBeLessThanOrEqual(0.02);
  expect(Math.abs((await bX()) - bBox.x), 'phủ 45%: chưa nhường').toBeLessThanOrEqual(0.5);
  await note('45', 'Phủ 45%: chưa nhường', `x = ${px(bBox.x)}`, `x = ${px(await bX())}`);

  await move(dxAt(0.55));
  await yielded();
  await page.waitForTimeout(400);
  const moved = await bX();
  await note('55', 'Phủ 55%: đã nhường', `x < ${px(bBox.x)}`, `x = ${px(moved)}`);

  // Đếm số lần đích của tab bên đổi (dnd-kit đặt bằng `style.transform`).
  const seen = await cell.evaluateHandle(el => {
    const style = (el as HTMLElement).style;
    const state = { changes: 0, last: style.transform };
    new MutationObserver(() => {
      if (style.transform === state.last) return;
      state.changes++;
      state.last = style.transform;
    }).observe(el, { attributes: true, attributeFilter: ['style'] });
    return state;
  });
  for (let i = 0; i < 30; i++) {
    await move(dxAt(0.5) + (i % 2 ? -3 : 3), 1);
    await page.waitForTimeout(30);
  }
  expect(await seen.evaluate(s => s.changes), 'rung ±3px 30 lần: không đổi thêm').toBe(0);
  await move(dxAt(0.5) - 10);
  await page.waitForTimeout(400);
  const changes = await seen.evaluate(s => s.changes);
  expect(changes, 'kéo ngược 10px: chưa trả chỗ').toBe(0);
  await note('jitter', 'Rung ±3px 30 lần rồi kéo ngược 10px: vẫn nhường', '0 lần đổi', `${changes} lần đổi`);

  await move(dxAt(0.5) - 30);
  await back();
  await note('back30', 'Kéo ngược 30px: trả chỗ', `x = ${px(bBox.x)}`, `x = ${px(await bX())}`);

  await move(dxAt(0.55));
  await yielded();
  await cancelDrag(page);
  await back();
  await expect(a, 'Esc: tab vẫn được chọn').toHaveAttribute('aria-selected', 'true');
  expect(await tabIdsOf(tabs), 'Esc: thứ tự cũ').toEqual(order);
  const aX = (await box(a)).x;
  expect(Math.abs(aX - aBox.x), 'Esc: tab về chỗ cũ').toBeLessThanOrEqual(1);
  await shot(page, `${id}-esc`, [
    {
      target: a,
      text: 'Esc: về chỗ cũ, vẫn được chọn',
      detail: `Mong đợi: x = ${px(aBox.x)}\nThực tế: x = ${px(aX)}`,
      place: 'bottom',
    },
  ]);
}

/** Theo dõi từng khung hình từ lúc nhả chuột tới khi ảnh kéo biến mất. */
const watchDrop = (page: Page, tabId: string) =>
  page.evaluateHandle(id => {
    const state = { done: false, released: 0, ms: 0, both: 0, positions: 0, duration: 0, endX: 0 };
    const real = document.getElementById(id) as HTMLElement;
    // Mỗi dải có một khung ảnh kéo riêng: lấy khung đang có ảnh.
    const held = document.querySelector('[data-tab-drag-picture] [data-active]') as HTMLElement;
    const root = held.closest('[data-tab-drag-picture]') as HTMLElement;
    const visible = () => {
      if (getComputedStyle(real).visibility === 'hidden') return false;
      for (let el: HTMLElement | null = real; el; el = el.parentElement) {
        if (getComputedStyle(el).opacity === '0') return false;
      }
      return true;
    };
    const positions = new Set<number>();
    let slide: Animation | undefined;
    const readEnd = () => {
      const picture = root.querySelector('[data-active]');
      if (picture) state.endX = picture.getBoundingClientRect().x;
    };
    const tick = () => {
      const picture = root.querySelector('[data-active]');
      if (picture) {
        // "Hai bản": tab thật đã hiện mà ảnh còn nằm lệch chỗ (chồng khít ở khung cuối thì không thấy được).
        if (visible() && Math.abs(picture.getBoundingClientRect().x - real.getBoundingClientRect().x) > 1) {
          state.both++;
        }
        if (state.released) {
          readEnd();
          positions.add(Math.round(state.endX));
        }
        if (!slide) {
          // Hiệu ứng thả của dnd-kit là Web Animation trên khung DragOverlay.
          slide = root.firstElementChild
            ?.getAnimations()
            .find(a => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition));
          if (slide) {
            state.duration = Number(slide.effect?.getTiming().duration);
            slide.finished.then(readEnd);
          }
        }
      } else if (state.released) {
        state.ms = performance.now() - state.released;
        state.positions = positions.size;
        state.done = true;
        return;
      }
      requestAnimationFrame(tick);
    };
    window.addEventListener('pointerup', () => Object.assign(state, { released: performance.now() }), {
      capture: true,
      once: true,
    });
    requestAnimationFrame(tick);
    return state;
  }, tabId);

/** Một lượt kéo, thả lệch chỗ (phủ 70%): trượt vào chỗ; `reduced` thì vào ngay. */
async function checkDrop(page: Page, reduced: boolean) {
  const id = `VF-MGD-17-${reduced ? 'reduced' : 'drop'}`;
  const { tabs, order, a, target, dxAt, yielded } = await prepareSwap(page);
  const move = await press(page, a);
  await move(dxAt(0.7));
  await yielded();
  await page.waitForTimeout(400);
  const held = (await box(dragPicture(page))).x;
  await shotHeld(page, `${id}-held`, [
    {
      target: dragPicture(page),
      text: 'Trước khi thả: tab còn lệch chỗ sẽ vào',
      detail: `Chỗ sẽ vào: x = ${px(target)}\nĐang ở: x = ${px(held)}`,
      place: 'bottom',
    },
  ]);
  const drop = await watchDrop(page, order[0]);
  await page.mouse.up();
  await expect.poll(() => drop.evaluate(s => s.done), { message: 'ảnh kéo biến mất sau khi thả' }).toBe(true);
  const seen = await drop.evaluate(s => ({ ...s }));
  await page.waitForTimeout(100);
  await expect.poll(() => tabIdsOf(tabs), { message: 'thả: đổi chỗ' }).toEqual([order[1], order[0], order[2]]);
  const final = (await box(a)).x;
  expect(Math.abs(final - target), 'tab vào đúng chỗ tab bên').toBeLessThanOrEqual(1);
  expect(seen.both, 'số khung hình thấy hai bản').toBe(0);
  if (reduced) {
    expect(seen.duration, 'giảm chuyển động: không trượt').toBe(0);
    expect(seen.ms, 'giảm chuyển động: vào ngay').toBeLessThanOrEqual(100);
  } else {
    expect(seen.duration, 'có hiệu ứng trượt').toBeGreaterThan(0);
    expect(seen.positions, 'số vị trí đi qua khi trượt').toBeGreaterThanOrEqual(2);
    expect(seen.ms, 'trượt xong trong 300 ms').toBeLessThanOrEqual(300);
    expect(Math.abs(seen.endX - final), 'điểm cuối trượt khớp tab').toBeLessThanOrEqual(1);
  }
  await shot(page, id, [
    {
      target: a,
      text: reduced ? 'Giảm chuyển động: thả là vào ngay' : 'Thả lệch chỗ: tab trượt vào chỗ',
      detail: reduced
        ? `Mong đợi: ≤ 100 ms, không trượt, 0 khung hai bản\nThực tế: ${Math.round(seen.ms)} ms, trượt ${seen.duration} ms, ${seen.both} khung`
        : `Mong đợi: ≤ 300 ms, lệch ≤ 1px, 0 khung hai bản\nThực tế: ${Math.round(seen.ms)} ms, lệch ${px(Math.abs(seen.endX - final))}px, ${seen.both} khung`,
      place: 'bottom',
    },
  ]);
}

/** Một lượt kéo tab đầu sang chỗ tab giữa rồi thả (S3, ERD). */
async function checkSwap(page: Page, id: string) {
  const { tabs, order } = await threeTabs(page);
  await holdDrag(page, tabs.nth(0), tabs.nth(1));
  await page.mouse.up();
  await settled(page);
  await expect.poll(() => tabIdsOf(tabs), { message: 'thả: đổi chỗ' }).toEqual([order[1], order[0], order[2]]);
  await expect(tabById(page, order[0])).toHaveAttribute('aria-selected', 'true');
  await shot(page, id, [
    {
      target: tabById(page, order[0]),
      text: 'Kéo tab đầu sang chỗ tab giữa rồi thả: đổi chỗ, tab kéo được chọn',
      detail: 'Mong đợi: đứng thứ hai, được chọn\nThực tế: đứng thứ hai, được chọn',
      place: 'bottom',
    },
  ]);
}

// ---------- Góc bo (VF-MGD-18) ----------

/** Bo (px) theo cỡ giao diện: `box` = góc của tab (0.6875rem), `cell` = ô nhỏ (0.5rem). */
const RADII = {
  small: { box: 9.625, cell: 7 },
  medium: { box: 11, cell: 8 },
  large: { box: 12.375, cell: 9 },
};
type Corner = [target: Locator, kind: 'box' | 'cell' | 'pill', label: string];

const cornerOf = (target: Locator) =>
  target.evaluate(el => {
    const style = getComputedStyle(el);
    return {
      left: Number.parseFloat(style.borderTopLeftRadius),
      right: Number.parseFloat(style.borderTopRightRadius),
      height: el.getBoundingClientRect().height,
    };
  });

/** Đo góc trên phải (khung dưới tab đầu cố ý vuông góc trên trái); `full` thì chụp, mỗi phần tử một ghi chú. */
async function checkCorners(page: Page, id: string, want: (typeof RADII)['small'], full: boolean, items: Corner[]) {
  const notes: Note[] = [];
  for (const [i, [target, kind, label]] of items.entries()) {
    await expect(target).toBeVisible();
    const { right, height } = await cornerOf(target);
    let expected = `viên thuốc, bo ≥ nửa chiều cao (${(height / 2).toFixed(1)}px)`;
    if (kind === 'pill') {
      expect.soft(right, `${id} ${label}: viên thuốc`).toBeGreaterThanOrEqual(height / 2 - 0.1);
    } else {
      expected = `bo ${want[kind]}px (${kind === 'box' ? 'bằng tab' : 'ô nhỏ, 0.5rem'})`;
      expect.soft(Math.abs(right - want[kind]), `${id} ${label}: bo ${right}px`).toBeLessThanOrEqual(0.1);
    }
    notes.push({
      target,
      text: `${i + 1}. ${label}`,
      detail: `Mong đợi: ${expected}; chữ, icon không bị cắt\nThực tế: bo ${right}px, cao ${height.toFixed(1)}px`,
      zoom: true,
    });
  }
  if (full) await shot(page, id, notes);
}

// VF-MGD-18 chia theo nhóm màn hình để mỗi test xong trong giới hạn thời gian.
type CornerCheck = (name: string, items: Corner[], target?: Page) => Promise<void>;
type CornerGroup = (page: Page, check: CornerCheck, want: (typeof RADII)['small']) => Promise<void>;

const selectedTab = (scope: Page) => tabStrip(scope).getByRole('tab', { selected: true });

const cornersS3: CornerGroup = async (page, check, want) => {
  const dialog = page.getByRole('dialog');
  const { panel, bucket } = await openS3(page);
  const tab = await cornerOf(selectedTab(page));
  expect(Math.abs(tab.right - want.box), `bo tab: ${tab.right}px`).toBeLessThanOrEqual(0.1);
  expect(tab.left).toBe(tab.right);

  const createBucket = button(panel, LAYOUT, 'tooltip.createBucket');
  await check('s3', [
    [selectedTab(page), 'box', 'Tab đang chọn (mốc)'],
    [panel.getByRole('searchbox'), 'pill', 'Ô tìm'],
    [createBucket, 'box', 'Nút thanh công cụ'],
    [bucket, 'box', 'Thẻ bucket'],
    [panel.locator('.mantine-Paper-root').first(), 'box', 'Khung nội dung'],
  ]);
  await bucket.getByRole('button', { name: t(BUCKET_NS, 'tooltip.moreActions'), exact: true }).click();
  await check('menu', [[page.getByRole('menu'), 'box', 'Menu']]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  const tip = await hoverTooltip(page, createBucket, t(LAYOUT, 'tooltip.createBucket'));
  await check('tooltip', [[tip, 'box', 'Tooltip']]);

  await bucket.getByText(BUCKET, { exact: true }).click();
  const checkbox = panel.getByRole('checkbox').first();
  await checkbox.click({ force: true });
  await check('objects', [
    [checkbox, 'cell', 'Checkbox'],
    [button(panel, OBJECT_NS, 'tooltip.backToBucket'), 'box', 'Nút Back'],
  ]);

  const UPLOAD = 'pages/s3/modals/uploadPickerModal';
  await button(panel, LAYOUT, 'tooltip.upload').click();
  await check('upload', [
    [dialog, 'box', 'Modal upload'],
    [button(dialog, UPLOAD, 'selectFiles'), 'pill', 'Chọn file (upload)'],
    [
      dialog.getByRole('button', { name: new RegExp(`^${escapeRe(t(UPLOAD, 'removeSelected'))}`) }),
      'pill',
      'Bỏ mục đã chọn',
    ],
    [button(dialog, 'common', 'button.cancel'), 'pill', 'Nút Huỷ trong modal'],
  ]);
  await button(dialog, 'common', 'button.cancel').click();
  await expect(dialog).toBeHidden();
};

const cornersDialogs: CornerGroup = async (page, check) => {
  const dialog = page.getByRole('dialog');
  await switchMode(page, 's3');
  await hideToasts(page);
  await button(page, PROFILE_NS, 'tooltip.createProfile').click();
  await dialog.getByText('MinIO', { exact: true }).click();
  const chooseFile = button(dialog, CONNECT, 'form.button.chooseFile');
  await chooseFile.scrollIntoViewIfNeeded();
  await check('connect', [
    [dialog.getByRole('textbox', { name: t(CONNECT, 'form.label.name') }), 'box', 'Ô nhập'],
    [chooseFile, 'pill', 'Chọn file (kết nối)'],
  ]);
  await dialog.getByRole('combobox', { name: t(CONNECT, 'form.label.authType') }).click();
  await page.getByRole('option', { name: t(CONNECT, 'authType.minioOidc.label'), exact: true }).click();
  const oidc = button(dialog, CONNECT, 'form.button.oidcLogin');
  await oidc.scrollIntoViewIfNeeded();
  await check('oidc', [[oidc, 'pill', 'Đăng nhập OIDC']]);
  await button(dialog, 'common', 'button.close').click();
  await expect(dialog).toBeHidden();

  await button(page, SET, 'title').click();
  await check('settings', [
    [dialog, 'box', 'Modal Settings'],
    [dialog.locator('input[aria-haspopup="listbox"]').filter({ visible: true }).first(), 'box', 'Ô chọn'],
    [button(dialog, SET, 'button.save'), 'pill', 'Save'],
    [button(dialog, SET, 'button.cancel'), 'pill', 'Cancel'],
  ]);
  await button(dialog, SET, 'button.cancel').click();
  await expect(dialog).toBeHidden();

  // Toast giả lập bằng event của Wails: phiên SSO sắp hết hạn luôn có nút trong toast. Không bấm nút.
  await page.reload();
  await expect(addTabButton(page).filter({ visible: true })).toBeVisible();
  await page.evaluate(() => {
    const { _wails } = window as unknown as { _wails: { dispatchWailsEvent: (event: unknown) => void } };
    _wails.dispatchWailsEvent({
      name: 'bucket:credential-expiring',
      data: {
        connectionId: 'vf-mgd',
        profileName: 'VF MGD',
        authType: 'sso',
        awsProfile: '',
        expiresAt: new Date().toISOString(),
      },
    });
  });
  const CRED = 'pages/s3/modals/credentialExpiring';
  const toast = page.locator('[data-sonner-toast]').filter({ hasText: t(CRED, 'sso.title', { name: 'VF MGD' }) });
  await expect(toast).toHaveAttribute('data-mounted', 'true');
  await check('toast', [
    [toast, 'box', 'Toast'],
    [button(toast, CRED, 'sso.reconnect'), 'box', 'Nút trong toast'],
  ]);
};

const cornersSql: CornerGroup = async (page, check) => {
  const data = await openPgTable(page);
  const profile = card(page, PG.name);
  const pid = (await profile.getAttribute('data-profile-key')) ?? '';
  const schema = page.locator(`[data-profile-key="${pid}"][data-schema="public"]`);
  await schema.click();
  await check('sql', [
    [profile, 'box', 'Thẻ profile'],
    [schema, 'box', 'Hàng cây'],
    [button(data, TS, 'edit.refresh'), 'box', 'Nút thanh công cụ Data'],
    [button(selectedTab(page), 'common', 'tab.close'), 'cell', 'Nút đóng tab'],
    [
      page.getByRole('tabpanel').filter({ visible: true }).first().locator('.mantine-Paper-root').first(),
      'box',
      'Khung nội dung SQL',
    ],
  ]);

  await addTabButton(tabStrip(page)).click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: PG.name }).first().click();
  await page.locator('.cm-content').filter({ visible: true }).first().click();
  await page.keyboard.type('sel');
  const popup = page.locator('.cm-tooltip-autocomplete');
  await check('popup', [[popup, 'box', 'Popup gợi ý của editor']]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+f');
  const find = page.locator('.ds-float').filter({ hasText: t(TAB, 'find.title') });
  await check('find', [
    [find, 'box', 'Panel tìm'],
    [find.getByPlaceholder(t(TAB, 'find.placeholderFind'), { exact: true }), 'box', 'Ô nhập trong panel'],
    [find.locator('[data-option="regexp"]'), 'cell', 'ActionIcon cỡ sm (regex)'],
  ]);

  const items = await openCollection(page, 'items', 3);
  await switchView(items, 'tree');
  const expandAll = button(items, TS, 'mongo.expandAll');
  await expandAll.click();
  await check('tree', [
    [expandAll, 'cell', 'ActionIcon cỡ sm (Expand All)'],
    [view(items, 'tree').locator('[data-add-field]').first(), 'cell', 'Nút trong hàng Tree'],
  ]);
};

const cornersErd: CornerGroup = async (page, check) => {
  const { erd, close } = await openErdSchema(page);
  await check(
    'erd',
    [
      [selectedTab(erd), 'box', 'Tab ERD'],
      [erd.locator('.react-flow__node > div').first(), 'box', 'Node ERD'],
      [button(erd, ERD, 'erd.refresh'), 'box', 'Nút thanh công cụ ERD'],
      [button(erd, ERD, 'erd.zoomIn'), 'pill', 'Nút zoom ERD (giữ tròn)'],
    ],
    erd
  );
  await close();
};

const CORNER_GROUPS: [part: string, run: CornerGroup, needsS3: boolean][] = [
  ['trang S3', cornersS3, true],
  ['hộp thoại, toast', cornersDialogs, false],
  ['trang SQL', cornersSql, false],
  ['cửa sổ ERD', cornersErd, false],
];

/** Xoá hồ sơ thử; chạy cả trước khi tạo dữ liệu để dọn phần sót của lượt bị ngắt (teardown không chạy hết). */
async function removeProfiles(browser: Browser) {
  const page = await browser.newPage();
  await page.goto('/');
  const { dbProfiles = [], connectedIds = [] } = await savedProfiles(page);
  for (const p of dbProfiles.filter(x => x.name in PROFILES)) {
    if (connectedIds.includes(p.id)) await callBackend(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
    await callBackend(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
  }
  const { body } = await callBackend<SavedS3>(page, 'ProfileHandler', 'GetAllConnectionProfile');
  for (const p of Object.values(body?.connectionProfiles ?? {}).filter(x => x.name === S3.name)) {
    await callBackend(page, 'ProfileHandler', 'DeleteProfileById', { ...p, authSecret: {} });
  }
  await page.close();
}

test.describe('Toolbar icon, bỏ chọn, Expand/Collapse All, lỗi dòng (R4, R8, R13)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;
  let s3Blocked: string | null = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await removeProfiles(browser);
    blocked = prepare();
    if (!hasS3) {
      s3Blocked = 'BLOCKED: thiếu E2E_S3_ENDPOINT, E2E_S3_ACCESS_KEY, E2E_S3_SECRET_KEY';
      return;
    }
    try {
      await dropBucket(BUCKET, Object.keys(OBJECTS));
      await seedBucket(BUCKET, OBJECTS);
    } catch (error) {
      s3Blocked = `BLOCKED: tạo dữ liệu S3 lỗi: ${error}`;
    }
  });
  test.beforeEach(() => {
    test.skip(blocked !== null, blocked ?? '');
    test.setTimeout(180_000);
  });
  // Hook có hạn giờ riêng nên vẫn dọn sau khi một test hết giờ.
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000);
    if (s3Blocked === null) await dropBucket(BUCKET, Object.keys(OBJECTS));
    await removeProfiles(browser);
  });

  test('VF-MGD-01 toolbar toàn icon có tooltip; SQLite chỉ đọc khoá Commit', async ({ page }) => {
    await checkToolbar(page, await openPgTable(page), SQL_KEYS, 'VF-MGD-01-pg');

    const items = await openCollection(page, 'items', 3);
    await expect(button(items, TS, 'edit.fitColumns')).toHaveCount(0);
    await checkToolbar(page, items, SQL_KEYS.slice(0, 5), 'VF-MGD-01-mongo');

    const lite = await openSqliteTable(page);
    const commit = button(lite, TS, 'edit.commit');
    await expect(commit).toBeDisabled();
    const tip = await hoverTooltip(page, commit, t(TS, 'edit.commitReadOnly'));
    await shot(page, 'VF-MGD-01-readonly', [
      { target: commit, text: '1. Hồ sơ SQLite chỉ đọc: Commit khoá', zoom: true },
      {
        target: tip,
        text: '2. Tooltip',
        detail: `Mong đợi: báo read-only\nThực tế: ${await tip.innerText()}`,
        place: 'bottom',
      },
    ]);
  });

  test('VF-MGD-02 Tree: bấm lại document thì bỏ chọn; double click giá trị vẫn giữ chọn', async ({ page }) => {
    const data = await openCollection(page, 'items', 3);
    await switchView(data, 'tree');
    const tree = view(data, 'tree');
    const doc = treeItem(tree, 0, '');
    const remove = button(data, TS, 'edit.deleteRow');

    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    await expect(remove).toBeEnabled();
    await shot(page, 'VF-MGD-02-selected', [
      { target: doc, text: '1. Bấm document: xanh', zoom: true, place: 'bottom' },
      { target: remove, text: '2. Delete row bật', place: 'bottom' },
    ]);

    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'false');
    await expect(remove).toBeDisabled();
    await page.mouse.move(0, 0);
    await shot(page, 'VF-MGD-02-cleared', [
      {
        target: doc,
        text: '1. Bấm lại: hết xanh',
        detail: 'Mong đợi: không chọn\nThực tế: aria-selected=false',
        zoom: true,
        place: 'bottom',
      },
      { target: remove, text: '2. Delete row khoá', place: 'bottom' },
    ]);

    await doc.locator('[data-toggle]').click();
    await doc.click();
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    const value = treeItem(tree, 0, 'name').locator('[data-value]');
    await value.dblclick();
    const input = treeItem(tree, 0, 'name').locator('[data-value][data-editing] input');
    await expect(input).toBeVisible();
    // Bỏ chọn bị hoãn 250 ms: chờ quá mốc đó rồi mới kiểm document còn được chọn.
    await page.waitForTimeout(600);
    await expect(doc).toHaveAttribute('aria-selected', 'true');
    await expect(input).toBeVisible();
    await shot(page, 'VF-MGD-02-edit', [
      { target: input, text: '1. Double click giá trị name: vào ô sửa', zoom: true },
      {
        target: doc,
        text: '2. Document vẫn xanh',
        detail: 'Mong đợi: còn chọn\nThực tế: aria-selected=true (sau 600 ms)',
        place: 'bottom',
      },
    ]);
    await input.press('Escape');
  });

  test('VF-MGD-03 lưới SQL và Mongo Grid: bấm số hàng hai lần thì bỏ chọn', async ({ page }) => {
    const pg = await openPgTable(page);
    await toggleRow(page, pg, pg, 'VF-MGD-03-sql');
    const items = await openCollection(page, 'items', 3);
    await toggleRow(page, items, view(items, 'grid'), 'VF-MGD-03-mongo');
  });

  test('VF-MGD-04 Expand All / Collapse All ở Tree và Grid; JSON không có nút', async ({ page }) => {
    const data = await openCollection(page, 'many', 10_000);
    await switchView(data, 'tree');
    const tree = view(data, 'tree');
    const expandAll = button(data, TS, 'mongo.expandAll');
    const collapseAll = button(data, TS, 'mongo.collapseAll');
    const scroll = (end: boolean) =>
      tree.evaluate((el, toEnd) => {
        el.scrollTop = toEnd ? el.scrollHeight : 0;
      }, end);
    const root = (doc: number) => treeItem(tree, doc, '');

    await expandAll.click();
    await expect(treeItem(tree, 0, 'meta.n')).toBeVisible();
    await root(0).locator('[data-toggle]').click();
    await expect(root(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(root(1)).toHaveAttribute('aria-expanded', 'true');

    const last = MANY - 1;
    await expect
      .poll(
        async () => {
          await scroll(true);
          return root(last).count();
        },
        { timeout: 60_000 }
      )
      .toBe(1);
    await scroll(true);
    await expect(data.getByText(t(TS, 'loadedRows', { total: MANY.toLocaleString('en-US') }))).toBeVisible();
    await expect(root(last)).toHaveAttribute('aria-expanded', 'true');
    await expect(treeItem(tree, last, 'meta.n')).toBeVisible();
    await shot(page, 'VF-MGD-04-loaded', [
      {
        target: root(last),
        text: '1. Document tải thêm mở sẵn',
        detail: `Mong đợi: mở (document ${MANY})\nThực tế: aria-expanded=true`,
        zoom: true,
      },
      { target: treeItem(tree, last, 'meta.n'), text: '2. Cả node con meta.n cũng mở', place: 'top' },
    ]);

    await scroll(false);
    await expect(root(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(root(1)).toHaveAttribute('aria-expanded', 'true');
    await shot(page, 'VF-MGD-04-kept', [
      {
        target: root(0),
        text: '1. Document đã đóng vẫn đóng sau khi tải thêm',
        detail: 'Mong đợi: đóng\nThực tế: aria-expanded=false',
        zoom: true,
      },
      { target: root(1), text: '2. Document 2 vẫn mở', place: 'bottom' },
      { target: expandAll, text: '3. Expand all', place: 'top' },
      { target: collapseAll, text: '4. Collapse all', place: 'left' },
    ]);

    await collapseAll.click();
    await scroll(false);
    await expect(root(1)).toHaveAttribute('aria-expanded', 'false');
    await expect(tree.locator('[role="treeitem"][aria-expanded="true"]')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-collapsed', [
      { target: collapseAll, text: '1. Bấm Collapse all', place: 'left' },
      { target: root(0), text: '2. Mọi document đóng', detail: 'Mong đợi: 0 node mở\nThực tế: 0 node mở' },
    ]);

    const items = await openCollection(page, 'items', 3);
    const grid = view(items, 'grid');
    const head = (path: string) => grid.locator(`[data-hcol][data-path="${path}"]`);
    await expect(head('info')).toBeVisible();
    await expect(head('info.city')).toHaveCount(0);
    await button(items, TS, 'mongo.expandAll').click();
    for (const path of ['info.city', 'info.geo', 'info.geo.lat']) await expect(head(path)).toBeVisible();
    await expect(head('tags.0')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-grid', [
      { target: head('info.city'), text: '1. Cột Document info đã mở', zoom: true, place: 'bottom' },
      { target: head('info.geo.lat'), text: '2. Cột Document lồng info.geo cũng mở', place: 'top' },
      { target: head('tags'), text: '3. Cột Array tags không tự mở', place: 'bottom' },
    ]);
    await button(items, TS, 'mongo.collapseAll').click();
    await expect(head('info.city')).toHaveCount(0);

    await switchView(items, 'json');
    await expect(button(items, TS, 'mongo.expandAll')).toHaveCount(0);
    await expect(button(items, TS, 'mongo.collapseAll')).toHaveCount(0);
    await shot(page, 'VF-MGD-04-json', [
      {
        target: items.locator('[data-mongo-switch]'),
        text: 'Chế độ JSON: không có nút Expand/Collapse all',
        detail: 'Mong đợi: 0 nút\nThực tế: 0 nút',
        zoom: true,
        place: 'left',
      },
    ]);
  });

  test('VF-MGD-05 lỗi ghi đúng dòng 2; insertMany 100.000 số chạy xong, đếm đủ', async ({ page }) => {
    test.setTimeout(300_000);
    await openProfile(page, MONGO.name);
    await button(page, 'common', 'tab.add').click();
    const combos = page.locator('[aria-haspopup="listbox"]:visible');
    await combos.first().click();
    await page.getByRole('option').filter({ hasText: MONGO.name }).first().click();
    // Hồ sơ, database và ô cỡ chữ.
    await expect(combos).toHaveCount(3);
    await combos.nth(1).click();
    await page.getByRole('option', { name: FIXTURE_DB, exact: true }).click();
    const editor = page.locator('.cm-content').filter({ visible: true }).first();
    const run = async (text: string) => {
      await editor.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.insertText(text);
      await button(page, TAB, 'tooltip.execute').click();
    };
    const message = async (text: string | RegExp) => {
      const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
      const line = page.getByText(text).first();
      await expect(messages.or(line).first()).toBeVisible({ timeout: 120_000 });
      if (await messages.isVisible()) await messages.click();
      await expect(line).toBeVisible({ timeout: 120_000 });
      return line;
    };

    // insertText bỏ dòng trống đầu: xuống dòng bằng phím Enter.
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText('db.runCommand({})');
    await button(page, TAB, 'tooltip.execute').click();
    const error = await message(/empty command/);
    await expect(error).toContainText(`empty command at line 2 column 1 (${HINT})`);
    await shot(page, 'VF-MGD-05-line', [
      { target: editor, text: '1. db.runCommand({}) ở dòng 2', zoom: true },
      {
        target: error,
        text: '2. Lỗi ghi dòng 2',
        detail: `Mong đợi: at line 2 column 1\nThực tế: ${(await error.innerText()).match(/at line \d+ column \d+/)?.[0]}`,
        place: 'top',
      },
    ]);

    const docs = Array.from({ length: 100_000 }, (_, i) => `{_id:${i},n:${i}}`).join(',');
    await run(`db.nums.insertMany([${docs}])`);
    const inserted = await message(/100,?000 row\(s\) affected/);
    await shot(page, 'VF-MGD-05-insert', [
      {
        target: inserted,
        text: '1. insertMany 100.000 số chạy xong',
        detail: `Mong đợi: 100000\nThực tế: ${await inserted.innerText()}`,
        place: 'top',
      },
    ]);

    await run('db.nums.countDocuments()');
    const count = page.locator('[data-mongo-view="grid"]').filter({ visible: true }).locator('[data-row="0"]');
    const n = count.locator('[data-path="n"]');
    await expect(n).toHaveText('100000', { timeout: 60_000 });
    await shot(page, 'VF-MGD-05-count', [
      {
        target: n,
        text: '2. countDocuments: đủ',
        detail: `Mong đợi: 100000\nThực tế: ${await n.innerText()}`,
        zoom: true,
      },
    ]);
  });

  test('VF-MGD-06 bảng SQL không có hai nút Expand/Collapse all', async ({ page }) => {
    const data = await openPgTable(page);
    await expect(button(data, TS, 'edit.fitColumns')).toBeVisible();
    await expect(button(data, TS, 'mongo.expandAll')).toHaveCount(0);
    await expect(button(data, TS, 'mongo.collapseAll')).toHaveCount(0);
    await expect(data.locator('[data-mongo-switch]')).toHaveCount(0);
    await shot(page, 'VF-MGD-06', [
      {
        target: button(data, TS, 'edit.fitColumns'),
        text: 'Bảng PostgreSQL: toolbar SQL, không có Expand/Collapse all',
        detail: 'Mong đợi: 0 nút\nThực tế: 0 nút',
      },
      { target: data.locator('[data-hcol]').first(), text: 'Lưới SQL', place: 'bottom' },
    ]);
  });

  test('VF-MGD-07 10.000 document × 20 trường: Expand All, bật/tắt node, cuộn nhanh đạt ngưỡng', async ({ page }) => {
    test.setTimeout(600_000);
    const data = await openCollection(page, 'big', 10_000);
    await switchView(data, 'tree');
    const tree = view(data, 'tree');
    const expandAll = button(data, TS, 'mongo.expandAll');
    const collapseAll = button(data, TS, 'mongo.collapseAll');
    const info = treeItem(tree, 0, 'info').locator('[data-toggle]');
    const city = treeItem(tree, 0, 'info.city');

    const runs: Run[] = [];
    for (let i = 0; i <= 5; i++) {
      const expand = await timeClick(expandAll);
      await expect(city).toHaveCount(1);
      await info.scrollIntoViewIfNeeded();
      const close = await timeClick(info);
      await expect(city).toHaveCount(0);
      const open = await timeClick(info);
      await expect(city).toHaveCount(1);
      const slow = await scrollFrames(tree, 120);
      const fast = await scrollFrames(tree, 4000);
      // Lượt 0 là lượt khởi động, bỏ.
      if (i > 0) runs.push({ expand, close, open, slow, fast });
      if (i < 5) await timeClick(collapseAll);
    }
    writeFileSync(join(OUT, 'VF-MGD-07-metrics.json'), JSON.stringify(runs, null, 2));

    const expand = Math.max(...runs.map(r => r.expand));
    const toggle = Math.max(...runs.flatMap(r => [r.close, r.open]));
    const slow = runs.map(r => r.slow.over50);
    const fast = runs.map(r => r.fast.over50);
    const median = [...fast].sort((a, b) => a - b)[2];
    const longest = Math.max(...runs.map(r => r.fast.max));
    await shot(page, 'VF-MGD-07', [
      {
        target: expandAll,
        text: '1. Expand all, bật/tắt node info',
        detail: `Mong đợi: ≤ 500 ms; ≤ 50 ms\nThực tế: ${expand} ms; ${toggle} ms`,
        place: 'top',
      },
      {
        target: tree,
        text: '2. Cuộn 120 và 4000px/khung (5 lượt)',
        detail: `Mong đợi: 120px ≤ 2 khung > 50 ms mỗi lượt; 4000px trung vị 0, ≤ 2, max ≤ 67 ms\nThực tế: 120px ${slow.join('/')}; 4000px ${fast.join('/')}, max ${longest} ms`,
        place: 'left',
      },
    ]);
    expect.soft(expand, 'Expand All (ms)').toBeLessThanOrEqual(500);
    expect.soft(toggle, 'bật/tắt node (ms)').toBeLessThanOrEqual(50);
    expect.soft(Math.max(...slow), '120px: số khung > 50 ms').toBeLessThanOrEqual(2);
    expect.soft(median, '4000px: trung vị số khung > 50 ms').toBe(0);
    expect.soft(Math.max(...fast), '4000px: số khung > 50 ms của lượt tệ nhất').toBeLessThanOrEqual(2);
    expect.soft(longest, '4000px: khung dài nhất (ms)').toBeLessThanOrEqual(67);
  });

  for (const size of ['small', 'medium', 'large']) {
    test(`VF-MGD-08 cỡ ${size}: tab Data rộng 600px, footer, nút trong hàng Tree`, async ({ page }) => {
      await saveSettings(page, { size });
      const data = await openCollection(page, 'items', 3);
      const toolbar = button(data, TS, 'edit.refresh').locator('xpath=..');
      const wide = (await toolbar.boundingBox())?.height ?? 0;
      const panelWidth = async () => Math.round((await data.boundingBox())?.width ?? 0);
      // Sidebar chia theo phần trăm: chỉnh bề rộng cửa sổ tới khi vùng tab còn 600px.
      let width = 1920;
      for (let i = 0; i < 6 && Math.abs((await panelWidth()) - 600) > 2; i++) {
        width = Math.round((width * 600) / (await panelWidth()));
        await page.setViewportSize({ width, height: 1080 });
        await page.waitForTimeout(300);
      }
      expect(Math.abs((await panelWidth()) - 600)).toBeLessThanOrEqual(5);
      const layout = await toolbar.evaluate(el => {
        const box = el.getBoundingClientRect();
        const rects = [...el.querySelectorAll('button')].map(b => b.getBoundingClientRect());
        const centers = rects.map(r => r.top + r.height / 2);
        return {
          overflow: el.scrollWidth - el.clientWidth,
          outside: rects.filter(r => r.left < box.left - 0.5 || r.right > box.right + 0.5).length,
          spread: Math.max(...centers) - Math.min(...centers),
          height: box.height,
        };
      });
      expect(layout.overflow).toBeLessThanOrEqual(1);
      expect(layout.outside).toBe(0);
      expect(layout.spread).toBeLessThanOrEqual(2);
      expect(Math.abs(layout.height - wide)).toBeLessThanOrEqual(1);
      await shot(page, `VF-MGD-08-${size}-toolbar`, [
        {
          target: toolbar,
          text: '1. Thanh công cụ một hàng, không tràn',
          detail: `Mong đợi: cao ${wide}px, 0 nút ngoài khung\nThực tế: cao ${layout.height}px, ${layout.outside} nút`,
          place: 'bottom',
        },
      ]);

      const footer = data.locator('[data-mongo-switch]').locator('xpath=..');
      const heights: number[] = [];
      for (const kind of ['tree', 'json', 'grid'] as const) {
        await switchView(data, kind);
        heights.push((await footer.boundingBox())?.height ?? 0);
      }
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(0.5);
      await shot(page, `VF-MGD-08-${size}-footer`, [
        {
          target: footer,
          text: '2. Footer cao bằng nhau ở Tree, JSON, Grid',
          detail: `Mong đợi: bằng nhau\nThực tế: ${heights.join(' / ')} px`,
          place: 'top',
        },
      ]);

      await switchView(data, 'tree');
      const tree = view(data, 'tree');
      await treeItem(tree, 0, '').locator('[data-toggle]').click();
      const add = tree.locator('[data-add-field][data-doc="0"]').first();
      const row = treeItem(tree, 0, 'name');
      const remove = row.locator('[data-remove-field]');
      const sizes = (target: Locator) =>
        target.evaluate(el => {
          const box = el.getBoundingClientRect();
          const icon = el.querySelector('svg')?.getBoundingClientRect();
          return `${box.width}x${box.height} icon ${icon?.width}x${icon?.height}`;
        });
      await row.hover();
      const removeSize = await sizes(remove);
      await remove.hover();
      const removeTip = page.getByRole('tooltip').filter({ hasText: t(TS, 'mongo.deleteField') });
      await expect(removeTip).toBeVisible();
      await shot(page, `VF-MGD-08-${size}-remove`, [
        { target: remove, text: '1. Nút xoá field', detail: `Thực tế: ${removeSize}`, zoom: true },
        { target: removeTip, text: '2. Chữ gợi ý khi rê chuột', place: 'bottom' },
      ]);
      const addSize = await sizes(add);
      await add.hover();
      await expect(page.getByRole('tooltip').filter({ hasText: t(TS, 'mongo.addField') })).toBeVisible();
      await add.click();
      const confirm = tree.locator('[data-add-confirm]');
      const confirmSize = await sizes(confirm);
      expect(removeSize, 'nút xoá so với nút ✓').toBe(confirmSize);
      expect(addSize, 'nút thêm so với nút ✓').toBe(confirmSize);
      await shot(page, `VF-MGD-08-${size}-form`, [
        {
          target: confirm,
          text: '1. Nút ✓ của form: cùng cỡ hộp và icon',
          detail: `Mong đợi (xoá, thêm): ${confirmSize}\nThực tế: ${removeSize}; ${addSize}`,
          zoom: true,
        },
      ]);
      await tree.locator('[data-add-cancel]').click();

      await add.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(add).toBeFocused();
      const outline = await add.evaluate(el => {
        const s = getComputedStyle(el);
        return `${s.outlineStyle} ${s.outlineWidth}`;
      });
      expect(outline).not.toMatch(/^none| 0px$/);
      await shot(page, `VF-MGD-08-${size}-focus`, [
        {
          target: add,
          text: 'Tab tới nút thêm field: có viền focus',
          detail: `Mong đợi: có outline\nThực tế: ${outline}`,
          zoom: true,
        },
      ]);
      await page.setViewportSize({ width: 1920, height: 1080 });
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`VF-MGD-09 ${theme}: màu nút ở SQL, tab Data, modal, Settings, ERD`, async ({ page }) => {
      test.setTimeout(300_000);
      await saveSettings(page, { theme });
      const id = `VF-MGD-09-${theme}`;

      const data = await openPgTable(page);
      await checkColors(page, `${id}-data`, [
        [button(data, TS, 'edit.refresh'), 'blue', 'Refresh'],
        [button(data, TS, 'edit.addRow'), 'blue', 'Add row'],
        [button(data, TS, 'edit.fitColumns'), 'gray', 'Fit columns'],
      ]);
      await indexCell(data, 1).click();
      await checkColors(page, `${id}-delete`, [[button(data, TS, 'edit.deleteRow'), 'red', 'Delete row']]);
      await button(data, TS, 'edit.deleteRow').click();
      await checkColors(page, `${id}-pending`, [
        [button(data, TS, 'edit.commit'), 'green', 'Commit'],
        [button(data, TS, 'edit.rollback'), 'gray', 'Rollback'],
      ]);

      const pid = (await card(page, PG.name).getAttribute('data-profile-key')) ?? '';
      await page.locator(`[data-profile-key="${pid}"][data-schema="public"]`).click({ button: 'right' });
      const erd = await page.context().newPage();
      await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.viewErd'), exact: true }).click();
      await erd.goto('/?window=erd');
      const objects = button(erd, ERD, 'erd.toggleObjects');
      const properties = button(erd, ERD, 'erd.toggleProperties');
      for (const toggle of [objects, properties]) {
        await expect(toggle).toBeVisible({ timeout: 30_000 });
        if ((await toggle.getAttribute('aria-pressed')) !== 'true') await toggle.click();
      }
      await checkColors(erd, `${id}-erd-on`, [
        [button(erd, ERD, 'erd.refresh'), 'blue', 'ERD Refresh'],
        [objects, 'blue', 'Objects đang bật'],
        [properties, 'blue', 'Properties đang bật'],
      ]);
      await objects.click();
      await properties.click();
      await checkColors(erd, `${id}-erd-off`, [
        [objects, 'gray', 'Objects đã tắt'],
        [properties, 'gray', 'Properties đã tắt'],
      ]);
      await erd.close();

      const items = await openCollection(page, 'items', 3);
      await checkColors(page, `${id}-expand`, [
        [button(items, TS, 'mongo.expandAll'), 'gray', 'Expand all'],
        [button(items, TS, 'mongo.collapseAll'), 'gray', 'Collapse all'],
      ]);
      const views = items.locator('[data-mongo-switch] .mantine-SegmentedControl-root');
      await checkSegment(page, views, t(TS, 'mongo.view.grid'), `${id}-view-grid`);
      for (const kind of ['tree', 'json'] as const) {
        await switchView(items, kind);
        await checkSegment(page, views, t(TS, `mongo.view.${kind}`), `${id}-view-${kind}`);
      }

      const mode = page.locator('.ds-nav .mantine-SegmentedControl-root');
      await checkSegment(page, mode, t('common', 'appMode.sql'), `${id}-mode-sql`);
      await switchMode(page, 's3');
      await checkSegment(page, mode, t('common', 'appMode.s3'), `${id}-mode-s3`);
      await switchMode(page, 'sql');

      await button(page, 'common', 'tab.add').click();
      await page.locator('[aria-haspopup="listbox"]:visible').first().click();
      await page.getByRole('option').filter({ hasText: MONGO.name }).first().click();
      const active = page.getByRole('tab', { selected: true }).filter({ visible: true }).first();
      await checkColors(page, `${id}-sqltab`, [
        [button(page, TAB, 'tooltip.openFile').filter({ visible: true }), 'blue', 'Open file'],
        [button(page, TAB, 'tooltip.saveFile').filter({ visible: true }), 'green', 'Save'],
        [button(page, TAB, 'tooltip.saveMenu').filter({ visible: true }), 'green', 'Save menu'],
        [button(page, TAB, 'tooltip.execute').filter({ visible: true }), 'green', 'Run'],
        [button(active, 'common', 'tab.close'), 'none', 'X đóng tab'],
      ]);

      await button(page, NAV, 'tooltip.createProfile').click();
      const dialog = page.getByRole('dialog');
      await checkColors(page, `${id}-modal`, [
        [button(dialog, 'common', 'button.cancel'), 'red', 'Cancel'],
        [button(dialog, DBM, 'form.button.create'), 'green', 'Create profile'],
        [button(dialog, 'common', 'button.close'), 'none', 'X đóng modal'],
      ]);
      await button(dialog, 'common', 'button.cancel').click();
      await expect(dialog).toBeHidden();

      await button(page, SET, 'title').click();
      await checkColors(page, `${id}-settings`, [
        [button(dialog, SET, 'button.cancel'), 'red', 'Cancel'],
        [button(dialog, SET, 'button.reset'), 'gray', 'Reset'],
        [button(dialog, SET, 'button.apply'), 'green', 'Apply'],
        [button(dialog, SET, 'button.save'), 'green', 'Save'],
      ]);
      await button(dialog, SET, 'button.cancel').click();
    });

    test(`VF-MGD-09 ${theme}: màu nút ở S3 và X của drawer, tab`, async ({ page }) => {
      test.skip(s3Blocked !== null, s3Blocked ?? '');
      await saveSettings(page, { theme });
      const id = `VF-MGD-09-${theme}-s3`;
      await page.reload();
      const { panel, bucket } = await openS3(page);
      const refresh = panel.getByRole('button', {
        name: new RegExp(`^${escapeRe(t(LAYOUT, 'tooltip.refresh').split('{')[0])}`),
      });
      await checkColors(page, `${id}-buckets`, [
        [refresh, 'blue', 'Refresh'],
        [button(panel, LAYOUT, 'tooltip.createBucket'), 'blue', 'Create bucket'],
        [button(page, PROFILE_NS, 'tooltip.createProfile'), 'blue', 'Add profile'],
      ]);
      await bucket.getByRole('button', { name: t(BUCKET_NS, 'tooltip.moreActions'), exact: true }).click();
      await page.getByRole('menuitem', { name: t(BUCKET_NS, 'menu.detail'), exact: true }).click();
      // Thanh tiêu đề cửa sổ cũng có nút "Close": chỉ tìm trong tab.
      const close = button(panel, 'pages/s3/bucketDetailDrawer', 'tooltip.close');
      await checkColors(page, `${id}-drawer`, [[close, 'none', 'X đóng drawer']]);
      await close.click();

      await bucket.getByText(BUCKET, { exact: true }).click();
      await panel.getByRole('checkbox').first().click({ force: true });
      await checkColors(page, `${id}-objects`, [
        [button(panel, LAYOUT, 'tooltip.upload'), 'blue', 'Upload'],
        [button(panel, OBJECT_NS, 'tooltip.backToBucket'), 'gray', 'Back'],
        [button(panel, OBJECT_NS, 'tooltip.clearSelected'), 'gray', 'Clear selected'],
        [button(panel, OBJECT_NS, 'tooltip.downloadSelected'), 'blue', 'Download'],
        [button(panel, OBJECT_NS, 'tooltip.deleteSelected'), 'red', 'Delete'],
      ]);
      await button(page, 'common', 'tab.add').click();
      const active = page.getByRole('tab', { selected: true });
      await checkColors(page, `${id}-tab`, [[button(active, 'common', 'tab.close'), 'none', 'X đóng tab']]);
    });
  }

  test('VF-MGD-10 ô cỡ chữ editor: chọn, gõ, giới hạn, Ctrl+-, giữ sau tải lại', async ({ page }) => {
    await page.reload();
    await switchMode(page, 'sql');
    await hideToasts(page);
    await button(page, 'common', 'tab.add').click();
    const editor = page.locator('.cm-content').filter({ visible: true }).first();
    const input = page.locator(`input[aria-label="${t(TAB, 'tooltip.fontSize')}"]`).filter({ visible: true });
    const check = async (px: number, id: string, step: string) => {
      await expect(input).toHaveValue(String(px));
      await expect(editor).toHaveCSS('font-size', `${px}px`);
      await shot(page, `VF-MGD-10-${id}`, [
        { target: input, text: step, detail: `Mong đợi: ${px}\nThực tế: ${await input.inputValue()}`, zoom: true },
        { target: editor, text: `Chữ editor ${px}px`, place: 'bottom' },
      ]);
    };
    const type = async (text: string) => {
      await input.fill(text);
      await input.press('Enter');
    };

    await editor.click();
    await page.keyboard.insertText('select 1;');
    await input.click();
    await page.getByRole('option', { name: '20', exact: true }).click();
    await check(20, 'pick', '1. Chọn 20');
    await type('13');
    await check(13, 'typed', '2. Gõ 13, Enter');
    await type('abc');
    await check(13, 'invalid', '3. Gõ abc, Enter: về 13');
    await type('99');
    await check(32, 'max', '4. Gõ 99, Enter: 32');
    await editor.click();
    await page.keyboard.press('Control+-');
    await check(31, 'shortcut', '5. Ctrl+-');
    // Chờ cài đặt được ghi xuống đĩa rồi mới tải lại.
    await page.waitForTimeout(1000);
    await page.reload();
    await switchMode(page, 'sql');
    await hideToasts(page);
    if ((await editor.count()) === 0) await button(page, 'common', 'tab.add').click();
    await check(31, 'reload', '6. Tải lại trang: còn 31');
    await editor.click();
    await page.keyboard.press('Control+0');
  });

  test('VF-MGD-11 cây PostgreSQL, MySQL, MongoDB, Redis: icon màu theo loại', async ({ page }) => {
    const missing =
      docker(MYSQL.container, ['mysql', '-uroot', `-p${DB_PASSWORD}`, 's3b'], MYSQL_SETUP) ??
      docker(REDIS.container, ['true']);
    test.skip(missing !== null, missing ?? '');

    const checkRows = async (id: string, rows: [Locator, string][]) => {
      const notes: Note[] = [];
      const seen: { kind: string; icon: string; text: string }[] = [];
      for (const [i, [row, kind]] of rows.entries()) {
        await expect(row).toBeVisible({ timeout: 15_000 });
        const colors = await kindColors(row, kind);
        expect(colors.icon, `${kind}: icon khác màu chữ`).not.toBe(colors.text);
        seen.push({ kind, ...colors });
        notes.push({
          target: row,
          text: `${i + 1}. ${kind}`,
          detail: `Mong đợi: --ds-kind-${kind}, chữ thường\nThực tế: ${colors.icon}; chữ ${colors.text}`,
          zoom: i === 0,
        });
      }
      expect(new Set(seen.map(s => s.icon)).size).toBe(new Set(seen.map(s => s.kind)).size);
      expect(new Set(seen.map(s => s.text)).size).toBe(1);
      await shot(page, `VF-MGD-11-${id}`, notes);
    };
    // Click đơn chỉ chọn hàng, không đóng/mở.
    const pick = async (row: Locator) => {
      await row.click();
      await page.mouse.move(0, 0);
      await expect(row).toHaveAttribute('data-selected', /.*/);
    };
    const selected = async (id: string, row: Locator) => {
      await pick(row);
      const icon = row.locator('svg').last();
      const color = await row.evaluate(el => getComputedStyle(el).color);
      await expect(icon).toHaveCSS('stroke', color);
      await shot(page, `VF-MGD-11-${id}-selected`, [
        { target: row, text: 'Hàng chọn: icon theo màu chữ', detail: `Thực tế: ${color}`, zoom: true },
      ]);
    };

    const pg = await openDb(page, await openProfile(page, PG.name), 's3b');
    await expandTo(pg, 'public');
    const schema = after(pg, 'public');
    await expandTo(schema, t(NAV, 'tree.tables'));
    const tables = after(schema, t(NAV, 'tree.tables'));
    await expandTo(tables, PG_TABLE);
    // Mở cây để lại một hàng đang chọn (icon theo màu chữ): dời lựa chọn ra ngoài các hàng được so màu.
    await pick(after(tables, PICK_TABLE));
    await checkRows('pg', [
      [pg, 'database'],
      [schema, 'schema'],
      [tables, 'group'],
      [after(tables, PG_TABLE), 'table'],
    ]);
    await selected('pg', after(tables, PG_TABLE));

    const my = await openDb(page, await openProfile(page, MYSQL.name), 's3b');
    await expandTo(my, t(NAV, 'tree.tables'));
    const myTables = after(my, t(NAV, 'tree.tables'));
    await expandTo(myTables, PG_TABLE);
    await pick(after(myTables, PICK_TABLE));
    await checkRows('mysql', [
      [my, 'database'],
      [myTables, 'group'],
      [after(myTables, PG_TABLE), 'table'],
    ]);

    const mongo = await openDb(page, await openProfile(page, MONGO.name), FIXTURE_DB);
    const collections = after(mongo, t(NAV, 'tree.collections'));
    await expandTo(collections, 'items');
    await pick(after(collections, 'many'));
    await checkRows('mongo', [
      [mongo, 'database'],
      [collections, 'group'],
      [after(collections, 'items'), 'table'],
    ]);

    await openProfile(page, REDIS.name);
    // db Redis là node lá, không có data-database: tìm theo chữ.
    await checkRows('redis', [[page.locator('.ds-row').filter({ hasText: /^db0$/ }), 'database']]);
  });

  test('VF-MGD-11 S3: icon bucket và thư mục khác màu, chữ màu thường', async ({ page }) => {
    test.skip(s3Blocked !== null, s3Blocked ?? '');
    const { panel, bucket } = await openS3(page);
    const measure = async (item: Locator, kind: string, name: Locator, id: string) => {
      const icon = item.locator(`svg[stroke="var(--ds-kind-${kind})"]`);
      await expect(icon).toBeVisible();
      const color = await icon.evaluate(el => getComputedStyle(el).stroke);
      const text = await name.evaluate(el => getComputedStyle(el).color);
      expect(color).not.toBe(text);
      await shot(page, `VF-MGD-11-s3-${id}`, [
        { target: icon, text: `1. Icon ${id}`, detail: `Thực tế: ${color}`, zoom: true },
        { target: name, text: '2. Chữ màu thường', detail: `Thực tế: ${text}`, place: 'bottom' },
      ]);
      return { color, text };
    };
    const a = await measure(bucket, 'database', bucket.getByText(BUCKET, { exact: true }), 'bucket');
    await bucket.getByText(BUCKET, { exact: true }).click();
    const folder = panel.locator('.mantine-Card-root', { hasText: 'docs' }).first();
    const b = await measure(folder, 'group', folder.getByText(/^docs\/?$/), 'folder');
    expect(a.color).not.toBe(b.color);
    expect(a.text).toBe(b.text);
  });

  for (const size of ['small', 'medium', 'large']) {
    test(`VF-MGD-12 cỡ ${size}: thẻ SQL không khe, chữ S3/SQL giữa nút, dải sidebar`, async ({ page }) => {
      await saveSettings(page, { size });
      await openProfile(page, PG.name);
      await checkCard(page, card(page, PG.name), `VF-MGD-12-${size}-card`);
      const mode = page.locator('.ds-nav .mantine-SegmentedControl-root');
      const offsets = await mode.locator('.mantine-SegmentedControl-label').evaluateAll(labels =>
        labels.map(label => {
          const outer = label.getBoundingClientRect();
          const inner = label.querySelector('.mantine-SegmentedControl-innerLabel')?.getBoundingClientRect();
          if (!inner) return { x: 99, y: 99 };
          return {
            x: Math.abs(inner.left + inner.width / 2 - outer.left - outer.width / 2),
            y: Math.abs(inner.top + inner.height / 2 - outer.top - outer.height / 2),
          };
        })
      );
      expect(offsets).toHaveLength(2);
      const worst = Math.max(...offsets.flatMap(o => [o.x, o.y]));
      expect(worst).toBeLessThanOrEqual(0.5);
      await shot(page, `VF-MGD-12-${size}-mode`, [
        {
          target: mode,
          text: 'Chữ S3/SQL giữa nút',
          detail: `Mong đợi: lệch ≤ 0,5px\nThực tế: ${worst.toFixed(2)}px`,
          zoom: true,
          place: 'bottom',
        },
      ]);
      if (size === 'medium') await checkSplitter(page, 'VF-MGD-12-sql');
    });
  }

  test('VF-MGD-12 S3: thẻ không khe, dải sidebar', async ({ page }) => {
    test.skip(s3Blocked !== null, s3Blocked ?? '');
    await openS3(page);
    await checkCard(page, card(page, S3.name), 'VF-MGD-12-s3-card');
    await checkSplitter(page, 'VF-MGD-12-s3');
  });

  test('VF-MGD-13 xoá profile: Huỷ xám, OK đỏ; ngắt kết nối và đóng tab chưa lưu: Huỷ đỏ', async ({ page }) => {
    await openProfile(page, PG.name);
    const dialog = page.getByRole('dialog');
    const cancel = button(dialog, 'common', 'button.cancel');
    const ok = button(dialog, 'common', 'button.OK');
    await card(page, PG.name).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.delete'), exact: true }).click();
    await checkColors(page, 'VF-MGD-13-disconnect', [
      [cancel, 'red', 'Hộp ngắt kết nối: Cancel'],
      [ok, 'green', 'OK'],
    ]);
    await ok.click();
    await checkColors(page, 'VF-MGD-13-delete', [
      [cancel, 'gray', 'Hộp xoá profile: Cancel'],
      [ok, 'red', 'OK'],
    ]);
    await cancel.click();
    await expect(dialog).toBeHidden();
    await expect(card(page, PG.name)).toBeVisible();

    // Case trước để lại tab: chờ tab mới xuất hiện rồi mới gõ, và chỉ xét tab đang chọn.
    const addTab = button(page, 'common', 'tab.add');
    const tabs = page.getByRole('tablist').filter({ has: addTab }).getByRole('tab');
    const before = await tabs.count();
    await addTab.click();
    await expect(tabs).toHaveCount(before + 1);
    await page.locator('.cm-content').filter({ visible: true }).first().click();
    await page.keyboard.insertText('select 1;');
    const dirty = page
      .getByRole('tab', { selected: true })
      .filter({ has: page.getByRole('img', { name: t(TAB, 'title.unsaved') }) });
    await button(dirty, 'common', 'tab.close').click();
    await checkColors(page, 'VF-MGD-13-unsaved', [[cancel, 'red', 'Hộp đóng tab chưa lưu: Cancel']]);
    await cancel.click();
    await expect(dirty).toBeVisible();
  });

  for (const theme of ['light', 'dark']) {
    for (const size of ['small', 'medium', 'large']) {
      test(`VF-MGD-14 ${theme} ${size}: tab ERD liền thanh công cụ, kéo tab không tooltip`, async ({ page }) => {
        test.setTimeout(240_000);
        await checkErdTabs(page, theme, size);
      });

      test(`VF-MGD-15 ${theme} ${size}: cạnh tab đầu, cuối ở S3, SQL, ERD`, async ({ page }) => {
        test.setTimeout(420_000);
        await saveSettings(page, { theme, size });
        await page.reload();
        await hideToasts(page);
        const id = `VF-MGD-15-${theme}-${size}`;
        const full = size === 'medium';

        await switchMode(page, 's3');
        const s3 = await checkStrip(page, `${id}-s3`, full);
        await switchMode(page, 'sql');
        const sql = await checkStrip(page, `${id}-sql`, full);
        const { erd, close } = await openErd(page);
        const erdSize = await checkStrip(erd, `${id}-erd`, full);
        await close();

        for (const [name, other] of Object.entries({ SQL: sql, ERD: erdSize })) {
          expect(Math.abs(other.height - s3.height), `${name}: cùng chiều cao dải`).toBeLessThanOrEqual(0.5);
          expect(Math.abs(other.gap - s3.gap), `${name}: cùng khoảng cách tới nút +`).toBeLessThanOrEqual(0.5);
        }
      });
    }
  }

  for (const theme of ['light', 'dark']) {
    for (const size of ['small', 'medium', 'large']) {
      test(`VF-MGD-16 ${theme} ${size}: tab đang kéo liền nội dung, dừng ở mép dải (S3, SQL, ERD)`, async ({
        page,
      }) => {
        test.setTimeout(420_000);
        await saveSettings(page, { theme, size });
        await page.reload();
        await hideToasts(page);
        const id = `VF-MGD-16-${theme}-${size}`;
        const full = size === 'medium';

        await switchMode(page, 's3');
        await checkDragStrip(page, `${id}-s3`, full, false);
        await switchMode(page, 'sql');
        await checkDragStrip(page, `${id}-sql`, full, false);
        const { erd, close } = await openErdSchema(page);
        await checkDragStrip(erd, `${id}-erd`, full, true);
        await close();
      });
    }
  }

  test('VF-MGD-17: phủ một nửa thì đổi chỗ, rung tay không nhảy, thả thì trượt vào chỗ', async ({ page }) => {
    test.setTimeout(300_000);
    const openSql = async () => {
      await page.reload();
      await switchMode(page, 'sql');
      await hideToasts(page);
    };
    await openSql();
    await checkThreshold(page);
    await checkDrop(page, false);

    // Đặt trước khi tải lại: component đọc media query lúc mount.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openSql();
    await checkDrop(page, true);
    await page.emulateMedia({ reducedMotion: null });

    await page.reload();
    await hideToasts(page);
    await switchMode(page, 's3');
    await checkSwap(page, 'VF-MGD-17-s3');
    const { erd, close } = await openErd(page);
    await checkSwap(erd, 'VF-MGD-17-erd');
    await close();
  });

  for (const theme of ['light', 'dark']) {
    for (const size of ['small', 'medium', 'large'] as const) {
      for (const [part, run, needsS3] of CORNER_GROUPS) {
        test(`VF-MGD-18 ${theme} ${size} ${part}: khối chữ nhật bo bằng tab, ô nhỏ 0.5rem, viên thuốc giữ nguyên`, async ({
          page,
        }) => {
          test.skip(needsS3 && s3Blocked !== null, s3Blocked ?? '');
          // Selector sai thì hỏng sau 30 s, không treo tới hết giờ.
          page.setDefaultTimeout(30_000);
          await saveSettings(page, { theme, size });
          await page.reload();
          await hideToasts(page);
          const want = RADII[size];
          const id = `VF-MGD-18-${theme}-${size}`;
          const check: CornerCheck = (name, items, target = page) =>
            checkCorners(target, `${id}-${name}`, want, size === 'medium', items);
          await run(page, check, want);
        });
      }
    }
  }
});

// ---------- Huỷ SQL (R16, VF-MGD-19 tới VF-MGD-23) ----------

const CANCEL_TABLE = 'e2e_mgd_cancel';
const BIG_TABLE = 'e2e_mgd_big';
const BIG_ROWS = 500_000;
const CANCEL_SETUP = `
SET client_min_messages = warning;
DROP TABLE IF EXISTS public.${CANCEL_TABLE};
CREATE TABLE public.${CANCEL_TABLE} (id int PRIMARY KEY, name text);
INSERT INTO public.${CANCEL_TABLE} VALUES (1, 'a');
DROP TABLE IF EXISTS public.${BIG_TABLE};
CREATE TABLE public.${BIG_TABLE} (id int PRIMARY KEY, name text);
INSERT INTO public.${BIG_TABLE} SELECT i, 'name ' || i FROM generate_series(1, ${BIG_ROWS}) AS i;
`;
// Ngủ 50 ms mỗi 1.000 dòng để Fetch All chạy khoảng 10 s, đủ lâu để bỏ tick giữa chừng.
const SLOW_SELECT =
  'SELECT i, pg_sleep(CASE WHEN i % 1000 = 0 THEN 0.05 ELSE 0 END)::text AS pause FROM generate_series(1, 200000) AS i';
const PSQL = ['psql', '-U', 'postgres', '-d', 's3b', '-v', 'ON_ERROR_STOP=1'];

/** Đọc trạng thái trên PostgreSQL bằng phiên riêng; trả về một giá trị. */
const psql = (sql: string) =>
  spawnSync('docker', ['exec', '-i', PG.container, ...PSQL, '-tAq'], { encoding: 'utf8', input: sql }).stdout.trim();
const activeCount = (like: string) =>
  psql(
    `SELECT count(*) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND state = 'active' AND query LIKE '%${like}%';`
  );
const SQLCMD = ['/opt/mssql-tools18/bin/sqlcmd', '-C', '-b', '-S', 'localhost', '-U', 'sa', '-P', DB_PASSWORD];
const MSSQL_SETUP = `DROP TABLE IF EXISTS dbo.${CANCEL_TABLE}; CREATE TABLE dbo.${CANCEL_TABLE} (id int PRIMARY KEY, name nvarchar(20));`;
/** Đọc trạng thái trên SQL Server bằng phiên riêng; trả về một giá trị. */
const mssql = (sql: string) => {
  const args = ['exec', MSSQL.container, ...SQLCMD, '-h', '-1', '-W', '-Q', `SET NOCOUNT ON; ${sql}`];
  return spawnSync('docker', args, { encoding: 'utf8' }).stdout.trim();
};
const waitforCount = () =>
  mssql(
    'SELECT COUNT(*) FROM sys.dm_exec_requests r JOIN sys.dm_exec_sessions s ' +
      "ON s.session_id = r.session_id WHERE s.is_user_process = 1 AND r.command = 'WAITFOR'"
  );

/** Mở tab SQL mới dùng hồ sơ `name` (đã kết nối). */
async function newQuery(page: Page, name: string) {
  await button(page, 'common', 'tab.add').click();
  const combos = page.locator('[aria-haspopup="listbox"]:visible');
  await combos.first().click();
  await page.getByRole('option').filter({ hasText: name }).first().click();
  // Hồ sơ, database và ô cỡ chữ.
  await expect(combos).toHaveCount(3);
}

async function openQuery(page: Page, name: string) {
  await openProfile(page, name);
  await newQuery(page, name);
}

async function runSql(page: Page, sql: string) {
  await page.locator('.cm-content').filter({ visible: true }).first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(sql);
  await button(page, TAB, 'tooltip.execute').click();
}

const sqlPanel = (page: Page, name: string) =>
  page.getByRole('tabpanel', { name, exact: true }).filter({ visible: true });
const rowCountText = new RegExp(`^${escapeRe(t(TS, 'loadedRows', { total: '' }))}`);
const loadedCount = async (panel: Locator) =>
  Number((await panel.getByText(rowCountText).innerText()).replace(/\D/g, ''));

type Canceling = { since: number; until?: number; locked: boolean; spinning: boolean; runLocked: boolean };
type Watched = Window & { canceling?: Canceling };

/** Ghi trạng thái nút Huỷ, Run ngay khi vào "Canceling..." (trên PostgreSQL chỉ kéo dài vài ms) và thời lượng. */
const watchCanceling = (page: Page) =>
  page.evaluate(
    ({ canceling, run }) => {
      const state = window as Watched;
      state.canceling = undefined;
      const observer = new MutationObserver(() => {
        const stop = document.querySelector<HTMLButtonElement>(`button[aria-label="${canceling}"]`);
        if (!stop) {
          if (!state.canceling) return;
          state.canceling.until = performance.now();
          observer.disconnect();
          return;
        }
        if (state.canceling) return;
        let scope = stop.parentElement;
        while (scope && !scope.querySelector(`button[aria-label="${run}"]`)) scope = scope.parentElement;
        state.canceling = {
          since: performance.now(),
          locked: stop.disabled,
          spinning: stop.dataset.loading === 'true',
          runLocked: !!scope?.querySelector<HTMLButtonElement>(`button[aria-label="${run}"]`)?.disabled,
        };
      });
      observer.observe(document.body, { subtree: true, childList: true, attributes: true });
    },
    { canceling: t(TAB, 'tooltip.canceling'), run: t(TAB, 'tooltip.execute') }
  );
const cancelingState = (page: Page) => page.evaluate(() => (window as Watched).canceling);

/** Gỡ CSS ẩn toast mà `hideToasts` đã thêm (VF-MGD-22 kiểm toast). */
const showToasts = (page: Page) =>
  page.evaluate(() => {
    for (const style of document.querySelectorAll('style')) {
      if (style.textContent === '[data-sonner-toaster]{display:none !important}') style.remove();
    }
  });

async function closeSqlTab(page: Page) {
  const tabs = tabStrip(page).getByRole('tab');
  const count = await tabs.count();
  await button(selectedTab(page), 'common', 'tab.close').click();
  await button(page.getByRole('dialog'), TAB, 'fileChoice.dontSave').click();
  await expect(tabs).toHaveCount(count - 1);
}

/** Cuộn lưới kết quả xuống cuối. */
const scrollEnd = (panel: Locator) =>
  panel
    .locator('[data-row="0"] [data-col="0"]')
    .first()
    .evaluate(cell => {
      let el = cell.parentElement;
      while (el && !(el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY))) {
        el = el.parentElement;
      }
      if (el) el.scrollTop = el.scrollHeight;
    });

test.describe('Huỷ SQL (R16)', () => {
  let blocked: string | null = null;
  let mssqlBlocked: string | null = null;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    await removeProfiles(browser);
    blocked = docker(PG.container, PSQL, CANCEL_SETUP);
    mssqlBlocked = docker(MSSQL.container, [...SQLCMD, '-Q', MSSQL_SETUP]);
  });
  test.beforeEach(() => {
    const reason = test.info().title.startsWith('VF-MGD-20') ? mssqlBlocked : blocked;
    test.skip(reason !== null, reason ?? '');
    test.setTimeout(120_000);
  });
  test.afterAll(async ({ browser }) => {
    test.setTimeout(120_000);
    if (blocked === null)
      docker(PG.container, PSQL, `DROP TABLE IF EXISTS public.${CANCEL_TABLE}, public.${BIG_TABLE};`);
    if (mssqlBlocked === null) mssql(`DROP TABLE IF EXISTS dbo.${CANCEL_TABLE}`);
    await removeProfiles(browser);
  });

  test('VF-MGD-19 Huỷ lượt chạy PostgreSQL: nút Huỷ khoá và quay, Messages 5 dòng, DELETE không chạy', async ({
    page,
  }) => {
    // Đủ cao để cả 5 dòng Messages nằm trong khung nhìn.
    await page.setViewportSize({ width: 1920, height: 1080 });
    await openQuery(page, PG.name);
    await runSql(
      page,
      `INSERT INTO public.${CANCEL_TABLE} VALUES (10, 'ins'); SELECT 1; SELECT pg_sleep(20); ` +
        `DELETE FROM public.${CANCEL_TABLE} WHERE id = 1; SELECT 2;`
    );
    await expect.poll(() => activeCount('SELECT pg_sleep(20)'), { timeout: 15_000 }).toBe('1');
    const stop = button(page, TAB, 'tooltip.cancel');
    const run = button(page, TAB, 'tooltip.execute');
    await expect(stop).toBeEnabled();
    await expect(run).toBeDisabled();
    await shot(page, 'VF-MGD-19-01', [
      { target: stop, text: 'Đang chạy pg_sleep(20): nút Huỷ', detail: 'Mong đợi: bật\nThực tế: bật', zoom: true },
      { target: run, text: 'Nút Run', detail: 'Mong đợi: khoá\nThực tế: khoá' },
    ]);
    await watchCanceling(page);
    await stop.click();
    const messages = sqlPanel(page, t(TAB, 'result.messages'));
    const rows = messages.locator('[data-index]');
    await expect(rows).toHaveCount(5, { timeout: 10_000 });
    const state = await cancelingState(page);
    expect(state).toMatchObject({ locked: true, spinning: true, runLocked: true });
    const expected = [
      t(TAB, 'message.rowsAffected', { n: 1 }),
      t(TAB, 'message.rowsReturned', { n: 1 }),
      t(TAB, 'message.statementCancelled'),
      t(TAB, 'message.statementNotRun'),
      t(TAB, 'message.statementNotRun'),
    ];
    for (const [i, text] of expected.entries()) {
      await expect(rows.nth(i)).toContainText(text);
      await expect(rows.nth(i)).not.toContainText(/DBE\d/);
      // Câu bị huỷ và câu chưa chạy: dòng trạng thái đúng bằng chữ, không kèm thời gian hay lỗi.
      if (i >= 2) await expect(rows.nth(i).getByText(text, { exact: true })).toBeVisible();
    }
    await expect(messages.getByText(t(TAB, 'message.cancelled'), { exact: true })).toHaveCount(0);
    await expect(run).toBeEnabled();
    await expect(stop).toBeHidden();
    const ids = psql(`SELECT string_agg(id::text, ',' ORDER BY id) FROM public.${CANCEL_TABLE};`);
    expect(ids).toBe('1,10');
    const notes: Note[] = [];
    for (const [i, text] of expected.entries()) {
      notes.push({
        target: rows.nth(i),
        text: `Câu #${i + 1}: ${text}`,
        detail: `Mong đợi: ${text}\nThực tế: ${text}`,
      });
    }
    notes.push({
      target: run,
      text: 'Run bật lại sau khi huỷ',
      detail:
        `Lúc "Canceling...": Huỷ khoá=${state?.locked}, quay=${state?.spinning}, Run khoá=${state?.runLocked}\n` +
        `Bảng: mong đợi id 1,10 (INSERT có, DELETE không chạy); thực tế ${ids}`,
    });
    await shot(page, 'VF-MGD-19-02', notes);
  });

  test('VF-MGD-20 Huỷ WAITFOR trên SQL Server: Canceling... khoảng 5 s rồi Canceled, chạy tiếp được', async ({
    page,
  }) => {
    await openQuery(page, MSSQL.name);
    await runSql(page, "WAITFOR DELAY '00:00:20'");
    await expect.poll(waitforCount, { timeout: 15_000 }).toBe('1');
    await watchCanceling(page);
    await button(page, TAB, 'tooltip.cancel').click();
    const waiting = button(page, TAB, 'tooltip.canceling');
    await expect(waiting).toBeDisabled();
    await shot(page, 'VF-MGD-20-01', [
      {
        target: waiting,
        text: 'Canceling...: nút Huỷ khoá, quay',
        detail: 'Mong đợi: khoá và quay khoảng 5 s\nThực tế: khoá',
        zoom: true,
      },
      { target: button(page, TAB, 'tooltip.execute'), text: 'Run khoá', detail: 'Mong đợi: khoá\nThực tế: khoá' },
    ]);
    const rows = sqlPanel(page, t(TAB, 'result.messages')).locator('[data-index]');
    const canceled = rows.getByText(t(TAB, 'message.statementCancelled'), { exact: true });
    await expect(canceled).toBeVisible({ timeout: 15_000 });
    await expect(rows).toHaveCount(1);
    const state = await cancelingState(page);
    expect(state).toMatchObject({ locked: true, spinning: true, runLocked: true });
    const ms = Math.round((state?.until ?? 0) - (state?.since ?? 0));
    expect(ms).toBeGreaterThanOrEqual(4000);
    expect(ms).toBeLessThanOrEqual(7000);
    await shot(page, 'VF-MGD-20-02', [
      { target: canceled, text: 'Canceled', detail: `Mong đợi: Canceling... khoảng 5 s\nThực tế: ${ms} ms` },
    ]);
    await runSql(page, 'SELECT 1');
    const result = sqlPanel(page, t(TAB, 'result.title', { n: 1 }));
    const count = result.getByText(t(TS, 'loadedRows', { total: '1' }), { exact: true });
    await expect(count).toBeVisible({ timeout: 15_000 });
    await shot(page, 'VF-MGD-20-03', [
      { target: count, text: 'SELECT 1 ngay sau khi huỷ có kết quả', detail: 'Mong đợi: 1 dòng\nThực tế: 1 dòng' },
    ]);
    await runSql(page, `WAITFOR DELAY '00:00:03'; INSERT INTO dbo.${CANCEL_TABLE} VALUES (30, 'wait')`);
    await expect.poll(waitforCount, { intervals: [100], timeout: 10_000 }).toBe('1');
    await button(page, TAB, 'tooltip.cancel').click();
    await expect(button(page, TAB, 'tooltip.execute')).toBeEnabled({ timeout: 15_000 });
    await expect(rows).toHaveCount(1);
    // Dòng trạng thái chỉ có thời gian chạy: không "Canceled", không số dòng.
    const elapsed = rows.getByText(/^\d+\.\d{3} s$/);
    await expect(elapsed).toBeVisible();
    await expect(rows).not.toContainText('row(s) affected');
    const inserted = mssql(`SELECT COUNT(*) FROM dbo.${CANCEL_TABLE} WHERE id = 30`);
    expect(inserted).toBe('1');
    await shot(page, 'VF-MGD-20-04', [
      {
        target: elapsed,
        text: 'WAITFOR 3 s; INSERT, huỷ ngay: chỉ có thời gian',
        detail: `Mong đợi: chỉ thời gian, không "0 row(s) affected"; dòng id 30 có trong bảng\nThực tế: ${await elapsed.innerText()}; số dòng id 30 = ${inserted}`,
        zoom: true,
      },
    ]);
  });

  test('VF-MGD-21 Bỏ tick Fetch All của kết quả SQL: ô khoá, kết quả bị cắt, cuộn cuối không tải thêm', async ({
    page,
  }) => {
    await openQuery(page, PG.name);
    await runSql(page, SLOW_SELECT);
    const result = sqlPanel(page, t(TAB, 'result.title', { n: 1 }));
    const fetchAll = result.getByRole('checkbox', { name: t(TS, 'fetchAll'), exact: true });
    await expect(fetchAll).toBeEnabled({ timeout: 15_000 });
    const first = await loadedCount(result);
    await fetchAll.check();
    await expect.poll(() => loadedCount(result), { intervals: [100] }).toBeGreaterThan(first);
    await fetchAll.uncheck();
    await expect(fetchAll).toBeDisabled();
    const [head, tail] = t(TAB, 'result.firstRowsOnly', { count: '#' }).split('#');
    const cut = result.getByText(new RegExp(`^${escapeRe(head)}\\d+${escapeRe(tail)}$`));
    await expect(cut).toBeVisible({ timeout: 10_000 });
    const loaded = await loadedCount(result);
    expect(loaded).toBeLessThan(200_000);
    await expect(cut).toHaveText(t(TAB, 'result.firstRowsOnly', { count: loaded }));
    await expect(fetchAll).toBeDisabled();
    const count = result.getByText(rowCountText);
    await shot(page, 'VF-MGD-21-01', [
      { target: fetchAll, text: 'Ô Fetch All sau khi bỏ tick', detail: 'Mong đợi: khoá\nThực tế: khoá', zoom: true },
      { target: cut, text: 'Dòng báo kết quả bị cắt', detail: `Mong đợi: số dòng < 200000\nThực tế: ${loaded}` },
      { target: count, text: 'Số dòng đã tải', detail: `Mong đợi: ${loaded}\nThực tế: ${loaded}` },
    ]);
    await scrollEnd(result);
    const last = result.locator(`[data-row="${loaded - 1}"]`).first();
    await expect(last).toBeVisible();
    // Chờ đủ lâu để một lượt tải thêm (nếu có) kịp về.
    await page.waitForTimeout(2000);
    expect(await loadedCount(result)).toBe(loaded);
    await shot(page, 'VF-MGD-21-02', [
      { target: last, text: 'Đã cuộn tới dòng cuối', detail: `Mong đợi: dòng ${loaded}\nThực tế: dòng ${loaded}` },
      { target: count, text: 'Số dòng sau 2 s', detail: `Mong đợi: ${loaded}\nThực tế: ${loaded}` },
    ]);
  });

  test('VF-MGD-22 Đóng tab SQL khi đang ghi: chỉ báo khi server đã ghi; đóng khi đang SELECT thì im lặng', async ({
    page,
  }) => {
    await openQuery(page, PG.name);
    await showToasts(page);
    const toasts = page.locator('[data-sonner-toast]');
    const savedToast = page.getByText(t(TAB, 'toast.savedAfterClose'), { exact: true });
    const insert = `INSERT INTO public.${CANCEL_TABLE} VALUES (22`;
    const holder = spawn('docker', ['exec', '-i', PG.container, ...PSQL, '-q'], {
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    try {
      holder.stdin.write(`BEGIN; LOCK TABLE public.${CANCEL_TABLE} IN SHARE MODE;\n`);
      const locks =
        `SELECT count(*) FROM pg_locks WHERE relation = 'public.${CANCEL_TABLE}'::regclass ` +
        "AND mode = 'ShareLock' AND granted;";
      await expect.poll(() => psql(locks), { timeout: 15_000 }).toBe('1');
      await runSql(page, `${insert}, 'close')`);
      await expect.poll(() => activeCount(insert), { timeout: 15_000 }).toBe('1');
      await expect(toasts).toHaveCount(0, { timeout: 15_000 });
      await shot(page, 'VF-MGD-22-01', [
        {
          target: button(page, TAB, 'tooltip.cancel'),
          text: 'INSERT đang chờ khoá bảng',
          detail: 'Mong đợi: lượt chạy chưa xong\nThực tế: còn nút Huỷ',
        },
        { target: selectedTab(page), text: 'Tab sắp đóng', detail: 'Mong đợi: tab đang chạy\nThực tế: tab đang chọn' },
      ]);
      await closeSqlTab(page);
    } finally {
      // Nhả khoá ngay sau khi đóng tab (trong 2 s).
      holder.stdin.end('COMMIT;\n');
    }
    await expect.poll(() => activeCount(insert), { timeout: 15_000 }).toBe('0');
    // Chờ phản hồi về tới app: toast (nếu có) hiện ngay khi phản hồi về.
    await page.waitForTimeout(1500);
    const shown = await savedToast.isVisible();
    const inserted = psql(`SELECT count(*) FROM public.${CANCEL_TABLE} WHERE id = 22;`) === '1';
    expect({ shown, inserted }).toEqual({ shown: inserted, inserted });
    if (!shown) await expect(toasts).toHaveCount(0);
    const outcome = shown ? 'có toast đã lưu, dòng id 22 có trong bảng' : 'không toast, không có dòng id 22';
    const detail = `Mong đợi: toast và dòng cùng có, hoặc cùng không\nThực tế: ${outcome}`;
    await shot(page, 'VF-MGD-22-02', [
      { target: tabStrip(page), text: 'Tab đã đóng', detail },
      ...(shown ? [{ target: savedToast, text: 'Toast: SQL đã được lưu trên server', detail }] : []),
    ]);

    await newQuery(page, PG.name);
    await runSql(page, 'SELECT pg_sleep(20)');
    await expect.poll(() => activeCount('SELECT pg_sleep(20)'), { timeout: 15_000 }).toBe('1');
    await expect(toasts).toHaveCount(0, { timeout: 15_000 });
    await closeSqlTab(page);
    await expect.poll(() => activeCount('SELECT pg_sleep(20)'), { timeout: 10_000 }).toBe('0');
    await page.waitForTimeout(1500);
    await expect(toasts).toHaveCount(0);
    await shot(page, 'VF-MGD-22-03', [
      {
        target: tabStrip(page),
        text: 'Đã đóng tab đang chạy SELECT pg_sleep(20)',
        detail: 'Mong đợi: không toast\nThực tế: 0 toast, câu trên server đã dừng',
      },
    ]);
  });

  test('VF-MGD-23 Tab Data bảng lớn: bỏ tick Fetch All thì dừng ngay', async ({ page }) => {
    const db = await openDb(page, await openProfile(page, PG.name), 's3b');
    await expandTo(db, 'public');
    const schema = after(db, 'public');
    await expandTo(schema, t(NAV, 'tree.tables'));
    const tables = after(schema, t(NAV, 'tree.tables'));
    await expandTo(tables, BIG_TABLE);
    await after(tables, BIG_TABLE).dblclick();
    const data = sqlPanel(page, t(TS, 'tab.data'));
    const fetchAll = data.getByRole('checkbox', { name: t(TS, 'fetchAll'), exact: true });
    await expect(fetchAll).toBeEnabled({ timeout: 30_000 });
    const first = await loadedCount(data);
    await fetchAll.check();
    await expect.poll(() => loadedCount(data), { intervals: [50] }).toBeGreaterThan(first);
    const started = Date.now();
    await fetchAll.uncheck();
    await expect(data.getByText(t(TS, 'loadingMore'), { exact: true })).toBeHidden({ timeout: 1000 });
    const ms = Date.now() - started;
    expect(ms).toBeLessThanOrEqual(1000);
    const loaded = await loadedCount(data);
    expect(loaded).toBeLessThan(BIG_ROWS);
    await page.waitForTimeout(1500);
    expect(await loadedCount(data)).toBe(loaded);
    await shot(page, 'VF-MGD-23-01', [
      { target: fetchAll, text: 'Bỏ tick: dừng ngay', detail: `Mong đợi: ≤ 1000 ms\nThực tế: ${ms} ms`, zoom: true },
      {
        target: data.getByText(rowCountText),
        text: 'Số dòng giữ nguyên sau 1,5 s',
        detail: `Mong đợi: < ${BIG_ROWS} và không tăng\nThực tế: ${loaded}`,
      },
    ]);
  });
});
