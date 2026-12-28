// SP-22/layout_audit: script đo lỗi bố cục theo font, ngôn ngữ, cỡ giao diện (VF-LAY-01..03).
// Kết quả đo ghi ra out/audit.json và out/audit.md; chỉ ảnh PNG trong out/ được commit.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import {
  annotatedShot,
  callBackend,
  DEFAULT_SETTINGS,
  expect,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';
import { dropBucket, hasS3, s3Env, seedBucket } from '../../../../frontend/e2e/s3.ts';
import {
  FONTS,
  type FontKey,
  getFontFamily,
  LANGUAGES,
  type LanguageKey,
  type ThemeKey,
  type UiSizeKey,
} from '../../../../frontend/src/common/cnst/settingConst.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..', '..');
const OUT = join(HERE, 'out');
const PARTS = join(OUT, 'audit-parts');

const SETTING = 'components/modals/settingModal';
const CONNECTIONS = 'pages/s3/connectionProfiles';
const CONNECT = 'pages/s3/modals/connectModal';
const TAB = 'pages/s3/tabLayout';
const BUCKET_PAGE = 'pages/s3/bucket/page';
const OBJECT_PAGE = 'pages/s3/object/page';
const SQL_NAV = 'pages/sql/sqlNavbar';
const SQL_TAB = 'pages/sql/sqlTab';
const DB_MODAL = 'pages/sql/modals/dbProfileModal';
const TABLE = 'pages/sql/tableStructure';
const ERD = 'pages/erd/erd';

const readEnv = (): Record<string, string> => {
  try {
    const text = readFileSync(join(ROOT, 'test-env', 'db', 'db.env'), 'utf8');
    return Object.fromEntries([...text.matchAll(/^\s*([A-Z0-9_]+)=(.*)$/gm)].map(m => [m[1], m[2].trim()]));
  } catch {
    return {};
  }
};
const DB = readEnv();
const DB_HOST = DB.DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = DB.DB_PASSWORD ?? 'khong-co-db-env';
const PG = { port: Number(DB.POSTGRES_PORT ?? 10032), user: DB.POSTGRES_USER ?? 'postgres' };
const MONGO = { port: Number(DB.MONGO_PORT ?? 10034), user: DB.MONGO_USER ?? 'root' };

const S3_NAME = 'VF LAY ho so S3 ten rat dai de thu thanh dieu huong '.padEnd(60, 'x');
const PG_NAME = 'VF LAY ho so PostgreSQL ten rat dai de thu navbar '.padEnd(60, 'x');
const MG_NAME = 'vf-lay-mongo';

const BUCKET = 'vf-lay-audit';
const LONG_KEY = 'ten-tep-rat-dai-de-thu-cat-chu-trong-danh-sach-object-va-ngan-chi-tiet-0123456789.txt';
const UPLOAD_NAME = 'tep-tai-len-co-ten-rat-dai-de-thu-cua-so-tien-trinh-0123456789.txt';
const OBJECTS: Record<string, string> = {
  'thu-muc-co-ten-rat-dai-de-thu-thanh-duong-dan-0123456789/a.txt': 'a',
  [LONG_KEY]: 'long',
  'xoa-thu-1.txt': '1',
  'xoa-thu-2.txt': '2',
};

type Layout = { label: string; size: UiSizeKey; width: number; height: number };
const at1080 = (size: UiSizeKey): Layout => ({ label: size, size, width: 1920, height: 1080 });
const LAYOUTS: Layout[] = [
  at1080('small'),
  at1080('medium'),
  at1080('large'),
  { label: 'large@1024x700', size: 'large', width: 1024, height: 700 },
];

/** Thứ tự màn quyết định số ảnh VF-LAY-01-NN (01 là ảnh tự kiểm). */
const SCREENS = [
  's3-home',
  's3-context-menu',
  'connect-modal',
  'history',
  'settings',
  'unsaved-settings',
  'export-profile',
  'import-password',
  'confirm-delete',
  'sql-home',
  'sql-context-menu',
  'db-profile',
  'sql-tab-find',
  'sql-file-choice',
  'bucket-list',
  'bucket-menu',
  'create-bucket',
  'bucket-policy',
  'delete-bucket',
  'bucket-drawer',
  'object-list',
  'multi-select',
  'object-drawer',
  'upload-picker',
  'upload-limit',
  'progress-window',
  'delete-confirm',
  'delete-result',
  'mfa-code',
  'sql-result',
  'sql-error',
  'data-grid',
  'datetime-picker',
  'structure-column',
  'structure-index',
  'structure-constraint',
  'mongo-grid',
  'mongo-tree',
  'mongo-json',
  'erd-window',
  'create-fk',
] as const;
type Screen = (typeof SCREENS)[number];

const RULES: Record<number, string> = {
  1: 'tràn ngang',
  2: 'cắt chữ không tooltip/title',
  3: 'xuống dòng',
  4: 'chồng lên nhau',
  5: 'thanh cuộn ngang',
  6: 'chữ co mất hẳn',
};

type Hit = { id: number; rule: number; selector: string; px: number; sample: string };
type Finding = {
  screen: string;
  selector: string;
  rule: number;
  font: string;
  language: string;
  size: string;
  px: number;
  sample: string;
};

