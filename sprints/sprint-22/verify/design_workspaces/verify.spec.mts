// Verify sprint-22, branch SP-22/design_workspaces. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/design_workspaces node_modules/.bin/playwright test
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { annotatedShot, expect, switchMode, t, test } from '../../../../frontend/e2e/fixtures.ts';
import { dropBucket, hasS3, s3Env, seedBucket } from '../../../../frontend/e2e/s3.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;
type Scope = Page | Locator;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const RUN = Date.now().toString(36);
const RED = '#e03131';
const S3_PROFILE = `VF DSW ${RUN}`;
const DB_PROFILE = `VF DSW DB ${RUN}`;
const MONGO_PROFILE = `VF DSW MG ${RUN}`;
const S3_BUCKET = `zz-vf-dsw-${RUN}`;
const OBJECT_KEY = 'workspace.txt';
const UPLOAD_NAME = `vf-dsw-${RUN}.txt`;
const SEEDED_BUCKETS = new Set<string>();
const SETTING = 'components/modals/settingModal';
const CONNECTIONS = 'pages/s3/connectionProfiles';
const CONNECT = 'pages/s3/modals/connectModal';
const S3_INPUTS = 'pages/s3/components/inputs';
const TAB = 'pages/s3/tabLayout';
const SQL_NAV = 'pages/sql/sqlNavbar';
const DB_MODAL = 'pages/sql/modals/dbProfileModal';
const TABLE = 'pages/sql/tableStructure';
const SIZES = [
  ['nhỏ', 0],
  ['vừa', 1],
  ['lớn', 2],
] as const;
const THEMES = [
  ['sáng', 'option.theme.light'],
  ['tối', 'option.theme.dark'],
] as const;

const button = (scope: Scope, namespace: string, key: string) =>
  scope.getByRole('button', { name: t(namespace, key), exact: true });
const dialog = (page: Page) => page.getByRole('dialog').last();
const shot = (page: Page, id: string, target: Locator, text: string) =>
  annotatedShot(page, join(OUT, `${id}.png`), [{ target, text: `1. ${text}` }]);
const card = (page: Page, name: string) =>
  page.locator('[data-profile-key]').filter({ has: page.getByText(name, { exact: true }) });

const readDbEnv = () =>
  Object.fromEntries(
    readFileSync(join(HERE, '..', '..', '..', '..', 'test-env', 'db', 'db.env'), 'utf8')
      .split(/\r?\n/)
      .filter(line => /^[A-Z0-9_]+=/.test(line))
      .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  );
const DB_ENV = readDbEnv();
const DB_HOST = process.env.E2E_DB_HOST ?? DB_ENV.DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? DB_ENV.DB_PASSWORD ?? '';
const PG = { port: Number(DB_ENV.POSTGRES_PORT ?? 10032), user: DB_ENV.POSTGRES_USER ?? 'postgres' };
const MONGO = { port: Number(DB_ENV.MONGO_PORT ?? 10034), user: DB_ENV.MONGO_USER ?? 'root' };

