// Điều khiển ERD hiện tại qua CDP; `measure-react.ps1` gọi từng bước.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const { chromium } = createRequire(join(repo, 'docs', 'package.json'))('playwright');
const label = (namespace, key) =>
  key
    .split('.')
    .reduce((node, part) => node[part], JSON.parse(readFileSync(join(repo, 'frontend/src/locales/en', `${namespace}.json`), 'utf8')));

// `--emit-sql` của bản thử tạo bảng trong schema này, không phải `public`.
const SCHEMA = '[data-schema="erd_trial"]';

const [step, ...rest] = process.argv.slice(2);
const opts = {};
for (let i = 0; i < rest.length; i += 2) opts[rest[i].slice(2)] = rest[i + 1];

const browser = await chromium.connectOverCDP(`http://127.0.0.1:${opts.port}`);
const context = browser.contexts()[0];
const pages = () => context.pages();
const mainPage = () => pages().find(p => !p.url().includes('window=erd'));
const erdPage = () => pages().find(p => p.url().includes('window=erd'));

const nodesShown = (page, timeout = 180000) => page.locator('.react-flow__node').first().waitFor({ timeout });
const twoFrames = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Tạo profile PostgreSQL, Connect và mở cây tới schema của dữ liệu đo. */
async function connect() {
  const page = mainPage();
  const field = key => label('pages/sql/modals/dbProfileModal', `form.label.${key}`);
  const name = 'erd-bench';
  await page.getByLabel(label('common', 'appMode.label'), { exact: true }).getByText('SQL', { exact: true }).click();
  await page.getByRole('button', { name: label('pages/sql/sqlNavbar', 'tooltip.createProfile'), exact: true }).click();
  const box = key => page.getByRole('textbox', { name: field(key), exact: true });
  await box('name').fill(name);
  await box('host').fill('127.0.0.1');
  await box('port').fill(opts.dbPort);
  await box('database').fill(opts.database);
  await box('username').fill(opts.user);
  await page.locator('input[type="password"]:visible').fill(process.env.ERD_PG_PASSWORD);
  await page.getByRole('button', { name: label('pages/sql/modals/dbProfileModal', 'form.button.create'), exact: true }).click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option', { name }).click();
  await page.getByRole('button', { name: label('pages/sql/sqlTab', 'tooltip.connect'), exact: true }).last().click();
  const schema = page.locator(SCHEMA);
  const database = page.getByText(opts.database, { exact: true }).filter({ visible: true }).last();
  for (let i = 0; i < 60 && !(await schema.count()); i++) {
    await sleep(1000);
    if (i % 5 === 2) await database.dblclick();
  }
  await schema.first().waitFor();
}

/** Mở ERD bằng chuột phải schema; trả thời gian tới khi thấy bảng đầu tiên. */
async function open() {
  const page = mainPage();
  await page.locator(SCHEMA).first().click({ button: 'right' });
  const item = page.getByRole('menuitem', { name: label('pages/sql/sqlNavbar', 'contextMenu.viewErd'), exact: true });
  const t0 = Date.now();
  await item.click();
  while (!erdPage()) await sleep(20);
  // Nhiều bảng có thể mở ra ở vùng trống (node ngoài khung nhìn không được dựng): bấm một bảng trong danh sách.
  const openedBlank = await nodesShown(erdPage(), 60000).then(
    () => false,
    () => true
  );
  if (openedBlank) {
    await erdPage().getByText('Größe_107', { exact: true }).filter({ visible: true }).first().click();
    await nodesShown(erdPage());
  }
  await twoFrames(erdPage());
  return { openedBlank, startToReadyMs: openedBlank ? null : Date.now() - t0 };
}

// Chạy trong trang: cỡ khung sơ đồ và điểm (px ở zoom 1) đang nằm giữa khung.
function frameView() {
  const area = document.querySelector('.react-flow').getBoundingClientRect();
  const m = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform);
  return { view: { width: area.width, height: area.height }, middle: { x: (area.width / 2 - m.e) / m.a, y: (area.height / 2 - m.f) / m.a } };
}

