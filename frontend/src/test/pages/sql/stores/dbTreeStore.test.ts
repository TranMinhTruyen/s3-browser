import {
  CloseDatabase,
  GetSchemaMetadata,
  GetSchemaTree,
  ListDatabases,
  OpenDatabase,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC, invalidateLoads } from '@/common/utils/ipcUtils';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  GetSchemaMetadata: vi.fn(),
  GetSchemaTree: vi.fn(),
  ListDatabases: vi.fn(),
  OpenDatabase: vi.fn(),
  CloseDatabase: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);
const tree = () => useDbTreeStore.getState();
const SEP = '\u001f';

const mainSchema = { name: 'main', tables: ['users'], views: ['v1'], indexes: [], triggers: [] };
const TOP = `s1${SEP}${SEP}main`;

/** Lời gọi GetSchemaTree chỉ hoàn tất khi kiểm thử cho phép. */
const deferred = () => {
  let resolve!: (value: unknown) => void;
  let signal!: AbortSignal;
  const promise = new Promise(r => {
    resolve = r;
  });
  callIPCMock.mockImplementationOnce(((_b: unknown, _a: unknown, o: { signal: AbortSignal }) => {
    signal = o.signal;
    return promise;
  }) as never);
  return { resolve: (v: unknown) => resolve(v), signal: () => signal };
};

beforeEach(() => {
  vi.clearAllMocks();
  useDbTreeStore.getState().reset();
  vi.mocked(invalidateLoads).mockClear();
  useDbProfileStore.setState({
    dbProfiles: toProfileMap(
      sqliteProfile('s1', { isConnected: true }),
      sqliteProfile('s2', { isConnected: true }),
      sqliteProfile('off', { isConnected: false }),
      pgProfile('pg', {
        isConnected: true,
        config: { host: 'h', port: 1, database: 'app', username: 'u', sslMode: 'prefer' },
      })
    ),
  });
  callIPCMock.mockResolvedValue({ schemas: [mainSchema] } as never);
});

describe('openProfile', () => {
  it('does nothing for an unknown or disconnected profile', async () => {
    await tree().openProfile('nope');
    await tree().openProfile('off');
    expect(tree().opened).toEqual({});
    expect(tree().trees).toEqual({});
    expect(callIPCMock).not.toHaveBeenCalled();
  });

  it('opens the Accordion, shows loading, then holds the SQLite tree with its top node expanded', async () => {
    const call = deferred();
    const pending = tree().openProfile('s1');

    expect(tree().opened.s1).toBe(true);
    expect(tree().trees.s1).toEqual({
      status: 'loading',
      provider: 'sqlite',
      nodes: [],
      databases: [],
      dbs: {},
    });

    call.resolve({ schemas: [mainSchema] });
    await pending;

    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 's1' }], {
      signal: expect.any(AbortSignal),
      scope: 'dbTree/load/s1',
    });
    expect(tree().trees.s1?.status).toBe('ready');
    expect(tree().trees.s1?.nodes[0].value).toBe(TOP);
    expect(tree().trees.s1).not.toHaveProperty('tableNames');
    expect(tree().expanded[TOP]).toBe(true);
  });

  it('does not load again when the tree is ready, even after closing and opening', async () => {
    await tree().openProfile('s1');
    tree().closeProfile('s1');
    await tree().openProfile('s1');

    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(tree().opened.s1).toBe(true);
  });

  it('keeps a failed load as an error with no nodes, and does not reload it without retryOnError', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    await tree().openProfile('s1');
    expect(tree().trees.s1).toEqual({
      status: 'error',
      provider: 'sqlite',
      nodes: [],
      databases: [],
      dbs: {},
    });

    await tree().openProfile('s1');
    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(tree().trees.s1?.status).toBe('error');
    expect(tree().opened.s1).toBe(true);
  });

  it('reloads a failed tree when retryOnError is true', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    await tree().openProfile('s1');

    await tree().openProfile('s1', true);
    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(tree().trees.s1?.status).toBe('ready');
  });

  it('does not reload a ready tree even with retryOnError', async () => {
    await tree().openProfile('s1');
    await tree().openProfile('s1', true);
    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('ignores the result when the profile was dropped while loading', async () => {
    const call = deferred();
    const pending = tree().openProfile('s1');

    tree().dropProfile('s1');
    expect(call.signal().aborted).toBe(true);
    call.resolve({ schemas: [mainSchema] });
    await pending;

    expect(tree().trees.s1).toBeUndefined();
    expect(tree().opened.s1).toBeUndefined();
  });
});

