// Verify sprint-23, branch SP-23/db_objects, R10. Kịch bản: tree_filter.scenario.md.
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ElementHandle, Page } from '@playwright/test';
import { expect, t, test } from '../../../../frontend/e2e/fixtures.ts';
import {
  after,
  card,
  expandTo,
  NAV,
  OUT,
  openDb,
  openProfile,
  profileInput,
  psql,
  removeProfiles,
  shot,
} from './helpers.mts';

const PREFIX = 'VF DBO Tree';
const PG_DB = 'e2e_dbo_tree';
const SQLITE_FILE = join(OUT, 'data', 'dbo_tree.db');
const SQLITE_TABLES = 10_000;
/** Chiều cao một hàng cây ở cỡ giao diện trung bình (px). */
const ROW = 28;

const pad = (i: number, width: number) => String(i).padStart(width, '0');
// 62 bảng khớp "ord", 61 bảng không khớp: đủ dài để ô lọc cuộn ra khỏi danh sách ảo.
const PG_TABLES = [
  ...Array.from({ length: 60 }, (_, i) => `misc_${pad(i, 2)}`),
  ...Array.from({ length: 60 }, (_, i) => `ord_${pad(i, 2)}`),
  'customers',
  'order_items',
  'orders',
];

/** Vùng cuộn của danh sách hồ sơ và cây. Giữ handle: cuộn đi thì danh sách ảo gỡ thẻ hồ sơ khỏi DOM. */
const sidebar = async (page: Page, name: string) =>
  (await card(page, name)
    .locator('xpath=ancestor::div[contains(@style,"overflow-y: auto")][1]')
    .elementHandle()) as ElementHandle<HTMLElement>;
const listHeight = (side: ElementHandle<HTMLElement>) =>
  side.evaluate(el => Number.parseFloat((el.lastElementChild as HTMLElement).style.height));
const scrollTo = (side: ElementHandle<HTMLElement>, end: boolean) =>
  side.evaluate((el, toEnd) => {
    el.scrollTop = toEnd ? el.scrollHeight : 0;
  }, end);
const filterBox = (page: Page) => page.getByRole('textbox', { name: t(NAV, 'tree.filterPlaceholder'), exact: true });
const node = (page: Page, name: string) => page.getByText(name, { exact: true });

let pgBlocked: string | null = null;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  await removeProfiles(browser, PREFIX);
  mkdirSync(join(OUT, 'data'), { recursive: true });
  rmSync(SQLITE_FILE, { force: true });
  const lite = new DatabaseSync(SQLITE_FILE);
  lite.exec('BEGIN');
  for (let i = 0; i < SQLITE_TABLES; i++) lite.exec(`CREATE TABLE t_${pad(i, 5)} (id INTEGER)`);
  lite.exec('COMMIT');
  lite.close();
  pgBlocked = psql(
    [
      `DROP DATABASE IF EXISTS ${PG_DB} WITH (FORCE);`,
      `CREATE DATABASE ${PG_DB};`,
      `\\c ${PG_DB}`,
      ...PG_TABLES.map(name => `CREATE TABLE public.${name} (id int);`),
    ].join('\n')
  );
});

test.afterAll(async ({ browser }) => {
  await removeProfiles(browser, PREFIX);
  psql(`DROP DATABASE IF EXISTS ${PG_DB} WITH (FORCE);`);
  rmSync(SQLITE_FILE, { force: true });
});