const tcpAvailable = (host: string, port: number) =>
  new Promise<boolean>(resolve => {
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(false);
    }, 1_500);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.end();
      resolve(true);
    });
    socket.once('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });

const setSize = async (scope: Scope, index: number) => {
  const slider = scope.getByRole('slider', { name: t(SETTING, 'label.size') });
  await slider.press('Home');
  for (let i = 0; i < index; i += 1) await slider.press('ArrowRight');
};

const applyAppearance = async (page: Page, themeKey: string, sizeIndex: number) => {
  await button(page, SETTING, 'title').click();
  const settings = dialog(page);
  await settings.getByRole('combobox', { name: t(SETTING, 'label.theme') }).click();
  await page.getByRole('option', { name: t(SETTING, themeKey), exact: true }).click();
  await setSize(settings, sizeIndex);
  await button(settings, SETTING, 'button.apply').click();
  await button(settings, 'common', 'button.close').click();
  await expect(settings).toBeHidden();
};

const noHorizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

const createS3Profile = async (page: Page, name: string, color?: string) => {
  await button(page, CONNECTIONS, 'tooltip.createProfile').click();
  const current = dialog(page);
  await page.getByText('MinIO', { exact: true }).click();
  await current.getByLabel(t(CONNECT, 'form.label.name'), { exact: true }).fill(name);
  await current.getByRole('textbox', { name: t(CONNECT, 'form.label.endpoint'), exact: false }).fill(s3Env.endpoint);
  await current.getByRole('combobox', { name: t(CONNECT, 'form.label.authType') }).click();
  await page.getByRole('option', { name: t(CONNECT, 'authType.static.label'), exact: true }).click();
  await current.getByRole('button', { name: t(S3_INPUTS, 'regionCombobox.label'), exact: false }).click();
  await page
    .getByRole('option')
    .filter({ hasText: `[${s3Env.region}]` })
    .click();
  await current.getByRole('textbox', { name: t(CONNECT, 'form.label.accessKey'), exact: false }).fill(s3Env.accessKey);
  await current.getByLabel(t(CONNECT, 'form.label.secretKey'), { exact: true }).fill(s3Env.secretKey);
  await current.getByRole('checkbox', { name: t(CONNECT, 'form.label.savePassword') }).check();
  if (color) await current.getByLabel(t(CONNECT, 'form.label.color'), { exact: false }).fill(color);
  await button(current, CONNECT, 'form.button.createProfile').click();
  await expect(current).toBeHidden();
};

const connectS3Profile = async (page: Page, name: string) => {
  await card(page, name).dblclick();
  const connect = page.getByRole('main').getByRole('button', { name: t(TAB, 'tooltip.connect'), exact: true });
  const picker = connect.locator('..').locator('..').locator('button[aria-haspopup="listbox"]');
  await picker.click();
  await page.getByPlaceholder(t(TAB, 'search.placeholderProfile'), { exact: true }).fill(name);
  await page.getByRole('option', { name, exact: true }).click();
  await expect(picker).toContainText(name);
};

const createDbProfile = async (
  page: Page,
  name: string,
  type: 'postgresql' | 'mongodb',
  conn: { port: number; user: string },
  color?: string
) => {
  await switchMode(page, 'sql');
  await button(page, SQL_NAV, 'tooltip.createProfile').click();
  const current = dialog(page);
  await current.getByRole('combobox', { name: t(DB_MODAL, 'form.label.dbType') }).click();
  await page.getByRole('option', { name: t(DB_MODAL, `form.dbType.${type}`), exact: true }).click();
  await current.getByLabel(t(DB_MODAL, 'form.label.name'), { exact: false }).fill(name);
  await current.getByLabel(t(DB_MODAL, 'form.label.host'), { exact: false }).fill(DB_HOST);
  await current.getByLabel(t(DB_MODAL, 'form.label.port'), { exact: false }).fill(String(conn.port));
  await current.getByLabel(t(DB_MODAL, 'form.label.database'), { exact: true }).fill('demo');
  await current.getByLabel(t(DB_MODAL, 'form.label.username'), { exact: false }).fill(conn.user);
  await current.getByLabel(t(DB_MODAL, 'form.label.password'), { exact: true }).fill(DB_PASSWORD);
  if (color) await current.getByLabel(t(DB_MODAL, 'form.label.color'), { exact: false }).fill(color);
  await button(current, DB_MODAL, 'form.button.create').click();
  await expect(current).toBeHidden();
};

// Danh sách profile là một cột phẳng: hàng cây của profile nằm ngay sau thẻ của nó, trước thẻ kế tiếp.
// Đánh dấu hàng có nhãn `text` trong nhóm của thẻ để không nhầm với cây của profile khác (cùng có `orders`).
const markRow = (profile: Locator, text: string, attr: string) =>
  profile.evaluate(
    (cardEl, [label, attribute]) => {
      document.querySelectorAll(`[${attribute}]`).forEach(el => el.removeAttribute(attribute));
      let item = cardEl.parentElement?.nextElementSibling ?? null;
      while (item && !item.querySelector('[data-profile-key]:not(.ds-row)')) {
        const row = item.querySelector('.ds-row');
        if (row && row.textContent?.trim() === label) {
          row.setAttribute(attribute, '');
          return;
        }
        item = item.nextElementSibling;
      }
    },
    [text, attr]
  );

// Mở bảng/collection `orders` của profile: bung cây tới khi thấy `orders` rồi double-click.
// PostgreSQL: database > schema `public` > nhóm Tables. MongoDB (dbObjectSource.ts, FLAT_PROVIDERS): database > nhóm
// Collections, không có node schema; nhãn nhóm khác nhau theo provider nên truyền khoá i18n của nhóm.
const openOrders = async (page: Page, name: string, groupKey = 'tree.tables') => {
  const profile = card(page, name);
  await profile.dblclick();
  await profile.getByRole('button', { name: t(SQL_NAV, 'tree.expand'), exact: true }).click();
  const key = await profile.getAttribute('data-profile-key');
  const list = profile.locator('xpath=../..');
  const orders = page.locator('[data-vf-orders]');
  const tables = page.locator('[data-vf-tables]');
  await expect(async () => {
    await markRow(profile, 'orders', 'data-vf-orders');
    if (!(await orders.isVisible())) {
      await markRow(profile, t(SQL_NAV, groupKey), 'data-vf-tables');
      for (const node of [
        list.locator(`[data-profile-key="${key}"][data-database="demo"]`).first(),
        list.locator(`[data-profile-key="${key}"][data-schema="public"]`).first(),
        tables,
      ]) {
        // Chỉ bung node chưa mở (dblclick đang mở thì đóng lại).
        const row = node.locator('xpath=ancestor-or-self::div[contains(@class,"ds-row")][1]');
        const isOpen = (await row.locator('[class*="chevronOpen"]').count()) > 0;
        if ((await node.isVisible()) && !isOpen) await node.dblclick();
      }
    }
    await markRow(profile, 'orders', 'data-vf-orders');
    await expect(orders).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 45_000 });
  await orders.dblclick();
};

const bucketName = (tag: string) => `${S3_BUCKET}-${tag}`;
const s3Name = (tag: string) => `${S3_PROFILE} ${tag}`;

// Mỗi case tự tạo profile, bucket rồi kết nối nên chạy riêng bằng -g được.
const prepareS3 = async (page: Page, tag: string, openBucket = false) => {
  const bucket = bucketName(tag);
  SEEDED_BUCKETS.add(bucket);
  await seedBucket(bucket, { [OBJECT_KEY]: 'S3Browser workspace fixture', 'second.txt': 'two' });
  await switchMode(page, 's3');
  await createS3Profile(page, s3Name(tag));
  await connectS3Profile(page, s3Name(tag));
  await expect(page.getByText(bucket, { exact: true })).toBeVisible();
  if (openBucket) {
    await page.getByText(bucket, { exact: true }).click();
    await expect(page.getByText(OBJECT_KEY, { exact: true })).toBeVisible();
  }
};

const styleOf = (el: Locator) =>
  el.evaluate(node => {
    const css = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    // Vạch trái là phần tử con `.stripe` tô bằng `--profile-color` (ProfileCard.module.css).
    const stripe = node.querySelector('[class*="stripe"]');
    return {
      bg: css.backgroundColor,
      color: css.color,
      height: Math.round(box.height),
      bar: stripe ? getComputedStyle(stripe).backgroundColor : '',
    };
  });

// Chọn Splitter theo hình học (bỏ Divider 1x36 và 325x1 cũng có role=separator):
// 'wide' = dải editor/kết quả (rộng > cao, lấy dải rộng nhất); 'tall' = dải sidebar (cao > rộng, lấy dải cao nhất).
const pickSeparator = async (page: Page, kind: 'wide' | 'tall'): Promise<Locator> => {
  const all = page.locator('[role="separator"]:visible');
  // 'wide': Divider dưới thanh công cụ (y thấp) cũng rộng; dải editor/kết quả thật nằm thấp hơn → lấy dải rộng có y lớn nhất.
  // Chờ workspace tải xong (hết spinner) tới khi có dải phù hợp.
  const find = async (): Promise<number> => {
    const boxes = await all.evaluateAll(els =>
      els.map(el => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height, y: r.top };
      })
    );
    let best = -1;
    let bestScore = -1;
    boxes.forEach((b, i) => {
      const ok = kind === 'wide' ? b.w > b.h && b.w > 100 : b.h > b.w;
      const score = kind === 'wide' ? b.y : b.h;
      if (ok && score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    return best;
  };
  await expect
    .poll(find, { message: `không có separator ${kind} đang hiện`, timeout: 15_000 })
    .toBeGreaterThanOrEqual(0);
  return all.nth(await find());
};

// Đo một dải Splitter: kích thước, nền, viền, thumb, màu `--ds-hairline` thật (qua phần tử thử), nền body và nền editor.
// Hàm nằm trong callback vì evaluate chỉ serialize callback.
const stripMetrics = (strip: Locator) =>
  strip.evaluate(el => {
    const css = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;background-color:var(--ds-hairline)';
    document.body.append(probe);
    const hairline = getComputedStyle(probe).backgroundColor;
    probe.remove();
    // Nền editor: phần tử đầu tiên từ `.cm-editor` đi lên có nền không trong suốt.
    let editorBg = 'transparent';
    for (let n: Element | null = document.querySelector('.cm-editor'); n; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg !== 'rgba(0, 0, 0, 0)') {
        editorBg = bg;
        break;
      }
    }
    return {
      aria: el.getAttribute('aria-orientation'),
      width: Math.round(box.width * 100) / 100,
      height: Math.round(box.height * 100) / 100,
      x: Math.round(box.x),
      y: Math.round(box.y),
      bg: css.backgroundColor,
      borderTop: css.borderTopWidth,
      borderBottom: css.borderBottomWidth,
      borderTopColor: css.borderTopColor,
      borderBottomColor: css.borderBottomColor,
      hairline,
      body: getComputedStyle(document.body).backgroundColor,
      editorBg,
      thumbs: el.querySelectorAll('[class*="thumb"]').length,
    };
  });

test.beforeAll(() => mkdirSync(OUT, { recursive: true }));
test.afterAll(async () => {
  if (hasS3) await Promise.all([...SEEDED_BUCKETS].map(bucket => dropBucket(bucket, [OBJECT_KEY, UPLOAD_NAME])));
});

test('VF-DSW-01 thẻ profile S3 và SQL cùng màu đỏ có kiểu trung tính, cùng kích thước', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  test.skip(!(await tcpAvailable(DB_HOST, PG.port)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  await createS3Profile(page, S3_PROFILE, RED);
  const s3Card = card(page, S3_PROFILE);
  await expect(s3Card).toHaveCount(1);
  await shot(page, 'VF-DSW-01-01', s3Card, 'Thẻ profile S3 màu đỏ: nền trung tính, vạch trái đỏ');
  // Đo thẻ S3 trước khi sang chế độ SQL (sang SQL thì thẻ S3 rời khỏi DOM).
  const s3Style = await styleOf(s3Card);

  await createDbProfile(page, `${DB_PROFILE} 01`, 'postgresql', PG, RED);
  const dbCard = card(page, `${DB_PROFILE} 01`);
  await expect(dbCard).toHaveCount(1);
  await shot(page, 'VF-DSW-01-02', dbCard, 'Thẻ profile SQL màu đỏ: cùng kiểu với thẻ S3');
  const dbStyle = await styleOf(dbCard);

  expect(s3Style.bg).toBe(dbStyle.bg);
  expect(s3Style.color).toBe(dbStyle.color);
  expect(s3Style.height).toBe(dbStyle.height);
  // Nền thẻ không còn là màu profile: không có kênh đỏ áp đảo.
  const [r, g, b] = s3Style.bg.match(/\d+/g)!.map(Number);
  expect(r - Math.max(g, b)).toBeLessThan(40);
  // Vạch trái mang màu profile, ở cả hai thẻ.
  expect(s3Style.bar).toMatch(/rgb\(224, 49, 49\)/);
  expect(dbStyle.bar).toMatch(/rgb\(224, 49, 49\)/);
});

test('VF-DSW-02 duyệt bucket, object và drawer không tràn ở 3 cỡ, 2 theme', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  const tag = '02';
  const bucket = bucketName(tag);
  await prepareS3(page, tag);
  const ACTIONS = 'pages/s3/bucket/page';
  let image = 1;

  // Giai đoạn 1: danh sách bucket kèm drawer chi tiết bucket.
  await page
    .locator('[class*="card"]')
    .filter({ hasText: bucket })
    .getByRole('button', { name: t(ACTIONS, 'tooltip.moreActions'), exact: false })
    .first()
    .click();
  await page.getByRole('menuitem', { name: t(ACTIONS, 'menu.detail'), exact: true }).click();
  const bucketTitle = page.getByText(t('pages/s3/bucketDetailDrawer', 'title'), { exact: true });
  await expect(bucketTitle).toBeVisible();
  for (const [themeName, themeKey] of THEMES) {
    for (const [sizeName, index] of SIZES) {
      await applyAppearance(page, themeKey, index);
      await expect(bucketTitle).toBeVisible();
      expect(await noHorizontalOverflow(page), `bucket + drawer ${themeName}/${sizeName} không tràn ngang`).toBe(true);
      await shot(
        page,
        `VF-DSW-02-${String(image).padStart(2, '0')}`,
        page.getByRole('main'),
        `Danh sách bucket, drawer bucket, theme ${themeName}, cỡ ${sizeName}`
      );
      image += 1;
    }
  }
  // Drawer là Box thường (không role dialog): lấy tổ tiên gần nhất của tiêu đề có chứa nút Close.
  await bucketTitle
    .locator('xpath=ancestor::div[.//button][1]')
    .getByRole('button', { name: t('pages/s3/bucketDetailDrawer', 'tooltip.close'), exact: true })
    .click();
  await expect(bucketTitle).toBeHidden();

  // Giai đoạn 2: danh sách object, chọn nhiều, kèm drawer chi tiết object.
  await page.getByText(bucket, { exact: true }).click();
  await expect(page.getByText(OBJECT_KEY, { exact: true })).toBeVisible();
  const checkboxes = page.getByRole('main').getByRole('checkbox');
  await checkboxes.nth(0).check();
  await checkboxes.nth(1).check();
  await page.getByText(OBJECT_KEY, { exact: true }).click();
  const objectTitle = page.getByText(t('pages/s3/objectDetailDrawer', 'title'), { exact: true });
  await expect(objectTitle).toBeVisible();
  for (const [themeName, themeKey] of THEMES) {
    for (const [sizeName, index] of SIZES) {
      await applyAppearance(page, themeKey, index);
      await expect(objectTitle).toBeVisible();
      expect(await noHorizontalOverflow(page), `object + drawer ${themeName}/${sizeName} không tràn ngang`).toBe(true);
      await shot(
        page,
        `VF-DSW-02-${String(image).padStart(2, '0')}`,
        page.getByRole('main'),
        `Danh sách object, chọn nhiều, drawer object, theme ${themeName}, cỡ ${sizeName}`
      );
      image += 1;
    }
  }
});

test('VF-DSW-03 upload một file, thanh tiến độ và trạng thái đúng màu nghĩa', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  await prepareS3(page, '03', true);
  await page
    .getByRole('button', { name: t(TAB, 'tooltip.upload'), exact: false })
    .first()
    .click();
  const picker = dialog(page);
  // Nút chọn file mở hộp thoại hệ thống (PickFiles), không có input[type=file]: ghi file thật rồi phát lại sự kiện
  // backend `uploader:picker-files-dropped` như khi thả file (cùng host với ứng dụng).
  const uploadPath = join(OUT, UPLOAD_NAME);
  const content = 'vf dsw upload';
  writeFileSync(uploadPath, content);
  const tabId = await page.locator('[data-drop-kind="picker"]').getAttribute('data-tab-id');
  await page.evaluate(
    ({ id, path, relKey, size }) => {
      const wails = (window as unknown as { _wails: { dispatchWailsEvent: (event: unknown) => void } })._wails;
      wails.dispatchWailsEvent({
        name: 'uploader:picker-files-dropped',
        data: {
          tabId: id,
          groups: [
            {
              name: '',
              files: [{ path, relKey, size, isLarge: false }],
              totalFiles: 1,
              largeCount: 0,
              overMaxFiles: false,
              overLargeCount: false,
            },
          ],
          skipped: 0,
          totalFiles: 1,
          overMaxTotal: false,
          capped: false,
          maxFilesPerFolder: 100,
          largeFileSize: 104_857_600,
          largeFileMaxCount: 10,
          maxTotalFiles: 1000,
        },
      });
    },
    { id: tabId, path: uploadPath, relKey: UPLOAD_NAME, size: content.length }
  );
  await expect(picker.getByText(UPLOAD_NAME, { exact: true })).toBeVisible();
  await shot(page, 'VF-DSW-03-01', picker, 'Hộp thoại chọn file upload');
  await picker
    .getByRole('button', { name: new RegExp(`^${t('pages/s3/modals/uploadPickerModal', 'upload')}`) })
    .click();
  const row = page.getByText(UPLOAD_NAME, { exact: true }).last();
  await expect(row).toBeVisible();
  await shot(page, 'VF-DSW-03-02', page.getByRole('main'), 'Tiến độ upload và trạng thái');
  // Trạng thái xong: biểu tượng/nhãn hoàn tất dùng màu nghĩa (xanh), không phải đỏ.
  const done = page.locator('[data-status="done"], [data-status="completed"]').first();
  if (await done.count()) {
    const color = await done.evaluate(el => getComputedStyle(el).color);
    const [r, g] = color.match(/\d+/g)!.map(Number);
    expect(g).toBeGreaterThanOrEqual(r);
  }
});

