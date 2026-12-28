// Verify sprint-22, branch SP-22/sql_editor_tools. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/sql_editor_tools node_modules/.bin/playwright test
import { mkdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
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

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const RUN = Date.now().toString(36);
const PREFIX = 'VF SET';
const TAB = 'pages/sql/sqlTab';
const NAV = 'pages/sql/sqlNavbar';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const DB_NAME = process.env.E2E_DB_NAME ?? 's3b';
const PG = {
  provider: 'postgres',
  port: Number(process.env.POSTGRES_PORT ?? 10032),
  database: DB_NAME,
  username: 'postgres',
  sslMode: 'prefer',
};
const MONGO = {
  provider: 'mongodb',
  port: Number(process.env.MONGO_PORT ?? 10034),
  database: 'admin',
  username: 'root',
  sslMode: 'disable',
};

const ENCODINGS = [
  'UTF-8',
  'UTF-16LE',
  'UTF-16BE',
  'Shift_JIS',
  'EUC-JP',
  'GBK',
  'Big5',
  'windows-1252',
  'windows-1258',
];

type Out = {
  result?: boolean;
  body?: { dbProfiles?: { id: string; name: string }[]; connectedIds?: string[] };
};

const call = async (page: Page, handler: string, method: string, ...args: unknown[]) =>
  (await callBackend(page, handler, method, ...args)) as unknown as Out;

const reachable = (port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host: DB_HOST, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1_500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

// Sidebar cũng có nút "Connect": chỉ tìm trong tabpanel đang hiện.
const button = (page: Page, key: string) =>
  page.getByRole('tabpanel').getByRole('button', { name: t(TAB, key), exact: true });
const combos = (page: Page) => page.locator('[aria-haspopup="listbox"]:visible');
const editor = (page: Page) => page.locator('.cm-content:visible').first();
const gutter = (page: Page) => page.locator('.cm-gutters:visible').first();
const popup = (page: Page) => page.getByRole('listbox', { name: 'Completions' });
const encodingButton = (page: Page) =>
  page.getByRole('button', { name: t(TAB, 'encoding.ariaLabel', { encoding: 'UTF-8' }), exact: true });
const style = (target: Locator, prop: 'fontSize' | 'backgroundColor') =>
  target.evaluate((el, p) => getComputedStyle(el)[p], prop);
const box = async (target: Locator) => {
  const b = await target.boundingBox();
  if (!b) throw new Error('không đo được phần tử');
  return b;
};

/** `.cm-line` rộng hết editor: đặt phần tử trong suốt ôm đúng chữ của dòng đầu để viền đỏ chỉ khoanh chữ. */
async function lineText(page: Page) {
  await editor(page)
    .locator('.cm-line')
    .first()
    .evaluate(line => {
      const range = document.createRange();
      range.selectNodeContents(line);
      const { x, y, width, height } = range.getBoundingClientRect();
      const mark = document.getElementById('vf-line-text') ?? document.body.appendChild(document.createElement('div'));
      mark.id = 'vf-line-text';
      // Popup gợi ý có thể lấn lên chữ hơn 1px, khi đó annotate không tách viền: cắt khung chữ tại mép popup.
      const below = document.querySelector('.cm-tooltip-autocomplete')?.getBoundingClientRect().top ?? innerHeight;
      mark.style.cssText = `position:fixed;pointer-events:none;left:${x}px;top:${y}px;width:${width}px;height:${Math.min(height, below - y)}px`;
    });
  return page.locator('#vf-line-text');
}

const shot = async (page: Page, id: string, notes: Note[]) => {
  for (const { target } of notes) await expect(target.first()).toBeInViewport({ ratio: 1 });
  await annotatedShot(page, join(OUT, `${id}.png`), notes);
};

/** Tạo hồ sơ (nếu chưa có) qua backend, có mật khẩu lưu sẵn, chưa kết nối; trả về tên. */
async function ensureProfile(page: Page, label: string, { provider, ...config }: typeof PG) {
  const name = `${PREFIX} ${label} ${RUN}`;
  const all = await call(page, 'DbHandler', 'GetAllDbProfile');
  if (!all.body?.dbProfiles?.some(p => p.name === name)) {
    const input = { name, provider, config: { host: DB_HOST, ...config }, secret: DB_PASSWORD };
    expect((await call(page, 'DbHandler', 'CreateDbProfile', input)).result).toBeTruthy();
  }
  return name;
}

/** Tải lại app rồi vào chế độ SQL, chờ danh sách hồ sơ. */
async function openSql(page: Page) {
  await page.reload();
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

async function resetAndOpenSql(page: Page) {
  await call(page, 'SettingHandler', 'SetSqlEditorFontSize', 0);
  await openSql(page);
}

async function newTab(page: Page, profile?: string) {
  await page
    .getByRole('button', { name: t('common', 'tab.add'), exact: true })
    .filter({ visible: true })
    .click();
  await expect(editor(page)).toHaveText('');
  if (profile) await pickProfile(page, profile);
}

async function pickProfile(page: Page, profile: string) {
  if ((await combos(page).first().innerText()).includes(profile)) return;
  await combos(page).first().click();
  await page.getByRole('option').filter({ hasText: profile }).first().click();
}

async function connect(page: Page) {
  const run = button(page, 'tooltip.execute');
  if (await button(page, 'tooltip.connect').isEnabled()) await button(page, 'tooltip.connect').click();
  await expect(run).toBeEnabled({ timeout: 30_000 });
}

/** Thay toàn bộ nội dung editor; `left` là số ký tự lùi con trỏ sau khi chèn. */
async function typeDoc(page: Page, text: string, left = 0) {
  await editor(page).click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  if (text) await page.keyboard.insertText(text);
  for (let i = 0; i < left; i++) await page.keyboard.press('ArrowLeft');
  // Chờ popup tự mở khi gõ (nếu có) rồi đóng, để popup sau đó chỉ do Ctrl+Space.
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await expect(popup(page)).toBeHidden();
}

test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
});

test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  const { dbProfiles = [], connectedIds = [] } = (await call(page, 'DbHandler', 'GetAllDbProfile')).body ?? {};
  for (const p of dbProfiles.filter(x => x.name.startsWith(PREFIX))) {
    if (connectedIds.includes(p.id)) await call(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
    await call(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
  }
  await call(page, 'SettingHandler', 'SetSqlEditorFontSize', 0);
  await call(page, 'SettingHandler', 'SaveSettings', DEFAULT_SETTINGS);
  await page.close();
});

test.describe.configure({ mode: 'serial' });

test('VF-SET-01 chưa kết nối thì Run và ô database khoá, Ctrl+E ra một toast, Connect xong chạy được', async ({
  page,
}) => {
  test.skip(!(await reachable(PG.port)), 'PostgreSQL test-env (profile db) không kết nối được');
  const name = await ensureProfile(page, 'PG', PG);
  await resetAndOpenSql(page);
  await newTab(page, name);
  await typeDoc(page, 'SELECT 1 AS vf_col');

  const run = button(page, 'tooltip.execute');
  const database = combos(page).nth(1);
  const connectButton = button(page, 'tooltip.connect');
  await expect(run).toBeDisabled();
  await expect(database).toBeDisabled();
  await expect(connectButton).toBeEnabled();
  await editor(page).click();
  await page.keyboard.press('Control+e');
  const toast = page.getByText(t(TAB, 'toast.notConnected', { name }), { exact: true });
  await expect(toast).toHaveCount(1);
  await page.waitForTimeout(1_000);
  await expect(toast).toHaveCount(1);
  // Ctrl+E không được tự kết nối.
  await expect(connectButton).toBeEnabled();
  await expect(run).toBeDisabled();
  await shot(page, 'VF-SET-01-01', [
    {
      target: run,
      text: '1. Nút "Run SQL" bị khoá',
      detail: 'Mong đợi: khoá khi profile chưa kết nối',
      zoom: true,
      place: 'bottom',
      gap: 90,
      dx: 300,
    },
    {
      target: database,
      text: '2. Ô database bị khoá',
      detail: 'Mong đợi: khoá khi chưa kết nối',
      zoom: true,
      place: 'bottom',
      gap: 90,
      dx: -250,
    },
    {
      target: connectButton,
      text: '3. Nút "Connect" vẫn bật',
      detail: 'Mong đợi: Ctrl+E không tự kết nối',
      place: 'bottom',
      gap: 90,
    },
    {
      target: toast,
      text: '4. Toast sau Ctrl+E',
      detail: `Mong đợi: đúng 1 toast\nThực tế: ${await toast.count()}`,
      dy: 35, // toast sát mép trên: hạ chữ để không chạm thanh tiêu đề
    },
  ]);

  await hideToasts(page);
  await connect(page);
  await expect(database).toBeEnabled();
  await run.click();
  const cell = page.locator('[data-row="0"]:visible').first();
  await expect(cell.locator('[data-col="0"]')).toHaveText('1', { timeout: 30_000 });
  await shot(page, 'VF-SET-01-02', [
    {
      target: run,
      text: '5. Sau Connect, "Run SQL" mở',
      detail: 'Mong đợi: bật',
      zoom: true,
      place: 'bottom',
      gap: 90,
      dx: 300,
    },
    {
      target: database,
      text: '6. Ô database mở',
      detail: 'Mong đợi: bật',
      zoom: true,
      place: 'bottom',
      gap: 90,
      dx: -250,
    },
    {
      target: cell.locator('[data-col="0"]'),
      text: '7. Kết quả SELECT 1 AS vf_col',
      detail: `Thực tế: ${await cell.locator('[data-col="0"]').innerText()}`,
      place: 'bottom',
    },
  ]);
});

test('VF-SET-02 MongoDB: Ctrl+Space gợi ý db, hàm giá trị, method; trong chuỗi không có', async ({ page }) => {
  test.skip(!(await reachable(MONGO.port)), 'MongoDB test-env (profile db) không kết nối được');
  const name = await ensureProfile(page, 'Mongo', MONGO);
  await resetAndOpenSql(page);
  await newTab(page, name);
  await connect(page);
  await hideToasts(page);

  let n = 0;
  const suggest = async (title: string, text: string, expected: string, left = 0) => {
    await typeDoc(page, text, left);
    await page.keyboard.press('Control+Space');
    await expect(popup(page)).toBeVisible();
    const option = popup(page).getByText(expected, { exact: true });
    await expect(option).toBeVisible();
    await option.scrollIntoViewIfNeeded(); // mục ở cuối danh sách bị cắt nửa dòng
    n += 1;
    const options = popup(page).getByRole('option');
    const row = options.filter({ has: page.getByText(expected, { exact: true }) }).first();
    // Chỉ khoanh popup: nó dính ngay dưới dòng đang gõ, thêm viền cho dòng đó thì hai viền đè lên chữ.
    await shot(page, `VF-SET-02-0${n}`, [
      {
        target: popup(page),
        text: `${n}. ${title}`,
        detail: `Mong đợi: Ctrl+Space gợi ý "${expected}"\nThực tế: "${await row.innerText()}", popup ${await options.count()} mục`,
        zoom: true,
        place: 'bottom',
        width: 460,
      },
    ]);
  };

  await suggest('Editor trống', '', 'db');
  for (const prefix of ['d', 'db']) {
    await typeDoc(page, prefix);
    await page.keyboard.press('Control+Space');
    await expect(popup(page).getByText('db', { exact: true })).toBeVisible();
  }
  await suggest('Chỗ chờ giá trị: db.users.find({ a: | })', 'db.users.find({ a:  })', 'ObjectId', 3);
  await suggest('Collection ngoài metadata: db.foo.|', 'db.foo.', 'find');

  await typeDoc(page, 'db.users.find({ a: "" })', 4);
  await page.keyboard.press('Control+Space');
  await page.waitForTimeout(1_000);
  await expect(popup(page)).toBeHidden();
  await shot(page, 'VF-SET-02-04', [
    {
      target: await lineText(page),
      text: '4. Ctrl+Space trong chuỗi ""',
      place: 'bottom',
      detail: `Mong đợi: không có popup\nThực tế: ${await popup(page).count()} popup`,
    },
  ]);
});

test('VF-SET-03 Ctrl++, Ctrl+lăn, Ctrl+0 đổi cỡ editor; thanh công cụ, lưới, nội dung, vùng chọn, undo giữ nguyên', async ({
  page,
}) => {
  const hasDb = await reachable(PG.port);
  const name = hasDb ? await ensureProfile(page, 'PG', PG) : undefined;
  if (!hasDb) test.info().annotations.push({ type: 'note', description: 'Không có PostgreSQL: bỏ phần đo lưới' });
  await resetAndOpenSql(page);
  await newTab(page, name);
  const cell = page.locator('[data-row="0"]:visible').first();
  if (hasDb) {
    await connect(page);
    await typeDoc(page, 'SELECT 1 AS vf_col');
    await button(page, 'tooltip.execute').click();
    await expect(cell).toBeVisible({ timeout: 30_000 });
  }
  await hideToasts(page);

  const first = 'SELECT id FROM customers;';
  await typeDoc(page, first);
  await page.keyboard.press('End');
  await page.waitForTimeout(700); // tách nhóm undo của CodeMirror
  await page.keyboard.insertText(' -- ghi chu');
  await page.keyboard.press('Shift+Home');
  const selection = () => page.evaluate(() => getSelection()?.toString() ?? '');
  const selected = await selection();
  expect(selected).toBe(`${first} -- ghi chu`);

  const toolbar = encodingButton(page);
  const others = async () => [await style(toolbar, 'fontSize'), hasDb ? await style(cell, 'fontSize') : ''];
  const othersBefore = await others();
  const sizes = async () => [await style(editor(page), 'fontSize'), await style(gutter(page), 'fontSize')];

  let n = 0;
  const check = async (action: string, px: string) => {
    await expect.poll(sizes).toEqual([px, px]);
    expect(await others()).toEqual(othersBefore);
    expect(await selection()).toBe(selected);
    n += 1;
    const [codePx, gutterPx] = await sizes();
    const notes: Note[] = [
      {
        // Số dòng và chữ mã chỉ cách nhau khoảng 10px: hai viền rời sẽ che chữ, nên khoanh chung một khung.
        target: gutter(page)
          .getByText('1', { exact: true })
          .or(await lineText(page)),
        text: `${n}.1 ${action}: số dòng và chữ mã; nội dung, vùng chọn còn`,
        place: 'bottom',
        detail: `Mong đợi: số dòng ${px}, chữ mã ${px}\nThực tế: số dòng ${gutterPx}, chữ mã ${codePx}`,
        zoom: true,
      },
      {
        target: toolbar,
        text: `${n}.2 Chữ thanh công cụ`,
        detail: `Mong đợi: không đổi\nThực tế: ${othersBefore[0]}`,
        place: 'bottom',
        gap: 200,
      },
    ];
    if (hasDb) {
      notes.push({
        target: cell.locator('[data-col="0"]'),
        text: `${n}.3 Chữ lưới kết quả`,
        detail: `Mong đợi: không đổi\nThực tế: ${othersBefore[1]}`,
        place: 'bottom',
      });
    }
    await shot(page, `VF-SET-03-0${n}`, notes);
  };

  await check('Cỡ mặc định', '14px');
  for (const key of ['Control+=', 'Control+=', 'Control+Shift+Equal', 'Control+Shift+Equal']) {
    await page.keyboard.press(key);
  }
  await check('Ctrl++ 4 lần', '18px');

  const area = await box(editor(page));
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 50);
  await page.keyboard.up('Control');
  await check('Ctrl+lăn xuống 1 bậc', '17px');

  await page.keyboard.press('Control+0');
  await check('Ctrl+0', '14px');

  await page.keyboard.press('Control+z');
  await expect(editor(page)).toHaveText(first);
  await shot(page, 'VF-SET-03-05', [
    {
      target: await lineText(page),
      text: '5. Ctrl+Z sau khi đổi cỡ',
      place: 'bottom',
      width: 420,
      detail: `Mong đợi: ${first}\nThực tế: ${await editor(page).innerText()}`,
    },
  ]);
});

