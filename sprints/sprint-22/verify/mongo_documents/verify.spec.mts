// Verify sprint-22, branch SP-22/mongo_documents. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/mongo_documents node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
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
const PROFILES = {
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

test.describe('Toolbar icon, bỏ chọn, Expand/Collapse All, lỗi dòng (R4, R8, R13)', () => {
  test.describe.configure({ mode: 'serial' });
  let blocked: string | null = null;
  let s3Blocked: string | null = null;

  test.beforeAll(async () => {
    test.setTimeout(180_000);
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
  test.afterAll(async ({ browser }) => {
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
    if (s3Blocked === null) await dropBucket(BUCKET, Object.keys(OBJECTS));
    await page.close();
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
});