test('VF-DSW-04 bảng PostgreSQL: hàng mới, đã sửa, đánh dấu xoá phân biệt được ở 2 theme', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!(await tcpAvailable(DB_HOST, PG.port)), 'BLOCKED: cần Docker profile db (PostgreSQL).');
  await createDbProfile(page, `${DB_PROFILE} 04`, 'postgresql', PG);
  await openOrders(page, `${DB_PROFILE} 04`);
  await expect(page.locator('[data-row="0"] [data-col="1"]')).toBeVisible();

  const state = (name: string) => page.locator(`[class*="${name}"][data-row]`).first();
  const bg = (el: Locator) => el.evaluate(node => getComputedStyle(node).backgroundColor);
  // Hàng mới nằm ở đầu (d=0); sau khi thêm hàng, hàng dữ liệu 1 đã sửa nằm ở d=2, hàng dữ liệu 2 (d=3) bị đánh dấu xoá.
  const newRow = page.locator('[data-row="0"]');
  const editedCell = page.locator('[data-row="2"] [data-col="2"]');
  let image = 1;
  for (const [themeName, themeKey] of THEMES) {
    await applyAppearance(page, themeKey, 1);
    await page.locator('[data-row="1"] [data-col="2"]').dblclick();
    await page.keyboard.type('vf');
    await page.keyboard.press('Enter');
    await button(page, TABLE, 'edit.addRow').click();
    await page.locator('[data-row="3"] [data-col="2"]').click();
    await button(page, TABLE, 'edit.deleteRow').click();
    const backgrounds = await Promise.all(
      ['rowEdited', 'rowNew', 'rowDeleted'].map(async name => {
        await expect(state(name)).toBeVisible();
        return bg(state(name));
      })
    );
    expect(new Set(backgrounds).size, `3 trạng thái hàng phải khác nhau ở theme ${themeName}`).toBe(3);

    // B1: chọn hàng mới và vùng chứa ô đã sửa thì nền khác lúc chưa chọn.
    const newBefore = await bg(newRow);
    const cellBefore = await bg(editedCell);
    await newRow.locator('[data-col="-1"]').click();
    expect(await bg(newRow), `hàng mới được chọn đổi nền ở theme ${themeName}`).not.toBe(newBefore);
    await shot(page, `VF-DSW-04-0${image + 3}`, newRow, `Hàng mới đang chọn, theme ${themeName}`);
    // Click đơn chỉ đặt viền focus (không có `.selected`): chọn vùng 2 ô cùng hàng chứa ô đã sửa bằng Shift+click.
    await editedCell.click();
    await page.locator('[data-row="2"] [data-col="1"]').click({ modifiers: ['Shift'] });
    expect(await bg(editedCell), `ô đã sửa nằm trong vùng chọn đổi nền ở theme ${themeName}`).not.toBe(cellBefore);
    await shot(page, `VF-DSW-04-0${image + 5}`, editedCell, `Ô đã sửa đang chọn, theme ${themeName}`);

    await shot(page, `VF-DSW-04-0${image}`, page.getByRole('main'), `Hàng mới, sửa, xoá, theme ${themeName}`);
    image += 1;
    await button(page, TABLE, 'edit.rollback').click();
  }

  // Q2 (review 010): dải editor/kết quả của SqlTabDetail trong tab query mới (nút "Add tab", không dựa tab khôi phục).
  // Splitter dọc (editor trên, kết quả dưới) có aria-orientation="vertical"; dải sidebar là "horizontal" (use-splitter.mjs:520).
  await page.getByRole('button', { name: t('common', 'tab.add'), exact: true }).click();
  const strip = await pickSeparator(page, 'wide');
  await expect(strip).toBeVisible();
  for (const [themeName, themeKey] of THEMES) {
    await applyAppearance(page, themeKey, 1);
    await expect(strip).toBeVisible();
    const m = await stripMetrics(strip);
    test.info().annotations.push({ type: `Q2 dải editor/kết quả, theme ${themeName}`, description: JSON.stringify(m) });
    await shot(
      page,
      themeKey === THEMES[0][1] ? 'VF-DSW-04-03' : 'VF-DSW-04-08',
      strip,
      `Dải editor/kết quả, theme ${themeName}`
    );
    expect.soft(m.borderTop, `viền trên 1px, theme ${themeName}`).toBe('1px');
    expect.soft(m.borderBottom, `viền dưới 1px, theme ${themeName}`).toBe('1px');
    expect.soft(m.borderTopColor, `viền trên màu --ds-hairline, theme ${themeName}`).toBe(m.hairline);
    expect.soft(m.borderBottomColor, `viền dưới màu --ds-hairline, theme ${themeName}`).toBe(m.hairline);
    expect.soft(m.hairline, `--ds-hairline khác nền editor, theme ${themeName}`).not.toBe(m.editorBg);
  }
});