describe('refreshProfile', () => {
  it('does nothing for a disconnected or unknown profile', async () => {
    await tree().refreshProfile('off');
    await tree().refreshProfile('nope');
    expect(tree().trees).toEqual({});
    expect(callIPCMock).not.toHaveBeenCalled();
  });

  it('reloads the tree, going through loading first', async () => {
    await tree().openProfile('s1');
    const call = deferred();

    const pending = tree().refreshProfile('s1');
    expect(tree().trees.s1?.status).toBe('loading');
    call.resolve({ schemas: [{ ...mainSchema, tables: ['orders'] }] });
    await pending;

    expect(tree().trees.s1).not.toHaveProperty('tableNames');
    expect(JSON.stringify(tree().trees.s1?.nodes)).toContain('orders');
  });

  it('keeps what the user collapsed and selected', async () => {
    await tree().openProfile('s1');
    tree().toggleNode(TOP);
    tree().selectNode(`${TOP}${SEP}tables`);

    await tree().refreshProfile('s1');

    expect(tree().expanded[TOP]).toBe(false);
    expect(tree().selected).toBe(`${TOP}${SEP}tables`);
  });

  it('aborts a load in flight and only the newer result lands', async () => {
    const first = deferred();
    const opening = tree().openProfile('s1');
    const second = deferred();

    const refreshing = tree().refreshProfile('s1');
    expect(first.signal().aborted).toBe(true);
    second.resolve({ schemas: [{ ...mainSchema, tables: ['new'] }] });
    await refreshing;
    first.resolve({ schemas: [{ ...mainSchema, tables: ['old'] }] });
    await opening;

    expect(JSON.stringify(tree().trees.s1?.nodes)).toContain('new');
  });

  it('shows an error when the reload fails', async () => {
    await tree().openProfile('s1');
    callIPCMock.mockResolvedValueOnce(null);
    await tree().refreshProfile('s1');
    expect(tree().trees.s1?.status).toBe('error');
  });
});

describe('toggles and selection', () => {
  it('toggleProfile opens a connected profile and closes it again', async () => {
    tree().toggleProfile('s1');
    await vi.waitFor(() => expect(tree().trees.s1?.status).toBe('ready'));
    expect(tree().opened.s1).toBe(true);

    tree().toggleProfile('s1');
    expect(tree().opened.s1).toBeUndefined();
    expect(tree().trees.s1?.status).toBe('ready');
  });

  it('toggleProfile reloads a failed tree when the user opens it again', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    await tree().openProfile('s1');
    tree().closeProfile('s1');
    expect(tree().trees.s1?.status).toBe('error');

    tree().toggleProfile('s1');
    await vi.waitFor(() => expect(tree().trees.s1?.status).toBe('ready'));
    expect(callIPCMock).toHaveBeenCalledTimes(2);
  });

  it('refreshProfile reloads a failed tree', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    await tree().openProfile('s1');
    await tree().refreshProfile('s1');
    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(tree().trees.s1?.status).toBe('ready');
  });

  it('toggleNode flips the expanded flag, starting from collapsed', () => {
    tree().toggleNode('x');
    expect(tree().expanded.x).toBe(true);
    tree().toggleNode('x');
    expect(tree().expanded.x).toBe(false);
  });

  it('selectNode keeps one selected node', () => {
    tree().selectNode('a');
    tree().selectNode('b');
    expect(tree().selected).toBe('b');
  });
});

describe('dropProfile', () => {
  it('removes only the Accordion, tree, expanded and selected node of that profile', async () => {
    await tree().openProfile('s1');
    await tree().openProfile('s2');
    tree().selectNode(TOP);

    tree().dropProfile('s1');

    expect(tree().opened).toEqual({ s2: true });
    expect(Object.keys(tree().trees)).toEqual(['s2']);
    expect(Object.keys(tree().expanded)).toEqual([`s2${SEP}${SEP}main`]);
    expect(tree().selected).toBeNull();
  });

  it('keeps the selection of another profile', async () => {
    await tree().openProfile('s2');
    tree().selectNode(`s2${SEP}${SEP}main`);
    tree().dropProfile('s1');
    expect(tree().selected).toBe(`s2${SEP}${SEP}main`);
  });

  it('is harmless for a profile that was never opened', () => {
    tree().dropProfile('nope');
    expect(tree().opened).toEqual({});
  });
});

describe('reset', () => {
  it('clears the state, stops the loads in flight and invalidates the scope', async () => {
    const call = deferred();
    const pending = tree().openProfile('s1');
    tree().selectNode('a');

    tree().reset();
    expect(call.signal().aborted).toBe(true);
    call.resolve({ schemas: [mainSchema] });
    await pending;

    expect(invalidateLoads).toHaveBeenCalledWith('dbTree');
    expect(tree()).toMatchObject({ opened: {}, trees: {}, expanded: {}, selected: null });
  });
});

