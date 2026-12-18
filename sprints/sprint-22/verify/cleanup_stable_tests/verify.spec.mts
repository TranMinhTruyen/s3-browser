// Verify sprint-22, branch SP-22/cleanup_stable_tests. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/cleanup_stable_tests node_modules/.bin/playwright test
// VF-CST-02 và VF-CST-03 chạy lại VF-TDC-06 và VF-SEH-05 của sprint-21 (logic chép từ spec gốc, không sửa file của sprint-21).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;

const NAV = 'pages/sql/sqlNavbar';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const IPC = 'messages/ipcMessage';
const CONFIRM = 'components/modals/confirmModal';
const SETTING = 'components/modals/settingModal';
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const LOCALES = join(HERE, '..', '..', '..', '..', 'frontend', 'src', 'locales');
// Thứ tự và nhãn nguyên bản của `LANGUAGES`/`LANGUAGE_LABELS` trong frontend/src/common/cnst/settingConst.ts.
const LANGS = [
  ['en', 'English'],
  ['vi', 'Tiếng Việt'],
  ['ja', '日本語'],
  ['zh-CN', '简体中文'],
  ['zh-TW', '繁體中文'],
  ['ru', 'Русский'],
  ['de', 'Deutsch'],
] as const;

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const PG = {
  profile: 'VF CST PostgreSQL',
  container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
  port: process.env.POSTGRES_PORT ?? '10032',
  table: 'e2e_cst_people',
};
const REDIS = {
  profile: 'VF CST Redis',
  container: process.env.E2E_REDIS_CONTAINER ?? 's3b-test-redis',
  port: process.env.REDIS_PORT ?? '10035',
};
const PG_CLIENT = 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h localhost -U postgres -d postgres -At -v ON_ERROR_STOP=1';
const PG_SETUP = `
DROP TABLE IF EXISTS public.${PG.table};
CREATE TABLE public.${PG.table} (id INT PRIMARY KEY, name TEXT NOT NULL UNIQUE, qty INT, data BYTEA);
INSERT INTO public.${PG.table} VALUES (1, 'ann', 1, NULL), (2, 'bob', 2, NULL), (3, 'cid', 3, NULL);
`;
const PG_CHECK = `SELECT string_agg(concat_ws(':', id, name, coalesce(qty::text, 'NULL'), coalesce(encode(data, 'hex'), '')), ',' ORDER BY id) FROM public.${PG.table};`;
const PG_EXPECTED = '1:ann2:1:0aff,2:bob:2:,10:dan:NULL:';

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string, lang = 'en') =>
  scope.getByRole('button', { name: t(ns, key, {}, lang), exact: true });
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

// ---------------------------------------------------------------------------------------------------------------------
// VF-CST-01: không chữ nào hiện dạng key ở 7 ngôn ngữ (R6)
// ---------------------------------------------------------------------------------------------------------------------

/** Mọi đường dẫn lá (`a.b.c`) của một file JSON locale. */
function leafPaths(node: unknown, prefix = ''): string[] {
  if (typeof node === 'string') return [prefix];
  if (node === null || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([k, v]) => leafPaths(v, prefix ? `${prefix}.${k}` : k));
}

/** Đoạn đầu của mọi key i18n thật và toàn bộ đường dẫn lá, gộp từ 7 ngôn ngữ: chỉ chữ khớp bộ này mới bị coi là key thô. */
function localeKeys() {
  const heads = new Set<string>();
  const full = new Set<string>();
  for (const [lang] of LANGS) {
    const dir = join(LOCALES, lang);
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (!file.endsWith('.json')) continue;
      const ns = file.slice(0, -'.json'.length).replaceAll('\\', '/');
      for (const p of leafPaths(JSON.parse(readFileSync(join(dir, file), 'utf8')))) {
        heads.add(p.split('.')[0]);
        full.add(p);
        full.add(`${ns}:${p}`);
      }
    }
  }
  return { heads: [...heads], full: [...full] };
}

/**
 * Chữ đang thấy trên trang (text node, aria-label, title, placeholder) trông như key i18n: khớp đúng một đường dẫn lá
 * thật, hoặc dạng `a.b.c` có đoạn đầu là đoạn đầu của key thật. Tên host (`127.0.0.1`, `localhost.local`), file
 * (`x.sqlite`) và version (`1.1.0-beta.21`) không qua được bộ lọc này: số đứng đầu không khớp `^[a-z]`, đuôi file bị loại.
 */