test('VF-DSW-05 collection MongoDB dạng Grid, Tree, JSON cùng màu chữ và viền với lưới SQL', async ({ page }) => {
  test.setTimeout(180_000);
  test.skip(!(await tcpAvailable(DB_HOST, MONGO.port)), 'BLOCKED: cần Docker profile db (MongoDB).');
  // Màu chữ lưới SQL làm mốc so sánh, chỉ khi PostgreSQL chạy.
  let sqlColor: string | undefined;
  if (await tcpAvailable(DB_HOST, PG.port)) {
    await createDbProfile(page, `${DB_PROFILE} 05`, 'postgresql', PG);
    await openOrders(page, `${DB_PROFILE} 05`);
    sqlColor = await page
      .locator('[data-row="0"] [data-col="1"]')
      .first()
      .evaluate(el => getComputedStyle(el).color);
  }
  await createDbProfile(page, MONGO_PROFILE, 'mongodb', MONGO);
  // Kết nối profile Mongo rồi bung cây của chính nó (không dùng tab SQL của profile PostgreSQL trước đó).
  await openOrders(page, MONGO_PROFILE, 'tree.collections');
  await expect(page.getByRole('radio', { name: t(TABLE, 'mongo.view.grid'), exact: true })).toBeAttached();
  let image = 1;
  const colors: string[] = [];
  let gridColor = '';
  for (const mode of ['grid', 'tree', 'json'] as const) {
    // Input radio của SegmentedControl ẩn: bấm nhãn (label) của nó.
    await page
      .locator('label')
      .filter({ hasText: new RegExp(`^${t(TABLE, `mongo.view.${mode}`)}$`) })
      .first()
      .click();
    const body = page.getByRole('main');
    await expect(body).toBeVisible();
    // Grid: ô dữ liệu (data-col >= 0), không lấy gutter số thứ tự (data-col=-1) như lưới SQL.
    // Tree: tên field của một node; JSON: chữ của khung JSON (chứa tên field). Cả hai nằm trong `data-mongo-view`,
    // không lấy tab hay thanh công cụ.
    const view = body.locator(`[data-mongo-view="${mode}"]`);
    const sample = {
      grid: view.locator('[data-row="0"] [data-col="1"]'),
      tree: view.locator('[role="treeitem"] span[class*="key"]'),
      json: view.locator('textarea'),
    }[mode].first();
    await expect(sample).toBeVisible();
    colors.push(await sample.evaluate(el => getComputedStyle(el).color));
    if (mode === 'grid') gridColor = colors[0];
    await shot(page, `VF-DSW-05-0${image}`, body, `Collection orders dạng ${mode}`);
    image += 1;
  }
  expect(new Set(colors).size, 'Grid, Tree, JSON cùng màu chữ').toBe(1);
  if (sqlColor) expect(gridColor).toBe(sqlColor);
});