describe('PostgreSQL tree', () => {
  const schemaOf = (table: string) => ({ name: 'public', tables: [table], views: [], indexes: [], triggers: [] });
  const PG_APP = `pg${SEP}app`;
  const PG_SALES = `pg${SEP}sales`;

  type Options = { signal?: AbortSignal; showMessage?: boolean };
  type Handler = (database: string, options: Options) => unknown;
  type Handlers = Partial<Record<'list' | 'open' | 'close' | 'schema', Handler>>;

  /** Gắn handler cho từng binding PostgreSQL; mặc định mọi lời gọi thành công. */
  const route = (handlers: Handlers = {}) => {
    const table: [unknown, Handler | undefined, unknown][] = [
      [ListDatabases, handlers.list, { databases: ['sales', 'app'] }],
      [OpenDatabase, handlers.open, true],
      [CloseDatabase, handlers.close, true],
      [GetSchemaTree, handlers.schema, { schemas: [schemaOf('orders')] }],
    ];
    callIPCMock.mockImplementation(((binding: unknown, args: { database?: string }[], options: Options) => {
      const [, handler, fallback] = table.find(([fn]) => fn === binding) ?? [];
      return Promise.resolve(handler ? handler(args[0]?.database ?? '', options) : fallback);
    }) as never);
  };
  /** Chặn lời gọi của `sales` cho tới khi `release` được gọi; database khác đi thẳng. */
  const hold = (fallback: unknown) => {
    const held: { release: (value: unknown) => void; signal?: AbortSignal } = { release: () => {} };
    const handler: Handler = (database, options) => {
      if (database !== 'sales') return fallback;
      held.signal = options.signal;
      return new Promise(resolve => {
        held.release = resolve;
      });
    };
    return { held, handler };
  };
  const callsOf = (binding: unknown, database?: string) =>
    callIPCMock.mock.calls.filter(
      ([fn, args]) =>
        fn === binding && (database === undefined || (args as { database?: string }[])[0]?.database === database)
    );
  const nodeState = (label: string) =>
    (tree().trees.pg?.nodes.find(n => n.label === label)?.nodeProps as { state: string } | undefined)?.state;
  const openPg = async () => {
    await tree().openProfile('pg');
    await vi.waitFor(() => expect(tree().trees.pg?.dbs.app?.status).toBe('ready'));
  };

  it('lists the databases, then opens the login database and loads its schemas', async () => {
    route();
    await openPg();

    expect(callIPCMock).toHaveBeenCalledWith(ListDatabases, [{ profileId: 'pg' }], {
      signal: expect.any(AbortSignal),
      scope: 'dbTree/load/pg',
    });
    expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: 'pg', database: 'app' }], {
      signal: expect.any(AbortSignal),
      scope: `dbTree/load/${PG_APP}`,
    });
    expect(callIPCMock).toHaveBeenCalledWith(GetSchemaTree, [{ profileId: 'pg', database: 'app' }], {
      signal: expect.any(AbortSignal),
      scope: `dbTree/load/${PG_APP}`,
    });
    expect(tree().trees.pg?.status).toBe('ready');
    expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
    expect(tree().trees.pg?.nodes.map(n => n.label)).toEqual(['app', 'sales']);
    expect(nodeState('app')).toBe('ready');
    expect(nodeState('sales')).toBe('closed');
    expect(tree().trees.pg?.nodes[1].children).toBeUndefined();
    expect(tree().trees.pg?.dbs.app).not.toHaveProperty('tableNames');
    expect(tree().trees.pg?.dbs.app?.schemas[0].tables).toEqual(['orders']);
    expect(tree().expanded[PG_APP]).toBe(true);
    expect(callsOf(OpenDatabase)).toHaveLength(1);
  });

  it('shows the login database even when the server list does not contain it', async () => {
    route({ list: () => ({ databases: ['sales'] }) });
    await openPg();
    expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
  });

  it('falls back to the postgres database when the profile has none, and to an empty list', async () => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(pgProfile('pg', { isConnected: true, config: {} as never })),
    });
    route({ list: () => ({}) });
    await tree().openProfile('pg');
    await vi.waitFor(() => expect(tree().trees.pg?.dbs.postgres?.status).toBe('ready'));
    expect(tree().trees.pg?.databases).toEqual(['postgres']);
  });

  it('shows an error without nodes when ListDatabases fails, and retries only with retryOnError', async () => {
    route({ list: () => null });
    await tree().openProfile('pg');
    expect(tree().trees.pg).toEqual({
      status: 'error',
      provider: 'postgres',
      nodes: [],
      databases: [],
      dbs: {},
    });
    expect(callsOf(OpenDatabase)).toHaveLength(0);

    await tree().openProfile('pg');
    expect(tree().trees.pg?.status).toBe('error');

    route();
    await tree().openProfile('pg', true);
    await vi.waitFor(() => expect(tree().trees.pg?.dbs.app?.status).toBe('ready'));
    expect(tree().trees.pg?.status).toBe('ready');
  });

  it('ignores the listing when the profile was dropped while loading', async () => {
    const { held, handler } = hold(null);
    route({ list: (_d, o) => handler('sales', o) });
    const pending = tree().openProfile('pg');
    tree().dropProfile('pg');
    held.release({ databases: ['app'] });
    await pending;

    expect(held.signal?.aborted).toBe(true);
    expect(tree().trees.pg).toBeUndefined();
    expect(callsOf(OpenDatabase)).toHaveLength(0);
  });

  it('writes nothing when the tree was removed before the listing came back', async () => {
    const { held, handler } = hold(null);
    route({ list: (_d, o) => handler('sales', o) });
    const pending = tree().openProfile('pg');
    useDbTreeStore.setState({ trees: {} });
    held.release({ databases: ['app'] });
    await pending;

    expect(tree().trees.pg).toBeUndefined();
  });

  describe('openDatabase', () => {
    it('opens a closed database: loading first, then ready with its schemas expanded', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();

      const pending = tree().openDatabase('pg', 'sales');
      expect(nodeState('sales')).toBe('loading');
      held.release(true);

      expect(await pending).toBe(true);
      expect(nodeState('sales')).toBe('ready');
      expect(tree().expanded[PG_SALES]).toBe(true);
      expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: 'pg', database: 'sales' }], {
        signal: expect.any(AbortSignal),
        scope: `dbTree/load/${PG_SALES}`,
      });
    });

    it('does not call the backend twice while a database is loading or after it is ready', async () => {
      route();
      await openPg();
      const first = tree().openDatabase('pg', 'sales');
      expect(await tree().openDatabase('pg', 'sales')).toBe(false);
      expect(await first).toBe(true);
      expect(await tree().openDatabase('pg', 'sales')).toBe(true);
      expect(callsOf(OpenDatabase, 'sales')).toHaveLength(1);
    });

    describe('database created after the tree was loaded (B10)', () => {
      const names = () => tree().trees.pg?.nodes.map(n => n.label);

      it('adds the new database to the tree in sorted order, ready and expanded', async () => {
        route();
        await openPg();
        expect(names()).toEqual(['app', 'sales']);

        expect(await tree().openDatabase('pg', 'moi')).toBe(true);

        expect(tree().trees.pg?.databases).toEqual(['app', 'moi', 'sales']);
        expect(names()).toEqual(['app', 'moi', 'sales']);
        expect(nodeState('moi')).toBe('ready');
        expect(tree().expanded[`pg${SEP}moi`]).toBe(true);
      });

      it('does not add it twice when it is already listed', async () => {
        route();
        await openPg();

        await tree().openDatabase('pg', 'sales');

        expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
      });

      it('adds no node when opening fails', async () => {
        route({ open: database => (database === 'moi' ? null : true) });
        await openPg();

        expect(await tree().openDatabase('pg', 'moi')).toBe(false);

        expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
        expect(names()).toEqual(['app', 'sales']);
      });

      it('adds no node when its schemas cannot be read', async () => {
        route({ schema: database => (database === 'moi' ? null : { schemas: [schemaOf('orders')] }) });
        await openPg();

        expect(await tree().openDatabase('pg', 'moi')).toBe(false);

        expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
      });

      it('while the tree is still loading the first time: no node is added then, and the login database still opens', async () => {
        let release!: (value: unknown) => void;
        route({ list: () => new Promise(resolve => (release = resolve)) });
        const loading = tree().openProfile('pg');
        await vi.waitFor(() => expect(release).toBeTypeOf('function'));
        expect(tree().trees.pg?.status).toBe('loading');

        await tree().openDatabase('pg', 'moi');
        expect(tree().trees.pg?.databases).toEqual([]);
        release({ databases: ['sales', 'app', 'moi'] });
        await loading;
        await vi.waitFor(() => expect(tree().trees.pg?.dbs.app?.status).toBe('ready'));

        expect(callsOf(OpenDatabase, 'app')).toHaveLength(1);
        expect(tree().trees.pg?.databases).toEqual(['app', 'moi', 'sales']);
      });
    });

    describe('closeOnError (B11)', () => {
      const failSchemas = () => route({ schema: database => (database === 'sales' ? null : { schemas: [] }) });

      it('false: a schema read failure drops the entry but does not close the database in the backend', async () => {
        failSchemas();
        await openPg();

        expect(await tree().openDatabase('pg', 'sales', false)).toBe(false);

        expect(callsOf(CloseDatabase)).toHaveLength(0);
        expect(nodeState('sales')).toBe('closed');
        expect(tree().trees.pg?.dbs.sales).toBeUndefined();
      });

      it('default and true: still closes the database in the backend, silently', async () => {
        failSchemas();
        await openPg();

        await tree().openDatabase('pg', 'sales');
        await tree().openDatabase('pg', 'sales', true);

        expect(callsOf(CloseDatabase, 'sales')).toHaveLength(2);
        expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: 'pg', database: 'sales' }], {
          showMessage: false,
        });
      });
    });

    it('a database the tree already shows (login database) is not opened again by a connection event', async () => {
      route();
      await openPg();
      const before = callsOf(OpenDatabase, 'app').length;

      expect(await tree().openDatabase('pg', 'app')).toBe(true);

      expect(before).toBe(1);
      expect(callsOf(OpenDatabase, 'app')).toHaveLength(1);
    });

    it('a database that is still opening is not opened again either', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();
      const pending = tree().openDatabase('pg', 'sales');

      expect(await tree().openDatabase('pg', 'sales')).toBe(false);
      held.release(true);
      await pending;

      expect(callsOf(OpenDatabase, 'sales')).toHaveLength(1);
    });

    it.each([
      ['an unknown profile', 'nope'],
      ['a disconnected profile', 'off'],
      ['a profile without a tree yet', 'pg'],
    ])('resolves false for %s without calling the backend', async (_n, id) => {
      expect(await tree().openDatabase(id, 'sales')).toBe(false);
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('returns the database to closed when OpenDatabase fails', async () => {
      route({ open: database => (database === 'sales' ? null : true) });
      await openPg();

      expect(await tree().openDatabase('pg', 'sales')).toBe(false);

      expect(nodeState('sales')).toBe('closed');
      expect(tree().trees.pg?.dbs.sales).toBeUndefined();
      expect(callsOf(GetSchemaTree, 'sales')).toHaveLength(0);
    });

    it('closes the database in the backend, silently, when its schemas fail to load', async () => {
      route({ schema: database => (database === 'sales' ? null : { schemas: [] }) });
      await openPg();

      expect(await tree().openDatabase('pg', 'sales')).toBe(false);

      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: 'pg', database: 'sales' }], {
        showMessage: false,
      });
      expect(nodeState('sales')).toBe('closed');
    });

    it('ignores the result when the database load was aborted by a drop', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();

      const pending = tree().openDatabase('pg', 'sales');
      tree().dropProfile('pg');
      held.release(true);

      expect(await pending).toBe(false);
      expect(tree().trees.pg).toBeUndefined();
      expect(callsOf(GetSchemaTree, 'sales')).toHaveLength(0);
    });

    it('ignores the schemas when the load was aborted by a reset', async () => {
      const { held, handler } = hold({ schemas: [] });
      route({ schema: handler });
      await openPg();

      const pending = tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(held.signal).toBeDefined());
      tree().reset();
      held.release({ schemas: [schemaOf('x')] });

      expect(await pending).toBe(false);
      expect(tree().trees).toEqual({});
    });

    it('drops the schemas of a database whose tree was removed meanwhile', async () => {
      const { held, handler } = hold({ schemas: [] });
      route({ schema: handler });
      await openPg();

      const pending = tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(held.signal).toBeDefined());
      useDbTreeStore.setState({ trees: {} });
      held.release({ schemas: [schemaOf('x')] });

      expect(await pending).toBe(true);
      expect(tree().trees).toEqual({});
    });

    it('writes nothing when the tree was removed before OpenDatabase came back with a failure', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();

      const pending = tree().openDatabase('pg', 'sales');
      useDbTreeStore.setState({ trees: {} });
      held.release(null);

      expect(await pending).toBe(false);
      expect(tree().trees).toEqual({});
    });

    it('writes nothing when the tree was removed while opening', async () => {
      route();
      await openPg();
      const state = useDbTreeStore.setState;
      const pending = tree().openDatabase('pg', 'sales');
      state({ trees: {} });
      await pending;
      expect(tree().trees).toEqual({});
    });
  });

  describe('closeDatabase', () => {
    it('keeps the node reference of another ready database when this one changes state', async () => {
      route();
      await openPg();
      const appNode = () => tree().trees.pg?.nodes.find(n => n.label === 'app');
      const before = appNode();

      await tree().openDatabase('pg', 'sales');
      expect(appNode()).toBe(before);

      await tree().closeDatabase('pg', 'sales');
      expect(appNode()).toBe(before);
      expect(nodeState('sales')).toBe('closed');
    });

    it('empties the database node and forgets its expanded and selected nodes', async () => {
      route();
      await openPg();
      const schemaValue = `${PG_APP}${SEP}public`;
      tree().toggleNode(schemaValue);
      tree().selectNode(`${schemaValue}${SEP}tables`);

      expect(await tree().closeDatabase('pg', 'app')).toBe(true);

      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: 'pg', database: 'app' }]);
      expect(nodeState('app')).toBe('closed');
      expect(tree().trees.pg?.nodes[0].children).toBeUndefined();
      expect(tree().trees.pg?.dbs.app).toBeUndefined();
      expect(tree().expanded[PG_APP]).toBeUndefined();
      expect(tree().expanded[schemaValue]).toBeUndefined();
      expect(tree().selected).toBeNull();
    });

    it('also clears the selection when it is the database node, and keeps another database selection', async () => {
      route();
      await openPg();
      tree().selectNode(PG_APP);
      await tree().closeDatabase('pg', 'app');
      expect(tree().selected).toBeNull();

      tree().selectNode(PG_SALES);
      await tree().closeDatabase('pg', 'app');
      expect(tree().selected).toBe(PG_SALES);
    });

    it('keeps everything when CloseDatabase fails', async () => {
      route();
      await openPg();
      route({ close: () => null });

      expect(await tree().closeDatabase('pg', 'app')).toBe(false);

      expect(nodeState('app')).toBe('ready');
      expect(tree().expanded[PG_APP]).toBe(true);
    });

    it('aborts the load of a database that is still opening', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();
      void tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(held.signal).toBeDefined());

      expect(await tree().closeDatabase('pg', 'sales')).toBe(true);

      expect(held.signal?.aborted).toBe(true);
      expect(nodeState('sales')).toBe('closed');
    });

    it('drops the entry of a database still loading when CloseDatabase fails, so it returns to closed', async () => {
      const { held, handler } = hold(true);
      route({ open: handler, close: () => null });
      await openPg();
      void tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(tree().trees.pg?.dbs.sales?.status).toBe('loading'));
      expect(nodeState('sales')).toBe('loading');

      expect(await tree().closeDatabase('pg', 'sales')).toBe(false);

      expect(held.signal?.aborted).toBe(true);
      expect(tree().trees.pg?.dbs.sales).toBeUndefined();
      expect(nodeState('sales')).toBe('closed');
      expect(nodeState('app')).toBe('ready');
      held.release(null);
    });

    it('changes nothing when CloseDatabase fails for a ready database', async () => {
      route();
      await openPg();
      await tree().openDatabase('pg', 'sales');
      const before = tree().trees.pg;
      route({ close: () => null });

      expect(await tree().closeDatabase('pg', 'sales')).toBe(false);

      expect(tree().trees.pg).toBe(before);
      expect(nodeState('sales')).toBe('ready');
    });

    it.each([
      ['a database without an entry', 'pg', 'hr'],
      ['a profile without a tree', 'nope', 'sales'],
    ])('does not fail or change the tree when CloseDatabase fails for %s', async (_n, id, database) => {
      route();
      await openPg();
      route({ close: () => null });
      const before = tree().trees;

      expect(await tree().closeDatabase(id, database)).toBe(false);

      expect(tree().trees).toEqual(before);
      expect(tree().trees.nope).toBeUndefined();
    });
  });

  describe('refreshProfile', () => {
    it('keeps the open databases and reloads their schemas without opening them again', async () => {
      route();
      await openPg();
      await tree().openDatabase('pg', 'sales');
      callIPCMock.mockClear();
      route({ schema: () => ({ schemas: [schemaOf('fresh')] }), list: () => ({ databases: ['app', 'sales', 'hr'] }) });

      const pending = tree().refreshProfile('pg');
      expect(tree().trees.pg?.status).toBe('loading');
      expect(tree().trees.pg?.databases).toEqual(['app', 'sales']);
      await pending;

      expect(tree().trees.pg?.status).toBe('ready');
      expect(tree().trees.pg?.databases).toEqual(['app', 'hr', 'sales']);
      expect(nodeState('hr')).toBe('closed');
      expect(tree().trees.pg?.dbs.app?.schemas[0].tables).toEqual(['fresh']);
      expect(tree().trees.pg?.dbs.sales?.schemas[0].tables).toEqual(['fresh']);
      expect(callsOf(OpenDatabase)).toHaveLength(0);
      expect(callsOf(GetSchemaTree)).toHaveLength(2);
    });

    it('does not reopen the login database the user closed', async () => {
      route();
      await openPg();
      await tree().closeDatabase('pg', 'app');
      callIPCMock.mockClear();

      await tree().refreshProfile('pg');

      expect(callsOf(OpenDatabase)).toHaveLength(0);
      expect(nodeState('app')).toBe('closed');
    });

    it('shows an error when the listing fails, keeping the open databases', async () => {
      route();
      await openPg();
      route({ list: () => null });

      await tree().refreshProfile('pg');

      expect(tree().trees.pg?.status).toBe('error');
      expect(tree().trees.pg?.nodes).toEqual([]);
      expect(tree().trees.pg?.dbs.app?.status).toBe('ready');
    });
  });

  describe('dropProfile and reset', () => {
    it('dropProfile aborts the load of a database; a late result does not write the state', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();
      const pending = tree().openDatabase('pg', 'sales');

      tree().dropProfile('pg');
      expect(held.signal?.aborted).toBe(true);
      held.release(true);
      await pending;

      expect(tree().trees.pg).toBeUndefined();
      expect(tree().expanded[PG_SALES]).toBeUndefined();
    });

    it('reset aborts the database loads too', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();
      void tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(held.signal).toBeDefined());

      tree().reset();

      expect(held.signal?.aborted).toBe(true);
    });

    it('dropProfile leaves the loads of another profile alone', async () => {
      const { held, handler } = hold(true);
      route({ open: handler });
      await openPg();
      void tree().openDatabase('pg', 'sales');
      await vi.waitFor(() => expect(held.signal).toBeDefined());

      tree().dropProfile('s1');

      expect(held.signal?.aborted).toBe(false);
    });
  });
});