/** Chạy trong trang: đo 6 quy tắc trên lớp trên cùng (dialog/menu) hoặc cả trang. */
function measure(root: string | null): Hit[] {
  const hits: Hit[] = [];
  for (const e of document.querySelectorAll('[data-vf-hit]')) e.removeAttribute('data-vf-hit');
  const shown = (e: Element) =>
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 1;
  const layers = [...document.querySelectorAll('[role="dialog"],[role="menu"]')].filter(shown);
  const scope = (root ? document.querySelector(root) : null) ?? layers.at(-1) ?? document.body;

  const selector = (e: Element) => {
    const parts: string[] = [];
    for (let n: Element | null = e; n && n !== document.body && parts.length < 3; n = n.parentElement) {
      const classes = [...n.classList].filter(c => !/^(m_|__m__|mantine-[a-z0-9]{8,}$)/.test(c)).slice(0, 2);
      const role = n.getAttribute('role');
      const testId = n.getAttribute('data-testid');
      parts.unshift(
        n.tagName.toLowerCase() +
          classes.map(c => `.${c}`).join('') +
          (role ? `[role=${role}]` : '') +
          (testId ? `[data-testid=${testId}]` : '')
      );
    }
    return parts.join(' > ') || e.tagName.toLowerCase();
  };
  const add = (rule: number, e: Element, px: number, sample = (e.textContent ?? '').trim()) => {
    // Đánh dấu để quy tắc 2 cuộn đúng phần tử vào khung nhìn rồi mới rê chuột.
    if (rule === 2) e.setAttribute('data-vf-hit', String(hits.length));
    hits.push({ id: hits.length, rule, selector: selector(e), px: Math.round(px), sample: sample.slice(0, 60) });
  };

  const all = [scope, ...scope.querySelectorAll('*')].filter(
    (e): e is HTMLElement =>
      e instanceof HTMLElement &&
      !e.closest('.cm-scroller,[data-sonner-toaster]') &&
      !e.matches('input,textarea,select,option') &&
      shown(e)
  );

  // Quy tắc 1 và 2.
  for (const e of all) {
    const style = getComputedStyle(e);
    const clamp = style.getPropertyValue('-webkit-line-clamp');
    const clamped = clamp !== '' && clamp !== 'none';
    const over = e.scrollWidth - e.clientWidth;
    if (clamped || style.textOverflow === 'ellipsis') {
      const px = Math.max(over, clamped ? e.scrollHeight - e.clientHeight : 0);
      if (px > 1 && e.textContent?.trim() && !e.closest('[title]')) add(2, e, px);
      continue;
    }
    const ownText = [...e.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
    if (ownText && e.clientWidth > 0 && over > 1 && !/(auto|scroll)/.test(style.overflowX)) add(1, e, over);
  }

  // Quy tắc 3: chỉ tính khi một đoạn chữ thật sự nằm trên nhiều dòng.
  const WRAP =
    'button,[role="button"],[role="tab"],[role="menuitem"],.mantine-Badge-root,[role="toolbar"] *,.ds-bar *,.ds-nav *,.mantine-Modal-title,.mantine-Drawer-title';
  const seen = new Set<Node>();
  const range = document.createRange();
  for (const e of all.filter(el => el.matches(WRAP))) {
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || seen.has(n) || !n.textContent?.trim() || !shown(parent)) continue;
      seen.add(n);
      range.selectNodeContents(n);
      const rects = [...range.getClientRects()];
      if (rects.length < 2) continue;
      const height = Math.max(...rects.map(r => r.bottom)) - Math.min(...rects.map(r => r.top));
      const style = getComputedStyle(parent);
      const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
      if (height > 1.5 * line) add(3, parent, height - line, n.textContent.trim());
    }
  }

  // Quy tắc 3 (hàng nút): nút trong một hàng flex-wrap rớt xuống dòng dưới.
  const isButton = (c: Element) =>
    c.matches('button,[role="button"]') || (!c.textContent?.trim() && !!c.querySelector('button'));
  const elements = [scope, ...scope.querySelectorAll('*')].filter(
    (e): e is HTMLElement =>
      e instanceof HTMLElement &&
      !e.closest('.cm-scroller,[data-sonner-toaster],.mantine-ColorPicker-root') &&
      !e.matches('input,textarea,select,option')
  );
  for (const row of elements.filter(shown)) {
    const style = getComputedStyle(row);
    if (!style.display.endsWith('flex') || style.flexDirection !== 'row' || style.flexWrap !== 'wrap') continue;
    const kids = [...row.children].filter(c => shown(c) && !/absolute|fixed/.test(getComputedStyle(c).position));
    const buttons = kids.filter(c => isButton(c) && !c.matches('.mantine-ColorSwatch-root'));
    if (buttons.length < 2) continue;
    const first = kids[0].getBoundingClientRect();
    for (const b of buttons) {
      const r = b.getBoundingClientRect();
      if (r.top >= first.bottom - 1) add(3, b, r.top - first.top, b.getAttribute('aria-label') ?? b.textContent ?? '');
    }
  }

  // Quy tắc 6: chữ co còn hẹp hơn một ký tự (kể cả rộng 0) nên không đọc được, không rê chuột vào được.
  for (const e of elements) {
    const text = [...e.childNodes]
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent)
      .join('')
      .trim();
    if (!text || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const style = getComputedStyle(e);
    const width = e.getBoundingClientRect().width;
    if (style.position === 'absolute' || width >= Number.parseFloat(style.fontSize)) continue;
    if (e.scrollWidth > e.clientWidth + 1) add(6, e, e.scrollWidth - width, text);
  }

  // Quy tắc 4: phần tử anh em trong title bar, toolbar, header và hàng nút của modal.
  const BARS =
    'header,.ds-nav,.ds-bar,[role="toolbar"],[style*="--wails-draggable: drag"],.mantine-Modal-header,.mantine-Drawer-header,.mantine-Modal-body .mantine-Group-root[style*="flex-end"]';
  const boxes = new Set<Element>(
    all.filter(e => e.matches(BARS)).flatMap(bar => [bar, ...bar.querySelectorAll('div,header,nav')])
  );
  for (const box of boxes) {
    const kids = [...box.children].filter(c => shown(c) && !/absolute|fixed/.test(getComputedStyle(c).position));
    for (const [i, a] of kids.entries()) {
      for (const b of kids.slice(i + 1)) {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const width = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const height = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (width > 1 && height > 1) add(4, a, width, `${a.textContent?.trim()} / ${b.textContent?.trim()}`);
      }
    }
  }

  // Quy tắc 5: cả trang và thân modal/drawer.
  const scrollers = document.querySelectorAll(
    '.mantine-Modal-content,.mantine-Modal-body,.mantine-Drawer-content,.mantine-Drawer-body'
  );
  for (const e of [document.documentElement, ...scrollers]) {
    const over = e.scrollWidth - e.clientWidth;
    if (shown(e) && over > 1) add(5, e, over, '');
  }
  return hits;
}

/** Cuộn phần tử vào khung nhìn, trả toạ độ rê chuột; null khi bị che hoặc đã biến mất. */
const hoverPoint = (page: Page, id: number) =>
  page.evaluate(async hit => {
    const e = document.querySelector(`[data-vf-hit="${hit}"]`);
    if (!e) return null;
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const r = e.getBoundingClientRect();
    const x = r.x + Math.min(r.width / 2, 24);
    const y = r.y + r.height / 2;
    return e.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  }, id);

/** Quy tắc 2: chỉ là lỗi khi rê chuột vào mà không có tooltip; không rê được thì ghi vào `unverified`. */
async function dropTooltipped(page: Page, hits: Hit[], cache: Map<string, boolean>, unverified: string[]) {
  const kept: Hit[] = [];
  const tooltip = page.getByRole('tooltip').first();
  for (const hit of hits) {
    const key = `${hit.selector}|${hit.sample}`;
    let bad = hit.rule !== 2 || cache.get(key);
    if (bad === undefined) {
      const point = await hoverPoint(page, hit.id);
      if (!point) {
        unverified.push(`không rê được để kiểm tooltip: ${hit.selector} "${hit.sample}"`);
        continue;
      }
      await page.mouse.move(point.x, point.y);
      bad = await tooltip.waitFor({ state: 'visible', timeout: 1000 }).then(
        () => false,
        () => true
      );
      await page.mouse.move(0, 0);
      await tooltip.waitFor({ state: 'hidden', timeout: 1000 }).catch(() => undefined);
      cache.set(key, bad);
    }
    if (bad) kept.push(hit);
  }
  return kept;
}

const settle = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });

async function setFont(page: Page, font: FontKey, language: LanguageKey) {
  await page.evaluate(
    family => {
      const { style } = document.documentElement;
      style.setProperty('--mantine-font-family', family);
      style.setProperty('--mantine-font-family-headings', family);
    },
    getFontFamily(font, language)
  );
  await settle(page);
}