const rawKeys = (page: Page, keys: ReturnType<typeof localeKeys>) =>
  page.evaluate(({ heads, full }) => {
    const exact = new Set(full);
    const head = new Set(heads);
    const shape = /^[a-z][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)+$/;
    const fileExt = /\.(json|txt|csv|sql|png|dll|exe|log|zip|db|sqlite|md|yml|yaml)$/i;
    const looksLikeKey = (s: string) =>
      exact.has(s) || (shape.test(s) && !fileExt.test(s) && head.has(s.split('.')[0]));
    const found = new Set<string>();
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const s = (n.textContent ?? '').trim();
      if (s && n.parentElement && visible(n.parentElement) && looksLikeKey(s)) found.add(s);
    }
    for (const el of document.body.querySelectorAll('[aria-label],[title],[placeholder]')) {
      if (!visible(el)) continue;
      for (const a of ['aria-label', 'title', 'placeholder']) {
        const s = (el.getAttribute(a) ?? '').trim();
        if (s && looksLikeKey(s)) found.add(`${a}=${s}`);
      }
    }
    return [...found];
  }, keys);

/** Trang không cuộn ngang ở ngôn ngữ đang chọn (chữ dài như tiếng Nga, Đức không làm vỡ bố cục). */
const scrollsSideways = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);

/** Chuyển S3 ↔ SQL theo chữ của ngôn ngữ hiện tại (`switchMode` của fixtures chỉ biết tiếng Anh). */
async function switchModeIn(page: Page, mode: 's3' | 'sql', lang: string) {
  await page
    .getByText(t('common', `appMode.${mode}`, {}, lang), { exact: true })
    .first()
    .click();
  await expect(page.getByText(t('common', `appMode.${mode}`, {}, lang), { exact: true }).first()).toBeVisible();
}

