import {
  FetchRows,
  GetSchemaMetadata,
  GetSchemaTree,
  GetTableInfo,
  ListDatabases,
  OpenTableRows,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { JSONStream } from '@wailsio/runtime';
import { produce } from 'immer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import {
  buildDatabaseNodes,
  buildTreeNodes,
  databaseLabel,
  databaseNodeValue,
  databaseOfNode,
  fetchTableRows,
  isNodeOf,
  listDatabases,
  loadSchemaMetadata,
  loadSchemas,
  loadTableInfo,
  type NodeMeta,
  openTableRows,
  streamCursorRows,
} from '@/pages/sql/utils/dbObjectSource';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn(), showOutputMessages: vi.fn() }));
vi.mock('@wailsio/runtime', () => ({ JSONStream: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  GetSchemaMetadata: vi.fn(),
  GetSchemaTree: vi.fn(),
  GetTableInfo: vi.fn(),
  ListDatabases: vi.fn(),
  OpenTableRows: vi.fn(),
  FetchRows: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);
const signal = new AbortController().signal;
const ref = { profileId: 'p1', database: null, schema: 'public', table: 'users' };
const sqliteInput = { profileId: 'p1', schema: 'public', table: 'users' };
const SEP = '\u001f';

const schema = {
  name: 'main',
  tables: ['a', 'b'],
  views: ['v', 'a'],
  indexes: [{ name: 'idx_a', table: 'a' }],
  triggers: [{ name: 'trg_a', table: 'a' }],
};

beforeEach(() => vi.clearAllMocks());

describe('isNodeOf', () => {
  it('matches only values that start with the profile id and the separator', () => {
    expect(isNodeOf('p1', `p1${SEP}main`)).toBe(true);
    expect(isNodeOf('p1', `p10${SEP}main`)).toBe(false);
    expect(isNodeOf('p1', 'p1')).toBe(false);
  });
});

describe('databaseNodeValue / databaseOfNode', () => {
  it('builds the value of a database node from the profile id and the database name', () => {
    expect(databaseNodeValue('p1', 'sales')).toBe(`p1${SEP}sales`);
  });

  it.each([
    ['a PostgreSQL node', `p1${SEP}sales${SEP}public`, 'sales'],
    ['the database node itself', `p1${SEP}sales`, 'sales'],
    ['a SQLite node (empty database part)', `p1${SEP}${SEP}main`, null],
    ['the profile id alone', 'p1', null],
    ['a node of another profile', `p2${SEP}sales`, null],
  ])('gives the database of %s', (_name, value, expected) => {
    expect(databaseOfNode('p1', value)).toBe(expected);
  });
});

describe('buildDatabaseNodes', () => {
  it('builds one node per database: ready has schemas, loading and closed have no children', () => {
    const nodes = buildDatabaseNodes(
      'p1',
      ['app', 'sales', 'hr'],
      {
        app: { status: 'ready', schemas: [schema as never] },
        sales: { status: 'loading', schemas: [] },
      },
      'postgres'
    );

    expect(nodes.map(n => n.label)).toEqual(['app', 'sales', 'hr']);
    expect(nodes[0].nodeProps).toMatchObject({ kind: 'database', database: 'app', state: 'ready' });
    expect(nodes[0].children?.[0].nodeProps).toMatchObject({ kind: 'schema', database: 'app', name: 'main' });
    expect(nodes[1]).toEqual({
      value: `p1${SEP}sales`,
      label: 'sales',
      nodeProps: { kind: 'database', database: 'sales', schema: '', name: 'sales', state: 'loading' },
    });
    expect(nodes[2].nodeProps).toMatchObject({ kind: 'database', database: 'hr', state: 'closed' });
    expect(nodes[2].children).toBeUndefined();
  });

  it.each([
    ['mysql', true],
    ['mariadb', true],
    ['sqlserver', false],
    ['postgres', false],
  ] as const)('builds the ready database of %s %s flat', (provider, flat) => {
    const nodes = buildDatabaseNodes('p1', ['app'], { app: { status: 'ready', schemas: [schema as never] } }, provider);
    const children = nodes[0].children ?? [];

    expect(children.some(c => (c.nodeProps as NodeMeta).kind === 'schema')).toBe(!flat);
    expect(children.some(c => (c.nodeProps as NodeMeta).kind === 'group')).toBe(flat);
  });

  it('returns no node for no database', () => {
    expect(buildDatabaseNodes('p1', [], {}, 'postgres')).toEqual([]);
  });

  it('reuses the node of the same ready entry across calls', () => {
    const entry = { status: 'ready' as const, schemas: [schema as never] };

    const first = buildDatabaseNodes('p1', ['app'], { app: entry }, 'postgres');
    const second = buildDatabaseNodes('p1', ['app', 'hr'], { app: entry }, 'postgres');

    expect(second[0]).toBe(first[0]);
  });

  it('rebuilds the node when the entry is replaced, even with equal schemas', () => {
    const first = buildDatabaseNodes(
      'p1',
      ['app'],
      { app: { status: 'ready', schemas: [schema as never] } },
      'postgres'
    );
    const second = buildDatabaseNodes(
      'p1',
      ['app'],
      { app: { status: 'ready', schemas: [schema as never] } },
      'postgres'
    );

    expect(second[0]).not.toBe(first[0]);
    expect(second[0]).toEqual(first[0]);
  });

  it('builds loading and closed databases fresh each time', () => {
    const dbs = { sales: { status: 'loading' as const, schemas: [] } };

    const first = buildDatabaseNodes('p1', ['sales', 'hr'], dbs, 'postgres');
    const second = buildDatabaseNodes('p1', ['sales', 'hr'], dbs, 'postgres');

    expect(second).toEqual(first);
    expect(second[0]).not.toBe(first[0]);
  });

  it('keys the cache by the original of an immer draft', () => {
    const entry = { status: 'ready' as const, schemas: [schema as never] };
    const state = { dbs: { app: entry } };
    const built: ReturnType<typeof buildDatabaseNodes>[] = [];

    produce(state, draft => {
      built.push(buildDatabaseNodes('p1', ['app'], draft.dbs, 'postgres'));
    });
    produce(state, draft => {
      built.push(buildDatabaseNodes('p1', ['app'], draft.dbs, 'postgres'));
    });

    expect(built[1][0]).toBe(built[0][0]);
    expect(buildDatabaseNodes('p1', ['app'], { app: entry }, 'postgres')[0]).toBe(built[0][0]);
  });
});

describe('databaseLabel', () => {
  it.each([
    ['redis', '3', 'db3'],
    ['redis', '0', 'db0'],
    ['postgres', 'app', 'app'],
    ['mongodb', 'admin', 'admin'],
    ['mysql', '3', '3'],
  ] as const)('labels %s database %s as %s', (provider, name, label) => {
    expect(databaseLabel(provider, name)).toBe(label);
  });
});

describe('buildDatabaseNodes for Redis', () => {
  it('builds a ready leaf node per db, labeled dbN, without children, ignoring opened entries', () => {
    const nodes = buildDatabaseNodes(
      'p1',
      ['0', '3'],
      { '3': { status: 'ready', schemas: [schema as never] } },
      'redis'
    );
    expect(nodes).toEqual([
      {
        value: `p1${SEP}0`,
        label: 'db0',
        nodeProps: { kind: 'database', database: '0', schema: '', name: '0', state: 'ready', leaf: true, label: 'db0' },
      },
      {
        value: `p1${SEP}3`,
        label: 'db3',
        nodeProps: { kind: 'database', database: '3', schema: '', name: '3', state: 'ready', leaf: true, label: 'db3' },
      },
    ]);
    expect(nodes[1].children).toBeUndefined();
  });
});

describe('buildDatabaseNodes for MongoDB', () => {
  it('shows Collections and Views under the ready database, without a schema node', () => {
    const nodes = buildDatabaseNodes(
      'p1',
      ['app'],
      { app: { status: 'ready', schemas: [{ name: 'app', tables: ['users'], views: ['v1'] } as never] } },
      'mongodb'
    );
    const groups = nodes[0].children ?? [];
    expect(groups.map(g => (g.nodeProps as NodeMeta).group)).toEqual(['collections', 'views']);
    expect(groups[0].children?.[0].nodeProps).toEqual({ kind: 'table', database: 'app', schema: 'app', name: 'users' });
    expect(groups[1].children?.[0].nodeProps).toMatchObject({ kind: 'view', name: 'v1' });
  });
});

describe('buildTreeNodes', () => {
  it('uses the Collections and Views groups for the MongoDB provider and four groups for the others', () => {
    const mongo = buildTreeNodes('p1', 'app', [schema as never], true, 'mongodb')[0].children ?? [];
    expect(mongo.map(g => (g.nodeProps as NodeMeta).group)).toEqual(['collections', 'views']);
    expect(mongo.map(g => g.children?.map(c => c.label))).toEqual([
      ['a', 'b'],
      ['v', 'a'],
    ]);
    const sql = buildTreeNodes('p1', 'app', [schema as never], true, 'mysql')[0].children ?? [];
    expect(sql.map(g => (g.nodeProps as NodeMeta).group)).toEqual(['tables', 'views', 'indexes', 'triggers']);
  });

  it('treats missing MongoDB lists as empty', () => {
    const groups = buildTreeNodes('p1', 'app', [{ name: 'app' } as never], true, 'mongodb')[0].children ?? [];
    expect(groups.map(g => g.children)).toEqual([[], []]);
  });

  it('puts the schemas at the top for SQLite, each with four groups', () => {
    const nodes = buildTreeNodes('p1', null, [schema as never]);

    expect(nodes).toHaveLength(1);
    expect(nodes[0].value).toBe(`p1${SEP}${SEP}main`);
    expect(nodes[0].nodeProps).toEqual({ kind: 'schema', database: null, schema: 'main', name: 'main' });
    const groups = nodes[0].children ?? [];
    expect(groups.map(g => (g.nodeProps as NodeMeta).group)).toEqual(['tables', 'views', 'indexes', 'triggers']);
    expect(groups.map(g => g.children?.map(c => c.label))).toEqual([['a', 'b'], ['v', 'a'], ['idx_a'], ['trg_a']]);
    expect(groups[0].children?.[0].nodeProps).toEqual({
      kind: 'table',
      database: null,
      schema: 'main',
      name: 'a',
    });
    expect(groups[1].children?.[0].nodeProps).toMatchObject({ kind: 'view' });
    expect(groups[2].children?.[0].nodeProps).toMatchObject({ kind: 'index' });
    expect(groups[3].children?.[0].nodeProps).toMatchObject({ kind: 'trigger' });
  });

  it('gives every node a unique value that belongs to the profile', () => {
    const nodes = buildTreeNodes('p1', null, [schema as never]);
    const values: string[] = [];
    const walk = (list: typeof nodes) => {
      for (const n of list) {
        values.push(n.value);
        walk(n.children ?? []);
      }
    };
    walk(nodes);
    expect(new Set(values).size).toBe(values.length);
    expect(values.every(v => isNodeOf('p1', v))).toBe(true);
  });

  it('wraps the schemas in a database node for PostgreSQL', () => {
    const nodes = buildTreeNodes('p1', 'app', [schema as never]);

    expect(nodes).toHaveLength(1);
    expect(nodes[0].nodeProps).toEqual({ kind: 'database', database: 'app', schema: '', name: 'app', state: 'ready' });
    expect(nodes[0].children?.[0].nodeProps).toMatchObject({ kind: 'schema', name: 'main' });
    expect(nodes[0].children?.[0].value).toBe(`p1${SEP}app${SEP}main`);
  });

  it('puts the groups straight under the database in flat mode (no schema node)', () => {
    const nodes = buildTreeNodes('p1', 'app', [schema as never], true);

    expect(nodes).toHaveLength(1);
    expect(nodes[0].nodeProps).toEqual({ kind: 'database', database: 'app', schema: '', name: 'app', state: 'ready' });
    const groups = nodes[0].children ?? [];
    expect(groups.map(g => (g.nodeProps as NodeMeta).group)).toEqual(['tables', 'views', 'indexes', 'triggers']);
    expect(groups.some(g => (g.nodeProps as NodeMeta).kind === 'schema')).toBe(false);
    expect(groups[0].value).toBe(`p1${SEP}app${SEP}main${SEP}tables`);
    expect(groups[0].children?.[0].nodeProps).toEqual({ kind: 'table', database: 'app', schema: 'main', name: 'a' });
  });

  it('gives a flat database with no schema no children', () => {
    expect(buildTreeNodes('p1', 'app', [], true)[0].children).toEqual([]);
  });

  it('ignores flat for SQLite (no database)', () => {
    expect(buildTreeNodes('p1', null, [schema as never], true)[0].nodeProps).toMatchObject({ kind: 'schema' });
  });

  it('treats missing lists as empty', () => {
    const nodes = buildTreeNodes('p1', null, [{ name: 'main' } as never]);
    expect(nodes[0].children?.map(g => g.children)).toEqual([[], [], [], []]);
  });

  it('returns no node for no schema', () => {
    expect(buildTreeNodes('p1', null, [])).toEqual([]);
    expect(buildTreeNodes('p1', 'app', [])[0].children).toEqual([]);
  });
});

describe('loadSchemaMetadata', () => {
  const meta = { schemas: [], commands: [] };

  it('omits database and schema when both are null, and passes signal and showMessage', async () => {
    callIPCMock.mockResolvedValue(meta as never);
    expect(await loadSchemaMetadata('p1', null, null, signal, false)).toBe(meta);
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaMetadata, [{ profileId: 'p1' }], { signal, showMessage: false });
  });

  it('sends the database and the schema when given', async () => {
    callIPCMock.mockResolvedValue(meta as never);
    await loadSchemaMetadata('p1', 'sales', 'public', signal, true);
    expect(callIPCMock).toHaveBeenCalledWith(
      GetSchemaMetadata,
      [{ profileId: 'p1', database: 'sales', schema: 'public' }],
      { signal, showMessage: true }
    );
  });

  it('returns null when the call failed', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await loadSchemaMetadata('p1', null, null, signal, false)).toBeNull();
  });
});