/** Font nào không có trên máy (bề rộng trùng font dự phòng) thì không được tính là đạt. */
async function probeFonts(page: Page) {
  const stacks = FONTS.map(font => ({ font, names: getFontFamily(font, 'en').split(', "Yu Gothic UI"')[0] }));
  const probed = await page.evaluate(async list => {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) throw new Error('canvas');
    const width = (family: string) => {
      context.font = `72px ${family}`;
      return context.measureText('mmmmmmmmlliWWW@#0123456789').width;
    };
    const has = async (name: string) => {
      if (/^(system-ui|ui-monospace|monospace|serif|sans-serif)$/.test(name)) return true;
      await document.fonts.load(`72px ${name}`).catch(() => []);
      return ['monospace', 'serif'].some(base => width(`${name}, ${base}`) !== width(base));
    };
    const out: { font: string; first: string; used: string | null }[] = [];
    for (const { font, names } of list) {
      const families = names.split(',').map(n => n.trim());
      let used: string | null = null;
      for (const name of families) {
        if (name !== '-apple-system' && name !== 'BlinkMacSystemFont' && (await has(name))) {
          used = name;
          break;
        }
      }
      out.push({ font, first: families[0], used });
    }
    return out;
  }, stacks);
  const available = FONTS.filter(font => probed.some(p => p.font === font && p.used));
  const notes = probed
    .filter(p => p.used !== p.first)
    .map(p =>
      p.used
        ? `font ${p.font}: máy không có ${p.first}, số đo là của ${p.used}`
        : `font ${p.font}: không có trên máy, chưa đo`
    );
  return { available, notes };
}

// Mỗi test một file trong out/audit-parts; audit.json, audit.md gộp mọi file, qua nhiều lượt chạy.
const partFile = (id: string) => join(PARTS, `${id.replace(/[^\w-]+/g, '_')}.json`);

function writeReport(id: string, findings: Finding[], unchecked: string[]) {
  mkdirSync(PARTS, { recursive: true });
  writeFileSync(partFile(id), JSON.stringify({ findings, unchecked }));
  buildReport();
}

/** Bỏ kết quả cũ của một test trước khi chạy lại, để test hỏng giữa chừng không để lại số liệu cũ. */
function dropPart(id: string) {
  mkdirSync(PARTS, { recursive: true });
  rmSync(partFile(id), { force: true });
  buildReport();
}

function buildReport() {
  const parts = readdirSync(PARTS).map(
    file => JSON.parse(readFileSync(join(PARTS, file), 'utf8')) as { findings: Finding[]; unchecked: string[] }
  );
  const groups = new Map<string, Finding[]>();
  for (const f of parts.flatMap(part => part.findings)) {
    const key = `${f.rule}|${f.selector}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  const merged = [...groups.values()].map(group => {
    const list = (field: 'screen' | 'font' | 'language' | 'size' | 'sample') =>
      [...new Set(group.map(f => f[field]))].join(', ');
    return {
      screen: list('screen'),
      selector: group[0].selector,
      rule: `${group[0].rule} ${RULES[group[0].rule]}`,
      font: list('font'),
      language: list('language'),
      size: list('size'),
      px: Math.max(...group.map(f => f.px)),
      sample: list('sample').slice(0, 200),
    };
  });
  const notChecked = [...new Set(parts.flatMap(part => part.unchecked))].sort();
  const ids = expectedIds();
  const missing = ids.filter(id => !existsSync(partFile(id)));
  const tests = { done: ids.length - missing.length, total: ids.length, missing };
  writeFileSync(join(OUT, 'audit.json'), JSON.stringify({ errors: merged, unchecked: notChecked, tests }, null, 2));
  const cell = (value: unknown) => String(value).replace(/\s+/g, ' ').replaceAll('|', '\\|');
  const table = merged.map(
    r => `| ${[r.screen, r.selector, r.rule, r.font, r.language, r.size, r.px, r.sample].map(cell).join(' | ')} |`
  );
  writeFileSync(
    join(OUT, 'audit.md'),
    [
      `# Audit bố cục: ${merged.length} dòng lỗi, ${tests.done}/${tests.total} test có kết quả`,
      '',
      '| màn | selector | quy tắc | font | ngôn ngữ | cỡ | px | chữ |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...table,
      '',
      '## Chưa kiểm',
      '',
      ...notChecked.map(line => `- ${line}`),
      '',
      '## Test chưa có kết quả',
      '',
      ...missing.map(id => `- ${id}`),
      '',
    ].join('\n')
  );
}

// ---------- Ngữ cảnh đo ----------

type Ctx = {
  page: Page;
  language: LanguageKey;
  layout: string;
  theme: ThemeKey;
  fonts: FontKey[];
  rules: number[];
  findings: Finding[];
  unchecked: string[];
  failed: string[];
  shot: (screen: Screen) => string | null;
};

const newCtx = (page: Page, language: LanguageKey, layout: Layout, theme: ThemeKey): Ctx => ({
  page,
  language,
  layout: theme === 'light' ? layout.label : `${layout.label} ${theme}`,
  theme,
  fonts: ['sf-pro'],
  rules: [1, 2, 3, 4, 5, 6],
  findings: [],
  unchecked: [],
  failed: [],
  shot: screen =>
    language === 'en' && layout.label === 'medium'
      ? `VF-LAY-01-${String(SCREENS.indexOf(screen) + 2).padStart(2, '0')}.png`
      : null,
});

const tr = (ctx: Ctx, ns: string, key: string, params: Record<string, string> = {}) => t(ns, key, params, ctx.language);
const btn = (scope: Page | Locator, ctx: Ctx, ns: string, key: string) =>
  scope.getByRole('button', { name: tr(ctx, ns, key), exact: true });
const dialog = (page: Page) => page.getByRole('dialog').last();
const card = (page: Page, name: string) =>
  page.locator('[data-profile-key]').filter({ has: page.getByText(name, { exact: true }) });

async function dismiss(page: Page) {
  const open = page.locator('[role="dialog"]:visible,[role="menu"]:visible');
  for (let i = 0; i < 3 && (await open.count()); i += 1) {
    await page.keyboard.press('Escape');
    await open
      .first()
      .waitFor({ state: 'hidden', timeout: 1500 })
      .catch(() => undefined);
  }
}

/** Mở một màn, đo với từng font tại chỗ, chụp ảnh (nếu có), rồi đóng. */
async function step(
  ctx: Ctx,
  screen: Screen,
  open: () => Promise<Locator>,
  opts: { close?: () => Promise<unknown>; page?: Page; optional?: boolean } = {}
) {
  const page = opts.page ?? ctx.page;
  try {
    const focus = await open();
    await expect(focus).toBeVisible();
    await expect(page.getByText(tr(ctx, 'common', 'modalLoading'))).toHaveCount(0);
    const cache = new Map<string, boolean>();
    let errors = 0;
    for (const font of ctx.fonts) {
      await setFont(page, font, ctx.language);
      const raw = (await page.evaluate(measure, null)).filter(h => ctx.rules.includes(h.rule));
      const unverified: string[] = [];
      for (const h of await dropTooltipped(page, raw, cache, unverified)) {
        errors += 1;
        ctx.findings.push({
          screen,
          selector: h.selector,
          rule: h.rule,
          font,
          language: ctx.language,
          size: ctx.layout,
          px: h.px,
          sample: h.sample,
        });
      }
      ctx.unchecked.push(...unverified.map(line => `${screen} (${ctx.language}, ${ctx.layout}): ${line}`));
    }
    await setFont(page, 'sf-pro', ctx.language);
    const file = ctx.shot(screen);
    if (file) {
      await annotatedShot(page, join(OUT, file), [
        {
          target: focus,
          text: `${screen} (${ctx.language}, ${ctx.layout})`,
          detail: `Mong đợi: 0 lỗi bố cục\nThực tế: ${errors} lỗi trên ${ctx.fonts.length} font`,
          zoom: false,
        },
      ]);
    }
  } catch (error) {
    const reason = `${screen} (${ctx.language}, ${ctx.layout}): không mở được: ${String(error).split('\n')[0]}`;
    ctx.unchecked.push(reason);
    if (!opts.optional) ctx.failed.push(reason);
  } finally {
    await (opts.close ?? (() => dismiss(page)))().catch(() => undefined);
  }
}