test.describe('Không còn key thô ở 7 ngôn ngữ (R6)', () => {
  // Mỗi thao tác chờ tối đa 15 giây để lỗi hiện đúng bước thay vì treo tới hết thời gian của cả case.
  test.use({ actionTimeout: 15_000 });
  test('VF-CST-01 S3, SQL, Settings, hộp tạo hồ sơ SQL ở en, vi, ja, zh-CN, zh-TW, ru, de: không có chữ dạng key', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const keys = localeKeys();
    expect(keys.heads.length, 'đọc được key từ locale').toBeGreaterThan(10);
    await hideToasts(page);
    const problems: string[] = [];
    const scan = async (lang: string, where: string) => {
      for (const raw of await rawKeys(page, keys)) problems.push(`${lang} ${where}: ${raw}`);
      if (await scrollsSideways(page)) problems.push(`${lang} ${where}: trang cuộn ngang`);
    };

    try {
      let current = 'en';
      for (const [lang, label] of LANGS) {
        // Mở Settings bằng chữ của ngôn ngữ đang hiện (`current`). Hộp Settings đổi ngôn ngữ ngay khi chọn option
        // (frontend/src/components/modals/setting/SettingModal.tsx:80-84, setDraft) nên từ đó mọi nhãn trong hộp,
        // gồm nút Apply, là chữ của ngôn ngữ mới (`lang`).
        await page.getByRole('button', { name: t(SETTING, 'title', {}, current), exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await page.getByRole('combobox', { name: t(SETTING, 'label.language', {}, current), exact: true }).click();
        await page.getByRole('option', { name: label, exact: true }).click();
        await button(dialog, SETTING, 'button.apply', lang).click();
        const languageBox = page.getByRole('combobox', { name: t(SETTING, 'label.language', {}, lang), exact: true });
        await expect(languageBox).toBeVisible();
        await expect(languageBox).toHaveValue(label);
        current = lang;
        await scan(lang, 'Settings');
        if (lang === 'ru') {
          await shot(page, 'VF-CST-01-01', [
            {
              target: languageBox,
              text: `1. Chọn ${label} rồi Apply: nhãn Settings đều là chữ thường, không có key`,
              place: 'left',
            },
          ]);
        }
        await button(dialog, SETTING, 'button.cancel', lang).click();
        await expect(dialog).toBeHidden();

        await switchModeIn(page, 's3', lang);
        await scan(lang, 'S3');
        await switchModeIn(page, 'sql', lang);
        await expect(
          page
            .locator('.mantine-Card-root[data-profile-key]')
            .or(page.getByText(t(NAV, 'profile.empty', {}, lang), { exact: true }))
            .first()
        ).toBeVisible();
        await scan(lang, 'SQL');

        // Hộp tạo hồ sơ SQL: nhãn của form và mọi loại DB trong danh sách.
        await page.getByRole('button', { name: t(NAV, 'tooltip.createProfile', {}, lang), exact: true }).click();
        const create = page.getByRole('dialog');
        await expect(create).toBeVisible();
        await create.getByRole('combobox', { name: t(MODAL, 'form.label.dbType', {}, lang) }).click();
        await expect(page.getByRole('option').first()).toBeVisible();
        await scan(lang, 'tạo hồ sơ SQL');
        if (lang === 'de') {
          await shot(page, 'VF-CST-01-02', [
            {
              target: create,
              text: `2. ${label}: hộp tạo hồ sơ SQL kèm danh sách loại DB, không có key`,
              place: 'left',
            },
          ]);
        }
        await page.keyboard.press('Escape'); // đóng danh sách
        await page.keyboard.press('Escape'); // đóng hộp thoại
        await expect(create).toBeHidden();
        await switchModeIn(page, 's3', lang);
      }
    } finally {
      // Trả ngôn ngữ về như cũ (en): Apply chỉ đổi trong phiên, SaveSettings đảm bảo cả file cài đặt.
      // Page đã đóng (hết thời gian) hoặc khôi phục lỗi thì bỏ qua để lỗi gốc của case không bị che.
      if (!page.isClosed()) {
        try {
          await callBackend(page, 'SettingHandler', 'SaveSettings', DEFAULT_SETTINGS);
          await page.reload();
        } catch {
          // fixture `page` cũng ghi lại cài đặt mặc định ở đầu mỗi case, nên không cần báo lỗi khôi phục.
        }
      }
    }
    expect(problems, 'chữ hiện dạng key hoặc bố cục vỡ').toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// Dùng chung cho VF-CST-02 và VF-CST-03 (chép từ spec sprint-21)
// ---------------------------------------------------------------------------------------------------------------------

function docker(args: string[], input?: string) {
  return spawnSync('docker', args, { input, encoding: 'utf8' });
}

/** null khi container healthy, ngược lại là lý do BLOCKED. */
function health(container: string): string | null {
  const r = docker(['inspect', '-f', '{{.State.Health.Status}}', container]);
  if (r.error) return `BLOCKED: không chạy được docker (${r.error.message})`;
  const status = r.stdout.trim();
  return status === 'healthy' ? null : `BLOCKED: container ${container} chưa healthy (${status || r.stderr.trim()})`;
}

/** true khi cổng TCP mở được trong 3 giây (kết nối thật, không chỉ hỏi docker). */
const portOpen = (host: string, port: string) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host, port: Number(port), timeout: 3_000 });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('timeout', () => (socket.destroy(), resolve(false)));
    socket.once('error', () => resolve(false));
  });

const lastLine = (out: string | null) => (out ?? '').trim().split(/\r?\n/).pop()?.trim() ?? '';

async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await hideToasts(page);
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

const menuItem = (page: Page, key: string) =>
  page.getByRole('menuitem', { name: t(NAV, `contextMenu.${key}`), exact: true });
const treeToggle = (page: Page, name: string) =>
  card(page, name)
    .getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })
    .or(card(page, name).getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));

/** Tạo hồ sơ mạng nếu chưa có (database để trống; `user` rỗng thì bỏ trống ô username). */
async function ensureNetworkProfile(
  page: Page,
  kind: 'postgresql' | 'redis',
  name: string,
  port: string,
  user: string
) {
  if ((await card(page, name).count()) === 0) {
    await button(page, NAV, 'tooltip.createProfile').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
    await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') }).fill(port);
    if (user) await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.username') }).fill(user);
    await dialog.locator('input[type="password"]').fill(DB_PASSWORD);
    await button(dialog, MODAL, 'form.button.create').click();
    await expect(dialog).toBeHidden();
  }
  await expect(card(page, name)).toBeVisible();
}

