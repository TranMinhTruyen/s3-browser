import { GetAllDbProfile, ListDatabases, OpenDatabase } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { ErdRequest, SchemaMetadataOutput } from '@wails/S3Browser/models';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { layoutErd } from '@/pages/erd/utils/erdLayout';
import { loadSchemaMetadata, loadSchemas } from '@/pages/sql/utils/dbObjectSource';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  GetAllDbProfile: vi.fn(),
  ListDatabases: vi.fn(),
  OpenDatabase: vi.fn(),
}));
vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ loadSchemaMetadata: vi.fn(), loadSchemas: vi.fn() }));
vi.mock('@/pages/erd/utils/erdLayout', () => ({ layoutErd: vi.fn(), getRootPx: vi.fn(() => 16) }));

const callIPCMock = vi.mocked(callIPC);
const openMock = vi.mocked(OpenDatabase);
const loadMock = vi.mocked(loadSchemaMetadata);
const schemasMock = vi.mocked(loadSchemas);
const layoutMock = vi.mocked(layoutErd);

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};
const state = () => useErdStore.getState();
const schemaList = (...names: string[]) => names.map(name => ({ name })) as never;
const meta = (schema: string) =>
  ({
    schemas: [{ name: schema, tables: [{ name: 't', view: false, columns: [], foreignKeys: [] }] }],
  }) as unknown as SchemaMetadataOutput;
const idOf = (r: ErdRequest) => erdTabId(r);

