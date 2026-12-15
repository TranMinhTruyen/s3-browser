import type { ErdRequest, SchemaMetadataOutput } from '@wails/S3Browser/models';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { getRootPx, layoutErd } from '@/pages/erd/utils/erdLayout';
import { loadSchemaMetadata } from '@/pages/sql/utils/dbObjectSource';

vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ loadSchemaMetadata: vi.fn() }));
vi.mock('@/pages/erd/utils/erdLayout', () => ({ layoutErd: vi.fn(), getRootPx: vi.fn(() => 16) }));

const loadMock = vi.mocked(loadSchemaMetadata);
const layoutMock = vi.mocked(layoutErd);

const request = (extra: Partial<ErdRequest> = {}): ErdRequest =>
  ({
    profileId: 'p1',
    profileName: 'Profile',
    provider: 'postgres',
    database: 'app',
    schema: 'public',
    ...extra,
  }) as ErdRequest;
const idOf = (r: Pick<ErdRequest, 'profileId' | 'database' | 'schema'>) =>
  JSON.stringify([r.profileId, r.database, r.schema]);

const col = (name: string) => ({ name, type: 'int', notNull: false, pk: 0 });
const meta = (withFk = true) =>
  ({
    schemas: [
      {
        name: 'public',
        tables: [
          { name: 'users', view: false, columns: [col('id')], foreignKeys: [] },
          {
            name: 'orders',
            view: false,
            columns: [col('id'), col('user_id')],
            foreignKeys: withFk
              ? [{ name: 'fk_user', columns: ['user_id'], refSchema: 'public', refTable: 'users', refColumns: ['id'] }]
              : [],
          },
        ],
      },
    ],
  }) as unknown as SchemaMetadataOutput;

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const POSITIONS = { 'public/users': { x: 1, y: 2 }, 'public/orders': { x: 3, y: 4 } };
const state = () => useErdStore.getState();
const tab = (r = request()) => state().tabs[idOf(r)];
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('erdStore', () => {
  let measure: MockInstance<typeof performance.measure>;

  beforeEach(() => {
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
    loadMock.mockReset().mockResolvedValue(meta());
    layoutMock.mockReset().mockResolvedValue(POSITIONS);
    measure = vi.spyOn(performance, 'measure').mockImplementation((() => undefined) as never);
  });

  afterEach(() => {
    measure.mockRestore();
  });

  describe('openErd', () => {
    it('creates a loading tab, activates it and loads the schema with an abort signal', async () => {
      state().openErd(request());
      const id = idOf(request());

      expect(state().order).toEqual([id]);
      expect(state().activeTab).toBe(id);
      expect(tab()).toMatchObject({
        status: 'loading',
        connected: true,
        tables: [],
        fks: [],
        viewport: null,
        selected: null,
      });
      expect(tab().request).toEqual(request());
      expect(loadMock).toHaveBeenCalledWith('p1', 'app', 'public', expect.any(AbortSignal), true);

      await vi.waitFor(() => expect(tab().status).toBe('ready'));
    });

    it('passes a null database to the loader for providers without databases', async () => {
      state().openErd(request({ database: '' }));

      expect(loadMock).toHaveBeenCalledWith('p1', null, 'public', expect.any(AbortSignal), true);
      await vi.waitFor(() => expect(tab(request({ database: '' })).status).toBe('ready'));
    });

    it('opening the same request again only activates the tab, marks it connected and does not reload', async () => {
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('ready'));
      state().openErd(request({ schema: 'other' }));
      state().setConnected('p1', '', false);
      expect(state().activeTab).toBe(idOf(request({ schema: 'other' })));
      loadMock.mockClear();

      state().openErd(request());

      expect(state().activeTab).toBe(idOf(request()));
      expect(tab().connected).toBe(true);
      expect(state().order).toHaveLength(2);
      expect(loadMock).not.toHaveBeenCalled();
    });

    it('reloads an existing tab that is in error', async () => {
      loadMock.mockResolvedValueOnce(null);
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('error'));
      loadMock.mockClear();

      state().openErd(request());

      expect(loadMock).toHaveBeenCalledTimes(1);
      await vi.waitFor(() => expect(tab().status).toBe('ready'));
    });

    it('keeps one tab per profile, database and schema', async () => {
      state().openErd(request());
      state().openErd(request({ database: 'other' }));
      state().openErd(request({ profileId: 'p2' }));
      state().openErd(request({ schema: 's2' }));

      expect(state().order).toHaveLength(4);
      await settle();
    });
  });

  describe('load', () => {
    it('builds the graph, lays it out and records the timings', async () => {
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('ready'));

      expect(tab().tables.map(t => t.table)).toEqual(['users', 'orders']);
      expect(tab().fks.map(f => f.name)).toEqual(['fk_user']);
      expect(tab().positions).toEqual(POSITIONS);
      expect(tab().rootPx).toBe(16);
      expect(layoutMock).toHaveBeenCalledWith(tab().tables, tab().fks, 16);
      expect(measure.mock.calls.map(c => c[0])).toEqual(['erd:fetch', 'erd:layout']);
    });

    it('does nothing for an unknown tab', async () => {
      await state().load('missing', { keepPositions: false });

      expect(loadMock).not.toHaveBeenCalled();
    });

    it('shows the error status when the metadata cannot be read', async () => {
      loadMock.mockResolvedValue(null);
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('error'));

      expect(layoutMock).not.toHaveBeenCalled();
    });

    it('keeps the tables and shows layoutError when ELK fails', async () => {
      layoutMock.mockRejectedValue(new Error('elk'));
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('layoutError'));

      expect(tab().tables).toHaveLength(2);
      expect(tab().fks).toHaveLength(1);
      expect(measure.mock.calls.map(c => c[0])).toEqual(['erd:fetch']);
    });

    it('ignores a layout failure of a load that was replaced', async () => {
      const first = deferred<never>();
      layoutMock.mockReturnValueOnce(first.promise as never);
      state().openErd(request());
      await vi.waitFor(() => expect(layoutMock).toHaveBeenCalledTimes(1));
      const second = state().load(idOf(request()), { keepPositions: false });

      first.reject(new Error('late'));
      await second;

      expect(tab().status).toBe('ready');
    });

    it('drops the result of a load whose fetch finishes after a newer load started (abort)', async () => {
      const slow = deferred<SchemaMetadataOutput | null>();
      loadMock.mockReturnValueOnce(slow.promise);
      state().openErd(request());
      const id = idOf(request());
      const signal = loadMock.mock.calls[0][3];
      loadMock.mockResolvedValueOnce(meta(false));
      const newer = state().load(id, { keepPositions: false });

      expect(signal.aborted).toBe(true);
      slow.resolve(meta(true));
      await newer;
      await settle();

      expect(tab().fks).toEqual([]);
      expect(tab().status).toBe('ready');
      expect(layoutMock).toHaveBeenCalledTimes(1);
    });

    it('drops the result when the tab is aborted while ELK runs', async () => {
      const slow = deferred<typeof POSITIONS>();
      layoutMock.mockReturnValueOnce(slow.promise);
      state().openErd(request());
      await vi.waitFor(() => expect(layoutMock).toHaveBeenCalledTimes(1));
      state().closeTab(idOf(request()));
      slow.resolve(POSITIONS);
      await settle();

      expect(state().tabs).toEqual({});
      expect(measure.mock.calls.map(c => c[0])).toEqual(['erd:fetch']);
    });

    it('closing a loading tab aborts its request and the late result does not recreate the tab', async () => {
      const slow = deferred<SchemaMetadataOutput | null>();
      loadMock.mockReturnValueOnce(slow.promise);
      state().openErd(request());
      const signal = loadMock.mock.calls[0][3];

      state().closeTab(idOf(request()));
      slow.resolve(meta());
      await settle();

      expect(signal.aborted).toBe(true);
      expect(state().tabs).toEqual({});
      expect(state().order).toEqual([]);
    });

    describe('keepPositions', () => {
      const ready = async () => {
        state().openErd(request());
        await vi.waitFor(() => expect(tab().status).toBe('ready'));
        layoutMock.mockClear();
      };

      it('skips ELK, keeps positions and the viewport when every table already has a position', async () => {
        await ready();
        state().saveView(
          idOf(request()),
          { 'public/users': { x: 9, y: 9 }, 'public/orders': { x: 8, y: 8 } },
          { x: 1, y: 2, zoom: 3 }
        );

        await state().load(idOf(request()), { keepPositions: true });

        expect(layoutMock).not.toHaveBeenCalled();
        expect(tab().positions['public/users']).toEqual({ x: 9, y: 9 });
        expect(tab().viewport).toEqual({ x: 1, y: 2, zoom: 3 });
        expect(tab().status).toBe('ready');
      });

      it('runs ELK when a table has no position yet (new table)', async () => {
        await ready();
        state().saveView(idOf(request()), { 'public/users': { x: 9, y: 9 } }, { x: 0, y: 0, zoom: 1 });

        await state().load(idOf(request()), { keepPositions: true });

        expect(layoutMock).toHaveBeenCalledTimes(1);
        expect(tab().positions).toEqual(POSITIONS);
        expect(tab().viewport).toBeNull();
      });

      it('runs ELK once and resets the viewport when the root font size changed since the last layout', async () => {
        await ready();
        state().saveView(idOf(request()), POSITIONS, { x: 5, y: 6, zoom: 2 });
        expect(tab().rootPx).toBe(16);
        vi.mocked(getRootPx).mockReturnValue(18);

        try {
          await state().load(idOf(request()), { keepPositions: true });
        } finally {
          vi.mocked(getRootPx).mockReturnValue(16);
        }

        expect(layoutMock).toHaveBeenCalledTimes(1);
        expect(tab().rootPx).toBe(18);
        expect(tab().viewport).toBeNull();
        expect(tab().status).toBe('ready');
      });

      it('lays out and resets the viewport without keepPositions', async () => {
        await ready();
        state().saveView(idOf(request()), POSITIONS, { x: 1, y: 1, zoom: 1 });

        await state().load(idOf(request()), { keepPositions: false });

        expect(layoutMock).toHaveBeenCalledTimes(1);
        expect(tab().viewport).toBeNull();
      });

      it('keeps the selection that still exists and clears the one that vanished', async () => {
        await ready();
        const id = idOf(request());
        state().select(id, { kind: 'table', id: 'public/users' });
        await state().load(id, { keepPositions: true });
        expect(tab().selected).toEqual({ kind: 'table', id: 'public/users' });

        state().select(id, { kind: 'fk', id: 'public/orders#0' });
        await state().load(id, { keepPositions: true });
        expect(tab().selected).toEqual({ kind: 'fk', id: 'public/orders#0' });

        loadMock.mockResolvedValue(meta(false));
        await state().load(id, { keepPositions: true });
        expect(tab().selected).toBeNull();

        state().select(id, { kind: 'table', id: 'public/gone' });
        await state().load(id, { keepPositions: true });
        expect(tab().selected).toBeNull();
      });
    });
  });

  describe('relayout', () => {
    const ready = async () => {
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('ready'));
      layoutMock.mockClear();
      measure.mockClear();
    };

    it('does nothing for an unknown tab', async () => {
      await state().relayout('missing');

      expect(layoutMock).not.toHaveBeenCalled();
    });

    it('lays the same tables out again at the current root size, resets the viewport and does not fetch', async () => {
      await ready();
      const id = idOf(request());
      state().saveView(id, POSITIONS, { x: 1, y: 1, zoom: 2 });
      layoutMock.mockResolvedValue({ 'public/users': { x: 50, y: 60 } });
      loadMock.mockClear();

      const done = state().relayout(id);
      expect(tab().status).toBe('loading');
      await done;

      expect(loadMock).not.toHaveBeenCalled();
      expect(layoutMock).toHaveBeenCalledWith(tab().tables, tab().fks, 16);
      expect(tab()).toMatchObject({
        status: 'ready',
        rootPx: 16,
        viewport: null,
        positions: { 'public/users': { x: 50, y: 60 } },
      });
      expect(measure.mock.calls.map(c => c[0])).toEqual(['erd:layout']);
    });

    it('shows layoutError when ELK fails', async () => {
      await ready();
      layoutMock.mockRejectedValue(new Error('elk'));

      await state().relayout(idOf(request()));

      expect(tab().status).toBe('layoutError');
    });

    it('ignores the result of a relayout that was aborted by closing the tab', async () => {
      await ready();
      const slow = deferred<typeof POSITIONS>();
      layoutMock.mockReturnValueOnce(slow.promise);
      const done = state().relayout(idOf(request()));
      state().closeTab(idOf(request()));
      slow.resolve(POSITIONS);
      await done;

      expect(state().tabs).toEqual({});
      expect(measure).not.toHaveBeenCalled();
    });

    it('ignores a failure of an aborted relayout', async () => {
      await ready();
      const slow = deferred<typeof POSITIONS>();
      layoutMock.mockReturnValueOnce(slow.promise);
      const id = idOf(request());
      const done = state().relayout(id);
      layoutMock.mockResolvedValueOnce({});
      const newer = state().relayout(id);
      slow.reject(new Error('late'));
      await done;
      await newer;

      expect(tab().status).toBe('ready');
    });
  });

  describe('closeTab', () => {
    const open = (...schemas: string[]) => {
      for (const schema of schemas) state().openErd(request({ schema }));
    };
    const id = (schema: string) => idOf(request({ schema }));

    it('activates the next tab when the active one in the middle is closed', async () => {
      open('a', 'b', 'c');
      state().setActiveTab(id('b'));

      state().closeTab(id('b'));

      expect(state().order).toEqual([id('a'), id('c')]);
      expect(state().activeTab).toBe(id('c'));
      expect(state().tabs[id('b')]).toBeUndefined();
      await settle();
    });

    it('activates the previous tab when the last one is closed', async () => {
      open('a', 'b');

      state().closeTab(id('b'));

      expect(state().activeTab).toBe(id('a'));
      await settle();
    });

    it('leaves no active tab when the last tab is closed', async () => {
      open('a');

      state().closeTab(id('a'));

      expect(state().order).toEqual([]);
      expect(state().activeTab).toBe('');
      await settle();
    });

    it('keeps the active tab when another one is closed', async () => {
      open('a', 'b');
      state().setActiveTab(id('a'));

      state().closeTab(id('b'));

      expect(state().activeTab).toBe(id('a'));
      await settle();
    });

    it('ignores an unknown tab', async () => {
      open('a');

      state().closeTab('missing');

      expect(state().order).toEqual([id('a')]);
      expect(state().activeTab).toBe(id('a'));
      await settle();
    });
  });

  describe('setConnected', () => {
    beforeEach(async () => {
      state().openErd(request({ database: 'a' }));
      state().openErd(request({ database: 'b' }));
      state().openErd(request({ profileId: 'p2', database: 'a' }));
      await settle();
    });
    const connected = () => state().order.map(id => state().tabs[id].connected);

    it('with an empty database changes every tab of the profile only', () => {
      state().setConnected('p1', '', false);

      expect(connected()).toEqual([false, false, true]);
    });

    it('with a database changes only the matching tabs of the profile', () => {
      state().setConnected('p1', 'b', false);

      expect(connected()).toEqual([true, false, true]);

      state().setConnected('p1', 'b', true);
      expect(connected()).toEqual([true, true, true]);
    });

    it('ignores a profile without tabs', () => {
      state().setConnected('nope', '', false);

      expect(connected()).toEqual([true, true, true]);
    });
  });

  describe('select, saveView and setActiveTab', () => {
    it('stores the selection, positions and viewport of a tab and ignores unknown tabs', async () => {
      state().openErd(request());
      await vi.waitFor(() => expect(tab().status).toBe('ready'));
      const id = idOf(request());

      state().select(id, { kind: 'table', id: 'public/users' });
      expect(tab().selected).toEqual({ kind: 'table', id: 'public/users' });
      state().select(id, null);
      expect(tab().selected).toBeNull();

      state().saveView(id, { a: { x: 1, y: 1 } }, { x: 2, y: 3, zoom: 4 });
      expect(tab()).toMatchObject({ positions: { a: { x: 1, y: 1 } }, viewport: { x: 2, y: 3, zoom: 4 } });

      state().select('missing', null);
      state().saveView('missing', {}, { x: 0, y: 0, zoom: 1 });
      expect(Object.keys(state().tabs)).toEqual([id]);

      state().setActiveTab('x');
      expect(state().activeTab).toBe('x');
    });
  });
});
