// Verify sprint-21, branch SP-21/table_data_commit. Kịch bản: scenario.md cùng thư mục.
// Chạy từ frontend/: E2E_DIR=../sprints/sprint-21/verify/table_data_commit node_modules/.bin/playwright test
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
type Kind = 'postgresql' | 'mysql' | 'mariadb' | 'sqlserver' | 'mongodb';
type View = 'grid' | 'tree' | 'json';

const NAV = 'pages/sql/sqlNavbar';
const TAB = 'pages/sql/sqlTab';
const TS = 'pages/sql/tableStructure';
const MODAL = 'pages/sql/modals/dbProfileModal';
const IPC = 'messages/ipcMessage';
const CONFIRM = 'components/modals/confirmModal';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'out');
const SQLITE_FILE = join(OUT, 'data', 'tdc.sqlite');
const COMMIT_FILE = join(OUT, 'data', 'tdc_commit.sqlite');
const BIG_ROWS = 25_000; // hơn một trang 10.000 dòng của Go: tab SELECT còn giữ cursor
const PROFILE = 'VF TDC SQLite';
const COMMIT_PROFILE = 'VF TDC Commit';
const RO_PROFILE = 'VF TDC ReadOnly';
// Trước N14 lệnh ghi chờ busy_timeout 5 giây rồi lỗi; sau N14 phải xong trước mốc này.
const WRITE_LIMIT_MS = 4_500;
const FIXTURE_DB = 'e2e_tdc';
// Dữ liệu gốc của bảng people (SQLite) dạng `id:name:note` theo id.
const SEED_PEOPLE = '1:ann:NULL,2:bob:b,3:cid:c,4:dan:d';
// R11 (F23–F25): bảng ngày giờ SQLite riêng; cột 0 id, 1 d DATE, 2 dt DATETIME, 3 ts TIMESTAMP, 4 iso DATETIME, 5 note TEXT, 6 t TIME.
const DATES_FILE = join(OUT, 'data', 'tdc_dates.sqlite');
const DATES_PROFILE = 'VF TDC Dates';
const DATES_SEED = `CREATE TABLE moments (id INTEGER PRIMARY KEY, d DATE, dt DATETIME, ts TIMESTAMP, iso DATETIME, note TEXT, t TIME);
  INSERT INTO moments VALUES
    (1, '2024-01-02', '2024-01-02 03:04:05', '2024-01-02 03:04:05.123', '2024-01-02T03:04:05Z', 'n', '03:04:05'),
    (2, NULL, NULL, NULL, NULL, 'm', NULL),
    (3, 'not-a-date', 1704164645, NULL, NULL, 'u', NULL);`;

// Chỉ giá trị mặc định của test-env (test-env/db/db.env); đổi bằng biến môi trường.
const DB_HOST = process.env.E2E_DB_HOST ?? '127.0.0.1';
const DB_PASSWORD = process.env.E2E_DB_PASSWORD ?? 'S3bTest2026';
const MONGO = {
  profile: 'VF TDC MongoDB',
  container: process.env.E2E_MONGO_CONTAINER ?? 's3b-test-mongo',
  port: process.env.MONGO_PORT ?? '10034',
};

interface SqlTarget {
  id: string;
  label: string;
  kind: Exclude<Kind, 'mongodb'>;
  profile: string;
  container: string;
  port: string;
  user: string;
  /** Lệnh client chạy trong container (mật khẩu lấy từ env của container), SQL đưa vào stdin. */
  client: string;
  setup: string;
  check: string;
  database: string;
  schema: string | null;
  table: string;
  /** Giá trị mới của qty hàng id 2; MySQL/MariaDB dùng cùng giá trị khác chữ (`2.0`) để kiểm "matched" của N6; PostgreSQL và SQL Server dùng `2.0` để kiểm N6b (Q52, Q51: số nguyên dạng thập phân vào cột INT). */
  qty: string;
  /** PostgreSQL: sửa thêm ô bytea `data` hàng id 1 thành `0x0aff`. */
  bytea: boolean;
  expected: string;
}

/** Trường cần để mở tab Data của một bảng trên DB mạng. */
type TableTarget = Pick<SqlTarget, 'kind' | 'profile' | 'port' | 'user' | 'database' | 'schema' | 'table'>;

/** Lựa chọn trong hộp ngày giờ (R11): Today, ngày của tháng đang hiện, giờ/phút/giây. */
interface Choice {
  today?: boolean;
  day?: number;
  hours?: string;
  minutes?: string;
  seconds?: string;
}
type PickKind = 'date' | 'time' | 'datetime';

/** R11: bảng ngày giờ trên DB mạng, sửa hàng id 1 bằng hộp rồi Commit. */
interface DateTarget extends Omit<TableTarget, 'table'> {
  id: string;
  label: string;
  container: string;
  client: string;
  table: string;
  setup: string;
  check: string;
  /** Cột (chỉ số trong lưới), kiểu hộp mong đợi, lựa chọn, chữ ô sau OK. */
  edits: { col: number; kind: PickKind; choice: Choice; expected: string }[];
  /** Cột không phải ngày giờ: mở editor nhưng không có nút "...". */
  noPick: number[];
  expected: string;
}

const MYSQL_SETUP = `
CREATE DATABASE IF NOT EXISTS ${FIXTURE_DB};
DROP TABLE IF EXISTS ${FIXTURE_DB}.people;
CREATE TABLE ${FIXTURE_DB}.people (id INT PRIMARY KEY, name VARCHAR(30) NOT NULL UNIQUE, qty INT);
INSERT INTO ${FIXTURE_DB}.people VALUES (1, 'ann', 1), (2, 'bob', 2), (3, 'cid', 3);
`;
const MYSQL_CHECK = `SELECT GROUP_CONCAT(CONCAT_WS(':', id, name, IFNULL(qty, 'NULL')) ORDER BY id SEPARATOR ',') FROM ${FIXTURE_DB}.people;`;

const MSSQL_SETUP = `
IF DB_ID('${FIXTURE_DB}') IS NULL CREATE DATABASE ${FIXTURE_DB}
GO
USE ${FIXTURE_DB}
GO
DROP TABLE IF EXISTS dbo.people;
CREATE TABLE dbo.people (id INT PRIMARY KEY, name NVARCHAR(30) NOT NULL UNIQUE, qty INT);
INSERT INTO dbo.people VALUES (1, N'ann', 1), (2, N'bob', 2), (3, N'cid', 3);
GO
`;
const MSSQL_CHECK = `SET NOCOUNT ON; SELECT STRING_AGG(CONCAT(id, ':', name, ':', ISNULL(CAST(qty AS NVARCHAR(10)), 'NULL')), ',') WITHIN GROUP (ORDER BY id) FROM ${FIXTURE_DB}.dbo.people;`;

const PG_SETUP = `
DROP TABLE IF EXISTS public.e2e_tdc_people;
CREATE TABLE public.e2e_tdc_people (id INT PRIMARY KEY, name TEXT NOT NULL UNIQUE, qty INT, data BYTEA);
INSERT INTO public.e2e_tdc_people VALUES (1, 'ann', 1, NULL), (2, 'bob', 2, NULL), (3, 'cid', 3, NULL);
`;
const PG_CHECK = `SELECT string_agg(concat_ws(':', id, name, coalesce(qty::text, 'NULL'), coalesce(encode(data, 'hex'), '')), ',' ORDER BY id) FROM public.e2e_tdc_people;`;