describe('MySQL, MariaDB and SQL Server trees', () => {
  const schemaOf = (name: string) => ({ name, tables: ['orders'], views: [], indexes: [], triggers: [] });
  const kindsOf = (children: { nodeProps?: unknown }[] | undefined) =>
    (children ?? []).map(c => (c.nodeProps as { kind: string }).kind);

  const connect = async (provider: 'mysql' | 'mariadb' | 'sqlserver', database: string, schema: string) => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('db', { provider, isConnected: true, config: { host: 'h', port: 1, database, username: 'u' } })
      ),
    });
    callIPCMock.mockImplementation(((binding: unknown) =>
      Promise.resolve(
        binding === ListDatabases
          ? { databases: ['other', 'sales'] }
          : binding === GetSchemaTree
            ? { schemas: [schemaOf(schema)] }
            : true
      )) as never);
    await tree().openProfile('db');
    await vi.waitFor(() => expect(tree().trees.db?.status).toBe('ready'));
    await vi.waitFor(() => expect(Object.values(tree().trees.db?.dbs ?? {})[0]?.status).toBe('ready'));
  };

  it.each(['mysql', 'mariadb'] as const)(
    'keeps the provider on the tree and puts the groups under the database for %s',
    async provider => {
      await connect(provider, 'sales', 'sales');

      expect(tree().trees.db?.provider).toBe(provider);
      const database = tree().trees.db?.nodes.find(n => n.label === 'sales');
      expect(kindsOf(database?.children)).toEqual(['group', 'group', 'group', 'group']);
      expect(tree().trees.db?.nodes.find(n => n.label === 'other')?.children).toBeUndefined();
    }
  );

  it('opens information_schema when a MySQL profile has no database', async () => {
    await connect('mysql', '', 'information_schema');

    expect(tree().trees.db?.databases).toEqual(['information_schema', 'other', 'sales']);
    expect(tree().trees.db?.dbs.information_schema?.status).toBe('ready');
    expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: 'db', database: 'information_schema' }], {
      signal: expect.any(AbortSignal),
      scope: `dbTree/load/db${SEP}information_schema`,
    });
  });

  it('keeps database -> schema -> groups for SQL Server and opens master when empty', async () => {
    await connect('sqlserver', '', 'dbo');

    expect(tree().trees.db?.provider).toBe('sqlserver');
    expect(tree().trees.db?.dbs.master?.status).toBe('ready');
    const database = tree().trees.db?.nodes.find(n => n.label === 'master');
    expect(kindsOf(database?.children)).toEqual(['schema']);
    expect(kindsOf(database?.children?.[0].children)).toEqual(['group', 'group', 'group', 'group']);
  });

  it('keeps the provider across a refresh', async () => {
    await connect('mysql', 'sales', 'sales');
    await tree().refreshProfile('db');
    await vi.waitFor(() => expect(tree().trees.db?.status).toBe('ready'));
    await vi.waitFor(() => expect(tree().trees.db?.dbs.sales?.status).toBe('ready'));

    expect(tree().trees.db?.provider).toBe('mysql');
    expect(kindsOf(tree().trees.db?.nodes.find(n => n.label === 'sales')?.children)).toEqual([
      'group',
      'group',
      'group',
      'group',
    ]);
  });
});