describe('loadSchemas', () => {
  it('calls GetSchemaTree for SQLite without a database key', async () => {
    callIPCMock.mockResolvedValue({ schemas: [schema] } as never);
    expect(await loadSchemas('p1', null, signal, 'scope')).toEqual([schema]);
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 'p1' }], { signal, scope: 'scope' });
  });

  it('sends the database for PostgreSQL', async () => {
    callIPCMock.mockResolvedValue({ schemas: [schema] } as never);
    expect(await loadSchemas('p1', 'sales', signal, 'scope')).toEqual([schema]);
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 'p1', database: 'sales' }], {
      signal,
      scope: 'scope',
    });
  });

  it('works without a scope (the ERD window passes none)', async () => {
    callIPCMock.mockResolvedValue({ schemas: [schema] } as never);
    expect(await loadSchemas('p1', 'sales', signal)).toEqual([schema]);
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 'p1', database: 'sales' }], {
      signal,
      scope: undefined,
    });
  });

  it('showMessage=false is passed on so a failure shows no toast (B8)', async () => {
    callIPCMock.mockResolvedValue({ schemas: [schema] } as never);
    expect(await loadSchemas('p1', 'sales', signal, undefined, false)).toEqual([schema]);
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 'p1', database: 'sales' }], {
      signal,
      scope: undefined,
      showMessage: false,
    });
  });

  it('shows messages by default: no showMessage option is sent', async () => {
    callIPCMock.mockResolvedValue({ schemas: [schema] } as never);
    await loadSchemas('p1', 'sales', signal, 'scope', true);
    expect(callIPCMock.mock.calls.at(-1)?.[2]).not.toHaveProperty('showMessage');
  });

  it('returns an empty list when the body has no schemas', async () => {
    callIPCMock.mockResolvedValue({} as never);
    expect(await loadSchemas('p1', null, signal, 'scope')).toEqual([]);
  });

  it('returns null when the call failed', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await loadSchemas('p1', null, signal, 'scope')).toBeNull();
  });
});