const SQL_TARGETS: SqlTarget[] = [
  {
    id: 'VF-TDC-06',
    label: 'PostgreSQL',
    kind: 'postgresql',
    profile: 'VF TDC PostgreSQL',
    container: process.env.E2E_POSTGRES_CONTAINER ?? 's3b-test-postgres',
    port: process.env.POSTGRES_PORT ?? '10032',
    user: 'postgres',
    client: 'PGPASSWORD="$POSTGRES_PASSWORD" psql -h localhost -U postgres -d postgres -At -v ON_ERROR_STOP=1',
    setup: PG_SETUP,
    check: PG_CHECK,
    database: 'postgres',
    schema: 'public',
    table: 'e2e_tdc_people',
    qty: '2.0',
    bytea: true,
    expected: '1:ann2:1:0aff,2:bob:2:,10:dan:NULL:',
  },
  {
    id: 'VF-TDC-07',
    label: 'MySQL',
    kind: 'mysql',
    profile: 'VF TDC MySQL',
    container: process.env.E2E_MYSQL_CONTAINER ?? 's3b-test-mysql',
    port: process.env.MYSQL_PORT ?? '10030',
    user: 'root',
    client: 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot -N',
    setup: MYSQL_SETUP,
    check: MYSQL_CHECK,
    database: FIXTURE_DB,
    schema: null,
    table: 'people',
    qty: '2.0',
    bytea: false,
    expected: '1:ann2:1,2:bob:2,10:dan:NULL',
  },
  {
    id: 'VF-TDC-08',
    label: 'MariaDB',
    kind: 'mariadb',
    profile: 'VF TDC MariaDB',
    container: process.env.E2E_MARIADB_CONTAINER ?? 's3b-test-mariadb',
    port: process.env.MARIADB_PORT ?? '10031',
    user: 'root',
    client: 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -uroot -N',
    setup: MYSQL_SETUP,
    check: MYSQL_CHECK,
    database: FIXTURE_DB,
    schema: null,
    table: 'people',
    qty: '2.0',
    bytea: false,
    expected: '1:ann2:1,2:bob:2,10:dan:NULL',
  },
  {
    id: 'VF-TDC-09',
    label: 'SQL Server',
    kind: 'sqlserver',
    profile: 'VF TDC SQL Server',
    container: process.env.E2E_MSSQL_CONTAINER ?? 's3b-test-mssql',
    port: process.env.MSSQL_PORT ?? '10033',
    user: 'sa',
    client: '/opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -b -I -h -1',
    setup: MSSQL_SETUP,
    check: MSSQL_CHECK,
    database: FIXTURE_DB,
    schema: 'dbo',
    table: 'people',
    qty: '2.0',
    bytea: false,
    expected: '1:ann2:1,2:bob:2,10:dan:NULL',
  },
];

// MongoDB standalone (test-env): commit_docs đủ kiểu Int32/Int64/Double/Date; commit_uniq có unique index trên name.
const MONGO_SETUP = `
const d = db.getSiblingDB('${FIXTURE_DB}');
d.commit_docs.drop();
d.commit_uniq.drop();
d.commit_docs.insertMany([
  {
    _id: NumberInt(1),
    name: 'alpha',
    qty: NumberInt(5),
    big: NumberLong('9007199254740993'),
    price: 1.5,
    at: ISODate('2024-01-02T03:04:05.678Z'),
  },
  { _id: NumberInt(2), name: 'beta', qty: NumberInt(8) },
  { _id: NumberInt(3), name: 'gamma', qty: NumberInt(9) },
]);
d.commit_uniq.createIndex({ name: 1 }, { unique: true });
d.commit_uniq.insertMany([
  { _id: NumberInt(1), name: 'a' },
  { _id: NumberInt(2), name: 'b' },
  { _id: NumberInt(3), name: 'c' },
]);
print('ok');
`;
// [qty Int32 = 6, big vẫn Int64 đủ chữ số, price Double + at Date giữ kiểu, gamma đã xoá, delta mới có _id ObjectId]
const MONGO_CHECK_DOCS = `
const c = db.getSiblingDB('${FIXTURE_DB}').commit_docs;
print(JSON.stringify([
  c.countDocuments({ _id: 1, qty: { $type: 'int', $eq: 6 } }),
  c.countDocuments({ _id: 1, big: { $type: 'long' }, $expr: { $eq: [{ $toString: '$big' }, '9007199254740993'] } }),
  c.countDocuments({ _id: 1, price: { $type: 'double' }, at: { $type: 'date' } }),
  c.countDocuments({ _id: 3 }),
  c.countDocuments({ name: 'delta', _id: { $type: 'objectId' } }),
]));
`;
// [lệnh 1 đã ghi (a → a2), lệnh 2 lỗi nên b giữ nguyên]
const MONGO_CHECK_UNIQ = `
const c = db.getSiblingDB('${FIXTURE_DB}').commit_uniq;
print(JSON.stringify([c.countDocuments({ _id: 1, name: 'a2' }), c.countDocuments({ _id: 2, name: 'b' })]));
`;
// R11: at đã đổi qua hộp (Grid ngày 9, Tree giờ 10) và vẫn là Date (UTC, giữ ms).
const MONGO_CHECK_DATE = `
const c = db.getSiblingDB('${FIXTURE_DB}').commit_docs;
print(JSON.stringify([c.countDocuments({ _id: 1, at: { $type: 'date', $eq: ISODate('2024-01-09T10:04:05.678Z') } })]));
`;

/** Trường kết nối của hồ sơ DB mạng dùng chung với VF-TDC-06..09. */
function baseOf(kind: SqlTarget['kind']) {
  const s = SQL_TARGETS.find(x => x.kind === kind);
  if (!s) throw new Error(`thiếu SQL_TARGETS ${kind}`);
  const { profile, container, port, user, client, database, schema } = s;
  return { kind, profile, container, port, user, client, database, schema };
}