test('VF-DBO-01 PostgreSQL: lọc bảng bằng chữ hoa, cuộn đi rồi về còn chữ, xoá và chuỗi lạ', async ({ page }) => {
  test.skip(!!pgBlocked, pgBlocked ?? '');
  const name = `${PREFIX} PG`;
  const key = await openProfile(page, profileInput.postgres(name, PG_DB));
  const db = await openDb(page, key, PG_DB);
  const schema = await expandTo(db, 'public');
  const tables = await expandTo(schema, t(NAV, 'tree.tables'));
  await expandTo(tables, 'customers');
  const side = await sidebar(page, name);
  const input = filterBox(page);
  await expect(input).toBeVisible();
  const full = await listHeight(side);

  await input.pressSequentially('ORD');
  const matched = PG_TABLES.filter(x => x.includes('ord')).length;
  const hidden = PG_TABLES.length - matched;
  await expect.poll(() => listHeight(side)).toBe(full - hidden * ROW);
  await expect(node(page, 'customers')).toHaveCount(0);
  await expect(node(page, 'misc_00')).toHaveCount(0);
  await expect(node(page, 'ord_00')).toBeVisible();
  await shot(page, 'VF-DBO-01-01', [
    { target: input, text: 'Gõ "ORD" vào ô "Filter by name"', detail: `Thực tế: ${await input.inputValue()}` },
    {
      target: after(tables, 'ord_00'),
      text: 'Chỉ còn bảng có tên chứa "ord"',
      detail: `Mong đợi: ${matched} bảng, không còn customers, misc_*\nThực tế: danh sách bớt ${(full - (await listHeight(side))) / ROW} hàng`,
    },
  ]);

  await scrollTo(side, true);
  await expect(node(page, 'orders')).toBeInViewport();
  await expect(input).not.toBeInViewport();
  await shot(page, 'VF-DBO-01-02', [
    { target: node(page, 'order_items'), text: 'Cuộn tới cuối: bảng khớp "order_items"' },
    { target: node(page, 'orders'), text: 'Bảng khớp "orders", ô lọc đã cuộn khỏi màn hình' },
  ]);

  await scrollTo(side, false);
  await expect(input).toBeInViewport();
  await expect(input).toHaveValue('ORD');
  await shot(page, 'VF-DBO-01-03', [
    {
      target: input,
      text: 'Cuộn về đầu: chữ lọc còn',
      detail: `Mong đợi: ORD\nThực tế: ${await input.inputValue()}`,
    },
  ]);

  const clear = page.getByRole('button', { name: t(NAV, 'tree.filterClear'), exact: true });
  await clear.click();
  await expect(input).toHaveValue('');
  await expect.poll(() => listHeight(side)).toBe(full);
  await expect(node(page, 'customers')).toBeVisible();
  await expect(clear).toHaveCount(0);
  await shot(page, 'VF-DBO-01-04', [
    { target: input, text: 'Bấm "Clear filter": ô lọc rỗng', zoom: true },
    {
      target: node(page, 'customers'),
      text: 'Đủ bảng trở lại',
      detail: `Mong đợi: chiều cao danh sách ${full}px\nThực tế: ${await listHeight(side)}px`,
    },
  ]);

  await input.fill('zzz_khong_co');
  const none = page.getByText(t(NAV, 'tree.noMatch'), { exact: true });
  await expect(none).toBeVisible();
  await expect(node(page, 'customers')).toHaveCount(0);
  await expect(node(page, 'orders')).toHaveCount(0);
  await shot(page, 'VF-DBO-01-05', [
    { target: input, text: 'Gõ chuỗi không bảng nào chứa' },
    {
      target: none,
      text: 'Dòng báo không khớp',
      detail: `Mong đợi: ${t(NAV, 'tree.noMatch')}\nThực tế: ${await none.innerText()}`,
    },
  ]);
});

test('VF-DBO-02 SQLite 10.000 bảng: gõ liền 5 ký tự không mất ký tự, danh sách đúng', async ({ page }) => {
  const name = `${PREFIX} SQLite`;
  await openProfile(page, profileInput.sqlite(name, SQLITE_FILE));
  const main = page.locator('[data-schema="main"]');
  const tables = await expandTo(main, t(NAV, 'tree.tables'));
  if ((await filterBox(page).count()) === 0) await tables.dblclick();
  const input = filterBox(page);
  await expect(input).toBeVisible({ timeout: 30_000 });
  const side = await sidebar(page, name);
  const full = await listHeight(side);

  await input.pressSequentially('t_099');
  await expect(input).toHaveValue('t_099');
  // Khớp t_09900..t_09999.
  await expect.poll(() => listHeight(side)).toBe(full - (SQLITE_TABLES - 100) * ROW);
  await expect(node(page, 't_09900')).toBeVisible();
  await expect(node(page, 't_00000')).toHaveCount(0);
  await shot(page, 'VF-DBO-02-01', [
    {
      target: input,
      text: 'Gõ liền 5 ký tự "t_099"',
      detail: `Mong đợi: t_099\nThực tế: ${await input.inputValue()}`,
    },
    {
      target: node(page, 't_09900'),
      text: 'Bảng khớp đầu tiên t_09900',
      detail: `Mong đợi: còn 100 / ${SQLITE_TABLES} bảng\nThực tế: còn ${SQLITE_TABLES - (full - (await listHeight(side))) / ROW}`,
    },
  ]);

  await scrollTo(side, true);
  await expect(node(page, 't_09999')).toBeInViewport();
  await shot(page, 'VF-DBO-02-02', [{ target: node(page, 't_09999'), text: 'Bảng khớp cuối cùng t_09999' }]);
});