describe('listDatabases', () => {
  it('calls ListDatabases with the profile, signal and scope and returns the names', async () => {
    callIPCMock.mockResolvedValue({ databases: ['app', 'postgres'] } as never);
    expect(await listDatabases('p1', signal, 'scope')).toEqual(['app', 'postgres']);
    expect(callIPCMock).toHaveBeenCalledWith(ListDatabases, [{ profileId: 'p1' }], { signal, scope: 'scope' });
  });

  it('returns an empty list when the body has no databases', async () => {
    callIPCMock.mockResolvedValue({} as never);
    expect(await listDatabases('p1', signal, 'scope')).toEqual([]);
  });

  it('returns null when the call failed', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await listDatabases('p1', signal, 'scope')).toBeNull();
  });
});

describe('loadTableInfo', () => {
  it('calls GetTableInfo for SQLite without a database key', async () => {
    const info = { columns: [] };
    callIPCMock.mockResolvedValue(info as never);
    expect(await loadTableInfo(ref, signal)).toBe(info);
    expect(callIPCMock).toHaveBeenCalledWith(GetTableInfo, [sqliteInput], { signal });
  });

  it('sends the database for PostgreSQL', async () => {
    callIPCMock.mockResolvedValue({ columns: [] } as never);
    await loadTableInfo({ ...ref, database: 'sales' }, signal);
    expect(callIPCMock).toHaveBeenCalledWith(GetTableInfo, [{ ...sqliteInput, database: 'sales' }], { signal });
  });

  it('returns null when GetTableInfo gives no body', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await loadTableInfo(ref, signal)).toBeNull();
  });
});