test('VF-DSW-06 danh sách rỗng dùng cùng một kiểu', async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!hasS3, 'BLOCKED: cần biến môi trường E2E_S3_* cho profile MinIO test-env.');
  await prepareS3(page, '06');
  const empties: Locator[] = [];
  // Ô tìm không khớp ở bảng bucket.
  // Ô tìm là input type=search (role searchbox); nút kính lúp gửi từ khoá.
  await page.getByPlaceholder(t(TAB, 'search.placeholderBucket'), { exact: true }).fill(`zz-no-match-${RUN}`);
  await page.getByRole('button', { name: t(TAB, 'tooltip.search'), exact: true }).click();
  empties.push(page.getByText(t('pages/s3/bucket/page', 'search.empty'), { exact: true }));
  await expect(empties[0]).toBeVisible();
  await shot(page, 'VF-DSW-06-01', empties[0], 'Bucket: ô tìm không khớp');
  // Chưa có profile: xoá bộ lọc, dùng nhãn "chưa có profile" nếu xuất hiện, nếu không thì bỏ qua.
  const noProfile = page.getByText(t(CONNECTIONS, 'profile.empty'), { exact: true });
  if (await noProfile.count()) {
    empties.push(noProfile);
    await shot(page, 'VF-DSW-06-02', noProfile, 'Không profile');
  }
  const styles = await Promise.all(
    empties.map(el =>
      el.evaluate(node => {
        const css = getComputedStyle(node);
        return { color: css.color, size: css.fontSize, align: css.textAlign };
      })
    )
  );
  for (const s of styles.slice(1)) {
    expect(s.color).toBe(styles[0].color);
    expect(s.size).toBe(styles[0].size);
  }
});