const MYSQL_DATES_SETUP = `
CREATE DATABASE IF NOT EXISTS ${FIXTURE_DB};
DROP TABLE IF EXISTS ${FIXTURE_DB}.dates;
CREATE TABLE ${FIXTURE_DB}.dates (id INT PRIMARY KEY, d DATE, t TIME, dt DATETIME, ts TIMESTAMP NULL, y YEAR);
INSERT INTO ${FIXTURE_DB}.dates VALUES (1, '2024-01-02', '03:04:05', '2024-01-02 03:04:05', '2024-01-02 03:04:05', 2024);
`;
const MYSQL_DATES_EDITS: DateTarget['edits'] = [
  { col: 1, kind: 'date', choice: { day: 9 }, expected: '2024-01-09' },
  { col: 2, kind: 'time', choice: { hours: '11' }, expected: '11:04:05' },
  { col: 3, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05' },
  { col: 4, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05' },
];
const MYSQL_DATES_CHECK = `SELECT CONCAT_WS('|', d, t, dt, ts) FROM ${FIXTURE_DB}.dates WHERE id = 1;`;
const MYSQL_DATES_EXPECTED = '2024-01-09|11:04:05|2024-01-09 03:04:05|2024-01-09 03:04:05';

const DATE_TARGETS: DateTarget[] = [
  {
    ...baseOf('postgresql'),
    id: 'VF-TDC-14',
    label: 'PostgreSQL',
    table: 'e2e_tdc_dates',
    setup: `
DROP TABLE IF EXISTS public.e2e_tdc_dates;
CREATE TABLE public.e2e_tdc_dates (id INT PRIMARY KEY, d DATE, t TIME, tz TIMETZ, ts TIMESTAMP, tstz TIMESTAMPTZ);
INSERT INTO public.e2e_tdc_dates VALUES (1, '2024-01-02', '03:04:05', '03:04:05+07', '2024-01-02 03:04:05.5', '2024-01-02 03:04:05+00');
`,
    check: `SELECT concat_ws('|', d, t, tz, ts, to_char(tstz AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')) FROM public.e2e_tdc_dates WHERE id = 1;`,
    edits: [
      { col: 1, kind: 'date', choice: { day: 9 }, expected: '2024-01-09' },
      { col: 2, kind: 'time', choice: { hours: '11' }, expected: '11:04:05' },
      { col: 3, kind: 'time', choice: { hours: '11' }, expected: '11:04:05+07' },
      { col: 4, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05.5' },
      { col: 5, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05+00' },
    ],
    noPick: [0],
    expected: '2024-01-09|11:04:05|11:04:05+07|2024-01-09 03:04:05.5|2024-01-09 03:04:05',
  },
  {
    ...baseOf('mysql'),
    id: 'VF-TDC-15',
    label: 'MySQL',
    table: 'dates',
    setup: MYSQL_DATES_SETUP,
    check: MYSQL_DATES_CHECK,
    edits: MYSQL_DATES_EDITS,
    noPick: [0, 5],
    expected: MYSQL_DATES_EXPECTED,
  },
  {
    ...baseOf('mariadb'),
    id: 'VF-TDC-16',
    label: 'MariaDB',
    table: 'dates',
    setup: MYSQL_DATES_SETUP,
    check: MYSQL_DATES_CHECK,
    edits: MYSQL_DATES_EDITS,
    noPick: [0, 5],
    expected: MYSQL_DATES_EXPECTED,
  },
  {
    ...baseOf('sqlserver'),
    id: 'VF-TDC-17',
    label: 'SQL Server',
    table: 'dates',
    setup: `
IF DB_ID('${FIXTURE_DB}') IS NULL CREATE DATABASE ${FIXTURE_DB}
GO
USE ${FIXTURE_DB}
GO
DROP TABLE IF EXISTS dbo.dates;
CREATE TABLE dbo.dates (id INT PRIMARY KEY, d DATE, t TIME(0), dt DATETIME, sdt SMALLDATETIME, dt2 DATETIME2(3), dto DATETIMEOFFSET(0));
INSERT INTO dbo.dates VALUES (1, '2024-01-02', '03:04:05', '2024-01-02 03:04:05.123', '2024-01-02 03:04:00', '2024-01-02 03:04:05.123', '2024-01-02 03:04:05 +07:00');
GO
`,
    check: `SET NOCOUNT ON; SELECT CONCAT_WS('|', CONVERT(varchar(10), d, 23), CONVERT(varchar(8), t, 108), CONVERT(varchar(23), dt, 121), CONVERT(varchar(19), sdt, 120), CONVERT(varchar(23), dt2, 121), CONVERT(varchar(19), dto, 120) + ' ' + DATENAME(TZOFFSET, dto)) FROM ${FIXTURE_DB}.dbo.dates WHERE id = 1;`,
    edits: [
      { col: 1, kind: 'date', choice: { day: 9 }, expected: '2024-01-09' },
      { col: 2, kind: 'time', choice: { hours: '11' }, expected: '11:04:05' },
      { col: 3, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05.123' },
      { col: 4, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:00' },
      { col: 5, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05.123' },
      { col: 6, kind: 'datetime', choice: { day: 9 }, expected: '2024-01-09 03:04:05 +07:00' },
    ],
    noPick: [0],
    expected:
      '2024-01-09|11:04:05|2024-01-09 03:04:05.123|2024-01-09 03:04:00|2024-01-09 03:04:05.123|2024-01-09 03:04:05 +07:00',
  },
];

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

const dockerSql = (target: Pick<SqlTarget, 'container' | 'client'>, sql: string) =>
  docker(['exec', '-i', target.container, 'sh', '-c', target.client], sql);
const mongosh = (script: string) =>
  docker([
    'exec',
    MONGO.container,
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
/** Dòng cuối khác rỗng của stdout. */
const lastLine = (out: string | null) => (out ?? '').trim().split(/\r?\n/).pop()?.trim() ?? '';

/** Tạo lại bảng của DB mạng; trả lý do BLOCKED khi container không sẵn sàng hoặc lệnh lỗi. */
function prepareSql(target: Pick<SqlTarget, 'container' | 'client' | 'setup'>): string | null {
  const down = health(target.container);
  if (down) return down;
  const r = dockerSql(target, target.setup);
  return r.status === 0 ? null : `BLOCKED: tạo bảng trên ${target.container} lỗi: ${r.stderr || r.stdout}`;
}

function prepareMongo(): string | null {
  const down = health(MONGO.container);
  if (down) return down;
  const r = mongosh(MONGO_SETUP);
  return r.status === 0 ? null : `BLOCKED: tạo collection trên ${MONGO.container} lỗi: ${r.stderr || r.stdout}`;
}

/** Bảng people của file SQLite Commit dạng `id:name:note` theo id (đọc từ tiến trình khác, file đang WAL). */
function readPeople(): string {
  const db = new DatabaseSync(COMMIT_FILE, { readOnly: true });
  try {
    const row = db
      .prepare(
        "SELECT group_concat(id || ':' || name || ':' || ifnull(note, 'NULL'), ',') AS v FROM (SELECT * FROM people ORDER BY id)"
      )
      .get() as { v: string };
    return row.v;
  } finally {
    db.close();
  }
}

/** Bảng moments (R11) dạng `[id, d, dt, ts, iso]` theo id. */
function readMoments(): unknown[][] {
  const db = new DatabaseSync(DATES_FILE, { readOnly: true });
  try {
    const row = db
      .prepare('SELECT json_group_array(json_array(id, d, dt, ts, iso)) AS v FROM (SELECT * FROM moments ORDER BY id)')
      .get() as { v: string };
    return JSON.parse(row.v) as unknown[][];
  } finally {
    db.close();
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0');
/** Ngày hiện tại theo giờ máy dạng `YYYY-MM-DD` (app server mode chạy cùng máy với spec). */
const localDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const shot = (page: Page, id: string, notes: Note[]) => annotatedShot(page, join(OUT, `${id}.png`), notes);
const card = (page: Page, name: string) => page.locator('.mantine-Card-root[data-profile-key]', { hasText: name });
const button = (scope: Page | Locator, ns: string, key: string) =>
  scope.getByRole('button', { name: t(ns, key), exact: true });
const menuItem = (page: Page, key: string) =>
  page.getByRole('menuitem', { name: t(NAV, `contextMenu.${key}`), exact: true });
const treeToggle = (page: Page, name: string) =>
  card(page, name)
    .getByRole('button', { name: t(NAV, 'tree.expand'), exact: true })
    .or(card(page, name).getByRole('button', { name: t(NAV, 'tree.collapse'), exact: true }));
const dbRow = (page: Page, pid: string, db: string) =>
  page.locator(`[data-profile-key="${pid}"][data-database="${db}"]`);
const treeRows = (page: Page, text: RegExp) => page.locator('div[class*="_row_"]').filter({ hasText: text });
const DIMMED = 'var(--mantine-color-dimmed)';
const READY = 'var(--mantine-color-violet-6)';
const strokes = (row: Locator) =>
  row.locator('svg').evaluateAll(svgs => svgs.map(svg => svg.getAttribute('stroke') ?? ''));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const loaded = (n: number) => t(TS, 'loadedRows', { total: n.toLocaleString('en-US') });
const changedRows = (scope: Locator, total: number) =>
  scope.getByText(t(TS, 'edit.changedRows', { total }), { exact: true });
const commitButton = (data: Locator) => button(data, TS, 'edit.commit');
const confirmDialog = (page: Page, total: number, count: number) =>
  page.getByRole('dialog').filter({ hasText: t(CONFIRM, 'confirmCode.C000018', { total, count }) });
/** Đầu thông báo lỗi Commit (DBE024/25/26) tới phần đầu của khoá dòng, ví dụ `Cannot update row [id=2]`. */
const failPrefix = (code: string, keyStart: string) => t(IPC, `db.${code}`).split('{key}')[0] + keyStart;

/** Toast bị ẩn bằng CSS (`hideToasts`) nhưng vẫn nằm trong DOM của sonner: kiểm chữ trong khung toast. */
async function expectToast(page: Page, text: string) {
  await expect(page.locator('[data-sonner-toaster]')).toContainText(text, { timeout: 30_000 });
}

/** Hàng ảo đầu tiên sau `row` có chữ đúng bằng `text`, trả về div nội dung của hàng đó. */
const after = (row: Locator, text: string) =>
  row
    .locator('xpath=..')
    .locator('xpath=following-sibling::div')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first()
    .locator('xpath=./div')
    .first();

async function expandTo(row: Locator, child: string) {
  await expect(row).toBeVisible();
  if (!(await after(row, child).isVisible())) await row.dblclick();
  await expect(after(row, child)).toBeVisible({ timeout: 15_000 });
}

async function setSize(page: Page, size: 'small' | 'medium' | 'large') {
  await callBackend(page, 'SettingHandler', 'SaveSettings', { ...DEFAULT_SETTINGS, size });
  await page.reload();
}

async function waitProfiles(page: Page) {
  await switchMode(page, 'sql');
  await expect(
    page
      .locator('.mantine-Card-root[data-profile-key]')
      .or(page.getByText(t(NAV, 'profile.empty')))
      .first()
  ).toBeVisible();
}

async function openCreateModal(page: Page) {
  await button(page, NAV, 'tooltip.createProfile').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: t(MODAL, 'form.label.dbType') }).click();
  return dialog;
}

async function createSqliteProfile(page: Page, name: string, file: string, readOnly = false) {
  const dialog = await openCreateModal(page);
  await page.getByRole('option', { name: t(MODAL, 'form.dbType.sqlite'), exact: true }).click();
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
  await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.filePath') }).fill(file);
  // Mantine Switch: input role=switch, tên truy cập gồm cả mô tả nên khớp chuỗi con; timeout để không treo cả case.
  if (readOnly) await dialog.getByRole('switch', { name: t(MODAL, 'form.label.readOnly') }).check({ timeout: 10_000 });
  await button(dialog, MODAL, 'form.button.create').click();
  await expect(dialog).toBeHidden();
}

/** Tạo hồ sơ mạng nếu chưa có (database để trống). */
async function ensureNetworkProfile(page: Page, kind: Kind, name: string, port: string, user: string) {
  if ((await card(page, name).count()) === 0) {
    const dialog = await openCreateModal(page);
    await page.getByRole('option', { name: t(MODAL, `form.dbType.${kind}`), exact: true }).click();
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.name') }).fill(name);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.host') }).fill(DB_HOST);
    await dialog.getByRole('textbox', { name: t(MODAL, 'form.label.port') }).fill(port);
    const userLabel = kind === 'mongodb' ? 'form.label.usernameOptional' : 'form.label.username';
    await dialog.getByRole('textbox', { name: t(MODAL, userLabel) }).fill(user);
    await dialog.locator('input[type="password"]').fill(DB_PASSWORD);
    await button(dialog, MODAL, 'form.button.create').click();
    await expect(dialog).toBeHidden();
  }
  await expect(card(page, name)).toBeVisible();
}

/** Kết nối hồ sơ (double-click card) và chờ nút mở/đóng cây xuất hiện. */
async function connect(page: Page, name: string) {
  await card(page, name).dblclick();
  await expect(treeToggle(page, name)).toBeVisible({ timeout: 30_000 });
}

/** Kết nối (nếu chưa) và mở cây của hồ sơ; trả về profile key. */
async function openTree(page: Page, name: string) {
  const c = card(page, name);
  if ((await treeToggle(page, name).count()) === 0) await connect(page, name);
  const expand = c.getByRole('button', { name: t(NAV, 'tree.expand'), exact: true });
  if (await expand.isVisible()) await expand.click();
  const pid = await c.getAttribute('data-profile-key');
  if (!pid) throw new Error(`card ${name} không có data-profile-key`);
  return pid;
}

async function openDb(page: Page, pid: string, db: string) {
  const row = dbRow(page, pid, db);
  await expect(row).toBeVisible({ timeout: 30_000 });
  if ((await strokes(row)).includes(DIMMED)) await row.dblclick();
  await expect.poll(() => strokes(row), { timeout: 30_000 }).toContain(READY);
  return row;
}

/** Mở tab Data của object `name` trong nhóm `groupRow` (chờ `Loaded rows: <first>`); trả về panel Data. */
async function openData(page: Page, groupRow: Locator, name: string, first: number) {
  await expandTo(groupRow, name);
  await after(groupRow, name).dblclick();
  const data = page.getByRole('tabpanel', { name: t(TS, 'tab.data'), exact: true }).filter({ visible: true });
  await expect(data.getByText(loaded(first))).toBeVisible({ timeout: 30_000 });
  return data;
}

/** Tab SQL mới: chọn hồ sơ, gõ lệnh; trả về nút Execute (chưa bấm) để đo thời gian từ lúc bấm. */
async function prepareTab(page: Page, profile: string, text: string) {
  await button(page, 'common', 'tab.add').click();
  await page.locator('[aria-haspopup="listbox"]:visible').first().click();
  await page.getByRole('option').filter({ hasText: profile }).first().click();
  const editor = page.locator('.cm-content').filter({ visible: true }).first();
  await editor.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
  return button(page, TAB, 'tooltip.execute');
}

/**
 * Mở menu chuột phải và chờ menu hiện (mục Delete luôn có) rồi mới hỏi mục Disconnect.
 * `isVisible()` không chờ, gọi ngay sau right-click sẽ trả false khi menu chưa kịp render.
 */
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

/** Chọn các hàng bằng cột số dòng (Ctrl để chọn thêm). */
async function selectRows(data: Locator, rows: number[]) {
  for (const [i, row] of rows.entries()) {
    await cell(data, row, -1).click(i === 0 ? {} : { modifiers: ['Control'] });
  }
}

/** Add row rồi đóng ô sửa tự mở; dòng mới ở hàng 0 của lưới. */
async function addRow(page: Page, data: Locator) {
  await button(data, TS, 'edit.addRow').click();
  await page.keyboard.press('Escape');
}

/** Xoá hồ sơ Commit/ReadOnly, tạo lại file SQLite bảng people 4 dòng, tạo hồ sơ, mở tab Data của people. */
async function freshCommitTable(page: Page, name: string, readOnly = false) {
  await waitProfiles(page);
  await hideToasts(page);
  for (const old of [COMMIT_PROFILE, RO_PROFILE]) await deleteProfile(page, old);
  for (const suffix of ['', '-wal', '-shm']) rmSync(COMMIT_FILE + suffix, { force: true });
  const seed = new DatabaseSync(COMMIT_FILE);
  seed.exec(`CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, note TEXT);
    INSERT INTO people VALUES (1, 'ann', NULL), (2, 'bob', 'b'), (3, 'cid', 'c'), (4, 'dan', 'd');`);
  seed.close();
  await createSqliteProfile(page, name, COMMIT_FILE, readOnly);
  await openTree(page, name);
  const main = treeRows(page, /^main$/).first();
  return openData(page, after(main, t(NAV, 'tree.tables')), 'people', 4);
}

/** Mở tab Data của bảng trên DB mạng; `rows` là số dòng của trang đầu (chờ `Loaded rows`). */
async function openNetworkTable(page: Page, target: TableTarget, rows = 3) {
  await ensureNetworkProfile(page, target.kind, target.profile, target.port, target.user);
  const pid = await openTree(page, target.profile);
  const db = await openDb(page, pid, target.database);
  let group = after(db, t(NAV, 'tree.tables'));
  if (target.schema) {
    const schema = after(db, target.schema);
    await expandTo(schema, t(NAV, 'tree.tables'));
    group = after(schema, t(NAV, 'tree.tables'));
  }
  return openData(page, group, target.table, rows);
}

async function openMongoCollection(page: Page, name: string) {
  await ensureNetworkProfile(page, 'mongodb', MONGO.profile, MONGO.port, 'root');
  const pid = await openTree(page, MONGO.profile);
  const db = await openDb(page, pid, FIXTURE_DB);
  return openData(page, after(db, t(NAV, 'tree.collections')), name, 3);
}

// Chế độ xem MongoDB (R10, plan/mongo_redis_connect.md F20–F22).
const mongoView = (scope: Locator, kind: View) =>
  scope.locator(`[data-mongo-view="${kind}"]`).filter({ visible: true }).first();
const viewSwitch = (scope: Locator) => scope.locator('[data-mongo-switch]').filter({ visible: true }).first();

async function switchView(scope: Locator, kind: View) {
  await viewSwitch(scope)
    .getByText(t(TS, `mongo.view.${kind}`), { exact: true })
    .click();
  await expect(viewSwitch(scope).getByRole('radio', { name: t(TS, `mongo.view.${kind}`), exact: true })).toBeChecked();
  await expect(mongoView(scope, kind)).toBeVisible();
}

const gridRow = (grid: Locator, row: number) => grid.locator(`[data-row="${row}"]`);
const gridCell = (grid: Locator, row: number, path: string) => gridRow(grid, row).locator(`[data-path="${path}"]`);
const treeItem = (tree: Locator, doc: number, path: string) =>
  tree.locator(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);

async function editMongoCell(page: Page, grid: Locator, row: number, path: string, value: string) {
  const target = gridCell(grid, row, path);
  await target.dblclick();
  await grid.locator('input').fill(value);
  await page.keyboard.press('Enter');
  await expect(target).toHaveText(value);
}

async function openNode(item: Locator) {
  if ((await item.getAttribute('aria-expanded')) !== 'true') await item.locator('[data-toggle]').click();
  await expect(item).toHaveAttribute('aria-expanded', 'true');
}

// Hộp chọn ngày giờ (R11, plan/table_data_commit.md F23–F25): nút "..." có aria-label `edit.pickDateTime`,
// hộp là dialog `[data-date-time-picker]`, ô giờ có label `picker.hours|minutes|seconds`.
const pickButton = (scope: Locator) => scope.getByRole('button', { name: t(TS, 'edit.pickDateTime'), exact: true });
const pickerDialog = (page: Page) => page.getByRole('dialog').and(page.locator('[data-date-time-picker]'));
const timeBox = (dialog: Locator, part: 'hours' | 'minutes' | 'seconds') =>
  dialog.getByLabel(t(TS, `picker.${part}`), { exact: true });

/** Bấm nút "..." của ô đang sửa `editing`, chờ hộp hiện. */
async function openPicker(page: Page, editing: Locator) {
  await expect(pickButton(editing)).toBeVisible();
  await pickButton(editing).click();
  const dialog = pickerDialog(page);
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Hộp chỉ lịch (date), chỉ giờ (time) hoặc cả hai (datetime). */
async function expectKind(dialog: Locator, kind: PickKind) {
  await expect(dialog.getByRole('table')).toHaveCount(kind === 'time' ? 0 : 1);
  await expect(timeBox(dialog, 'hours')).toHaveCount(kind === 'date' ? 0 : 1);
}

/**
 * Nút ngày của tháng đang hiện trong lịch Mantine. Tên truy cập của nút là ngày đầy đủ theo locale
 * ("15 January 2024"), nên khớp chữ hiển thị (chỉ số ngày) và bỏ ngày tháng kề (`data-outside`) hoặc ẩn.
 */
const dayButton = (dialog: Locator, day: number) =>
  dialog
    .getByRole('table')
    .locator('button:not([data-outside]):not([data-hidden])')
    .filter({ hasText: new RegExp(`^${day}$`) });

/** Chọn trong hộp rồi OK. Ngày chỉ dùng 7–24 cho chắc, ngày tháng kề đã bị loại ở `dayButton`. */
async function choose(dialog: Locator, choice: Choice) {
  if (choice.today) await button(dialog, TS, 'picker.today').click();
  if (choice.day !== undefined) {
    const day = dayButton(dialog, choice.day);
    await expect(day).toHaveCount(1);
    await day.click();
    await expect(day).toHaveAttribute('data-selected', 'true');
  }
  for (const part of ['hours', 'minutes', 'seconds'] as const) {
    const value = choice[part];
    if (value === undefined) continue;
    await timeBox(dialog, part).fill(value);
    await expect(timeBox(dialog, part)).toHaveValue(value);
  }
  // Bấm tiêu đề để đóng dropdown giờ (có thể che footer) mà không gửi Esc tới modal.
  await dialog.getByRole('heading').first().click();
  await button(dialog, 'common', 'button.OK').click();
  await expect(dialog).toBeHidden();
}

/** Double-click ô lưới SQL, chọn trong hộp, OK; ô hiện `expected`. */
async function pickCell(
  page: Page,
  data: Locator,
  row: number,
  col: number,
  choice: Choice,
  expected: string | RegExp
) {
  await cell(data, row, col).dblclick();
  await choose(await openPicker(page, data.locator('[data-editing]')), choice);
  await expect(cell(data, row, col)).toHaveText(expected);
}

/** Ô mở được editor nhưng không có nút "..."; Esc đóng không lưu. */
async function expectNoPick(page: Page, data: Locator, row: number, col: number) {
  await cell(data, row, col).dblclick();
  const editing = data.locator('[data-editing]');
  await expect(editing.locator('input')).toBeVisible();
  await expect(pickButton(editing)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(editing).toHaveCount(0);
}

/** Xoá hồ sơ Dates, tạo lại `tdc_dates.sqlite` (bảng moments 3 dòng), tạo hồ sơ, mở tab Data của moments. */
async function freshDatesTable(page: Page) {
  await waitProfiles(page);
  await hideToasts(page);
  await deleteProfile(page, DATES_PROFILE);
  for (const suffix of ['', '-wal', '-shm']) rmSync(DATES_FILE + suffix, { force: true });
  const seed = new DatabaseSync(DATES_FILE);
  seed.exec(DATES_SEED);
  seed.close();
  await createSqliteProfile(page, DATES_PROFILE, DATES_FILE);
  await openTree(page, DATES_PROFILE);
  const main = treeRows(page, /^main$/).first();
  return openData(page, after(main, t(NAV, 'tree.tables')), 'moments', 3);
}

test.beforeAll(() => mkdirSync(join(OUT, 'data'), { recursive: true }));

test.describe('SQLite WAL (N14, rủi ro #20)', () => {
  test('VF-TDC-01 tab SQL giữ cursor 25.000 dòng, UPDATE ở tab khác xong ngay, không database is locked', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await waitProfiles(page);
    await deleteProfile(page, PROFILE);
    for (const suffix of ['', '-wal', '-shm']) rmSync(SQLITE_FILE + suffix, { force: true });
    const seed = new DatabaseSync(SQLITE_FILE);
    seed.exec(`CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT);
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${BIG_ROWS})
      INSERT INTO items SELECT i, 'item-' || i FROM n;`);
    seed.close();
    await hideToasts(page);
    await createSqliteProfile(page, PROFILE, SQLITE_FILE);
    await connect(page, PROFILE);

    // Tab 1: kết quả lớn hơn một trang nên connection của tab giữ read transaction.
    await (await prepareTab(page, PROFILE, 'SELECT id, name FROM items ORDER BY id')).click();
    const first = page.locator('[data-row="0"]').filter({ visible: true }).first();
    await expect(first).toContainText('item-1', { timeout: 30_000 });

    // Tab 2: lệnh ghi trên connection khác cùng file.
    const execute = await prepareTab(page, PROFILE, "UPDATE items SET name = 'changed-' || id WHERE id <= 5");
    const started = Date.now();
    await execute.click();
    const affectedText = t(TAB, 'message.rowsAffected', { n: 5 });
    const messages = page.getByRole('tab', { name: t(TAB, 'result.messages'), exact: true });
    await expect(messages.or(page.getByText(affectedText)).first()).toBeVisible({ timeout: WRITE_LIMIT_MS });
    const elapsed = Date.now() - started;
    if (await messages.isVisible()) await messages.click();
    const affected = page.getByText(affectedText).first();
    await expect(affected).toBeVisible();
    expect(elapsed).toBeLessThan(WRITE_LIMIT_MS);
    await expect(page.getByText(/database is locked/i)).toHaveCount(0);
    await shot(page, 'VF-TDC-01', [
      { target: affected, text: `1. UPDATE ở tab 2 xong sau ${elapsed} ms, tab 1 vẫn giữ cursor` },
    ]);

    // Ngắt mọi connection: SQLite checkpoint và xoá -wal; file đã ở WAL, dữ liệu đã ghi.
    await deleteProfile(page, PROFILE);
    await expect.poll(() => existsSync(`${SQLITE_FILE}-wal`), { timeout: 15_000 }).toBe(false);
    const check = new DatabaseSync(SQLITE_FILE);
    const mode = check.prepare('PRAGMA journal_mode').get() as { journal_mode: string };
    const row = check.prepare('SELECT name FROM items WHERE id = 1').get() as { name: string };
    check.close();
    expect(mode.journal_mode).toBe('wal');
    expect(row.name).toBe('changed-1');
  });
});

test.describe('Commit SQLite (N5, B4, F8)', () => {
  test.describe.configure({ mode: 'serial' });

  test('VF-TDC-02 sửa 2 ô + thêm 1 dòng → Commit không hỏi, toast, nạp lại, Changed rows 0', async ({ page }) => {
    test.setTimeout(120_000);
    const data = await freshCommitTable(page, COMMIT_PROFILE);
    await editCell(data, 0, 1, 'ann2');
    await editCell(data, 1, 2, 'b2');
    await addRow(page, data);
    await editCell(data, 0, 0, '10');
    await editCell(data, 0, 1, 'eve');
    await expect(changedRows(data, 3)).toBeVisible();
    await shot(page, 'VF-TDC-02', [
      { target: cell(data, 0, 1), text: '1. Thêm dòng 10/eve, sửa name hàng 1 và note hàng 2' },
      { target: changedRows(data, 3), text: '2. Changed rows: 3, rồi bấm Commit', place: 'bottom' },
    ]);

    await commitButton(data).click();
    await expectToast(page, t(IPC, 'db.DBS001', { count: 3 }));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(data.getByText(loaded(5))).toBeVisible();
    await expect(cell(data, 0, 1)).toHaveText('ann2');
    await shot(page, 'VF-TDC-02-done', [
      { target: changedRows(data, 0), text: '1. Không hỏi; Commit xong lưới nạp lại, Changed rows: 0' },
      { target: data.getByText(loaded(5)), text: '2. Loaded rows: 5 (thêm dòng eve)', place: 'bottom' },
    ]);
    expect(readPeople()).toBe('1:ann2:NULL,2:bob:b2,3:cid:c,4:dan:d,10:eve:NULL');
    await deleteProfile(page, COMMIT_PROFILE);
  });

  test('VF-TDC-03 xoá 2 dòng → hỏi kèm số dòng; Cancel không ghi, OK thì xoá', async ({ page }) => {
    test.setTimeout(120_000);
    const data = await freshCommitTable(page, COMMIT_PROFILE);
    await selectRows(data, [2, 3]);
    await button(data, TS, 'edit.deleteRow').click();
    await expect(changedRows(data, 2)).toBeVisible();
    await commitButton(data).click();
    const ask = confirmDialog(page, 2, 2);
    await expect(ask).toBeVisible();
    await shot(page, 'VF-TDC-03', [
      { target: ask, text: '1. Có xoá: hỏi "Commit 2 change(s)? 2 row(s) will be deleted."' },
    ]);

    await button(ask, 'common', 'button.cancel').click();
    await expect(ask).toBeHidden();
    await expect(changedRows(data, 2)).toBeVisible();
    expect(readPeople()).toBe(SEED_PEOPLE);

    await commitButton(data).click();
    await button(confirmDialog(page, 2, 2), 'common', 'button.OK').click();
    await expectToast(page, t(IPC, 'db.DBS001', { count: 2 }));
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(data.getByText(loaded(2))).toBeVisible();
    await shot(page, 'VF-TDC-03-done', [
      { target: data.getByText(loaded(2)), text: '1. OK: xoá cid, dan; lưới còn 2 dòng' },
    ]);
    expect(readPeople()).toBe('1:ann:NULL,2:bob:b');
    await deleteProfile(page, COMMIT_PROFILE);
  });

  test('VF-TDC-04 câu thứ 2 vi phạm UNIQUE → toast DBE024 có khoá dòng, thay đổi giữ nguyên, DB không đổi', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const data = await freshCommitTable(page, COMMIT_PROFILE);
    await editCell(data, 0, 1, 'zed');
    await editCell(data, 1, 1, 'cid');
    await expect(changedRows(data, 2)).toBeVisible();
    await commitButton(data).click();
    await expectToast(page, failPrefix('DBE024', 'id=2]'));
    await expect(page.locator('[data-sonner-toaster]')).toContainText(/UNIQUE/i);
    await expect(changedRows(data, 2)).toBeVisible();
    await expect(cell(data, 0, 1)).toHaveText('zed');
    await expect(commitButton(data)).toBeEnabled();
    await shot(page, 'VF-TDC-04', [
      { target: cell(data, 1, 1), text: '1. name hàng id=2 trùng cid: Commit báo DBE024 [id=2]' },
      { target: changedRows(data, 2), text: '2. Thay đổi giữ nguyên, Commit bật lại', place: 'bottom' },
    ]);
    expect(readPeople()).toBe(SEED_PEOPLE);
    await button(data, TS, 'edit.rollback').click();
    await expect(changedRows(data, 0)).toBeVisible();
    await deleteProfile(page, COMMIT_PROFILE);
  });

  test('VF-TDC-05 hồ sơ SQLite read-only: Commit khoá, tooltip edit.commitReadOnly ở 3 cỡ giao diện', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    try {
      for (const size of ['small', 'medium', 'large'] as const) {
        await setSize(page, size);
        const data = await freshCommitTable(page, RO_PROFILE, true);
        await editCell(data, 0, 1, 'ann2');
        await expect(changedRows(data, 1)).toBeVisible();
        const commit = commitButton(data);
        await expect(commit).toBeDisabled();
        await commit.hover({ force: true });
        const tip = page.getByRole('tooltip').filter({ hasText: t(TS, 'edit.commitReadOnly') });
        await expect(tip).toBeVisible();
        const box = await tip.boundingBox();
        const view = page.viewportSize();
        if (!box || !view) throw new Error('không đo được tooltip');
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(view.width);
        await shot(page, `VF-TDC-05-${size}`, [
          { target: tip, text: `1. Cỡ ${size}: read-only, Commit khoá, tooltip "The profile is read-only."` },
        ]);
        await button(data, TS, 'edit.rollback').click();
        await expect(changedRows(data, 0)).toBeVisible();
        await deleteProfile(page, RO_PROFILE);
      }
    } finally {
      await setSize(page, 'medium');
    }
    expect(readPeople()).toBe(SEED_PEOPLE);
  });
});

test.describe('Commit DB mạng (N5, N6, B4, F8)', () => {
  for (const target of SQL_TARGETS) {
    test(`${target.id} ${target.label}: sửa 2 dòng, xoá 1, thêm 1 → hỏi, Commit, dữ liệu trên server đúng`, async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await waitProfiles(page);
      await hideToasts(page);
      // Xoá hồ sơ cũ trước (ngắt connection còn giữ bảng) rồi mới tạo lại bảng.
      await deleteProfile(page, target.profile);
      const blocked = prepareSql(target);
      test.skip(blocked !== null, blocked ?? '');

      const data = await openNetworkTable(page, target);
      await editCell(data, 0, 1, 'ann2');
      if (target.bytea) await editCell(data, 0, 3, '0x0aff');
      await editCell(data, 1, 2, target.qty);
      await selectRows(data, [2]);
      await button(data, TS, 'edit.deleteRow').click();
      await addRow(page, data);
      await editCell(data, 0, 0, '10');
      await editCell(data, 0, 1, 'dan');
      await expect(changedRows(data, 4)).toBeVisible();
      await commitButton(data).click();
      const ask = confirmDialog(page, 4, 1);
      await expect(ask).toBeVisible();
      await shot(page, target.id, [
        { target: ask, text: '1. Sửa id 1, 2; xoá id 3; thêm id 10 → Commit hỏi 4 thay đổi, 1 dòng xoá' },
      ]);

      await button(ask, 'common', 'button.OK').click();
      await expectToast(page, t(IPC, 'db.DBS001', { count: 4 }));
      await expect(changedRows(data, 0)).toBeVisible();
      await expect(data.getByText(loaded(3))).toBeVisible();
      await shot(page, `${target.id}-done`, [
        { target: changedRows(data, 0), text: `1. ${target.label}: Commit xong, lưới nạp lại, Changed rows: 0` },
      ]);
      expect(lastLine(dockerSql(target, target.check).stdout)).toBe(target.expected);
      await deleteProfile(page, target.profile);
    });
  }
});

test.describe('Commit MongoDB standalone (N7, B4, F9)', () => {
  test.describe.configure({ mode: 'serial' });

  test('VF-TDC-10 Grid sửa qty, xoá 1, Tree thêm document → hỏi, Commit, giữ kiểu BSON', async ({ page }) => {
    test.setTimeout(180_000);
    await waitProfiles(page);
    await hideToasts(page);
    await deleteProfile(page, MONGO.profile);
    const blocked = prepareMongo();
    test.skip(blocked !== null, blocked ?? '');

    const data = await openMongoCollection(page, 'commit_docs');
    const grid = mongoView(data, 'grid');
    await editMongoCell(page, grid, 0, 'qty', '6');
    await gridRow(grid, 2).locator('[data-col="-1"]').click();
    await button(data, TS, 'edit.deleteRow').click();
    await button(data, TS, 'edit.addRow').click();
    await page.keyboard.press('Escape');
    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    await openNode(treeItem(tree, 0, ''));
    await tree.locator('[data-add-field][data-doc="0"][data-path=""]').click();
    const form = tree.locator('[data-add-form]');
    const nameBox = form.getByRole('textbox', { name: t(TS, 'mongo.fieldName'), exact: true });
    await nameBox.fill('name');
    const valueBox = form.getByRole('textbox', { name: t(TS, 'mongo.fieldValue'), exact: true });
    await valueBox.fill('delta');
    await valueBox.press('Enter');
    await expect(form).toHaveCount(0);
    await expect(changedRows(data, 3)).toBeVisible();

    await commitButton(data).click();
    const ask = confirmDialog(page, 3, 1);
    await expect(ask).toBeVisible();
    await shot(page, 'VF-TDC-10', [
      { target: ask, text: '1. qty 5 → 6, xoá gamma, thêm document delta → Commit hỏi 3 thay đổi, 1 xoá' },
    ]);
    await button(ask, 'common', 'button.OK').click();
    await expectToast(page, t(IPC, 'db.DBS001', { count: 3 }));
    await expect(changedRows(data, 0)).toBeVisible();
    await expect(data.getByText(loaded(3))).toBeVisible();
    await expect(gridCell(mongoView(data, 'grid'), 0, 'qty')).toHaveText('6');

    await switchView(data, 'tree');
    const reloaded = mongoView(data, 'tree');
    await openNode(treeItem(reloaded, 0, ''));
    const qtyType = treeItem(reloaded, 0, 'qty').locator('[data-type]');
    await expect(qtyType).toHaveText('Int32');
    await expect(treeItem(reloaded, 0, 'big').locator('[data-type]')).toHaveText('Int64');
    await shot(page, 'VF-TDC-10-done', [
      { target: qtyType, text: '1. Sau Commit lưới nạp lại: qty = 6 vẫn Int32, big vẫn Int64' },
    ]);
    expect(lastLine(mongosh(MONGO_CHECK_DOCS).stdout)).toBe('[1,1,1,0,1]');
    await deleteProfile(page, MONGO.profile);
  });

  test('VF-TDC-11 lệnh 2 trùng unique index → lệnh 1 đã ghi, DBE024 + DBW001, lưới nạp lại', async ({ page }) => {
    test.setTimeout(180_000);
    await waitProfiles(page);
    await hideToasts(page);
    await deleteProfile(page, MONGO.profile);
    const blocked = prepareMongo();
    test.skip(blocked !== null, blocked ?? '');

    const data = await openMongoCollection(page, 'commit_uniq');
    const grid = mongoView(data, 'grid');
    await editMongoCell(page, grid, 0, 'name', 'a2');
    await editMongoCell(page, grid, 1, 'name', 'c');
    await expect(changedRows(data, 2)).toBeVisible();
    await commitButton(data).click();
    await expectToast(page, failPrefix('DBE024', '_id='));
    await expectToast(page, t(IPC, 'db.DBW001', { applied: 1 }));
    await expect(changedRows(data, 0)).toBeVisible({ timeout: 30_000 });
    const reloaded = mongoView(data, 'grid');
    await expect(gridCell(reloaded, 0, 'name')).toHaveText('a2');
    await expect(gridCell(reloaded, 1, 'name')).toHaveText('b');
    await shot(page, 'VF-TDC-11', [
      { target: gridCell(reloaded, 0, 'name'), text: '1. Lệnh 1 (a → a2) đã ghi; lệnh 2 (b → c) lỗi trùng khoá' },
      { target: changedRows(data, 0), text: '2. Standalone: DBE024 + DBW001, lưới nạp lại', place: 'bottom' },
    ]);
    expect(lastLine(mongosh(MONGO_CHECK_UNIQ).stdout)).toBe('[1,1]');
    await deleteProfile(page, MONGO.profile);
  });
});

// Không serial: mỗi case tự tạo lại file + hồ sơ qua `freshDatesTable`, lỗi một case không chặn case khác.
test.describe('Hộp chọn ngày giờ SQLite (R11: F23, F24)', () => {
  test('VF-TDC-12 nút "..." ở ô ngày giờ: giữ định dạng, NULL + Today, Cancel, cột khác không có nút, Commit', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const data = await freshDatesTable(page);

    // DATETIME: hộp đủ lịch + giờ, mở ở tháng của giá trị.
    await cell(data, 0, 2).dblclick();
    const editing = data.locator('[data-editing]');
    await expect(pickButton(editing)).toBeVisible();
    await shot(page, 'VF-TDC-12', [{ target: editing, text: '1. Ô DATETIME đang sửa có nút "..." ở cuối ô' }]);
    const dialog = await openPicker(page, editing);
    await expectKind(dialog, 'datetime');
    await expect(dialog).toContainText('January 2024');
    await expect(timeBox(dialog, 'hours')).toHaveValue(/^0?3$/);
    await shot(page, 'VF-TDC-12-dialog', [
      { target: dialog, text: '2. Hộp ngày giờ: lịch tháng 1/2024 (Today), giờ 03:04:05, Cancel/OK' },
    ]);
    await choose(dialog, { day: 15, hours: '10', minutes: '20', seconds: '30' });
    await expect(cell(data, 0, 2)).toHaveText('2024-01-15 10:20:30');

    // Giữ `T`, `Z` và phần lẻ giây của giá trị cũ (Q61=A); DATE chỉ có lịch.
    await pickCell(page, data, 0, 4, { day: 20 }, '2024-01-20T03:04:05Z');
    await pickCell(page, data, 0, 3, { day: 12 }, '2024-01-12 03:04:05.123');
    await cell(data, 0, 1).dblclick();
    const dateOnly = await openPicker(page, data.locator('[data-editing]'));
    await expectKind(dateOnly, 'date');
    await choose(dateOnly, { day: 18 });
    await expect(cell(data, 0, 1)).toHaveText('2024-01-18');
    await expect(changedRows(data, 1)).toBeVisible();

    // Cancel: ô NULL giữ NULL.
    await cell(data, 1, 1).dblclick();
    const cancel = await openPicker(page, data.locator('[data-editing]'));
    await button(cancel, 'common', 'button.cancel').click();
    await expect(cancel).toBeHidden();
    await expect(cell(data, 1, 1)).toHaveText(t(TS, 'nullValue'));
    await expect(changedRows(data, 1)).toBeVisible();

    // Ô NULL: hộp mở ở hiện tại, Today → ngày hôm nay (giờ máy).
    await cell(data, 1, 2).dblclick();
    await choose(await openPicker(page, data.locator('[data-editing]')), { today: true });
    await expect(cell(data, 1, 2)).toHaveText(new RegExp(`^${localDate(new Date())} \\d{2}:\\d{2}:\\d{2}$`));
    await expect(changedRows(data, 2)).toBeVisible();

    // Không có nút: cột TEXT và SQLite TIME (ngoài Q59).
    for (const [row, col] of [
      [0, 5],
      [0, 6],
    ] as const) {
      await expectNoPick(page, data, row, col);
    }

    // Q62=B: giá trị cột ngày không đọc được (`not-a-date`, số unix) vẫn có nút; hộp mở ở tháng hiện tại, OK ghi đè.
    const now = new Date();
    const thisMonth = now.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const todayTime = new RegExp(`^${localDate(now)} \\d{2}:\\d{2}:\\d{2}$`);
    await cell(data, 2, 1).dblclick();
    const badDate = await openPicker(page, data.locator('[data-editing]'));
    await expectKind(badDate, 'date');
    await expect(badDate).toContainText(thisMonth);
    await choose(badDate, {});
    await expect(cell(data, 2, 1)).toHaveText(localDate(now));
    await cell(data, 2, 2).dblclick();
    const badDateTime = await openPicker(page, data.locator('[data-editing]'));
    await expectKind(badDateTime, 'datetime');
    await expect(badDateTime).toContainText(thisMonth);
    await shot(page, 'VF-TDC-12-unparsed', [
      { target: badDateTime, text: '3. Ô 1704164645 (không đọc được): hộp mở ở tháng hiện tại' },
    ]);
    await choose(badDateTime, {});
    await expect(cell(data, 2, 2)).toHaveText(todayTime);
    await expect(changedRows(data, 3)).toBeVisible();
    await shot(page, 'VF-TDC-12-edited', [
      { target: cell(data, 0, 2), text: '4. Hàng 1: 4 ô đổi qua hộp, giữ T/Z và .123' },
      {
        target: cell(data, 2, 2),
        text: '5. Hàng 3: not-a-date và 1704164645 bị ghi đè bằng hiện tại',
        place: 'bottom',
      },
    ]);

    await commitButton(data).click();
    await expectToast(page, t(IPC, 'db.DBS001', { count: 3 }));
    await expect(changedRows(data, 0)).toBeVisible();
    const [first, second, third] = readMoments();
    expect(first).toEqual([1, '2024-01-18', '2024-01-15 10:20:30', '2024-01-12 03:04:05.123', '2024-01-20T03:04:05Z']);
    expect(second?.slice(0, 2)).toEqual([2, null]);
    expect(String(second?.[2])).toMatch(todayTime);
    expect(third?.slice(0, 2)).toEqual([3, localDate(now)]);
    expect(String(third?.[2])).toMatch(todayTime);
    expect(third?.slice(3)).toEqual([null, null]);
    await deleteProfile(page, DATES_PROFILE);
  });

  test('VF-TDC-13 nút "..." trong ô và hộp ngày giờ nằm gọn ở 3 cỡ giao diện', async ({ page }) => {
    test.setTimeout(300_000);
    try {
      for (const size of ['small', 'medium', 'large'] as const) {
        await setSize(page, size);
        const data = await freshDatesTable(page);
        const target = cell(data, 0, 2);
        await target.dblclick();
        const editing = data.locator('[data-editing]');
        const pick = pickButton(editing);
        await expect(pick).toBeVisible();
        await expect(editing.locator('input')).toHaveValue('2024-01-02 03:04:05');
        const cellBox = await editing.boundingBox();
        const pickBox = await pick.boundingBox();
        if (!cellBox || !pickBox) throw new Error('không đo được ô hoặc nút');
        expect(pickBox.x).toBeGreaterThanOrEqual(cellBox.x);
        expect(pickBox.x + pickBox.width).toBeLessThanOrEqual(cellBox.x + cellBox.width + 1);
        expect(pickBox.y).toBeGreaterThanOrEqual(cellBox.y - 1);
        expect(pickBox.y + pickBox.height).toBeLessThanOrEqual(cellBox.y + cellBox.height + 1);
        await shot(page, `VF-TDC-13-${size}-cell`, [
          { target: editing, text: `1. Cỡ ${size}: nút "..." nằm trong ô đang sửa, chữ không bị che` },
        ]);

        const dialog = await openPicker(page, editing);
        const box = await dialog.boundingBox();
        const view = page.viewportSize();
        if (!box || !view) throw new Error('không đo được hộp');
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(view.width);
        expect(box.y + box.height).toBeLessThanOrEqual(view.height);
        for (const visible of [
          button(dialog, TS, 'picker.today'),
          timeBox(dialog, 'seconds'),
          button(dialog, 'common', 'button.cancel'),
          button(dialog, 'common', 'button.OK'),
        ]) {
          await expect(visible).toBeInViewport();
        }
        await shot(page, `VF-TDC-13-${size}`, [
          { target: dialog, text: `2. Cỡ ${size}: lịch, Today, ô giờ và Cancel/OK đều thấy, không tràn` },
        ]);
        await button(dialog, 'common', 'button.cancel').click();
        await expect(dialog).toBeHidden();
        await expect(target).toHaveText('2024-01-02 03:04:05');
        await deleteProfile(page, DATES_PROFILE);
      }
    } finally {
      await setSize(page, 'medium');
    }
  });

  test('VF-TDC-19 hồi quy: cột không phải ngày blur vẫn lưu; kết quả tab SQL không mở editor, không nút', async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const data = await freshDatesTable(page);
    await cell(data, 0, 5).dblclick();
    const editing = data.locator('[data-editing]');
    await editing.locator('input').fill('n2');
    await expect(pickButton(editing)).toHaveCount(0);
    await cell(data, 1, 0).click();
    await expect(editing).toHaveCount(0);
    await expect(cell(data, 0, 5)).toHaveText('n2');
    await expect(changedRows(data, 1)).toBeVisible();
    await expect(pickerDialog(page)).toHaveCount(0);
    await shot(page, 'VF-TDC-19', [
      { target: cell(data, 0, 5), text: '1. Ô TEXT: gõ n2 rồi bấm ô khác, giá trị được lưu như trước R11' },
    ]);
    await button(data, TS, 'edit.rollback').click();
    await expect(changedRows(data, 0)).toBeVisible();

    await (await prepareTab(page, DATES_PROFILE, 'SELECT id, dt FROM moments ORDER BY id')).click();
    const result = page.locator('[data-row="0"]').filter({ visible: true, hasText: '2024-01-02 03:04:05' }).first();
    await expect(result).toBeVisible({ timeout: 30_000 });
    await result.locator('[data-col="1"]').dblclick();
    await expect(page.locator('[data-editing]').filter({ visible: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: t(TS, 'edit.pickDateTime'), exact: true })).toHaveCount(0);
    await shot(page, 'VF-TDC-19-result', [
      { target: result, text: '2. Kết quả tab SQL: double-click ô ngày không mở editor, không có nút "..."' },
    ]);
    await deleteProfile(page, DATES_PROFILE);
  });
});

test.describe('Hộp chọn ngày giờ DB mạng (R11: F23, F24)', () => {
  for (const target of DATE_TARGETS) {
    test(`${target.id} ${target.label}: hộp theo kiểu cột, giữ phần lẻ/offset, Commit ghi đúng`, async ({ page }) => {
      test.setTimeout(180_000);
      await waitProfiles(page);
      await hideToasts(page);
      await deleteProfile(page, target.profile);
      const blocked = prepareSql(target);
      test.skip(blocked !== null, blocked ?? '');

      const data = await openNetworkTable(page, target, 1);
      for (const col of target.noPick) await expectNoPick(page, data, 0, col);
      for (const [i, edit] of target.edits.entries()) {
        await cell(data, 0, edit.col).dblclick();
        const dialog = await openPicker(page, data.locator('[data-editing]'));
        await expectKind(dialog, edit.kind);
        // Giá trị ô đọc được: hộp mở ở giá trị ô (không rơi về hiện tại theo Q62=B).
        if (edit.kind === 'time') await expect(timeBox(dialog, 'hours')).toHaveValue(/^0?3$/);
        else await expect(dialog).toContainText('January 2024');
        if (i === target.edits.length - 1) {
          await shot(page, target.id, [
            { target: dialog, text: `1. ${target.label}: cột ${edit.kind} mở hộp đúng loại, chọn ngày 9` },
          ]);
        }
        await choose(dialog, edit.choice);
        await expect(cell(data, 0, edit.col)).toHaveText(edit.expected);
      }
      await expect(changedRows(data, 1)).toBeVisible();
      await commitButton(data).click();
      await expectToast(page, t(IPC, 'db.DBS001', { count: 1 }));
      await expect(changedRows(data, 0)).toBeVisible();
      await shot(page, `${target.id}-done`, [
        { target: changedRows(data, 0), text: `1. ${target.label}: Commit xong, giá trị chọn bằng hộp đã ghi` },
      ]);
      expect(lastLine(dockerSql(target, target.check).stdout)).toBe(target.expected);
      await deleteProfile(page, target.profile);
    });
  }
});

test.describe('Hộp chọn ngày giờ MongoDB (R11: F25)', () => {
  test('VF-TDC-18 ô Date ở Grid và Tree có nút "...", hộp theo UTC, Commit ghi $date', async ({ page }) => {
    test.setTimeout(180_000);
    await waitProfiles(page);
    await hideToasts(page);
    await deleteProfile(page, MONGO.profile);
    const blocked = prepareMongo();
    test.skip(blocked !== null, blocked ?? '');

    const data = await openMongoCollection(page, 'commit_docs');
    const grid = mongoView(data, 'grid');
    await gridCell(grid, 0, 'name').dblclick();
    await expect(grid.locator('[data-editing] input')).toBeVisible();
    await expect(pickButton(grid.locator('[data-editing]'))).toHaveCount(0);
    await page.keyboard.press('Escape');

    await gridCell(grid, 0, 'at').dblclick();
    const editing = grid.locator('[data-editing]');
    await expect(pickButton(editing)).toBeVisible();
    await shot(page, 'VF-TDC-18', [{ target: editing, text: '1. Grid: ô Date đang sửa có nút "..."' }]);
    const dialog = await openPicker(page, editing);
    await expectKind(dialog, 'datetime');
    await expect(dialog).toContainText('January 2024');
    await expect(timeBox(dialog, 'hours')).toHaveValue(/^0?3$/);
    await choose(dialog, { day: 9 });
    const atCell = gridCell(grid, 0, 'at');
    await expect(atCell).toHaveText('2024-01-09T03:04:05.678Z');
    await expect(atCell).toHaveAttribute('data-edited', 'true');

    await switchView(data, 'tree');
    const tree = mongoView(data, 'tree');
    await openNode(treeItem(tree, 0, ''));
    const name = treeItem(tree, 0, 'name');
    await name.locator('[data-value]').dblclick();
    await expect(name.locator('[data-editing] input')).toBeVisible();
    await expect(pickButton(name.locator('[data-editing]'))).toHaveCount(0);
    await page.keyboard.press('Escape');
    const at = treeItem(tree, 0, 'at');
    await at.locator('[data-value]').dblclick();
    const treeDialog = await openPicker(page, at.locator('[data-editing]'));
    await choose(treeDialog, { hours: '10' });
    await expect(at.locator('[data-value]')).toHaveText('2024-01-09T10:04:05.678Z');
    await shot(page, 'VF-TDC-18-tree', [{ target: at, text: '2. Tree: node at đổi giờ qua hộp, giữ UTC (Z) và .678' }]);

    await expect(changedRows(data, 1)).toBeVisible();
    await commitButton(data).click();
    await expectToast(page, t(IPC, 'db.DBS001', { count: 1 }));
    await expect(changedRows(data, 0)).toBeVisible();
    expect(lastLine(mongosh(MONGO_CHECK_DATE).stdout)).toBe('[1]');
    await deleteProfile(page, MONGO.profile);
  });
});