// Chạy trong trang: mọi node theo prop `nodes` của React Flow, kể cả node ngoài khung nhìn không được dựng.
function fiberNodes() {
  const flow = document.querySelector('.react-flow');
  let fiber = flow[Object.keys(flow).find(k => k.startsWith('__reactFiber$'))];
  while (fiber && !Array.isArray(fiber.memoizedProps?.nodes)) fiber = fiber.return;
  return (fiber?.memoizedProps.nodes ?? []).map(n => ({ id: n.id, x: n.position.x, y: n.position.y, width: n.measured.width, height: n.measured.height }));
}

// Chạy trong trang, dự phòng khi không đọc được fiber: lia xoắn ốc ở zoom nhỏ nhất (0,1) và gom node đã dựng.
async function panNodes(count) {
  const pane = document.querySelector('.react-flow__pane');
  const area = pane.getBoundingClientRect();
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const mouse = (target, type, x, y) =>
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, clientX: x, clientY: y }));
  const seen = new Map();
  const collect = async () => {
    await frames();
    for (const node of document.querySelectorAll('.react-flow__node')) {
      const m = new DOMMatrix(node.style.transform);
      seen.set(node.dataset.id, { id: node.dataset.id, x: m.e, y: m.f, width: node.offsetWidth, height: node.offsetHeight });
    }
  };
  pane.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, view: window, clientX: cx, clientY: cy, deltaY: 10000 }));
  await collect();
  const ways = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let leg = 0, steps = 0; seen.size < count && steps < 400; leg++) {
    const [sx, sy] = ways[leg % 4];
    for (let i = 0; i <= leg >> 1 && seen.size < count; i++, steps++) {
      const x = cx + sx * 0.8 * area.width;
      const y = cy + sy * 0.8 * area.height;
      mouse(pane, 'mousedown', cx, cy);
      mouse(window, 'mousemove', x, y);
      mouse(window, 'mouseup', x, y);
      await collect();
    }
  }
  return [...seen.values()];
}

/** Ghi vị trí mọi bảng cho `--positions` của bản thử; chạy ngay sau `open`, trước khi khung nhìn bị dời. */
async function positions() {
  const page = erdPage();
  await page.bringToFront();
  const count = Number(opts.tables);
  const { view, middle } = await page.evaluate(frameView);
  let nodes = await page.evaluate(fiberNodes);
  if (nodes.length !== count) nodes = await page.evaluate(panNodes, count);
  if (nodes.length !== count) throw new Error(`lấy được vị trí ${nodes.length}/${count} bảng`);
  const tables = nodes.map(({ id, ...box }) => ({ name: decodeURIComponent(id.split('/')[1]), ...box }));
  const distance = t => Math.hypot(t.x + t.width / 2 - middle.x, t.y + t.height / 2 - middle.y);
  const center = tables.reduce((a, b) => (distance(b) < distance(a) ? b : a)).name;
  writeFileSync(opts.out, JSON.stringify({ tables, center, view }));
  return { tables: count, view, center };
}