describe('MongoDB tree', () => {
  const connect = async () => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('mg', {
          provider: 'mongodb',
          isConnected: true,
          config: { host: 'h', port: 27017, database: 'app', username: '' },
        })
      ),
    });
    callIPCMock.mockImplementation(((binding: unknown) =>
      Promise.resolve(
        binding === ListDatabases
          ? { databases: ['other'] }
          : binding === GetSchemaTree
            ? { schemas: [{ name: 'app', tables: ['users'], views: ['v1'] }] }
            : true
      )) as never);
    await tree().openProfile('mg');
    await vi.waitFor(() => expect(tree().trees.mg?.dbs.app?.status).toBe('ready'));
  };

  it('lists every database, opens the login one and shows Collections and Views under it', async () => {
    await connect();

    expect(tree().trees.mg?.provider).toBe('mongodb');
    expect(tree().trees.mg?.databases).toEqual(['app', 'other']);
    const database = tree().trees.mg?.nodes.find(n => n.label === 'app');
    expect(database?.children?.map(g => (g.nodeProps as { group: string }).group)).toEqual(['collections', 'views']);
    expect(database?.children?.[0].children?.map(c => c.label)).toEqual(['users']);
    expect(tree().trees.mg?.nodes.find(n => n.label === 'other')?.children).toBeUndefined();
  });
});

