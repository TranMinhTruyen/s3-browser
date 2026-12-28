// Verify sprint-22, branch SP-22/sql_profile_transfer. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-22/verify/sql_profile_transfer node_modules/.bin/playwright test
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  annotatedShot,
  callBackend,
  expect,
  hideToasts,
  switchMode,
  t,
  test,
} from '../../../../frontend/e2e/fixtures.ts';

type Page = Parameters<typeof switchMode>[0];
type Locator = ReturnType<Page['locator']>;

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const RUN = Date.now().toString(36);
const PREFIX = 'VF SPT';
const NAV = 'pages/sql/sqlNavbar';
const MODAL = 'pages/sql/modals/dbProfileModal';
const EXPORT = 'pages/s3/modals/exportProfileModal';
const CONFIRM = 'components/modals/confirmModal';
const VALIDATE = 'messages/validateMessage';

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const PG_PORT = Number(process.env.POSTGRES_PORT ?? 10032);
const DB_NAME = process.env.E2E_DB_NAME ?? 's3b';

type Out<T> = { result?: boolean; messageList?: { messageCode: string }[]; body?: T };
type DbProfile = { id: string; name: string };

const call = async <T,>(page: Page, handler: string, method: string, ...args: unknown[]) =>
  (await callBackend(page, handler, method, ...args)) as unknown as Out<T>;
const code = (out: Out<unknown>) => out.messageList?.map(m => m.messageCode) ?? [];

const dialog = (page: Page) => page.getByRole('dialog').last();
const card = (page: Page, name: string) =>
  page
    .locator('[data-profile-key]')
    .filter({ has: page.getByText(name, { exact: true }) })
    .first();
const shot = async (page: Page, id: string, notes: { target: Locator; text: string }[]) => {
  for (const { target } of notes) {
    await target.scrollIntoViewIfNeeded();
    await expect(target).toBeInViewport({ ratio: 1 });
  }
  await annotatedShot(
    page,
    join(OUT, `${id}.png`),
    notes.map((n, i) => ({ target: n.target, text: `${i + 1}. ${n.text}` }))
  );
};

/** Vào chế độ SQL và chờ danh sách hồ sơ tải xong (có thẻ hoặc chữ danh sách rỗng). */
async function openSql(page: Page) {
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
  await hideToasts(page);
}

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

const profileCount = async (page: Page) =>
  (await call<{ dbProfiles?: DbProfile[] }>(page, 'DbHandler', 'GetAllDbProfile')).body?.dbProfiles?.length ?? 0;

let tmp = '';
test.beforeAll(() => {
  mkdirSync(OUT, { recursive: true });
  tmp = mkdtempSync(join(tmpdir(), 's3b-vf-spt-'));
});

// Xoá mọi hồ sơ VF SPT và thư mục tạm.
test.afterAll(async ({ browser }) => {
  const page = await browser.newPage();
  await page.goto('/');
  const all = await call<{ dbProfiles?: DbProfile[]; connectedIds?: string[] }>(page, 'DbHandler', 'GetAllDbProfile');
  const { dbProfiles = [], connectedIds = [] } = all.body ?? {};
  for (const p of dbProfiles.filter(x => x.name.startsWith(PREFIX))) {
    if (connectedIds.includes(p.id)) await call(page, 'DbHandler', 'DisconnectDb', { profileId: p.id });
    await call(page, 'DbHandler', 'DeleteDbProfileById', { id: p.id, name: p.name, config: {} });
  }
  await page.close();
  rmSync(tmp, { recursive: true, force: true });
});

const writeJson = (name: string, data: unknown) => {
  const path = join(tmp, name);
  writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data));
  return path;
};

const dbFile = (profile: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  format: 's3browser-db-profile',
  version: 1,
  profile,
  ...extra,
});

test.describe.configure({ mode: 'serial' });