test('VF-SET-04 cỡ 24: popup gợi ý sát con trỏ, tải lại app vẫn 24', async ({ page }) => {
  await resetAndOpenSql(page);
  await newTab(page);
  await hideToasts(page);
  await editor(page).click();
  for (let i = 0; i < 10; i++) await page.keyboard.press('Control+=');
  await expect.poll(() => style(editor(page), 'fontSize')).toBe('24px');
  await page.keyboard.type('SEL', { delay: 50 });
  await expect(popup(page)).toBeVisible();

  const cursor = page.locator('.cm-cursor-primary:visible').first();
  const gap = async () => {
    const c = await box(cursor);
    const p = await box(popup(page));
    return {
      y: Math.round(Math.min(Math.abs(p.y - c.y - c.height), Math.abs(c.y - p.y - p.height))),
      x: Math.round(c.x - p.x),
    };
  };
  await expect.poll(async () => (await gap()).y).toBeLessThanOrEqual(12);
  const { x, y } = await gap();
  expect(x).toBeGreaterThanOrEqual(-10);
  expect(x).toBeLessThanOrEqual(150);
  expect(await style(popup(page), 'fontSize')).toBe('24px');
  await shot(page, 'VF-SET-04-01', [
    {
      target: await lineText(page),
      text: '1. Gõ SEL ở cỡ 24',
      place: 'right',
      gap: 300,
      dy: 8,
      detail: `Thực tế: ${await style(editor(page), 'fontSize')}`,
    },
    {
      target: popup(page),
      text: '2. Popup gợi ý sát con trỏ',
      place: 'bottom',
      gap: 90,
      detail: `Mong đợi: sát con trỏ, chữ 24px\nThực tế: cách dọc ${y}px, lệch ngang ${x}px`,
    },
  ]);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(1_500); // chờ lưu cỡ chữ (trễ 300 ms) và lưu tab
  await openSql(page);
  await hideToasts(page);
  await expect.poll(() => style(editor(page), 'fontSize')).toBe('24px');
  await shot(page, 'VF-SET-04-02', [
    {
      target: await lineText(page),
      text: '3. Sau khi tải lại app',
      place: 'bottom',
      detail: `Mong đợi: 24px\nThực tế: ${await style(editor(page), 'fontSize')}`,
    },
  ]);
});