describe('Redis tree', () => {
  const connect = async (database = '0') => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('rd', {
          provider: 'redis',
          isConnected: true,
          config: { host: 'h', port: 6379, database, username: '' },
        })
      ),
    });
    callIPCMock.mockImplementation(((binding: unknown) =>
      Promise.resolve(binding === ListDatabases ? { databases: ['0', '1', '3'] } : true)) as never);
    await tree().openProfile('rd');
    await vi.waitFor(() => expect(tree().trees.rd?.status).toBe('ready'));
  };

  it('shows the listed dbs as leaf nodes labeled dbN and does not open the login database', async () => {
    await connect('3');

    expect(tree().trees.rd?.databases).toEqual(['0', '1', '3']);
    expect(tree().trees.rd?.dbs).toEqual({});
    expect(tree().trees.rd?.nodes.map(n => n.label)).toEqual(['db0', 'db1', 'db3']);
    expect(tree().trees.rd?.nodes.every(n => n.children === undefined)).toBe(true);
    expect(callIPCMock.mock.calls.map(c => c[0])).toEqual([ListDatabases]);
  });

  it('keeps the dbs across a refresh without opening any of them', async () => {
    await connect();
    await tree().refreshProfile('rd');
    await vi.waitFor(() => expect(callIPCMock.mock.calls.filter(c => c[0] === ListDatabases)).toHaveLength(2));

    expect(tree().trees.rd?.status).toBe('ready');
    expect(tree().trees.rd?.nodes.map(n => n.label)).toEqual(['db0', 'db1', 'db3']);
    expect(callIPCMock.mock.calls.some(c => c[0] === OpenDatabase)).toBe(false);
  });

  it('shows an error without nodes when the listing fails', async () => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('rd', { provider: 'redis', isConnected: true, config: { host: 'h', port: 6379, database: '0' } })
      ),
    });
    callIPCMock.mockResolvedValue(null as never);
    await tree().openProfile('rd');
    await vi.waitFor(() => expect(tree().trees.rd?.status).toBe('error'));

    expect(tree().trees.rd?.databases).toEqual([]);
    expect(tree().trees.rd?.nodes).toEqual([]);
  });

  it('writes nothing when the tree was removed before the listing came back', async () => {
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('rd', { provider: 'redis', isConnected: true, config: { host: 'h', port: 6379, database: '0' } })
      ),
    });
    const call = deferred();
    const pending = tree().openProfile('rd');
    useDbTreeStore.setState({ trees: {} });
    call.resolve({ databases: ['0'] });
    await pending;

    expect(tree().trees.rd).toBeUndefined();
  });

  it('openDatabase returns true at once without calling the backend', async () => {
    await connect();
    callIPCMock.mockClear();

    expect(await tree().openDatabase('rd', '3')).toBe(true);
    expect(callIPCMock).not.toHaveBeenCalled();
    expect(tree().trees.rd?.dbs).toEqual({});
  });
});