/** Kết nối (nếu chưa) và mở cây của hồ sơ; trả về profile key. */
async function openTree(page: Page, name: string) {
  const c = card(page, name);
  if ((await treeToggle(page, name).count()) === 0) {
    await c.dblclick();
    await expect(treeToggle(page, name)).toBeVisible({ timeout: 30_000 });
  }
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  if (await expand.isVisible()) await expand.click();
  const pid = await c.getAttribute('data-profile-key');
  if (!pid) throw new Error(`card ${name} không có data-profile-key`);
  return pid;
}

/** Mở menu chuột phải và chờ menu hiện (mục Delete luôn có) rồi mới hỏi mục Disconnect. */
async function openMenu(page: Page, target: Locator) {
  await target.click({ button: 'right' });
  await menuItem(page, 'delete').waitFor({ state: 'visible', timeout: 10_000 });
  return menuItem(page, 'disconnect');
}

/** Xoá hồ sơ theo tên nếu có; đang kết nối thì ngắt trước để Delete chỉ còn một confirm. */
async function deleteProfile(page: Page, name: string) {
  const c = card(page, name);
  while ((await c.count()) > 0) {
    const one = c.first();
    const item = await openMenu(page, one);
    if (await item.isVisible()) {
      await item.click();
      await expect(menuItem(page, 'delete')).toBeHidden();
      await expect(treeToggle(page, name)).toHaveCount(0, { timeout: 15_000 });
      await openMenu(page, one);
    }
    const before = await c.count();
    await menuItem(page, 'delete').click();
    await button(page, 'common', 'button.OK').click();
    await expect(c).toHaveCount(before - 1);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// VF-CST-02: chạy lại VF-TDC-06 (Commit PostgreSQL)
// ---------------------------------------------------------------------------------------------------------------------

const READY = 'var(--mantine-color-violet-6)';
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const loaded = (n: number) => t(TS, 'loadedRows', { total: n.toLocaleString('en-US') });
const changedRows = (scope: Locator, total: number) =>
  scope.getByText(t(TS, 'edit.changedRows', { total }), { exact: true });
const confirmDialog = (page: Page, total: number, count: number) =>
  page.getByRole('dialog').filter({ hasText: t(CONFIRM, 'confirmCode.C000018', { total, count }) });

/** Hàng ảo đầu tiên sau `row` có chữ đúng bằng `text`, trả về div nội dung của hàng đó. */
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();

/**
 * Database đăng nhập của PostgreSQL tự mở khi cây nạp xong (dbTreeStore.ts:204 `openDatabase(profileId, loginDb)`),
 * nên chỉ chờ nó READY (biểu tượng đổi màu, DbTreeRow.tsx:49). Không double-click: lúc database còn `loading` thì
 * double-click không làm gì, còn lúc đã READY thì double-click đóng/mở node (DbTreeRow.tsx:62-67), nên double-click
 * dựa trên màu đọc trước đó có thể đóng chính node vừa mở.
 */
async function waitDbReady(page: Page, pid: string, db: string) {
  const row = dbRow(page, pid, db);
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
  return row;
}

/**
 * Đảm bảo node có con đang bung. Trạng thái bung đọc từ class `chevronOpen` của mũi tên (DbTreeRow.tsx:85); chưa bung
 * thì bấm mũi tên (onClickChevron, DbTreeRow.tsx:53-59, đảo trạng thái đúng một lần), rồi chờ class xuất hiện.
 * Database mở xong mặc định đã bung (dbTreeStore.ts:121 `expanded[key] ??= true`) nên thường không cần bấm.
 */
async function ensureExpanded(row: Locator) {
  await expect(row).toBeVisible({ timeout: 15_000 });
  const open = row.locator('[class*="chevronOpen"]');
  if ((await open.count()) === 0) await row.locator('svg').first().click();
  await expect(open).toHaveCount(1);
}

/** Node con `child` ngay sau `row` đã hiện (sau khi `row` bung). */
async function childOf(row: Locator, child: string) {
  await ensureExpanded(row);
  const node = after(row, child);
  await expect(node).toBeVisible({ timeout: 15_000 });
  return node;
}

// Lưới SQL (DataGrid): hàng `[data-row]` theo chỉ số trong lưới (dòng mới đứng trước), ô `[data-col]`, cột số dòng `-1`.
const cell = (data: Locator, row: number, col: number) => data.locator(`[data-row="${row}"] [data-col="${col}"]`);

/** Double-click ô, gõ giá trị, Enter. */
async function editCell(data: Locator, row: number, col: number, value: string) {
  await cell(data, row, col).dblclick();
  const input = data.locator('[data-editing] input');
  await input.fill(value);
  await input.press('Enter');
  await expect(cell(data, row, col)).toHaveText(value);
}

test.describe('Commit PostgreSQL ổn định dưới tải (R5)', () => {
  test('VF-CST-02 (chạy lại VF-TDC-06) PostgreSQL: sửa 2 dòng, xoá 1, thêm 1 → hỏi, Commit, lưới nạp lại, server đúng', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await waitProfiles(page);
    // Xoá hồ sơ cũ trước (ngắt connection còn giữ bảng) rồi mới tạo lại bảng.
    await deleteProfile(page, PG.profile);
    const down = health(PG.container);
    test.skip(down !== null, down ?? '');
    const seeded = docker(['exec', '-i', PG.container, 'sh', '-c', PG_CLIENT], PG_SETUP);
    test.skip(seeded.status !== 0, `BLOCKED: tạo bảng trên ${PG.container} lỗi: ${seeded.stderr || seeded.stdout}`);

    try {
      await ensureNetworkProfile(page, 'postgresql', PG.profile, PG.port, 'postgres');
      const pid = await openTree(page, PG.profile);
      const db = await waitDbReady(page, pid, 'postgres');
      const schema = await childOf(db, 'public');
      const group = await childOf(schema, t(NAV, 'tree.tables'));
      await (await childOf(group, PG.table)).dblclick();
      const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
      await expect(data.getByText(loaded(3))).toBeVisible({ timeout: 30_000 });

      await editCell(data, 0, 1, 'ann2');
      await editCell(data, 0, 3, '0x0aff');
      await editCell(data, 1, 2, '2.0');
      await cell(data, 2, -1).click();
      await button(data, TS, 'edit.deleteRow').click();
      await button(data, TS, 'edit.addRow').click();
      await page.keyboard.press('Escape');
      await editCell(data, 0, 0, '10');
      await editCell(data, 0, 1, 'dan');
      await expect(changedRows(data, 4)).toBeVisible();
      await button(data, TS, 'edit.commit').click();
      const ask = confirmDialog(page, 4, 1);
      await expect(ask).toBeVisible();
      await shot(page, 'VF-CST-02-01', [
        { target: ask, text: '1. Sửa id 1, 2; xoá id 3; thêm id 10 → Commit hỏi 4 thay đổi, 1 dòng xoá' },
      ]);
      await button(ask, 'common', 'button.OK').click();

      // Khác spec gốc: chờ đúng kết quả Commit hiện trên UI rồi mới đọc lưới và server. Spec gốc chờ `Loaded rows: 3`,
      // nhưng chữ đó đã đúng từ trước Commit (3 dòng nạp lúc mở bảng) nên không chứng tỏ lưới đã nạp lại. Ở đây:
      // (a) toast Commit thành công, (b) Changed rows: 0, (c) id nạp lại từ server: đúng 3 dòng id 1, 2, 10 và
      // dòng id 10 không còn ở hàng 0 (trước khi nạp lại hàng 0 là dòng mới id 10).
      await expect(page.locator('[data-sonner-toaster]')).toContainText(t(IPC, 'db.DBS001', { count: 4 }), {
        timeout: 30_000,
      });
      await expect(changedRows(data, 0)).toBeVisible();
      await expect(data.getByText(loaded(3))).toBeVisible();
      // Thứ tự dòng do server quyết định (không ORDER BY) nên chỉ kiểm tập id và rằng dòng mới id 10 không còn đứng đầu.
      await expect
        .poll(
          async () => {
            const ids = await data.locator('[data-row] [data-col="0"]').allTextContents();
            return ids.length === 3 && ids[0] !== '10' ? [...ids].sort().join(',') : `chưa nạp lại: ${ids.join(',')}`;
          },
          { timeout: 30_000 }
        )
        .toBe('1,10,2');
      await shot(page, 'VF-CST-02-02', [
        { target: changedRows(data, 0), text: '2. Commit xong, lưới nạp lại (id 1, 2, 10), Changed rows: 0' },
      ]);

      const check = docker(['exec', '-i', PG.container, 'sh', '-c', PG_CLIENT], PG_CHECK);
      expect(lastLine(check.stdout)).toBe(PG_EXPECTED);
    } finally {
      // Dọn hồ sơ kể cả khi case lỗi để lần chạy sau bắt đầu sạch (đầu case cũng xoá hồ sơ cũ). Dọn lỗi (page đã đóng)
      // thì bỏ qua để không che lỗi gốc.
      if (!page.isClosed()) {
        try {
          await deleteProfile(page, PG.profile);
        } catch {
          // lần chạy sau xoá lại ở đầu case
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// VF-CST-03: chạy lại VF-SEH-05 (gợi ý Redis)
// ---------------------------------------------------------------------------------------------------------------------

const editorOf = (page: Page) => page.locator('.cm-content').filter({ visible: true }).first();
const errorToast = (page: Page) => page.locator('[data-sonner-toast][data-type="error"]');
// Popup gợi ý của CodeMirror (gắn vào document.body).
const popup = (page: Page) => page.locator('.cm-tooltip-autocomplete').filter({ visible: true }).first();
const option = (page: Page, label: string) =>
  popup(page)
    .locator('[role="option"]')
    .filter({ has: page.locator('.cm-completionLabel', { hasText: new RegExp(`^${escapeRe(label)}$`) }) });

/** Gõ từng phím (popup chỉ tự mở khi gõ thật) sau khi xoá hết nội dung editor. */
async function typeFresh(page: Page, editor: Locator, text: string) {
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(text, { delay: 40 });
  await expect(editor).toHaveText(text);
}

/** Không popup nào xuất hiện trong 1,5 giây sau khi gõ xong (quan sát DOM, không ngủ cố định). */
async function expectNoPopup(page: Page) {
  const appeared = await page
    .waitForFunction(() => document.querySelector('.cm-tooltip-autocomplete'), null, { timeout: 1_500 })
    .then(
      () => true,
      () => false
    );
  expect(appeared, 'popup gợi ý không được hiện').toBe(false);
}

test.describe('Gợi ý Redis ổn định dưới tải (R5)', () => {
  test('VF-CST-03 (chạy lại VF-SEH-05) Redis: tên lệnh kèm cú pháp ở db 1, lệnh hai từ, không gợi ý key', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const down = health(REDIS.container);
    test.skip(down !== null, down ?? '');
    const open = await portOpen(DB_HOST, REDIS.port);
    test.skip(!open, `BLOCKED: cổng Redis ${DB_HOST}:${REDIS.port} không mở được`);

    await waitProfiles(page);
    await ensureNetworkProfile(page, 'redis', REDIS.profile, REDIS.port, '');
    await openTree(page, REDIS.profile);

    // Tab Redis chọn db1.
    await button(page, 'common', 'tab.add').click();
    const combos = page.locator('[aria-haspopup="listbox"]:visible');
    await combos.first().click();
    await page.getByRole('option').filter({ hasText: REDIS.profile }).first().click();
    await expect(combos).toHaveCount(2);
    await combos.nth(1).click();
    await page.getByRole('option', { name: 'db1', exact: true }).click();
    const editor = editorOf(page);

    // Khác spec gốc: lệnh Redis là danh sách tĩnh (không nạp metadata bất đồng bộ) nên gõ một lần và chờ popup,
    // không lặp lại cả lần gõ bằng `toPass` (lặp lại sẽ che lỗi popup không mở).
    await typeFresh(page, editor, 'HS');
    await expect(option(page, 'HSET')).toBeVisible({ timeout: 10_000 });
    await expect(option(page, 'HSET').locator('.cm-completionDetail')).toContainText('HSET key field value');
    await shot(page, 'VF-CST-03-01', [
      { target: editor, text: '1. Tab chọn db1, gõ HS' },
      { target: option(page, 'HSET'), text: '2. Popup HSET kèm cú pháp', place: 'right' },
    ]);

    await typeFresh(page, editor, 'CONFIG ');
    await expect(option(page, 'CONFIG GET')).toBeVisible({ timeout: 10_000 });
    await shot(page, 'VF-CST-03-02', [
      { target: editor, text: '3. Gõ CONFIG (có dấu cách)' },
      { target: option(page, 'CONFIG GET'), text: '4. Popup CONFIG GET', place: 'right' },
    ]);

    await typeFresh(page, editor, 'GET de');
    await expectNoPopup(page);
    await expect(errorToast(page)).toHaveCount(0);
    await shot(page, 'VF-CST-03-03', [{ target: editor, text: '5. GET de: không có popup, không có toast lỗi' }]);
  });
});