test('VF-DSW-07 dải sidebar SQL và S3: 1px, màu --ds-hairline, không thumb, kéo được', async ({ page }) => {
  test.setTimeout(120_000);
  let image = 1;
  for (const [themeName, themeKey] of THEMES) {
    await applyAppearance(page, themeKey, 1);
    for (const mode of ['sql', 's3'] as const) {
      await switchMode(page, mode);
      // Splitter ngang (sidebar | vùng tab) có aria-orientation="horizontal"; chỉ lấy dải đang hiện.
      const strip = await pickSeparator(page, 'tall');
      await expect(strip).toBeVisible();
      const m = await stripMetrics(strip);
      test.info().annotations.push({
        type: `Q18 dải sidebar ${mode}, theme ${themeName}`,
        description: JSON.stringify(m),
      });
      await shot(page, `VF-DSW-07-0${image}`, strip, `Dải sidebar/vùng tab, chế độ ${mode}, theme ${themeName}`);
      image += 1;
      expect.soft(m.width, `${mode}/${themeName}: dải rộng 1px`).toBe(1);
      expect.soft(m.bg, `${mode}/${themeName}: nền --ds-hairline`).toBe(m.hairline);
      expect.soft(m.bg, `${mode}/${themeName}: nền khác nền body`).not.toBe(m.body);
      expect.soft(m.thumbs, `${mode}/${themeName}: không thumb`).toBe(0);

      // Kéo sang phải 100px: dải dịch theo, thả ra giữ nguyên.
      const box = (await strip.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 100, y, { steps: 10 });
      await page.mouse.up();
      const moved = (await strip.boundingBox())!;
      expect.soft(moved.x, `${mode}/${themeName}: kéo 100px thì sidebar rộng thêm`).toBeGreaterThan(box.x + 50);
      await page.mouse.move(box.x + 300, y + 200);
      expect.soft((await strip.boundingBox())!.x, `${mode}/${themeName}: thả ra giữ độ rộng mới`).toBe(moved.x);
    }
  }
});
