import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { memo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import DbProfiles from '@/pages/sql/navbar/DbProfiles';
import SqlTabPage from '@/pages/sql/SqlTabPage';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { buildDatabaseNodes, buildTreeNodes, databaseNodeValue } from '@/pages/sql/utils/dbObjectSource';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const ipc = vi.hoisted(() => ({ ListTableStats: vi.fn(), CountTableRows: vi.fn(), CloseDbTab: vi.fn() }));

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', async importOriginal => ({
  ...(await importOriginal<object>()),
  ...ipc,
}));
vi.mock('@/common/utils/ipcUtils', async importOriginal => ({
  ...(await importOriginal<object>()),
  callIPC: vi.fn(),
  invalidateLoads: vi.fn(),
}));
// jsdom không có layout: virtualizer giả chỉ render tối đa 50 mục đầu, như một cửa sổ nhìn thật.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: {
    count: number;
    getItemKey?: (i: number) => unknown;
    estimateSize: (i: number) => number;
  }) => {
    const items = Array.from({ length: Math.min(options.count, 50) }, (_, index) => {
      const size = options.estimateSize(index);
      return {
        key: options.getItemKey?.(index) ?? index,
        index,
        size,
        start: index * size,
        end: (index + 1) * size,
      };
    });
    return {
      measure: () => {},
      measureElement: () => {},
      scrollToIndex: () => {},
      getVirtualItems: () => items,
      getTotalSize: () => options.count * (items[0]?.size ?? 0),
    };
  },
}));
vi.mock('@/pages/sql/components/SqlTabDetail', () => ({
  default: memo(({ tabId }: { tabId: string }) => {
    const [text, setText] = useState('');
    return <input aria-label={`editor-${tabId}`} value={text} onChange={e => setText(e.currentTarget.value)} />;
  }),
}));
vi.mock('@/pages/sql/components/tableStructure/TableStructureDetail', () => ({
  default: ({ tabId }: { tabId: string }) => <div data-testid={`table-${tabId}`} />,
}));
vi.mock('@/pages/sql/components/SqlTabLabel', () => ({
  default: ({ tabId }: { tabId: string }) => <span>{`label-${tabId}`}</span>,
}));
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
vi.mock('@/components/modals/lazyModals', () => ({ showExportProfileModal: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));

const callIPCMock = vi.mocked(callIPC);

type Stat = { schema: string; name: string; rows: number | null; bytes: number | null; comment: string | null };
const stat = (name: string, rows: number | null, extra: Partial<Stat> = {}): Stat => ({
  schema: 'public',
  name,
  rows,
  bytes: null,
  comment: null,
  ...extra,
});

/** Thứ tự backend trả về. */
const STATS = [
  stat('t_b', 20, { bytes: 2048, comment: 'second table' }),
  stat('t_item10', 1234567, { bytes: 1024, comment: 'first table' }),
  stat('t_item2', null),
  stat('t_a', 5, { schema: 'sales', bytes: 512, comment: 'sales table' }),
];
const NAMES = STATS.map(s => s.name);

/** Lời gọi chờ test trả kết quả; bị huỷ thì trả null như `callIPC` thật. */
type Pending = { input: any; signal: AbortSignal | undefined; resolve: (body: unknown) => void };
const backend = {
  lists: [] as Pending[],
  counts: [] as Pending[],
  /** Kết quả trả ngay cho ListTableStats; `undefined` thì chờ test. */
  stats: undefined as Stat[] | null | undefined,
};

const pending = (queue: Pending[], input: unknown, signal: AbortSignal | undefined) =>
  new Promise(resolve => {
    queue.push({ input, signal, resolve });
    signal?.addEventListener('abort', () => resolve(null), { once: true });
  });

const PG = 'pg';
const SEP = '\u001f';
const path = (...parts: string[]) => parts.join(SEP);
const schemaData = (name: string, tables: string[]) => ({ name, tables, views: [], indexes: [], triggers: [] });

const PROFILES = toProfileMap(
  pgProfile(PG, { isConnected: true }),
  pgProfile('my', { provider: 'mysql', isConnected: true }),
  pgProfile('mongo', { provider: 'mongodb', isConnected: true }),
  pgProfile('ms', { provider: 'sqlserver', isConnected: true }),
  pgProfile('redis', { provider: 'redis', isConnected: true }),
  sqliteProfile('lite', { isConnected: true })
);

type MultiProvider = 'postgres' | 'mysql' | 'mongodb' | 'sqlserver' | 'redis';

/** Cây của profile nhiều database: `app` và `shop` đã mở, `closed` chưa mở. */
const multiTree = (profileId: string, provider: MultiProvider) => {
  const schemas = [schemaData('public', ['t_b']), schemaData('sales', ['t_a'])];
  const databases = ['app', 'shop', 'closed'];
  const dbs =
    provider === 'redis'
      ? {}
      : { app: { status: 'ready' as const, schemas }, shop: { status: 'ready' as const, schemas } };
  return {
    status: 'ready' as const,
    provider,
    nodes: buildDatabaseNodes(profileId, databases, dbs, provider),
    databases,
    dbs,
  };
};

function seedTrees() {
  const liteSchemas = [schemaData('main', ['t_b'])];
  useDbTreeStore.setState({
    opened: {},
    trees: {
      [PG]: multiTree(PG, 'postgres'),
      my: multiTree('my', 'mysql'),
      mongo: multiTree('mongo', 'mongodb'),
      ms: multiTree('ms', 'sqlserver'),
      redis: multiTree('redis', 'redis'),
      lite: {
        status: 'ready',
        provider: 'sqlite',
        nodes: buildTreeNodes('lite', null, liteSchemas, false, 'sqlite'),
        databases: [],
        dbs: {},
      },
    },
    expanded: {},
    selected: null,
  });
}

const APP = databaseNodeValue(PG, 'app');
const SALES = path(PG, 'app', 'sales');
const select = (value: string) => act(async () => useDbTreeStore.getState().selectNode(value));

const sqlTabs = () => Object.keys(useSqlTabStore.getState().tabList);
const activeTab = () => useSqlTabStore.getState().tabList[useSqlTabStore.getState().activeTab];

const objectsTab = () => screen.getByRole('tab', { name: 'Objects' });
const openObjects = async (value: string | null = APP) => {
  if (value) await select(value);
  renderWithProviders(<SqlTabPage />);
  await userEvent.click(objectsTab());
};
const showSqlTab = () => userEvent.click(screen.getByRole('tab', { name: /label-/ }));

/** Tên bảng theo thứ tự đang hiển thị. */
const names = () => screen.queryAllByText(/^t_/).map(element => element.textContent);
/** Phần tử lớn nhất chỉ chứa đúng một tên bảng: hàng của bảng đó (cần ít nhất hai hàng). */
const rowOf = (name: string) => {
  let element = screen.getByText(name);
  while (element.parentElement && within(element.parentElement).queryAllByText(/^t_/).length === 1) {
    element = element.parentElement;
  }
  return element;
};
const inRow = (name: string) => within(rowOf(name));
// So theo tiền tố bằng startsWith: nhãn có dấu ngoặc nên không dùng làm regex được.
const header = (label: string) => screen.queryByRole('columnheader', { name: (n: string) => n.startsWith(label) });
const sortBy = (label: string) =>
  userEvent.click(within(header(label) as HTMLElement).getByText(new RegExp(`^${label.split(' ')[0]}`)));
const COUNT = 'Count the exact number of rows';
const COUNTING = 'Counting. Click to cancel';
const countButton = (name: string) => inRow(name).getByRole('button', { name: COUNT });
const searchBox = () =>
  screen.queryByRole('textbox', { name: 'Search tables' }) ?? screen.getByRole('searchbox', { name: 'Search tables' });
const search = (value: string) => fireEvent.change(searchBox(), { target: { value } });
const refresh = () => userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
const reply = (queue: Pending[], index: number, body: unknown) => act(async () => queue[index].resolve(body));
/** Tham số của mỗi lần gọi CloseDbTab (không ràng buộc options của `callIPC`). */
const closeObjectsConnection = () =>
  callIPCMock.mock.calls.filter(call => (call[0] as unknown) === ipc.CloseDbTab).map(call => call[1]);

beforeEach(() => {
  backend.lists = [];
  backend.counts = [];
  backend.stats = STATS;
  callIPCMock.mockReset();
  callIPCMock.mockImplementation(((binding: unknown, args: any[], options?: { signal?: AbortSignal }) => {
    if (binding === ipc.ListTableStats) {
      if (backend.stats === undefined) return pending(backend.lists, args[0], options?.signal);
      backend.lists.push({ input: args[0], signal: options?.signal, resolve: () => {} });
      return Promise.resolve(backend.stats === null ? null : { tables: backend.stats });
    }
    if (binding === ipc.CountTableRows) return pending(backend.counts, args[0], options?.signal);
    return Promise.resolve(true);
  }) as typeof callIPC);
  useDbProfileStore.getState().reset();
  useDbProfileStore.setState({ dbProfiles: PROFILES });
  useDbTreeStore.getState().reset();
  useSqlTabStore.getState().reset();
  seedTrees();
});

describe('F2 steps 5 and 6: the Objects tab of the SQL page', () => {
  it('is the first tab, has no close button and shows the empty hint with nothing selected', async () => {
    await openObjects(null);

    expect(screen.getAllByRole('tab')[0]).toBe(objectsTab());
    expect(objectsTab()).toHaveAttribute('aria-selected', 'true');
    expect(within(objectsTab()).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Select a database or schema in the tree.')).toBeInTheDocument();
    expect(backend.lists).toHaveLength(0);
  });

  it('keeps the text typed in a SQL tab after visiting Objects', async () => {
    renderWithProviders(<SqlTabPage />);
    const [first] = sqlTabs();
    await userEvent.type(screen.getByRole('textbox', { name: `editor-${first}` }), 'select 1');

    await userEvent.click(objectsTab());
    await showSqlTab();

    expect(screen.getByRole('textbox', { name: `editor-${first}` })).toHaveValue('select 1');
  });

  it('does not change the selected tree node of the navbar when switching to Objects', async () => {
    const [first] = sqlTabs();
    useSqlTabStore.getState().setTabProfile(first, PG, 'app');
    useDbTreeStore.setState({ opened: { [PG]: true }, selected: SALES });
    renderWithProviders(
      <>
        <DbProfiles />
        <SqlTabPage />
      </>
    );

    await userEvent.click(objectsTab());

    expect(useDbTreeStore.getState().selected).toBe(SALES);
    expect(useDbTreeStore.getState().opened).toEqual({ [PG]: true });
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});

describe('F3 steps 2 and 3: loading the table list', () => {
  it('asks for the whole database of a database node, or one schema of a schema node', async () => {
    await openObjects(APP);

    expect(callIPCMock).toHaveBeenCalledWith(
      ipc.ListTableStats,
      [expect.objectContaining({ profileId: PG, database: 'app' })],
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(backend.lists[0].input.schema || '').toBe('');

    await select(SALES);
    expect(backend.lists).toHaveLength(2);
    expect(backend.lists[1].input).toMatchObject({ profileId: PG, database: 'app', schema: 'sales' });
  });

  it('sends no database for SQLite', async () => {
    await openObjects(path('lite', '', 'main'));

    expect(backend.lists).toHaveLength(1);
    expect(backend.lists[0].input.profileId).toBe('lite');
    expect(backend.lists[0].input.database).toBeUndefined();
  });

  it('does not load while the Objects tab is hidden', async () => {
    renderWithProviders(<SqlTabPage />);

    await select(APP);

    expect(backend.lists).toHaveLength(0);
    await userEvent.click(objectsTab());
    expect(backend.lists).toHaveLength(1);
  });

  it('does not reload for the same scope after hiding and showing, or for a node inside the schema', async () => {
    await openObjects(SALES);

    await showSqlTab();
    await userEvent.click(objectsTab());
    await select(path(PG, 'app', 'sales', 'tables', 't_a'));

    expect(backend.lists).toHaveLength(1);
    expect(screen.getByText('t_b')).toBeInTheDocument();
  });

  it('shows only the result of the newest scope and cancels the old request', async () => {
    backend.stats = undefined;
    await openObjects(APP);
    expect(document.querySelector('.mantine-Loader-root')).toBeInTheDocument();

    await select(databaseNodeValue(PG, 'shop'));
    expect(backend.lists[0].signal?.aborted).toBe(true);

    await reply(backend.lists, 1, { tables: [stat('t_new', 1)] });
    await reply(backend.lists, 0, { tables: [stat('t_old', 1)] });

    expect(names()).toEqual(['t_new']);
    expect(document.querySelector('.mantine-Loader-root')).not.toBeInTheDocument();
  });

  it('clears the list on disconnect and closes the objects connection only after a count', async () => {
    await openObjects(APP);
    await userEvent.click(countButton('t_b'));
    await reply(backend.counts, 0, 21);

    await act(async () => useDbTreeStore.getState().dropProfile(PG));

    expect(names()).toEqual([]);
    expect(closeObjectsConnection()).toEqual([[{ tabId: 'objects' }]]);
  });

  it('does not close any connection on disconnect when nothing was counted', async () => {
    await openObjects(APP);
    expect(names()).toEqual(NAMES);

    await act(async () => useDbTreeStore.getState().dropProfile(PG));

    expect(names()).toEqual([]);
    expect(closeObjectsConnection()).toEqual([]);
  });
});

describe('F3 step 4: exact row counts', () => {
  it('counts only on click, shows a cancellable loader and then the number', async () => {
    await openObjects(APP);
    expect(screen.getAllByRole('button', { name: COUNT })).toHaveLength(4);
    expect(backend.counts).toHaveLength(0);

    await userEvent.click(countButton('t_b'));
    expect(inRow('t_b').getByRole('button', { name: COUNTING })).toBeInTheDocument();
    expect(callIPCMock).toHaveBeenCalledWith(
      ipc.CountTableRows,
      [{ profileId: PG, tabId: 'objects', database: 'app', schema: 'public', table: 't_b' }],
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );

    await reply(backend.counts, 0, 7654321);
    expect(inRow('t_b').getByText((7654321).toLocaleString())).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: COUNTING })).not.toBeInTheDocument();
  });

  it('cancels on a second click and puts the cell back', async () => {
    await openObjects(APP);

    await userEvent.click(countButton('t_item2'));
    await userEvent.click(inRow('t_item2').getByRole('button', { name: COUNTING }));

    expect(backend.counts[0].signal?.aborted).toBe(true);
    expect(backend.counts).toHaveLength(1);
    expect(countButton('t_item2')).toBeInTheDocument();
    expect(inRow('t_item2').getAllByText('—').length).toBeGreaterThan(0);
  });

  it('counting another table cancels the running count', async () => {
    await openObjects(APP);

    await userEvent.click(countButton('t_b'));
    await userEvent.click(countButton('t_a'));

    expect(backend.counts[0].signal?.aborted).toBe(true);
    expect(backend.counts[1].signal?.aborted).toBe(false);
    expect(screen.getAllByRole('button', { name: COUNTING })).toHaveLength(1);
    expect(backend.counts[1].input).toMatchObject({ schema: 'sales', table: 't_a' });
  });

  it('a failed count puts the estimate back', async () => {
    await openObjects(APP);

    await userEvent.click(countButton('t_b'));
    await reply(backend.counts, 0, null);

    expect(inRow('t_b').getByText('20')).toBeInTheDocument();
    expect(countButton('t_b')).toBeInTheDocument();
  });

  it('keeps the result until Refresh', async () => {
    await openObjects(APP);
    await userEvent.click(countButton('t_b'));
    await reply(backend.counts, 0, 999);
    await showSqlTab();
    await userEvent.click(objectsTab());
    expect(inRow('t_b').getByText('999')).toBeInTheDocument();

    await refresh();

    expect(backend.lists).toHaveLength(2);
    expect(screen.queryByText('999')).not.toBeInTheDocument();
    expect(inRow('t_b').getByText('20')).toBeInTheDocument();
  });

  it('changing the database cancels the count and closes the objects connection', async () => {
    await openObjects(APP);
    await userEvent.click(countButton('t_b'));

    await select(databaseNodeValue(PG, 'shop'));

    expect(backend.counts[0].signal?.aborted).toBe(true);
    expect(closeObjectsConnection()).toEqual([[{ tabId: 'objects' }]]);
  });
});

describe('F3 step 5: top bar and columns', () => {
  const COLUMNS = ['Schema', 'Name', 'Rows (estimated)', 'Size', 'Comment'];
  const shownColumns = () =>
    COLUMNS.filter(label => screen.queryByRole('columnheader', { name: (n: string) => n.startsWith(label) }));

  it.each([
    ['PostgreSQL database', APP, COLUMNS],
    ['PostgreSQL schema', SALES, ['Name', 'Rows (estimated)', 'Size', 'Comment']],
    ['SQL Server database', databaseNodeValue('ms', 'app'), COLUMNS],
    ['MySQL database', databaseNodeValue('my', 'app'), ['Name', 'Rows (estimated)', 'Size', 'Comment']],
    ['MongoDB database', databaseNodeValue('mongo', 'app'), ['Name', 'Rows (estimated)', 'Size']],
    ['SQLite schema', path('lite', '', 'main'), ['Name', 'Rows (estimated)']],
  ])('%s shows its columns', async (_name, value, expected) => {
    await openObjects(value);

    expect(shownColumns()).toEqual(expected);
  });

  it('formats rows, size, comment and missing values', async () => {
    await openObjects(APP);

    const row = inRow('t_item10');
    expect(row.getByText((1234567).toLocaleString())).toBeInTheDocument();
    expect(row.getByText('1.00 KiB')).toBeInTheDocument();
    expect(row.getByText('first table')).toBeInTheDocument();
    expect(row.getByText('public')).toBeInTheDocument();
    expect(inRow('t_item2').getAllByText('—')).toHaveLength(3);
  });

  it('shows the scope, filters by name without case and keeps the total', async () => {
    await openObjects(SALES);
    expect(screen.getAllByText(/sales/).length).toBeGreaterThan(0);
    expect(screen.getByText('Tables: 4 / 4')).toBeInTheDocument();

    search('ITEM');

    expect(names()).toEqual(['t_item10', 't_item2']);
    expect(screen.getByText('Tables: 2 / 4')).toBeInTheDocument();
    expect(backend.lists).toHaveLength(1);
  });
});

describe('F3 step 6: sorting', () => {
  const sortState = (label: string) => header(label)?.getAttribute('aria-sort') ?? 'none';

  it('cycles ascending, descending and original order by name, comparing numbers as numbers', async () => {
    await openObjects(APP);
    expect(names()).toEqual(NAMES);

    await sortBy('Name');
    expect(names()).toEqual(['t_a', 't_b', 't_item2', 't_item10']);
    expect(sortState('Name')).toBe('ascending');

    await sortBy('Name');
    expect(names()).toEqual(['t_item10', 't_item2', 't_b', 't_a']);
    expect(sortState('Name')).toBe('descending');

    await sortBy('Name');
    expect(names()).toEqual(NAMES);
    expect(sortState('Name')).toBe('none');
  });

  it('keeps tables without a row count last in both directions', async () => {
    await openObjects(APP);

    await sortBy('Rows (estimated)');
    expect(names()).toEqual(['t_a', 't_b', 't_item10', 't_item2']);

    await sortBy('Rows (estimated)');
    expect(names()).toEqual(['t_item10', 't_b', 't_a', 't_item2']);
  });

  it('sorts by the exact count once a table was counted', async () => {
    await openObjects(APP);
    await userEvent.click(countButton('t_a'));
    await reply(backend.counts, 0, 9000000);

    await sortBy('Rows (estimated)');

    expect(names()).toEqual(['t_b', 't_item10', 't_a', 't_item2']);
  });
});

describe('F3 step 7: opening a table', () => {
  it('double click opens the table tab with its own schema', async () => {
    await openObjects(APP);

    await userEvent.dblClick(screen.getByText('t_a'));

    expect(activeTab()).toEqual({ profileId: PG, database: 'app', table: { schema: 'sales', name: 't_a' } });
  });

  it('Enter opens the selected table', async () => {
    await openObjects(APP);

    await userEvent.click(screen.getByText('t_b'));
    await userEvent.keyboard('{Enter}');

    expect(activeTab()).toMatchObject({ table: { schema: 'public', name: 't_b' } });
  });

  it('the down and up arrows move the selection', async () => {
    await openObjects(APP);

    await userEvent.click(screen.getByText('t_b'));
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}');

    expect(activeTab()).toMatchObject({ table: { name: 't_item10' } });
  });

  it('opens a SQLite table with no database', async () => {
    backend.stats = [stat('t_b', 1, { schema: 'main' })];
    await openObjects(path('lite', '', 'main'));

    await userEvent.dblClick(screen.getByText('t_b'));

    expect(activeTab()).toEqual({ profileId: 'lite', database: null, table: { schema: 'main', name: 't_b' } });
  });
});

describe('F3 step 8: states', () => {
  it('asks to open a database that is not open, without calling the backend', async () => {
    await openObjects(databaseNodeValue(PG, 'closed'));

    expect(screen.getByText('Open the database to see its tables.')).toBeInTheDocument();
    expect(backend.lists).toHaveLength(0);
  });

  it('says Redis has no tables, without calling the backend', async () => {
    await openObjects(databaseNodeValue('redis', 'app'));

    expect(screen.getByText('Redis has no tables.')).toBeInTheDocument();
    expect(backend.lists).toHaveLength(0);
  });

  it('says when the scope has no tables', async () => {
    backend.stats = [];
    await openObjects(APP);

    expect(screen.getByText('No tables')).toBeInTheDocument();
    expect(screen.queryByText('No matching tables')).not.toBeInTheDocument();
  });

  it('says when the search matches nothing', async () => {
    await openObjects(APP);

    search('zzz');

    expect(screen.getByText('No matching tables')).toBeInTheDocument();
    expect(names()).toEqual([]);
  });

  it('reports a failed load and lets Refresh try again', async () => {
    backend.stats = null;
    await openObjects(APP);
    expect(screen.getByText('Could not load the tables.')).toBeInTheDocument();

    backend.stats = STATS;
    await refresh();

    expect(names()).toEqual(NAMES);
    expect(screen.queryByText('Could not load the tables.')).not.toBeInTheDocument();
  });
});

describe('PERF-F3-01 10,000 tables', () => {
  const many = Array.from({ length: 10_000 }, (_, i) => stat(`t_${String(i).padStart(5, '0')}`, i));

  it('renders only the visible rows, sorts and searches all of them and does not reload on return', async () => {
    backend.stats = many;
    await openObjects(APP);
    expect(names()).toHaveLength(50);

    await sortBy('Name');
    await sortBy('Name');
    expect(names()[0]).toBe('t_09999');
    expect(names()).toHaveLength(50);

    search('t_09876');
    expect(names()).toEqual(['t_09876']);
    expect(screen.getByText('Tables: 1 / 10000')).toBeInTheDocument();

    await showSqlTab();
    callIPCMock.mockClear();
    await userEvent.click(objectsTab());
    expect(callIPCMock).not.toHaveBeenCalled();
  });
});