// Chạy trong trang: đặt zoom, đưa bảng `center` vào giữa, rồi chạy kịch bản.
async function drive({ zoom, scenario, center }) {
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const pane = document.querySelector('.react-flow__pane');
  const viewport = document.querySelector('.react-flow__viewport');
  const area = pane.getBoundingClientRect();
  const cx = area.x + area.width / 2;
  const cy = area.y + area.height / 2;
  const matrix = () => new DOMMatrix(getComputedStyle(viewport).transform);
  const mouse = (target, type, x, y) =>
    target.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, buttons: type === 'mouseup' ? 0 : 1, clientX: x, clientY: y })
    );
  // React Flow: zoom mới = zoom cũ * 2^(-deltaY * 0.002).
  const zoomTo = k =>
    pane.dispatchEvent(
      new WheelEvent('wheel', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: cx,
        clientY: cy,
        deltaY: -Math.log2(k / matrix().a) / 0.002,
      })
    );
  const pause = ms => new Promise(r => setTimeout(r, ms));
  zoomTo(zoom);
  await pause(600);
  const id = `erd_trial/${encodeURIComponent(center)}`;
  const middle = document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`);
  if (!middle) throw new Error(`không thấy bảng ${center}`);
  const box = middle.getBoundingClientRect();
  const dx = cx - (box.x + box.width / 2);
  const dy = cy - (box.y + box.height / 2);
  mouse(pane, 'mousedown', cx, cy);
  mouse(window, 'mousemove', cx + dx, cy + dy);
  mouse(window, 'mouseup', cx + dx, cy + dy);
  await pause(1000);
  const inView = node => {
    const b = node.getBoundingClientRect();
    return b.right > area.left && b.left < area.right && b.bottom > area.top && b.top < area.bottom;
  };
  const result = { zoom: matrix().a, visibleTables: [...document.querySelectorAll('.react-flow__node')].filter(inView).length };
  if (!scenario) return result;

  const dragged = document.querySelector(`.react-flow__node[data-id="${CSS.escape(middle.dataset.id)}"]`);
  const state = () => (scenario === 'drag' ? dragged.style.transform : viewport.style.transform);
  const wave = i => 1 - Math.abs((i % 200) - 100) / 100;
  const startZoom = matrix().a;
  let x = cx;
  let y = cy;
  if (scenario === 'pan') mouse(pane, 'mousedown', x, y);
  if (scenario === 'drag') mouse(dragged, 'mousedown', x, y);
  const step = i => {
    if (scenario === 'zoom') return zoomTo(startZoom * (1 + 0.5 * wave(i + 1)));
    if (scenario === 'pan') {
      const move = Math.floor(i / 100) % 2 === 0 ? -8 : 8;
      x += move;
      y += move / 2;
    } else x = cx + 200 * wave(i + 1);
    mouse(window, 'mousemove', x, y);
  };
  await frame();
  const before = state();
  let middleState = before;
  const times = [];
  await new Promise(done => {
    let i = 0;
    const tick = () => {
      times.push(performance.now());
      if (times.length === 601) return done();
      if (i === 50) middleState = state();
      step(i++);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (scenario !== 'zoom') mouse(window, 'mouseup', x, y);
  if (middleState === before) throw new Error(`${scenario}: transform không đổi, phép đo hỏng`);
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const sorted = [...gaps].sort((a, b) => a - b);
  const { width, height } = document.querySelector('.react-flow').getBoundingClientRect();
  return {
    ...result,
    beginMs: performance.timeOrigin + times[0],
    endMs: performance.timeOrigin + times[times.length - 1],
    view: { width, height },
    center,
    avgMs: gaps.reduce((a, b) => a + b, 0) / gaps.length,
    p95Ms: sorted[Math.ceil(0.95 * sorted.length) - 1],
    maxMs: sorted[sorted.length - 1],
  };
}

/** Đưa bảng vào khung nhìn (bảng ngoài khung không có DOM) bằng ô tìm, rồi bỏ chọn. */
async function focus(page, table) {
  const search = page.getByPlaceholder(label('pages/erd/erd', 'erd.search'));
  await search.fill(table);
  await page.getByText(table, { exact: true }).filter({ visible: true }).first().click();
  await sleep(1000);
  await search.fill('');
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
}

async function bench() {
  const page = erdPage();
  await page.bringToFront();
  const { center } = JSON.parse(readFileSync(opts.positions, 'utf8'));
  await focus(page, center);
  return page.evaluate(drive, { zoom: Number(opts.zoom), scenario: opts.scenario, center });
}

/** Ảnh ở từng mức zoom, theme và cỡ theo settings lúc mở app; `table` được đưa vào giữa. */
async function shots() {
  const page = erdPage();
  const done = [];
  for (const zoom of opts.zooms.split(',')) {
    await focus(page, opts.table);
    await page.evaluate(drive, { zoom: Number(zoom), center: opts.table });
    const file = `react-${opts.theme}-${opts.size}${zoom === '1' ? '' : `-zoom-${zoom}`}.png`;
    await page.screenshot({ path: join(opts.out, file) });
    done.push(file);
  }
  return done;
}

const steps = { connect, open, positions, bench, shots };
const result = await steps[step]().catch(async error => {
  await (erdPage() ?? mainPage()).screenshot({ path: join(opts.errorShot) });
  throw error;
});
console.log(JSON.stringify(result ?? {}));
process.exit(0);