describe('editor hints (R7)', () => {
  const realInvalidate = useSqlHintStore.getState().invalidateHints;
  const entry = { status: 'ready' as const, meta: null };
  const seed = () =>
    useSqlHintStore.setState({
      hints: { 's1|': entry, 'pg|app': entry, 'pg|sales': entry, 'other|': entry },
    });
  const keys = () => Object.keys(useSqlHintStore.getState().hints).sort();
  /** Ghi lại trạng thái cây tại thời điểm xoá hint: hint chỉ được xoá sau khi cây đã đổi. */
  const spyInvalidate = (observe: () => unknown) => {
    const calls: { args: unknown[]; seen: unknown }[] = [];
    useSqlHintStore.setState({
      invalidateHints: ((...args: unknown[]) => {
        calls.push({ args, seen: observe() });
        (realInvalidate as (...a: unknown[]) => void)(...args);
      }) as never,
    });
    return calls;
  };
  const routePg = () =>
    callIPCMock.mockImplementation((async (binding: unknown) => {
      if (binding === ListDatabases) return { databases: ['app', 'sales'] };
      if (binding === GetSchemaTree) return { schemas: [mainSchema] };
      return true;
    }) as never);
  const openPg = async () => {
    routePg();
    await tree().openProfile('pg');
    await vi.waitFor(() => expect(tree().trees.pg?.dbs.app?.status).toBe('ready'));
    await tree().openDatabase('pg', 'sales');
  };

  afterEach(() => useSqlHintStore.setState({ invalidateHints: realInvalidate }));

  it('refreshProfile clears the hints of the profile after the tree went back to loading, before reloading', async () => {
    await tree().openProfile('s1');
    seed();
    const calls = spyInvalidate(() => tree().trees.s1?.status);

    await tree().refreshProfile('s1');

    expect(calls).toEqual([{ args: ['s1'], seen: 'loading' }]);
    expect(keys()).toEqual(['other|', 'pg|app', 'pg|sales']);
    expect(tree().trees.s1?.status).toBe('ready');
  });

  it('refreshProfile of an unknown or disconnected profile keeps the hints', async () => {
    seed();
    await tree().refreshProfile('nope');
    await tree().refreshProfile('off');
    expect(keys()).toEqual(['other|', 'pg|app', 'pg|sales', 's1|']);
  });

  it('closeDatabase clears only the hints of that database, after the node was emptied', async () => {
    await openPg();
    seed();
    const calls = spyInvalidate(() => tree().trees.pg?.dbs.sales);

    expect(await tree().closeDatabase('pg', 'sales')).toBe(true);

    expect(calls).toEqual([{ args: ['pg', 'sales'], seen: undefined }]);
    expect(keys()).toEqual(['other|', 'pg|app', 's1|']);
  });

  it('closeDatabase keeps the hints when CloseDatabase fails', async () => {
    await openPg();
    seed();
    callIPCMock.mockResolvedValue(null as never);

    expect(await tree().closeDatabase('pg', 'sales')).toBe(false);

    expect(keys()).toEqual(['other|', 'pg|app', 'pg|sales', 's1|']);
  });

  it('dropProfile clears every hint of the profile, after its tree was removed', async () => {
    await openPg();
    seed();
    const calls = spyInvalidate(() => tree().trees.pg);

    tree().dropProfile('pg');

    expect(calls).toEqual([{ args: ['pg'], seen: undefined }]);
    expect(keys()).toEqual(['other|', 's1|']);
  });

  describe('schema reload failure (B2, RG-F11-03)', () => {
    const databaseOf = (args: unknown) => (args as { database?: string }[])[0]?.database;
    /** `sales` mở được nhưng GetSchemaTree của `sales` trả null; `onSalesSchema` chạy ngay lúc đó. */
    const routeSalesFails = (onSalesSchema?: () => void) =>
      callIPCMock.mockImplementation((async (binding: unknown, args: unknown) => {
        if (binding === ListDatabases) return { databases: ['app', 'sales'] };
        if (binding === GetSchemaTree) {
          if (databaseOf(args) !== 'sales') return { schemas: [mainSchema] };
          onSalesSchema?.();
          return null;
        }
        return true;
      }) as never);

    it('openDatabase: closes silently, drops dbs.sales, returns false and leaves dbs.app alone (RG-F11-03)', async () => {
      routeSalesFails();
      await tree().openProfile('pg');
      await vi.waitFor(() => expect(tree().trees.pg?.dbs.app?.status).toBe('ready'));
      const app = tree().trees.pg?.dbs.app;

      expect(await tree().openDatabase('pg', 'sales')).toBe(false);

      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: 'pg', database: 'sales' }], {
        showMessage: false,
      });
      expect(tree().trees.pg?.dbs.sales).toBeUndefined();
      expect(tree().trees.pg?.dbs.app).toBe(app);
    });

    it('refreshProfile: drops the stale error hint of the failed database after dbs.sales is gone, keeps app', async () => {
      await openPg();
      callIPCMock.mockClear();
      const calls = spyInvalidate(() => tree().trees.pg?.dbs.sales);
      // Lúc schema của `sales` đang tải, editor đã nạp hint và bị lỗi.
      routeSalesFails(() =>
        useSqlHintStore.setState(state => ({
          hints: { ...state.hints, 'pg|sales': { status: 'error', meta: null }, 'pg|app': entry },
        }))
      );

      await tree().refreshProfile('pg');

      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: 'pg', database: 'sales' }], {
        showMessage: false,
      });
      expect(tree().trees.pg?.dbs.sales).toBeUndefined();
      expect(useSqlHintStore.getState().hints['pg|sales']).toBeUndefined();
      expect(useSqlHintStore.getState().hints['pg|app']).toBe(entry);
      const forSales = calls.find(call => (call.args as unknown[])[1] === 'sales');
      expect(forSales).toEqual({ args: ['pg', 'sales'], seen: undefined });
    });

    it('reopening the database afterwards loads its hints again', async () => {
      await openPg();
      routeSalesFails(() => useSqlHintStore.setState({ hints: { 'pg|sales': { status: 'error', meta: null } } }));
      await tree().refreshProfile('pg');
      callIPCMock.mockClear();
      routePg();

      expect(await tree().openDatabase('pg', 'sales')).toBe(true);
      await useSqlHintStore.getState().ensureHints('pg', 'postgres', 'sales');

      expect(callIPCMock.mock.calls.filter(([binding]) => binding === GetSchemaMetadata)).toHaveLength(1);
    });
  });

  it('reset clears every hint', async () => {
    seed();
    tree().reset();
    expect(keys()).toEqual([]);
  });
});