function finish(ctx: Ctx, title: string) {
  writeReport(title, ctx.findings, ctx.unchecked);
  expect(ctx.failed, 'Màn không mở được').toEqual([]);
  expect(
    ctx.findings.length,
    ctx.findings
      .slice(0, 10)
      .map(f => `${f.screen} R${f.rule} ${f.font} ${f.px}px ${f.selector}`)
      .join('\n')
  ).toBe(0);
}

async function applySettings(page: Page, language: LanguageKey, layout: Layout, theme: ThemeKey) {
  await page.setViewportSize({ width: layout.width, height: layout.height });
  await callBackend(page, 'SettingHandler', 'SaveSettings', {
    ...DEFAULT_SETTINGS,
    language,
    size: layout.size,
    theme,
  });
  await page.reload();
  await settle(page);
}

// ---------- Dữ liệu ban đầu (chạy khi app còn tiếng Anh) ----------

async function ensureS3Profile(page: Page) {
  await switchMode(page, 's3');
  const create = page.getByRole('button', { name: t(CONNECTIONS, 'tooltip.createProfile'), exact: true });
  await expect(
    page.getByText(t(CONNECTIONS, 'profile.empty')).or(page.locator('[data-profile-key]')).first()
  ).toBeVisible();
  if (await card(page, S3_NAME).count()) return;
  await create.click();
  const modal = dialog(page);
  await modal.getByText('MinIO', { exact: true }).click();
  await modal.getByLabel(t(CONNECT, 'form.label.name'), { exact: true }).fill(S3_NAME);
  await modal
    .getByRole('textbox', { name: t(CONNECT, 'form.label.endpoint') })
    .fill(s3Env.endpoint || 'http://127.0.0.1:9');
  await modal.getByRole('combobox', { name: t(CONNECT, 'form.label.authType') }).click();
  await page.getByRole('option', { name: t(CONNECT, 'authType.static.label') }).click();
  await modal.getByRole('button', { name: t('pages/s3/components/inputs', 'regionCombobox.label') }).click();
  await page
    .getByRole('option')
    .filter({ hasText: `[${s3Env.region}]` })
    .click();
  await modal.getByRole('textbox', { name: t(CONNECT, 'form.label.accessKey') }).fill(s3Env.accessKey || 'dummy');
  await modal
    .getByLabel(t(CONNECT, 'form.label.secretKey'))
    .first()
    .fill(s3Env.secretKey || 'dummy');
  await modal.getByRole('checkbox', { name: t(CONNECT, 'form.label.savePassword') }).check();
  await modal.getByRole('button', { name: t(CONNECT, 'form.button.createProfile'), exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function ensureDbProfile(page: Page, name: string, type: 'postgresql' | 'mongodb') {
  await switchMode(page, 'sql');
  await expect(
    page.getByText(t(SQL_NAV, 'profile.empty')).or(page.locator('[data-profile-key]')).first()
  ).toBeVisible();
  if (await card(page, name).count()) return;
  const conn = type === 'postgresql' ? PG : MONGO;
  await page.getByRole('button', { name: t(SQL_NAV, 'tooltip.createProfile'), exact: true }).click();
  const modal = dialog(page);
  await modal.getByRole('combobox', { name: t(DB_MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(DB_MODAL, `form.dbType.${type}`) }).click();
  // Nhãn ô bắt buộc có thêm dấu `*`: tìm theo tên truy cập (textbox); ô mật khẩu không có role.
  const fill = (key: string, value: string) =>
    modal.getByRole('textbox', { name: t(DB_MODAL, `form.label.${key}`), exact: true }).fill(value);
  await fill('name', name);
  await fill('host', DB_HOST);
  await fill('port', String(conn.port));
  await fill('database', 'demo');
  await fill(type === 'mongodb' ? 'usernameOptional' : 'username', conn.user);
  await modal.locator('input[type="password"]').first().fill(DB_PASSWORD);
  await modal.getByRole('button', { name: t(DB_MODAL, 'form.button.create'), exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const tcpAvailable = (port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host: DB_HOST, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(1500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });

const needDb = async () => {
  const up = (await tcpAvailable(PG.port)) && (await tcpAvailable(MONGO.port));
  test.skip(!up, 'BLOCKED: cần Docker profile db (PostgreSQL, MongoDB).');
};
const needS3 = () => test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* và Docker profile s3.');

const dispatch = (page: Page, name: string, data: unknown) =>
  page.evaluate(
    event =>
      (window as never as { _wails: { dispatchWailsEvent: (e: unknown) => void } })._wails.dispatchWailsEvent(event),
    { name, data }
  );

// ---------- Màn không cần Docker ----------

async function openProfileMenu(ctx: Ctx, ns: string, name: string, item?: string) {
  await card(ctx.page, name).click({ button: 'right' });
  const menu = ctx.page.getByRole('menu').last();
  if (!item) return menu;
  await menu.getByRole('menuitem', { name: tr(ctx, ns, `contextMenu.${item}`), exact: true }).click();
  return dialog(ctx.page);
}

/** Mở từng lựa chọn của combobox trong modal tạo profile và đo từng biến thể. */
async function formVariants(ctx: Ctx, screen: Screen, combo: () => Locator) {
  await combo().click();
  const count = await ctx.page.getByRole('option').count();
  await ctx.page.getByRole('option').first().click();
  for (let i = 0; i < count; i += 1) {
    // Chỉ chụp biến thể đầu để giữ một ảnh cho mỗi màn.
    const shot = i === 0 ? ctx.shot : () => null;
    await step(
      { ...ctx, shot },
      screen,
      async () => {
        await combo().click();
        await ctx.page.getByRole('option').nth(i).click();
        return dialog(ctx.page);
      },
      { close: async () => undefined }
    );
  }
}

async function shellScreens(ctx: Ctx) {
  const { page } = ctx;
  await switchMode(page, 's3');
  const create = btn(page, ctx, CONNECTIONS, 'tooltip.createProfile');

  await step(ctx, 's3-home', async () => card(page, S3_NAME));
  await step(ctx, 's3-context-menu', () => openProfileMenu(ctx, CONNECTIONS, S3_NAME));

  for (const provider of ['AWS', 'MinIO']) {
    await create.click();
    await dialog(page).getByText(provider, { exact: true }).click();
    await formVariants(provider === 'AWS' ? ctx : { ...ctx, shot: () => null }, 'connect-modal', () =>
      dialog(page).getByRole('combobox', { name: tr(ctx, CONNECT, 'form.label.authType') })
    );
    await dismiss(page);
  }

  await step(ctx, 'history', async () => {
    await btn(page, ctx, 'pages/s3/modals/historyModal', 'title').click();
    return dialog(page);
  });
  await step(ctx, 'settings', async () => {
    await btn(page, ctx, SETTING, 'title').click();
    return dialog(page);
  });
  await step(
    ctx,
    'unsaved-settings',
    async () => {
      await btn(page, ctx, SETTING, 'title').click();
      await dialog(page)
        .getByLabel(tr(ctx, SETTING, 'label.theme'), { exact: true })
        .first()
        .click();
      await page.getByRole('option', { name: tr(ctx, SETTING, 'option.theme.dark'), exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(dialog(page)).not.toContainText(tr(ctx, SETTING, 'label.theme'));
      return dialog(page);
    },
    { close: () => page.reload().then(() => switchMode(page, 's3')) }
  );
  await step(ctx, 'export-profile', () => openProfileMenu(ctx, CONNECTIONS, S3_NAME, 'export'));
  await step(ctx, 'confirm-delete', () => openProfileMenu(ctx, CONNECTIONS, S3_NAME, 'delete'));

  // Hộp thoại chọn file là native: giả lập kết quả ChooseImportFile.
  const binding = readFileSync(join(ROOT, 'frontend/bindings/S3Browser/internal/handlers/profilehandler.ts'), 'utf8');
  const id = /function ChooseImportFile[\s\S]*?ByID\((\d+)/.exec(binding)?.[1] ?? 'ChooseImportFile';
  await page.route('**/wails/runtime', route =>
    route.request().postData()?.includes(id)
      ? route.fulfill({
          json: { result: true, body: { path: 'vf-lay.s3bp', name: 'vf-lay.s3bp', encrypted: true } },
        })
      : route.fallback()
  );
  await step(ctx, 'import-password', async () => {
    await btn(page, ctx, CONNECTIONS, 'tooltip.importProfile').click();
    return dialog(page);
  });
  await page.unroute('**/wails/runtime');

  await switchMode(page, 'sql');
  await step(ctx, 'sql-home', async () => card(page, PG_NAME));
  await step(ctx, 'sql-context-menu', () => openProfileMenu(ctx, SQL_NAV, PG_NAME));
  await btn(page, ctx, SQL_NAV, 'tooltip.createProfile').click();
  await formVariants(ctx, 'db-profile', () =>
    dialog(page).getByRole('combobox', { name: tr(ctx, DB_MODAL, 'form.label.dbType') })
  );
  await dismiss(page);

  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  await step(ctx, 'sql-tab-find', async () => {
    await btn(page, ctx, 'common', 'tab.add').filter({ visible: true }).first().click();
    await editor.click();
    await page.keyboard.insertText('select 1');
    await page.keyboard.press('Control+f');
    return page
      .locator('.ds-float')
      .filter({ hasText: tr(ctx, SQL_TAB, 'find.title'), visible: true })
      .first();
  });
  // Đóng tab có nội dung chưa lưu thì app hỏi trước; không hiện được thì ghi "chưa kiểm".
  await step(
    ctx,
    'sql-file-choice',
    async () => {
      await page
        .getByRole('button', { name: tr(ctx, 'common', 'tab.close') })
        .filter({ visible: true })
        .last()
        .click();
      await expect(dialog(page)).toBeVisible({ timeout: 3000 });
      return dialog(page);
    },
    { optional: true }
  );
}

// ---------- S3 ----------

async function openBucket(ctx: Ctx) {
  const main = ctx.page.getByRole('main');
  await main.getByPlaceholder(tr(ctx, TAB, 'search.placeholderBucket')).fill(BUCKET);
  await btn(main, ctx, TAB, 'tooltip.search').click();
}

async function connectS3(ctx: Ctx) {
  const { page } = ctx;
  await switchMode(page, 's3');
  await card(page, S3_NAME).dblclick();
  // Navbar cũng có nút Connect: chỉ tìm trong tabpanel của tab đang mở.
  const panel = page.getByRole('main').getByRole('tabpanel').filter({ visible: true }).first();
  const connect = btn(panel, ctx, TAB, 'tooltip.connect');
  const picker = panel.locator('button[aria-haspopup="listbox"]').first();
  if (!(await picker.textContent())?.includes(S3_NAME)) {
    await picker.click();
    await page.getByPlaceholder(tr(ctx, TAB, 'search.placeholderProfile')).fill(S3_NAME);
    await page.getByRole('option').filter({ hasText: S3_NAME }).first().click();
  }
  if (await connect.isEnabled()) await connect.click();
}

const bucketAction = async (ctx: Ctx, item: string) => {
  await ctx.page
    .locator('[class*="card"]')
    .filter({ hasText: BUCKET })
    .getByRole('button', { name: tr(ctx, BUCKET_PAGE, 'tooltip.moreActions') })
    .first()
    .click();
  await ctx.page.getByRole('menuitem', { name: tr(ctx, BUCKET_PAGE, item), exact: true }).click();
  return dialog(ctx.page);
};

/** Panel chi tiết bên phải không có role="dialog" và Escape không đóng được: tìm theo tiêu đề, đóng bằng nút Close. */
const drawer = (ctx: Ctx, ns: string) =>
  ctx.page
    .locator('div[style*="border-left"]')
    .filter({ has: ctx.page.getByText(tr(ctx, ns, 'title'), { exact: true }), visible: true })
    .last();

async function drawerStep(ctx: Ctx, screen: Screen, ns: string, open: () => Promise<unknown>) {
  await step(
    ctx,
    screen,
    async () => {
      await open();
      const panel = drawer(ctx, ns);
      await expect(panel).toBeVisible();
      await expect(panel.locator('.mantine-Loader-root')).toHaveCount(0);
      return panel;
    },
    { close: () => btn(drawer(ctx, ns), ctx, ns, 'tooltip.close').click({ timeout: 3000 }) }
  );
}

async function s3Screens(ctx: Ctx) {
  const { page } = ctx;
  const main = page.getByRole('main');
  await connectS3(ctx);
  await openBucket(ctx);
  const bucketText = main.getByText(BUCKET, { exact: true }).first();

  await step(ctx, 'bucket-list', async () => bucketText);
  await step(ctx, 'bucket-menu', async () => {
    await page
      .locator('[class*="card"]')
      .filter({ hasText: BUCKET })
      .getByRole('button', { name: tr(ctx, BUCKET_PAGE, 'tooltip.moreActions') })
      .first()
      .click();
    return page.getByRole('menu').last();
  });
  await step(ctx, 'create-bucket', async () => {
    await btn(main, ctx, TAB, 'tooltip.createBucket').click();
    return dialog(page);
  });
  await step(ctx, 'bucket-policy', () => bucketAction(ctx, 'menu.editPolicy'));
  await step(ctx, 'delete-bucket', () => bucketAction(ctx, 'menu.delete'));
  await drawerStep(ctx, 'bucket-drawer', 'pages/s3/bucketDetailDrawer', () => bucketAction(ctx, 'menu.detail'));

  await bucketText.click();
  const longRow = main.getByText(LONG_KEY, { exact: true });
  const checkbox = main.getByRole('checkbox');
  await step(ctx, 'object-list', async () => longRow);
  await step(
    ctx,
    'multi-select',
    async () => {
      await checkbox.nth(1).check();
      await checkbox.nth(2).check();
      return btn(main, ctx, OBJECT_PAGE, 'tooltip.deleteSelected');
    },
    { close: () => btn(main, ctx, OBJECT_PAGE, 'tooltip.clearSelected').click() }
  );
  await drawerStep(ctx, 'object-drawer', 'pages/s3/objectDetailDrawer', () => longRow.click());
  await step(ctx, 'upload-limit', async () => {
    const tabId = await page.locator('[data-tab-id]').filter({ visible: true }).first().getAttribute('data-tab-id');
    await dispatch(page, 'uploader:files-dropped', uploadEvent(tabId, true));
    return dialog(page);
  });
  await step(ctx, 'mfa-code', async () => {
    await dispatch(page, 'bucket:credential-expiring', {
      connectionId: 'vf-lay',
      profileName: S3_NAME,
      authType: 'assumeRole',
      awsProfile: '',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    });
    return dialog(page);
  });

  const askDelete = async () => {
    await checkbox.nth(1).check();
    await btn(main, ctx, OBJECT_PAGE, 'tooltip.deleteSelected').click();
    return dialog(page);
  };
  await step(ctx, 'delete-confirm', askDelete);
  await step(ctx, 'delete-result', async () => {
    const confirm = await askDelete();
    const label = tr(ctx, 'pages/s3/modals/deleteConfirmModal', 'delete');
    await confirm.getByRole('button', { name: label }).last().click();
    const warning = tr(ctx, 'pages/s3/modals/deleteConfirmModal', 'warning');
    await expect(page.getByText(warning)).toHaveCount(0);
    return dialog(page);
  });

  const picker = dialog(page);
  await step(
    ctx,
    'upload-picker',
    async () => {
      await btn(page, ctx, TAB, 'tooltip.upload').filter({ visible: true }).first().click();
      const tabId = await page.locator('[data-drop-kind="picker"]').getAttribute('data-tab-id');
      await dispatch(page, 'uploader:picker-files-dropped', uploadEvent(tabId, false));
      return picker;
    },
    { close: async () => undefined }
  );
  await step(ctx, 'progress-window', async () => {
    const upload = tr(ctx, 'pages/s3/modals/uploadPickerModal', 'upload');
    await picker.getByRole('button', { name: new RegExp(`^${upload}`) }).click();
    // Upload thật từ đường dẫn giả kết thúc ngay nên cửa sổ biến mất: giữ một lượt giả lập đang chạy để đo.
    await dispatch(page, 'uploader:upload-started', {
      uploadId: 'vf-lay',
      fileName: UPLOAD_NAME,
      key: UPLOAD_NAME,
      bucket: BUCKET,
      total: 1024,
    });
    return page
      .locator('.mantine-Affix-root')
      .filter({ hasText: tr(ctx, 'pages/s3/transfer/uploaderWindow', 'title') })
      .last();
  });
}

/** Sự kiện thả file giả lập: một file, hoặc vượt giới hạn số file một thư mục. */
function uploadEvent(tabId: string | null, over: boolean) {
  return {
    tabId,
    groups: [
      {
        name: over ? 'thu-muc-rat-nhieu-file' : '',
        files: [{ path: `vf-lay/${UPLOAD_NAME}`, relKey: UPLOAD_NAME, size: 1024, isLarge: false }],
        totalFiles: over ? 250 : 1,
        largeCount: 0,
        overMaxFiles: over,
        overLargeCount: false,
      },
    ],
    skipped: 0,
    totalFiles: over ? 250 : 1,
    overMaxTotal: false,
    capped: false,
    maxFilesPerFolder: 100,
    largeFileSize: 104_857_600,
    largeFileMaxCount: 10,
    maxTotalFiles: 1000,
  };
}

// ---------- SQL ----------

/** Mở cây của profile tới nút `leaf` (bảng hoặc collection), trả về data-profile-key. */
async function expandTree(ctx: Ctx, name: string, group: string, leaf: string) {
  const { page } = ctx;
  await switchMode(page, 'sql');
  const profile = card(page, name);
  await profile.dblclick();
  await profile.getByRole('button', { name: tr(ctx, SQL_NAV, 'tree.expand') }).click();
  const key = await profile.getAttribute('data-profile-key');
  const own = `div.ds-row[data-profile-key="${key}"]`;
  await expect(async () => {
    const target = treeRow(page, leaf);
    if (await target.count()) return;
    for (const node of [
      page.locator(`${own}[data-database="demo"]`),
      page.locator(`${own}[data-schema="public"]`),
      treeRow(page, tr(ctx, SQL_NAV, group)),
    ]) {
      const first = node.first();
      if (!(await first.isVisible())) continue;
      if (!(await first.locator('[class*="chevronOpen"]').count())) await first.dblclick();
    }
    // Danh sách ảo: cuộn tới hàng cuối đang render để hàng bên dưới được dựng.
    await page.locator('div.ds-row').filter({ visible: true }).last().scrollIntoViewIfNeeded({ timeout: 1000 });
    await expect(target.first()).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  return key;
}

/** Hàng cây theo đúng tên. Hàng bảng không mang data-profile-key nên mỗi lúc chỉ mở cây của một profile. */
const treeRow = (page: Page, text: string) =>
  page.locator('div.ds-row').filter({ hasText: new RegExp(`^${text}$`), visible: true });

async function sqlScreens(ctx: Ctx) {
  const { page } = ctx;
  const main = page.getByRole('main');
  await expandTree(ctx, PG_NAME, 'tree.tables', 'orders');

  await btn(page, ctx, 'common', 'tab.add').filter({ visible: true }).first().click();
  const panel = main.getByRole('tabpanel').filter({ visible: true }).first();
  await panel.locator('[aria-haspopup="listbox"]').first().click();
  await page.getByRole('option').filter({ hasText: PG_NAME }).first().click();
  const connect = btn(panel, ctx, SQL_TAB, 'tooltip.connect');
  if ((await connect.count()) && (await connect.first().isEnabled())) await connect.first().click();
  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  const run = async (sql: string) => {
    await editor.click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(sql);
    await page.keyboard.press('Escape');
    await btn(main, ctx, SQL_TAB, 'tooltip.execute').filter({ visible: true }).first().click();
  };
  await step(ctx, 'sql-result', async () => {
    await run('select * from orders');
    const cell = page.locator('[data-row="0"] [data-col="1"]').filter({ visible: true }).first();
    await expect(cell).toBeVisible();
    return cell;
  });
  await step(ctx, 'sql-error', async () => {
    await run('select * from vf_lay_khong_co_bang');
    return main.getByText('vf_lay_khong_co_bang').last();
  });

  await treeRow(page, 'orders').first().dblclick();
  const grid = page.locator('[data-row="0"]').filter({ visible: true }).first();
  await step(ctx, 'data-grid', async () => grid);
  const pick = btn(page, ctx, TABLE, 'edit.pickDateTime');
  await step(ctx, 'datetime-picker', async () => {
    for (let col = 0; col < 7 && !(await pick.isVisible()); col += 1) {
      await page.keyboard.press('Escape');
      await grid.locator(`[data-col="${col}"]`).dblclick();
    }
    await pick.click();
    return dialog(page);
  });
  await page.keyboard.press('Escape');
  for (const tab of ['column', 'index', 'constraint'] as const) {
    await step(ctx, `structure-${tab}`, async () => {
      const item = main.getByRole('tab', { name: tr(ctx, TABLE, `tab.${tab}`), exact: true }).filter({ visible: true });
      await item.first().click();
      return item.first();
    });
  }

  await card(page, PG_NAME)
    .getByRole('button', { name: tr(ctx, SQL_NAV, 'tree.collapse'), exact: true })
    .click();
  await expandTree(ctx, MG_NAME, 'tree.collections', 'orders');
  await treeRow(page, 'orders').first().dblclick();
  for (const mode of ['grid', 'tree', 'json'] as const) {
    await step(ctx, `mongo-${mode}`, async () => {
      await page
        .locator('label')
        .filter({ hasText: new RegExp(`^${tr(ctx, TABLE, `mongo.view.${mode}`)}$`), visible: true })
        .first()
        .click();
      return page.locator(`[data-mongo-view="${mode}"]`).filter({ visible: true }).first();
    });
  }
}

// ---------- ERD ----------

async function openErd(ctx: Ctx) {
  const key = await expandTree(ctx, PG_NAME, 'tree.tables', 'orders');
  const schema = ctx.page.locator(`[data-profile-key="${key}"][data-schema="public"]`).first();
  const viewErd = ctx.page.getByRole('menuitem', { name: tr(ctx, SQL_NAV, 'contextMenu.viewErd'), exact: true });
  // Click phải tự cuộn hàng vào khung nhìn; sự kiện scroll đến sau khi menu mở làm app đóng menu: thử lại,
  // lần sau hàng đã nằm trong khung nhìn.
  await expect(async () => {
    await schema.click({ button: 'right' });
    await viewErd.click({ timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  const erd = await ctx.page.context().newPage();
  const errors: string[] = [];
  erd.on('pageerror', e => errors.push(e.message));
  erd.on('console', m => {
    if (m.type() === 'error' && !m.text().includes('Browser Environment Detected')) errors.push(m.text());
  });
  erd.setDefaultTimeout(10_000);
  await erd.setViewportSize(ctx.page.viewportSize() ?? { width: 1920, height: 1080 });
  await erd.goto('/?window=erd');
  await expect(erd.locator('.react-flow__node').first()).toBeVisible();
  return { erd, errors };
}

async function erdScreens(ctx: Ctx, only?: 'erd-window') {
  const { erd, errors } = await openErd(ctx);
  const tab = () => erd.getByRole('tab', { name: tr(ctx, ERD, 'erd.title', { schema: 'public' }) });
  await step(ctx, 'erd-window', async () => tab(), { page: erd });
  if (!only) {
    await step(
      ctx,
      'create-fk',
      async () => {
        await btn(erd, ctx, ERD, 'erd.fk.new').click();
        // Dòng nhắc ở giữa đỉnh sơ đồ che cột khi cửa sổ thấp: cho click xuyên qua, không đổi bố cục.
        await erd.addStyleTag({ content: '.ds-float[role="status"] { pointer-events: none !important; }' });
        for (const table of ['categories', 'customers']) {
          await erd
            .locator('.react-flow__node')
            .filter({ has: erd.getByText(table, { exact: true }) })
            .locator('[data-column="id"]')
            .click();
        }
        return dialog(erd);
      },
      { page: erd }
    );
  }
  await erd.close();
  expect(errors, 'Console sạch ở cửa sổ ERD').toEqual([]);
}

// ---------- VF-LAY-01 ----------

test('VF-LAY-01 selftest: nhãn nút quá dài và 6 lỗi mẫu bị script báo', async ({ page }) => {
  await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.dataset.testid = 'vf-lay-probe';
    probe.style.cssText =
      'position:fixed;top:120px;left:40px;z-index:99999;padding:16px;background:var(--mantine-color-body);display:flex;flex-direction:column;gap:12px;align-items:flex-start';
    const label = 'Nhãn nút rất dài được chèn vào để thử script đo';
    probe.innerHTML = `
      <button data-testid="p1" style="width:90px;white-space:nowrap;overflow:hidden">${label}</button>
      <button data-testid="p3" style="width:90px">${label}</button>
      <div data-testid="p2" style="width:90px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${label}</div>
      <div class="ds-bar" data-testid="p4" style="display:flex"><span style="width:60px">Trái</span><span style="width:60px;margin-left:-30px">Phải</span></div>
      <div class="mantine-Modal-body" data-testid="p5" style="width:100px;overflow:auto;padding:0"><div style="width:300px">rộng</div></div>
      <div data-testid="p6box" style="display:flex;width:200px"><span data-testid="p6" style="flex:0 1 0px;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">minio</span></div>
      <div data-testid="p7" style="display:flex;flex-wrap:wrap;width:80px"><button style="width:60px">A</button><button style="width:60px">B</button></div>`;
    document.body.append(probe);
  });
  await settle(page);
  const root = '[data-testid="vf-lay-probe"]';
  const hits = await dropTooltipped(page, await page.evaluate(measure, root), new Map(), []);
  const found = (rule: number, id: string) => hits.filter(h => h.rule === rule && h.selector.includes(`=${id}]`));
  const samples = [
    { rule: 1, id: 'p1', box: 'p1' },
    { rule: 2, id: 'p2', box: 'p2' },
    { rule: 3, id: 'p3', box: 'p3' },
    { rule: 4, id: 'p4', box: 'p4' },
    { rule: 5, id: 'p5', box: 'p5' },
    { rule: 6, id: 'p6', box: 'p6box' },
    { rule: 3, id: 'p7', box: 'p7' },
  ];
  for (const { rule, id } of samples) {
    expect.soft(found(rule, id).length, `quy tắc ${rule} phải bắt được ${id}`).toBeGreaterThan(0);
  }
  await annotatedShot(
    page,
    join(OUT, 'VF-LAY-01-01.png'),
    samples.map(({ rule, id, box }) => ({
      target: page.getByTestId(box),
      text: `Lỗi mẫu ${id}: ${RULES[rule]}`,
      detail: `Mong đợi: script báo quy tắc ${rule}\nThực tế: ${found(rule, id).length} lỗi`,
      place: 'right' as const,
    }))
  );
});

const GROUPS = {
  shell: shellScreens,
  s3: s3Screens,
  sql: sqlScreens,
  erd: erdScreens,
};

const title01 = (language: string, layout: string, group: string) => `VF-LAY-01 ${language}/${layout}/${group}`;
const title02 = (font: string) => `VF-LAY-02 ${font}: không có ô vuông`;

for (const language of LANGUAGES) {
  for (const layout of LAYOUTS) {
    for (const [group, screens] of Object.entries(GROUPS)) {
      test(title01(language, layout.label, group), async ({ page }, info) => {
        test.setTimeout(300_000);
        dropPart(info.title);
        if (group === 's3') needS3();
        if (group === 'sql' || group === 'erd') await needDb();
        page.setDefaultTimeout(10_000);
        if (group === 's3') {
          await dropBucket(BUCKET, Object.keys(OBJECTS));
          await seedBucket(BUCKET, OBJECTS);
        }
        // Tạo profile khi app còn tiếng Anh; dữ liệu giữ nguyên cho các test sau.
        await ensureS3Profile(page);
        await ensureDbProfile(page, PG_NAME, 'postgresql');
        await ensureDbProfile(page, MG_NAME, 'mongodb');
        await applySettings(page, language, layout, 'light');
        const ctx = newCtx(page, language, layout, 'light');
        const fonts = await probeFonts(page);
        ctx.fonts = fonts.available;
        ctx.unchecked.push(...fonts.notes);
        await screens(ctx);
        finish(ctx, info.title);
      });
    }
  }
}

// ---------- VF-LAY-02 ----------

const SAMPLES: [LanguageKey, string][] = [
  ['vi', 'Đường dẫn tệp: ấ ầ ẩ ẫ ậ ắ ằ ẳ ẵ ặ ế ề ể ễ ệ ố ồ ổ ỗ ộ ớ ờ ở ỡ ợ ứ ừ ử ữ ự ỳ ỵ ỷ ỹ Đ'],
  ['ru', 'Подключение к хранилищу: Ёё Жж Йй Щщ Ъъ Ыы Ээ Юю Яя'],
  ['ja', 'バケットの接続設定：読み込み中、削除しました。'],
  ['zh-CN', '存储桶连接设置：正在读取，删除对象与复制链接。'],
  ['zh-TW', '儲存貯體連線設定：正在讀取，刪除物件與複製連結。'],
];

for (const [index, font] of FONTS.entries()) {
  test(title02(font), async ({ page }, info) => {
    dropPart(info.title);
    const fonts = await probeFonts(page);
    const notes = fonts.notes.filter(n => n.startsWith(`font ${font}:`));
    if (!fonts.available.includes(font)) writeReport(info.title, [], notes);
    test.skip(!fonts.available.includes(font), `chưa kiểm: font ${font} không có trên máy`);
    const rows = SAMPLES.map(([language, text]) => ({ language, text, family: getFontFamily(font, language) }));
    const missing = await page.evaluate(async list => {
      const panel = document.createElement('div');
      panel.style.cssText =
        'position:fixed;top:120px;left:60px;z-index:99999;padding:24px;font-size:24px;background:var(--mantine-color-body);color:var(--mantine-color-text)';
      for (const [i, row] of list.entries()) {
        const line = document.createElement('div');
        line.dataset.testid = `glyph-${i}`;
        line.lang = row.language;
        line.style.fontFamily = row.family;
        line.style.margin = '8px 0';
        line.textContent = `${row.language}: ${row.text}`;
        panel.append(line);
      }
      document.body.append(panel);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('canvas');
      const draw = (family: string, char: string) => {
        context.clearRect(0, 0, 64, 64);
        context.font = `32px ${family}`;
        context.fillText(char, 8, 48);
        return canvas.toDataURL();
      };
      const result: string[] = [];
      for (const row of list) {
        await document.fonts.load(`32px ${row.family}`, row.text);
        const absent = new Set([draw(row.family, '\u{10FFFD}'), draw(row.family, '\u0378'), draw(row.family, ' ')]);
        result.push([...row.text].filter(c => c.trim() && absent.has(draw(row.family, c))).join(''));
      }
      return result;
    }, rows);
    await annotatedShot(
      page,
      join(OUT, `VF-LAY-02-${String(index + 1).padStart(2, '0')}.png`),
      rows.map((row, i) => ({
        target: page.getByTestId(`glyph-${i}`),
        text: `${font} / ${row.language}`,
        detail: `Mong đợi: không ô vuông\nThực tế: thiếu ${missing[i].length} ký tự ${missing[i]}`,
        zoom: i === 0,
        place: 'right' as const,
      }))
    );
    writeReport(info.title, [], notes);
    expect(missing, 'Ký tự thiếu theo từng ngôn ngữ (vi, ru, ja, zh-CN, zh-TW)').toEqual(SAMPLES.map(() => ''));
  });
}

// ---------- VF-LAY-03 ----------

const COMBOS = (['de', 'ru'] as const).flatMap(language =>
  (['light', 'dark'] as const).flatMap(theme =>
    (['small', 'medium', 'large'] as const).map(size => ({ language, theme, size }))
  )
);
const SHOTS_03: Screen[] = ['object-list', 'data-grid', 'settings', 'erd-window'];

const title03 = ({ language, theme, size }: (typeof COMBOS)[number]) =>
  `VF-LAY-03 ${language}/${theme}/${size}: S3, SQL, Settings, ERD không tràn`;

/** Mọi test ghi kết quả đo (trừ tự kiểm), để audit nêu test còn thiếu. */
function expectedIds() {
  const first = LANGUAGES.flatMap(language =>
    LAYOUTS.flatMap(layout => Object.keys(GROUPS).map(group => title01(language, layout.label, group)))
  );
  return [...first, ...FONTS.map(title02), ...COMBOS.map(title03)];
}

for (const [index, combo] of COMBOS.entries()) {
  const { language, theme, size } = combo;
  test(title03(combo), async ({ page }, info) => {
    test.setTimeout(300_000);
    dropPart(info.title);
    needS3();
    await needDb();
    page.setDefaultTimeout(10_000);
    await dropBucket(BUCKET, Object.keys(OBJECTS));
    await seedBucket(BUCKET, OBJECTS);
    await ensureS3Profile(page);
    await ensureDbProfile(page, PG_NAME, 'postgresql');
    const layout = at1080(size);
    await applySettings(page, language, layout, theme);
    const ctx = newCtx(page, language, layout, theme);
    ctx.rules = [1, 5];
    ctx.shot = screen => {
      const n = index * SHOTS_03.length + SHOTS_03.indexOf(screen) + 1;
      return `VF-LAY-03-${String(n).padStart(2, '0')}.png`;
    };
    const main = page.getByRole('main');

    await connectS3(ctx);
    await openBucket(ctx);
    await main.getByText(BUCKET, { exact: true }).first().click();
    await step(ctx, 'object-list', async () => main.getByText(LONG_KEY, { exact: true }));
    await expandTree(ctx, PG_NAME, 'tree.tables', 'orders');
    await treeRow(page, 'orders').first().dblclick();
    await step(ctx, 'data-grid', async () => page.locator('[data-row="0"]').filter({ visible: true }).first());
    await step(ctx, 'settings', async () => {
      await btn(page, ctx, SETTING, 'title').click();
      return dialog(page);
    });
    await page.reload();
    await erdScreens(ctx, 'erd-window');
    finish(ctx, info.title);
  });
}