test('VF-SPT-01 Export profile có mật khẩu đã lưu: không tick thì hỏi C000011, mật khẩu 7 ký tự báo lỗi ở ô', async ({
  page,
}) => {
  const name = `${PREFIX} ${RUN} secret`;
  const created = await call(page, 'DbHandler', 'CreateDbProfile', {
    name,
    provider: 'postgres',
    config: { host: DB_HOST, port: PG_PORT, database: DB_NAME, username: 'postgres', sslMode: 'prefer' },
    secret: DB_PASSWORD,
  });
  expect(created.result).toBeTruthy();
  await page.reload();
  await openSql(page);

  const row = card(page, name);
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.export'), exact: true }).click();
  const exp = dialog(page);
  const includeSecret = exp.getByRole('checkbox', { name: t(EXPORT, 'label.includeSecret') });
  await expect(includeSecret).toBeEnabled();
  await expect(includeSecret).not.toBeChecked();
  await shot(page, 'VF-SPT-01-01', [
    { target: row, text: 'Chuột phải thẻ có mật khẩu đã lưu, chọn Export' },
    { target: includeSecret, text: 'Ô kèm mật khẩu bật được, chưa tick' },
  ]);

  // Không tick, bấm Export: hộp xác nhận C000011.
  await exp.getByRole('button', { name: t(EXPORT, 'button.export'), exact: true }).click();
  const confirmText = t(CONFIRM, 'confirmCode.C000011', { name });
  const confirm = page.getByRole('dialog').filter({ hasText: confirmText });
  await expect(confirm).toBeVisible();
  await shot(page, 'VF-SPT-01-02', [{ target: confirm.getByText(confirmText), text: 'Hộp cảnh báo C000011 hiện ra' }]);

  // Huỷ: modal Export ở lại.
  await confirm.getByRole('button', { name: t('common', 'button.cancel'), exact: true }).click();
  await expect(confirm).toBeHidden();
  await expect(exp).toBeVisible();

  // Tick kèm mật khẩu, nhập 7 ký tự: lỗi ở ô, không hỏi C000011.
  await includeSecret.check();
  const pw = exp.locator('input[type="password"]');
  await pw.nth(0).fill('1234567');
  await pw.nth(1).fill('1234567');
  await exp.getByRole('button', { name: t(EXPORT, 'button.export'), exact: true }).click();
  const error = exp.getByText(t(VALIDATE, 'V000012').replace('{0}', t(EXPORT, 'label.password')).replace('{1}', '8'));
  await expect(error).toBeVisible();
  await expect(page.getByText(confirmText)).toHaveCount(0);
  await expect(exp).toBeVisible();
  await shot(page, 'VF-SPT-01-03', [{ target: error, text: 'Mật khẩu 7 ký tự: lỗi ngay dưới ô, modal vẫn mở' }]);
});

interface Sample {
  provider: string;
  dbType: string;
  config: Record<string, unknown>;
}
const sampleConfigs = (): Sample[] => [
  {
    provider: 'sqlite',
    dbType: 'sqlite',
    config: { filePath: writeJson('sample.sqlite', '') },
  },
  {
    provider: 'postgres',
    dbType: 'postgresql',
    config: { host: DB_HOST, port: PG_PORT, database: DB_NAME, username: 'postgres', sslMode: 'prefer' },
  },
  {
    provider: 'mysql',
    dbType: 'mysql',
    config: { host: DB_HOST, port: 10030, database: 'app', username: 'root', sslMode: 'disable' },
  },
  {
    provider: 'mariadb',
    dbType: 'mariadb',
    config: { host: DB_HOST, port: 10031, database: 'app', username: 'root', sslMode: 'disable' },
  },
  {
    provider: 'sqlserver',
    dbType: 'sqlserver',
    config: { host: DB_HOST, port: 10033, database: 'master', username: 'sa', sslMode: 'disable' },
  },
  {
    provider: 'mongodb',
    dbType: 'mongodb',
    config: { host: DB_HOST, port: 10034, database: 'admin', username: 'root', sslMode: 'disable' },
  },
  {
    provider: 'redis',
    dbType: 'redis',
    config: { host: DB_HOST, port: 10035, database: '2', sslMode: 'disable' },
  },
];

let importedPg: DbProfile | undefined;

test('VF-SPT-02 nhập file mẫu của 7 provider bằng ImportDbProfile, tải lại app: thẻ mới đủ cấu hình trong modal Edit', async ({
  page,
}) => {
  await page.goto('/');
  const before = await profileCount(page);
  const samples = sampleConfigs();
  const names: Record<string, string> = {};

  for (const s of samples) {
    const name = `${PREFIX} ${RUN} ${s.provider}`;
    names[s.provider] = name;
    const path = writeJson(
      `${s.provider}.json`,
      dbFile({ name, color: '#d0ebff', provider: s.provider, config: s.config })
    );
    const res = await call<DbProfile>(page, 'DbHandler', 'ImportDbProfile', { path, password: '' });
    expect(res.result, `${s.provider}: ${code(res)}`).toBeTruthy();
    expect(res.body?.name).toBe(name);
    expect(code(res)).toContain('DBS004');
    if (s.provider === 'postgres') importedPg = res.body;
  }
  expect(await profileCount(page)).toBe(before + samples.length);

  await page.reload();
  await openSql(page);
  for (const s of samples) await expect(card(page, names[s.provider])).toBeVisible();
  await shot(page, 'VF-SPT-02-01', [
    { target: card(page, names.postgres), text: 'Thẻ PostgreSQL vừa nhập, chưa kết nối' },
    { target: card(page, names.redis), text: 'Thẻ Redis vừa nhập (cùng 5 thẻ khác trong danh sách)' },
  ]);

  for (const s of samples) {
    await card(page, names[s.provider]).click({ button: 'right' });
    await page.getByRole('menuitem', { name: t(NAV, 'contextMenu.edit'), exact: true }).click();
    const edit = dialog(page);
    await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.name') })).toHaveValue(names[s.provider]);
    await expect(edit.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') })).toHaveValue(
      t(MODAL, `form.dbType.${s.dbType}`)
    );
    if (s.provider === 'sqlite') {
      await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') })).toHaveValue(
        String(s.config.filePath)
      );
    } else {
      await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.host') })).toHaveValue(DB_HOST);
      await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.port') })).toHaveValue(String(s.config.port));
      await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.database'), exact: true })).toHaveValue(
        String(s.config.database)
      );
      if (s.config.username) {
        await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.username') })).toHaveValue(
          String(s.config.username)
        );
      }
    }
    if (s.provider === 'postgres') {
      await expect(edit.getByRole('textbox', { name: t(MODAL, 'form.label.database'), exact: true })).toHaveValue(
        DB_NAME
      );
      await shot(page, 'VF-SPT-02-02', [
        {
          target: edit.getByRole('textbox', { name: t(MODAL, 'form.label.host') }),
          text: 'Host, cổng, database, user khớp file',
        },
      ]);
    }
    await page.keyboard.press('Escape');
    await expect(edit).toBeHidden();
  }
});