describe('erdStore pickers', () => {
  let measure: MockInstance<typeof performance.measure>;

  beforeEach(() => {
    useErdStore.setState({ tabs: {}, order: [], activeTab: '', profiles: [], databases: {} });
    // Binding giả trả thẳng body; `callIPC` chỉ chuyển tiếp.
    callIPCMock
      .mockReset()
      .mockImplementation((async (fn: (...a: unknown[]) => unknown, args: unknown[]) => fn(...args)) as never);
    openMock.mockReset().mockResolvedValue(true as never);
    vi.mocked(GetAllDbProfile).mockReset();
    vi.mocked(ListDatabases).mockReset();
    loadMock.mockReset().mockImplementation(async (_p, _d, schema) => meta(schema as string));
    schemasMock.mockReset().mockResolvedValue(schemaList('public', 'sales'));
    layoutMock.mockReset().mockResolvedValue({});
    measure = vi.spyOn(performance, 'measure').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    measure.mockRestore();
  });

  describe('addTab', () => {
    it('appends an empty tab waiting for a database and activates it', () => {
      const first = seedErdTab();

      state().addTab();

      const id = state().activeTab;
      expect(id).not.toBe(first);
      expect(state().order).toEqual([first, id]);
      expect(state().tabs[id]).toMatchObject({
        status: 'new',
        connected: false,
        pick: null,
        schemas: null,
        tables: [],
        request: { profileId: '', profileName: '', provider: '', database: '', schema: '' },
      });
    });

    it('gives every new tab its own id', () => {
      state().addTab();
      state().addTab();

      expect(new Set(state().order).size).toBe(2);
    });
  });

  describe('loadProfiles', () => {
    const profile = (id: string, provider: string) => ({ id, name: `${id}-name`, provider, config: {} });

    it('keeps only connected profiles that support ERD (no MongoDB, no Redis)', async () => {
      vi.mocked(GetAllDbProfile).mockResolvedValue({
        connectedIds: ['pg', 'my', 'mongo', 'redis'],
        dbProfiles: [
          profile('pg', 'postgres'),
          profile('my', 'mysql'),
          profile('mongo', 'mongodb'),
          profile('redis', 'redis'),
          profile('off', 'postgres'),
        ],
      } as never);

      await state().loadProfiles();

      expect(callIPCMock).toHaveBeenCalledWith(GetAllDbProfile, [], { scope: 'Erd/profiles' });
      expect(state().profiles.map(p => p.id)).toEqual(['pg', 'my']);
    });

    describe('tabs of profiles that are no longer connected (B5)', () => {
      const other = erdRequest({ profileId: 'p2', profileName: 'Other', schema: 'x' });

      const seedTwo = (extra = {}) => {
        const first = seedErdTab();
        const second = erdTabId(other);
        useErdStore.setState(s => ({
          tabs: { ...s.tabs, [second]: { ...s.tabs[first], request: other, ...extra } },
          order: [first, second],
        }));
        return [first, second];
      };

      it('marks only the tabs of unconnected profiles as disconnected', async () => {
        const [first, second] = seedTwo();
        vi.mocked(GetAllDbProfile).mockResolvedValue({
          connectedIds: ['p1'],
          dbProfiles: [profile('p1', 'postgres')],
        } as never);

        await state().loadProfiles();

        expect(state().tabs[first].connected).toBe(true);
        expect(state().tabs[second].connected).toBe(false);
      });

      it('never turns a disconnected tab back on, even when its profile is connected', async () => {
        const [first] = seedTwo();
        useErdStore.setState(s => ({ tabs: { ...s.tabs, [first]: { ...s.tabs[first], connected: false } } }));
        vi.mocked(GetAllDbProfile).mockResolvedValue({
          connectedIds: ['p1', 'p2'],
          dbProfiles: [profile('p1', 'postgres')],
        } as never);

        await state().loadProfiles();

        expect(state().tabs[first].connected).toBe(false);
      });

      it('marks every tab as disconnected when no profile is connected', async () => {
        const [first, second] = seedTwo();
        vi.mocked(GetAllDbProfile).mockResolvedValue({ connectedIds: [], dbProfiles: [] } as never);

        await state().loadProfiles();

        expect(state().tabs[first].connected).toBe(false);
        expect(state().tabs[second].connected).toBe(false);
      });

      it('leaves the tabs alone when the call failed', async () => {
        const [first] = seedTwo();
        vi.mocked(GetAllDbProfile).mockResolvedValue(null as never);

        await state().loadProfiles();

        expect(state().tabs[first].connected).toBe(true);
      });
    });

    it('treats missing lists as empty', async () => {
      useErdStore.setState({ profiles: [profile('old', 'postgres')] as never });
      vi.mocked(GetAllDbProfile).mockResolvedValue({} as never);

      await state().loadProfiles();

      expect(state().profiles).toEqual([]);
    });

    it('keeps the previous list when the call failed', async () => {
      useErdStore.setState({ profiles: [profile('old', 'postgres')] as never });
      vi.mocked(GetAllDbProfile).mockResolvedValue(null as never);

      await state().loadProfiles();

      expect(state().profiles.map(p => p.id)).toEqual(['old']);
    });
  });

  describe('loadDatabases', () => {
    it('stores the databases of the profile', async () => {
      vi.mocked(ListDatabases).mockResolvedValue({ databases: ['app', 'sales'] } as never);

      await state().loadDatabases('p1');

      expect(callIPCMock).toHaveBeenCalledWith(ListDatabases, [{ profileId: 'p1' }], {
        scope: 'Erd/databases/p1',
        showMessage: true,
      });
      expect(state().databases).toEqual({ p1: ['app', 'sales'] });
    });

    describe('toast unless a load or a pick that already reports the failure is running (B9)', () => {
      const shows = async () => {
        vi.mocked(ListDatabases).mockResolvedValue({ databases: [] } as never);
        await state().loadDatabases('p1');
        return (callIPCMock.mock.calls[0][2] as { showMessage: boolean }).showMessage;
      };

      it('an open (ready) diagram: toast, nothing else reports it', async () => {
        seedErdTab();
        expect(await shows()).toBe(true);
      });

      it.each(['error', 'layoutError'] as const)('a diagram in %s: toast', async status => {
        seedErdTab({ status });
        expect(await shows()).toBe(true);
      });

      it('a diagram that is loading: no toast, the load reports the failure', async () => {
        seedErdTab({ status: 'loading' });
        expect(await shows()).toBe(false);
      });

      it('an empty tab waits for a database: toast', async () => {
        state().addTab();
        expect(await shows()).toBe(true);
      });

      it('a pick that waits for a database: toast, even over an open diagram', async () => {
        seedErdTab({ pick: erdRequest({ database: '', schema: '' }) });
        expect(await shows()).toBe(true);
      });

      it('a pick that already has a database: no toast, opening it reports the failure', async () => {
        seedErdTab({ pick: erdRequest({ database: 'other', schema: '' }) });
        expect(await shows()).toBe(false);
      });

      it('no tab at all: toast', async () => {
        expect(await shows()).toBe(true);
      });
    });

    it('stores an empty list (not null) when the body has none', async () => {
      vi.mocked(ListDatabases).mockResolvedValue({} as never);

      await state().loadDatabases('p1');

      expect(state().databases.p1).toEqual([]);
    });

    it('leaves the state alone when the call failed', async () => {
      vi.mocked(ListDatabases).mockResolvedValue(null as never);

      await state().loadDatabases('p1');

      expect(state().databases).toEqual({});
    });
  });

  describe('loadSchemaNames', () => {
    it('stores the schema names of a connected PostgreSQL tab', async () => {
      const id = seedErdTab();

      await state().loadSchemaNames(id);

      expect(schemasMock).toHaveBeenCalledWith('p1', 'app', expect.any(AbortSignal), undefined, true);
      expect(state().tabs[id].schemas).toEqual(['public', 'sales']);
    });

    it('is silent while the diagram of the tab is loading (that load reports a broken connection) (B9)', async () => {
      const id = seedErdTab({ status: 'loading' });

      await state().loadSchemaNames(id);

      expect(schemasMock).toHaveBeenCalledWith('p1', 'app', expect.any(AbortSignal), undefined, false);
    });

    it('does not report the failure when the caller passes showMessage=false (loadDatabases reports it)', async () => {
      const id = seedErdTab({ status: 'ready' });

      await state().loadSchemaNames(id, false);

      expect(schemasMock.mock.calls[0][4]).toBe(false);
    });

    it('reports the failure by default and with showMessage=true', async () => {
      const id = seedErdTab({ status: 'ready' });

      await state().loadSchemaNames(id);
      await state().loadSchemaNames(id, true);

      expect(schemasMock.mock.calls.map(c => c[4])).toEqual([true, true]);
    });

    it('stays silent for a loading diagram even when showMessage=true', async () => {
      const id = seedErdTab({ status: 'loading' });

      await state().loadSchemaNames(id, true);

      expect(schemasMock.mock.calls[0][4]).toBe(false);
    });

    it.each(['error', 'layoutError'] as const)('shows the failure for a diagram in %s (B9)', async status => {
      const id = seedErdTab({ status });

      await state().loadSchemaNames(id);

      expect(schemasMock.mock.calls[0][4]).toBe(true);
    });

    it.each([
      ['a missing tab', null],
      ['a disconnected tab', { connected: false }],
    ])('does nothing for %s', async (_, extra) => {
      const id = seedErdTab(extra ?? {});

      await state().loadSchemaNames(extra ? id : 'missing');

      expect(schemasMock).not.toHaveBeenCalled();
    });

    it.each(['mysql', 'sqlite'])('does nothing for %s which has no schema picker', async provider => {
      const id = seedErdTab({}, erdRequest({ provider }));

      await state().loadSchemaNames(id);

      expect(schemasMock).not.toHaveBeenCalled();
    });

    it('keeps the old list when reading fails', async () => {
      const id = seedErdTab({ schemas: ['old'] });
      schemasMock.mockResolvedValue(null);

      await state().loadSchemaNames(id);

      expect(state().tabs[id].schemas).toEqual(['old']);
    });

    it('ignores the answer when the tab was closed meanwhile', async () => {
      const id = seedErdTab();
      const pending = deferred<never>();
      schemasMock.mockReturnValue(pending.promise);

      const run = state().loadSchemaNames(id);
      state().closeTab(id);
      pending.resolve(schemaList('public'));
      await run;

      expect(state().tabs).toEqual({});
    });
  });

  describe('pickTarget', () => {
    const target = (extra: Partial<ErdRequest> = {}) => erdRequest({ database: 'sales_db', schema: '', ...extra });

    it('does nothing for an unknown tab', async () => {
      await state().pickTarget('missing', target());

      expect(openMock).not.toHaveBeenCalled();
      expect(state().tabs).toEqual({});
    });

    it('opens the database, takes `public` as default schema and swaps the tab in place', async () => {
      const first = seedErdTab();
      const second = erdRequest({ schema: 'other' });
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [idOf(second)]: { ...s.tabs[first], request: second } },
        order: [first, idOf(second)],
      }));

      await state().pickTarget(first, target());

      const next = idOf(target({ schema: 'public' }));
      expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: 'p1', database: 'sales_db' }], {
        signal: expect.any(AbortSignal),
      });
      expect(schemasMock).toHaveBeenCalledWith('p1', 'sales_db', expect.any(AbortSignal), undefined, true);
      expect(state().order).toEqual([next, idOf(second)]);
      expect(state().tabs[first]).toBeUndefined();
      expect(state().activeTab).toBe(next);
      expect(state().tabs[next]).toMatchObject({
        status: 'ready',
        connected: true,
        pick: null,
        schemas: ['public', 'sales'],
        request: target({ schema: 'public' }),
      });
      expect(loadMock).toHaveBeenCalledWith('p1', 'sales_db', 'public', expect.any(AbortSignal), true);
    });

    it('toasts a failure to read the schemas of a pick (the user asked for it)', async () => {
      const id = seedErdTab();

      await state().pickTarget(id, target());

      expect(schemasMock.mock.calls[0][4]).toBe(true);
    });

    it('takes `dbo` as default schema of SQL Server', async () => {
      const id = seedErdTab({}, erdRequest({ provider: 'sqlserver', schema: 'dbo' }));
      schemasMock.mockResolvedValue(schemaList('guest', 'dbo'));

      await state().pickTarget(id, target({ provider: 'sqlserver' }));

      expect(state().tabs[idOf(target({ provider: 'sqlserver', schema: 'dbo' }))]).toBeDefined();
    });

    it.each([
      ['postgres', ['zeta', 'alpha'], 'zeta'],
      ['sqlserver', ['guest', 'sys'], 'guest'],
      ['postgres', [], 'public'],
    ])('without the default schema, %s with %j uses %s', async (provider, names, expected) => {
      const id = seedErdTab();
      schemasMock.mockResolvedValue(schemaList(...names));

      await state().pickTarget(id, target({ provider }));

      expect(state().tabs[idOf(target({ provider, schema: expected }))]?.request.schema).toBe(expected);
    });

    it('keeps the schema the user chose', async () => {
      const id = seedErdTab();

      await state().pickTarget(id, target({ schema: 'sales' }));

      expect(state().tabs[idOf(target({ schema: 'sales' }))]).toBeDefined();
    });

    it('uses the database as the schema for MySQL and does not read schemas', async () => {
      const id = seedErdTab();

      await state().pickTarget(id, target({ provider: 'mysql' }));

      const next = idOf(target({ provider: 'mysql', schema: 'sales_db' }));
      expect(schemasMock).not.toHaveBeenCalled();
      expect(state().tabs[next]).toMatchObject({ status: 'ready', schemas: null });
      expect(loadMock).toHaveBeenCalledWith('p1', 'sales_db', 'sales_db', expect.any(AbortSignal), true);
    });

    it('uses `main` for SQLite without opening a database', async () => {
      const id = seedErdTab();
      const sqlite = erdRequest({ provider: 'sqlite', database: '', schema: '' });

      await state().pickTarget(id, sqlite);

      expect(openMock).not.toHaveBeenCalled();
      expect(schemasMock).not.toHaveBeenCalled();
      expect(state().tabs[idOf({ ...sqlite, schema: 'main' })].request.schema).toBe('main');
      expect(loadMock).toHaveBeenCalledWith('p1', null, 'main', expect.any(AbortSignal), true);
    });

    it('waits for a database when the profile has none: shows the pick, opens nothing', async () => {
      const id = seedErdTab();

      await state().pickTarget(id, target({ database: '' }));

      expect(openMock).not.toHaveBeenCalled();
      expect(state().tabs[id].pick).toEqual(target({ database: '' }));
      expect(state().tabs[id].status).toBe('ready');
      expect(state().order).toEqual([id]);
    });

    describe('failures', () => {
      it('keeps the old diagram when the database cannot be opened', async () => {
        const id = seedErdTab();
        openMock.mockResolvedValue(null as never);

        await state().pickTarget(id, target());

        expect(state().tabs[id]).toMatchObject({ pick: null, status: 'ready' });
        expect(state().order).toEqual([id]);
        expect(schemasMock).not.toHaveBeenCalled();
      });

      it('keeps the old diagram when the schemas cannot be read', async () => {
        const id = seedErdTab();
        schemasMock.mockResolvedValue(null);

        await state().pickTarget(id, target());

        expect(state().tabs[id]).toMatchObject({ pick: null, status: 'ready' });
        expect(state().order).toEqual([id]);
      });

      it('fails for MySQL when the open fails (no schema)', async () => {
        const id = seedErdTab({}, erdRequest({ provider: 'mysql' }));
        openMock.mockResolvedValue(null as never);

        await state().pickTarget(id, target({ provider: 'mysql' }));

        expect(state().tabs[id].pick).toBeNull();
      });

      it('an empty tab keeps the chosen profile and drops the database', async () => {
        state().addTab();
        const id = state().activeTab;
        openMock.mockResolvedValue(null as never);

        await state().pickTarget(id, target({ schema: 'x' }));

        expect(state().tabs[id].status).toBe('new');
        expect(state().tabs[id].pick).toEqual({ ...target({ schema: 'x' }), database: '', schema: '' });
      });
    });

    describe('races', () => {
      it('the newer pick wins when the older one is still opening', async () => {
        const id = seedErdTab();
        const first = deferred<boolean>();
        openMock.mockReturnValueOnce(first.promise as never);

        const older = state().pickTarget(id, target({ database: 'one' }));
        const newer = state().pickTarget(id, target({ database: 'two' }));
        await newer;
        first.resolve(true);
        await older;

        expect(state().order).toEqual([idOf(target({ database: 'two', schema: 'public' }))]);
        expect(schemasMock).toHaveBeenCalledTimes(1);
      });

      it('an older pick that is still reading schemas is dropped too', async () => {
        const id = seedErdTab();
        const pending = deferred<never>();
        schemasMock.mockReturnValueOnce(pending.promise);

        const older = state().pickTarget(id, target({ database: 'one' }));
        await vi.waitFor(() => expect(schemasMock).toHaveBeenCalledTimes(1));
        await state().pickTarget(id, target({ database: 'two' }));
        pending.resolve(schemaList('public'));
        await older;

        expect(state().order).toEqual([idOf(target({ database: 'two', schema: 'public' }))]);
      });

      it('closing the tab while opening creates nothing', async () => {
        const id = seedErdTab();
        const pending = deferred<boolean>();
        openMock.mockReturnValueOnce(pending.promise as never);

        const run = state().pickTarget(id, target());
        state().closeTab(id);
        pending.resolve(true);
        await run;

        expect(state().tabs).toEqual({});
        expect(state().order).toEqual([]);
        expect(schemasMock).not.toHaveBeenCalled();
      });

      it('closing the tab while reading schemas creates nothing', async () => {
        const id = seedErdTab();
        const pending = deferred<never>();
        schemasMock.mockReturnValueOnce(pending.promise);

        const run = state().pickTarget(id, target());
        await vi.waitFor(() => expect(schemasMock).toHaveBeenCalled());
        state().closeTab(id);
        pending.resolve(schemaList('public'));
        await run;

        expect(state().tabs).toEqual({});
        expect(loadMock).not.toHaveBeenCalled();
      });

      it('does not steal the focus when the user switched tab meanwhile', async () => {
        const id = seedErdTab();
        state().addTab();
        const blank = state().activeTab;
        const pending = deferred<boolean>();
        openMock.mockReturnValueOnce(pending.promise as never);

        const run = state().pickTarget(id, target());
        pending.resolve(true);
        await run;

        const next = idOf(target({ schema: 'public' }));
        expect(state().order).toEqual([next, blank]);
        expect(state().activeTab).toBe(blank);
      });

      it('a reload still running for the old tab is cancelled by the swap', async () => {
        const id = seedErdTab();
        const slow = deferred<SchemaMetadataOutput | null>();
        loadMock.mockReturnValueOnce(slow.promise);
        const reload = state().load(id, { keepPositions: false });

        await state().pickTarget(id, target());
        slow.resolve(meta('public'));
        await reload;

        expect(state().tabs[id]).toBeUndefined();
        expect(Object.keys(state().tabs)).toEqual([idOf(target({ schema: 'public' }))]);
      });
    });

    describe('target already open', () => {
      const other = erdRequest({ schema: 'sales' });
      const seedTwo = () => {
        const first = seedErdTab();
        useErdStore.setState(s => ({
          tabs: { ...s.tabs, [idOf(other)]: { ...s.tabs[first], request: other, connected: false } },
          order: [first, idOf(other)],
        }));
        return first;
      };

      it('switches to that tab and keeps the current one when it is active', async () => {
        const first = seedTwo();

        await state().pickTarget(first, { ...other, schema: 'sales' });

        expect(state().order).toEqual([first, idOf(other)]);
        expect(state().activeTab).toBe(idOf(other));
        expect(state().tabs[first].pick).toBeNull();
        expect(state().tabs[idOf(other)].connected).toBe(true);
        expect(loadMock).not.toHaveBeenCalled();
      });

      it('does not switch when the picking tab is not the active one', async () => {
        const first = seedTwo();
        state().setActiveTab(idOf(other));

        await state().pickTarget(first, { ...other, schema: 'sales' });

        expect(state().activeTab).toBe(idOf(other));
        expect(state().tabs[first].pick).toBeNull();
        expect(state().tabs[idOf(other)].connected).toBe(false);
      });

      it('closes an empty tab and activates the existing diagram', async () => {
        const first = seedTwo();
        state().addTab();
        const blank = state().activeTab;

        await state().pickTarget(blank, { ...other, schema: 'sales' });

        expect(state().order).toEqual([first, idOf(other)]);
        expect(state().tabs[blank]).toBeUndefined();
        expect(state().activeTab).toBe(idOf(other));
      });

      it('closes an empty tab that is not active without changing the active tab', async () => {
        const first = seedTwo();
        state().addTab();
        const blank = state().activeTab;
        state().setActiveTab(first);

        await state().pickTarget(blank, { ...other, schema: 'sales' });

        expect(state().tabs[blank]).toBeUndefined();
        expect(state().activeTab).toBe(first);
      });

      it('picking the current target again only clears the pick and does not reload', async () => {
        const id = seedErdTab();
        const current = erdRequest();

        await state().pickTarget(id, current);

        expect(state().order).toEqual([id]);
        expect(state().tabs[id]).toMatchObject({ pick: null, status: 'ready' });
        expect(loadMock).not.toHaveBeenCalled();
      });
    });

    it('picking the current target again keeps the positions and the viewport of the diagram (B6)', async () => {
      const viewport = { x: 5, y: 6, zoom: 2 };
      const id = seedErdTab({ viewport });
      const before = state().tabs[id].positions;

      await state().pickTarget(id, erdRequest());

      expect(state().order).toEqual([id]);
      expect(state().tabs[id].positions).toEqual(before);
      expect(state().tabs[id].viewport).toEqual(viewport);
      expect(layoutMock).not.toHaveBeenCalled();
    });

    it('keeps the position of the tab in the strip', async () => {
      const a = seedErdTab({}, erdRequest({ schema: 'a' }));
      const b = idOf(erdRequest({ schema: 'b' }));
      const c = idOf(erdRequest({ schema: 'c' }));
      const base = state().tabs[a];
      useErdStore.setState({
        tabs: {
          [a]: base,
          [b]: { ...base, request: erdRequest({ schema: 'b' }) },
          [c]: { ...base, request: erdRequest({ schema: 'c' }) },
        },
        order: [a, b, c],
        activeTab: b,
      });

      await state().pickTarget(b, target());

      const next = idOf(target({ schema: 'public' }));
      expect(state().order).toEqual([a, next, c]);
      expect(state().activeTab).toBe(next);
    });

    describe('openErd while a pick is running (B7)', () => {
      it('the requested tab stays: the pending pick of that tab is dropped', async () => {
        const id = seedErdTab();
        const pending = deferred<boolean>();
        openMock.mockReturnValueOnce(pending.promise as never);

        const run = state().pickTarget(id, target({ database: 'other' }));
        state().openErd(erdRequest());
        pending.resolve(true);
        await run;

        expect(state().order).toEqual([id]);
        expect(state().activeTab).toBe(id);
        expect(state().tabs[id].pick).toBeNull();
        expect(schemasMock).not.toHaveBeenCalled();
      });

      it('clears a pick that waits for a database', async () => {
        const id = seedErdTab();
        await state().pickTarget(id, target({ database: '' }));
        expect(state().tabs[id].pick).not.toBeNull();

        state().openErd(erdRequest());

        expect(state().tabs[id].pick).toBeNull();
        expect(state().activeTab).toBe(id);
      });
    });

    describe('schema list reuse (P1)', () => {
      it('changing the schema in the same database does not read the schemas again and keeps the list', async () => {
        const id = seedErdTab({ schemas: ['public', 'sales'] });

        await state().pickTarget(id, erdRequest({ schema: 'sales' }));

        const next = idOf(erdRequest({ schema: 'sales' }));
        expect(openMock).toHaveBeenCalledTimes(1);
        expect(schemasMock).not.toHaveBeenCalled();
        expect(state().tabs[next].schemas).toEqual(['public', 'sales']);
      });

      it('reads the schemas once when the tab has none', async () => {
        const id = seedErdTab({ schemas: null });

        await state().pickTarget(id, erdRequest({ schema: 'sales' }));

        expect(schemasMock).toHaveBeenCalledTimes(1);
      });

      it('reads the schemas once for the same database name of another profile', async () => {
        const id = seedErdTab({ schemas: ['public', 'sales'] });

        await state().pickTarget(id, erdRequest({ profileId: 'p9', schema: '' }));

        expect(schemasMock).toHaveBeenCalledTimes(1);
      });

      it('reads the schemas once for another database of the same profile', async () => {
        const id = seedErdTab({ schemas: ['public', 'sales'] });

        await state().pickTarget(id, target());

        expect(schemasMock).toHaveBeenCalledTimes(1);
      });
    });

    it('shows the pending target in `pick` while the database opens', async () => {
      const id = seedErdTab();
      const pending = deferred<boolean>();
      openMock.mockReturnValueOnce(pending.promise as never);

      const run = state().pickTarget(id, target());

      expect(state().tabs[id].pick).toEqual(target());
      pending.resolve(true);
      await run;
    });
  });
});