test('VF-SET-05 thanh công cụ ở 3 cỡ, 2 theme: encoding ngay sau Run, cùng cao và nền; menu đủ mục', async ({
  page,
}) => {
  test.setTimeout(180_000);
  test.skip(!(await reachable(PG.port)), 'PostgreSQL test-env (profile db) không kết nối được');
  const name = await ensureProfile(page, 'PG', PG);
  await resetAndOpenSql(page);
  await newTab(page, name);
  await connect(page);

  const run = button(page, 'tooltip.execute');
  const cancel = button(page, 'tooltip.cancel');
  const smaller = button(page, 'tooltip.fontDecrease');
  const larger = button(page, 'tooltip.fontIncrease');
  const encoding = encodingButton(page);

  let n = 0;
  for (const theme of ['light', 'dark']) {
    for (const size of ['small', 'medium', 'large']) {
      await call(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, theme, size });
      await openSql(page);
      await hideToasts(page);
      await pickProfile(page, name);
      await connect(page);
      await page.mouse.move(0, 0);

      const [r, e, s, l] = [await box(run), await box(encoding), await box(smaller), await box(larger)];
      expect(e.x - (r.x + r.width), `${theme}/${size}: encoding ngay sau Run`).toBeGreaterThanOrEqual(0);
      expect(e.x - (r.x + r.width), `${theme}/${size}: encoding ngay sau Run`).toBeLessThanOrEqual(16);
      expect(s.x, `${theme}/${size}: giảm cỡ sau encoding`).toBeGreaterThan(e.x + e.width - 1);
      expect(l.x, `${theme}/${size}: tăng cỡ sau giảm cỡ`).toBeGreaterThan(s.x + s.width - 1);
      expect(Math.abs(e.height - r.height), `${theme}/${size}: cùng chiều cao`).toBeLessThanOrEqual(0.5);
      const background = await style(encoding, 'backgroundColor');
      expect(background, `${theme}/${size}: cùng nền`).toBe(await style(smaller, 'backgroundColor'));
      expect(background, `${theme}/${size}: cùng nền`).toBe(await style(run, 'backgroundColor'));
      n += 1;
      await shot(page, `VF-SET-05-0${n}`, [
        {
          target: run,
          text: `1. "Run SQL" (${theme}, ${size})`,
          detail: `Thực tế: cao ${r.height}px`,
          place: 'bottom',
          gap: 90,
          dx: -330,
        },
        {
          target: encoding,
          text: '2. Nút encoding ngay sau Run',
          detail: `Mong đợi: cùng cao, cùng nền\nThực tế: cao ${e.height}px, nền ${background}`,
          zoom: true,
          place: 'bottom',
          gap: 90,
        },
        { target: smaller, text: '3. Nút giảm cỡ chữ', zoom: true, place: 'bottom', gap: 90, dx: 200 },
        { target: larger, text: '4. Nút tăng cỡ chữ', zoom: true, place: 'bottom', gap: 90, dx: 480 },
      ]);

      // Hẹp 1024px: thanh công cụ vẫn một hàng.
      await page.setViewportSize({ width: 1024, height: 768 });
      await expect(larger).toBeInViewport({ ratio: 1 });
      const [r2, e2, l2] = [await box(run), await box(encoding), await box(larger)];
      expect(Math.abs(e2.y - r2.y), `${theme}/${size}: một hàng`).toBeLessThanOrEqual(1);
      expect(Math.abs(l2.y - r2.y), `${theme}/${size}: một hàng`).toBeLessThanOrEqual(1);
      await shot(page, `VF-SET-05-0${n}-narrow`, [
        // Chữ trên lệch trái để mũi tên của chữ dưới không cắt ngang.
        { target: run, text: `1. "Run SQL" ở 1024px (${theme}, ${size})`, place: 'bottom', gap: 60, dx: -80 },
        {
          target: encoding,
          text: '2. Encoding không xuống dòng',
          detail: `Thực tế: cao ${e2.height}px`,
          place: 'bottom',
          gap: 160,
          dx: -70,
        },
        { target: larger, text: '3. Nút cuối vẫn cùng hàng', detail: 'Mong đợi: một hàng', place: 'bottom', gap: 260 },
      ]);
      await page.setViewportSize({ width: 1920, height: 1080 });
    }
  }

  await typeDoc(page, 'SELECT pg_sleep(30)');
  await run.click();
  await expect(cancel).toBeVisible();
  await page.mouse.move(0, 0);
  const [r, c, e] = [await box(run), await box(cancel), await box(encoding)];
  expect(c.x).toBeGreaterThan(r.x + r.width - 1);
  expect(e.x).toBeGreaterThan(c.x + c.width - 1);
  await shot(page, 'VF-SET-05-07', [
    { target: run, text: '1. "Run SQL" khi đang chạy', place: 'bottom', gap: 90, dx: -250 },
    { target: cancel, text: '2. Nút Huỷ nằm sau Run', zoom: true, place: 'bottom', gap: 90 },
    {
      target: encoding,
      text: '3. Encoding nằm sau nút Huỷ',
      detail: 'Mong đợi: Run, Huỷ, encoding',
      zoom: true,
      place: 'bottom',
      gap: 90,
      dx: 300,
    },
  ]);
  await cancel.click();
  await expect(run).toBeEnabled({ timeout: 30_000 });

  await encoding.click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  // Tab nháp: chỉ có "Lưu với encoding".
  await expect(menu.getByRole('menuitem')).toHaveText(ENCODINGS);
  await expect(menu.getByText(t(TAB, 'encoding.saveWith'), { exact: true })).toBeVisible();
  await expect(menu.getByText(t(TAB, 'encoding.reopenWith'), { exact: true })).toHaveCount(0);
  await shot(page, 'VF-SET-05-08', [
    {
      target: menu,
      text: '4. Menu encoding của tab nháp',
      detail: `Mong đợi: đủ ${ENCODINGS.length} mục "Save with encoding"\nThực tế: ${await menu.getByRole('menuitem').count()} mục`,
    },
  ]);
});