describe('openTableRows', () => {
  it('calls OpenTableRows with the tab id and maps the column names and types', async () => {
    callIPCMock.mockResolvedValue({
      columns: [{ name: 'id', type: 'INTEGER' }],
      rows: [['1']],
      done: false,
      cursorId: 7,
    } as never);

    expect(await openTableRows('t1', ref, signal)).toEqual({
      columns: ['id'],
      columnTypes: ['INTEGER'],
      rows: [['1']],
      done: false,
      cursorId: 7,
    });
    expect(callIPCMock).toHaveBeenCalledWith(OpenTableRows, [{ ...sqliteInput, tabId: 't1' }], { signal });
  });

  it('sends the database for PostgreSQL', async () => {
    callIPCMock.mockResolvedValue({ columns: [], rows: [], done: true, cursorId: null } as never);
    await openTableRows('t1', { ...ref, database: 'sales' }, signal);
    expect(callIPCMock).toHaveBeenCalledWith(OpenTableRows, [{ ...sqliteInput, database: 'sales', tabId: 't1' }], {
      signal,
    });
  });

  it('returns null when OpenTableRows failed', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await openTableRows('t1', ref, signal)).toBeNull();
  });
});

describe('fetchTableRows', () => {
  it('calls FetchRows with the cursor', async () => {
    const page = { rows: [['2']], done: true };
    callIPCMock.mockResolvedValue(page as never);
    expect(await fetchTableRows('t1', 7, signal)).toBe(page);
    expect(callIPCMock).toHaveBeenCalledWith(FetchRows, [{ tabId: 't1', cursorId: 7, all: false }], { signal });
  });

  it('sends all: true to FetchRows when asked to read every remaining row', async () => {
    const page = { rows: [['2']], done: true };
    callIPCMock.mockResolvedValue(page as never);
    expect(await fetchTableRows('t1', 7, signal, true)).toBe(page);
    expect(callIPCMock).toHaveBeenCalledWith(FetchRows, [{ tabId: 't1', cursorId: 7, all: true }], { signal });
  });

  it('returns null when FetchRows failed', async () => {
    callIPCMock.mockResolvedValue(null);
    expect(await fetchTableRows('t1', 7, signal)).toBeNull();
  });
});