test('VF-SPT-02 PostgreSQL đã nhập kết nối được (nhập mật khẩu ở modal Connect)', async ({ page }) => {
  test.skip(!(await tcpAvailable(DB_HOST, PG_PORT)), 'PostgreSQL của test-env (profile db) chưa chạy');
  expect(importedPg, 'cần case VF-SPT-02 trước').toBeTruthy();
  const name = importedPg?.name ?? '';
  await page.goto('/');
  await openSql(page);

  await card(page, name).dblclick();
  const connect = dialog(page);
  await expect(connect).toBeVisible();
  // File không kèm mật khẩu: thẻ nhập chưa lưu mật khẩu nên modal Connect hiện ô mật khẩu.
  await connect.locator('input[type="password"]').first().fill(DB_PASSWORD);
  await connect.getByRole('button', { name: t('common', 'button.connect'), exact: true }).click();
  await expect(connect).toBeHidden({ timeout: 30_000 });
  const connected = card(page, name).getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  await expect(
    connected.or(card(page, name).getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }))
  ).toBeVisible({
    timeout: 30_000,
  });
  await shot(page, 'VF-SPT-02-03', [{ target: card(page, name), text: 'Thẻ PostgreSQL đã nhập, đã kết nối' }]);
});

test('VF-SPT-03 ImportDbProfile từ chối file S3, file hỏng, sai mật khẩu bằng đúng mã; ImportProfile từ chối file SQL (PFE012)', async ({
  page,
}) => {
  const baseName = `${PREFIX} ${RUN} base`;
  await call(page, 'DbHandler', 'CreateDbProfile', {
    name: baseName,
    provider: 'postgres',
    config: { host: DB_HOST, port: PG_PORT, database: DB_NAME, username: 'postgres', sslMode: 'prefer' },
  });
  const before = await profileCount(page);
  const pgProfile = {
    name: `${PREFIX} ${RUN} reject`,
    provider: 'postgres',
    config: { host: DB_HOST, port: PG_PORT, username: 'u' },
  };
  // Sealed giả: mở bằng mật khẩu nào cũng hỏng (DBE032), không cần tạo qua hộp thoại Lưu của hệ điều hành.
  const fakeSealed = {
    kdf: 'pbkdf2-sha256',
    iterations: 1000,
    salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
    nonce: 'AAAAAAAAAAAAAAAA',
    data: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  };

  const s3File = writeJson('s3.json', { format: 's3browser-profile', version: 1, profile: { name: 'x' } });
  const broken = writeJson('broken.json', '{not json');
  const sealed = writeJson('sealed.json', dbFile(pgProfile, { secret: fakeSealed }));

  const cases: { file: string; password: string; expected: string }[] = [
    { file: s3File, password: '', expected: 'DBE031' },
    { file: broken, password: '', expected: 'DBE029' },
    { file: sealed, password: 'wrong-password-1', expected: 'DBE032' },
    { file: sealed, password: '', expected: 'DBE033' },
  ];
  for (const c of cases) {
    const res = await call(page, 'DbHandler', 'ImportDbProfile', { path: c.file, password: c.password });
    expect(res.result, c.expected).toBeFalsy();
    expect(code(res), c.expected).toContain(c.expected);
    expect(await profileCount(page), c.expected).toBe(before);
  }

  // File SQL nhập ở chế độ S3 → PFE012.
  const sqlFile = writeJson('sql.json', dbFile(pgProfile));
  const s3Res = await call(page, 'ProfileHandler', 'ImportProfile', { path: sqlFile, password: '' });
  expect(s3Res.result).toBeFalsy();
  expect(code(s3Res)).toContain('PFE012');

  await page.reload();
  await openSql(page);
  await expect(card(page, `${PREFIX} ${RUN} reject`)).toHaveCount(0);
  await shot(page, 'VF-SPT-03-01', [
    { target: card(page, baseName), text: 'Danh sách vẫn chỉ có thẻ cũ: không thẻ nào được thêm sau 4 lần nhập lỗi' },
  ]);
});