describe('streamCursorRows', () => {
  type FakeStream = {
    send: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
    onopen?: () => void;
    onmessage?: (event: { data: unknown }) => void;
    onclose?: () => void;
    onerror?: () => void;
  };
  let stream: FakeStream;
  let controller: AbortController;
  const onPage = vi.fn();

  const start = () => streamCursorRows('t1', 7, controller.signal, onPage);
  const page = (rows: string[][], done: boolean, result = true) => ({ data: { result, body: { rows, done } } });

  beforeEach(() => {
    stream = { send: vi.fn(), close: vi.fn() };
    vi.mocked(JSONStream).mockReturnValue(stream as never);
    controller = new AbortController();
  });

  it('opens the db-fetch-rows stream, asks for all rows and resolves true after the last page', async () => {
    const promise = start();
    expect(JSONStream).toHaveBeenCalledWith('db-fetch-rows');
    stream.onopen?.();
    expect(stream.send).toHaveBeenCalledWith({ tabId: 't1', cursorId: 7, all: true });

    stream.onmessage?.(page([['1']], false));
    stream.onmessage?.(page([['2']], true));

    await expect(promise).resolves.toBe(true);
    expect(onPage.mock.calls).toEqual([[{ rows: [['1']], done: false }], [{ rows: [['2']], done: true }]]);
    expect(stream.send).toHaveBeenLastCalledWith({ type: 'ack' });
    expect(showOutputMessages).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a failed output', { data: { result: false, body: null } }],
    ['an output without body', { data: { result: true, body: null } }],
  ])('closes and resolves false on %s', async (_n, message) => {
    const promise = start();
    stream.onmessage?.(message);
    await expect(promise).resolves.toBe(false);
    expect(stream.close).toHaveBeenCalled();
    expect(onPage).not.toHaveBeenCalled();
  });

  it.each([
    ['an Error', new Error('bad page'), 'bad page'],
    ['a non-Error', 'oops', 'oops'],
  ])('rejects when onPage throws %s', async (_n, thrown, message) => {
    onPage.mockImplementation(() => {
      throw thrown;
    });
    const promise = start();
    stream.onmessage?.(page([['1']], false));
    await expect(promise).rejects.toThrow(message);
    expect(stream.close).toHaveBeenCalled();
  });

  it.each([
    ['an Error', new Error('ack failed'), 'ack failed'],
    ['a non-Error', 'nope', 'nope'],
  ])('rejects when the ack throws %s', async (_n, thrown, message) => {
    stream.send.mockImplementation(() => {
      throw thrown;
    });
    const promise = start();
    stream.onmessage?.(page([['1']], true));
    await expect(promise).rejects.toThrow(message);
    expect(stream.close).toHaveBeenCalled();
  });

  it('rejects when the stream closes before the last page, and when it errors', async () => {
    const closed = start();
    stream.onclose?.();
    await expect(closed).rejects.toThrow('closed before all rows arrived');

    const failed = start();
    stream.onerror?.();
    await expect(failed).rejects.toThrow('Rows stream failed');
  });

  it('ignores a close after it already finished', async () => {
    const promise = start();
    stream.onmessage?.(page([['1']], true));
    await expect(promise).resolves.toBe(true);
    stream.onclose?.();
    stream.onerror?.();
  });

  it('resolves false and closes when aborted while streaming', async () => {
    const promise = start();
    controller.abort();
    await expect(promise).resolves.toBe(false);
    expect(stream.close).toHaveBeenCalled();
  });

  it('does not send anything when the stream opens or closes after an abort', async () => {
    const promise = start();
    controller.abort();
    await expect(promise).resolves.toBe(false);

    stream.onopen?.();
    stream.onclose?.();

    expect(stream.send).not.toHaveBeenCalled();
  });

  it('resolves false at once when the signal is already aborted', async () => {
    controller.abort();
    await expect(start()).resolves.toBe(false);
    expect(stream.close).toHaveBeenCalled();
  });

  it('RG-F17-01: without a request (Data tab) unticking closes the stream at once and asks for no request id', async () => {
    const promise = start();
    stream.onopen?.();
    expect(stream.send.mock.calls[0][0]).not.toHaveProperty('requestId');

    controller.abort();

    expect(stream.close).toHaveBeenCalled();
    await expect(promise).resolves.toBe(false);
  });

  describe('with a DbRequest (F17 step 7)', () => {
    const request = { requestId: 'r-1', cancelled: false, cancel: vi.fn() };
    const startWith = () => streamCursorRows('t1', 7, controller.signal, onPage, request);

    beforeEach(() => {
      request.cancelled = false;
      onPage.mockReset();
    });

    it('sends the request id when it opens the stream', () => {
      void startWith();
      stream.onopen?.();

      expect(stream.send).toHaveBeenCalledExactlyOnceWith({ tabId: 't1', cursorId: 7, all: true, requestId: 'r-1' });
    });

    it('still hands over the pages after a cancel and resolves false when the stream then closes', async () => {
      const promise = startWith();
      request.cancelled = true;

      stream.onmessage?.(page([['1']], false));
      stream.onclose?.();

      await expect(promise).resolves.toBe(false);
      expect(onPage.mock.calls).toEqual([[{ rows: [['1']], done: false }]]);
    });

    it('still rejects when the stream closes early without a cancel', async () => {
      const promise = startWith();

      stream.onclose?.();

      await expect(promise).rejects.toThrow('closed before all rows arrived');
    });
  });
});
