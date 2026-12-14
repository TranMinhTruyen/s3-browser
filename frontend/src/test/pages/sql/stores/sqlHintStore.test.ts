import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { invalidateLoads } from '@/common/utils/ipcUtils';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { loadSchemaMetadata } from '@/pages/sql/utils/dbObjectSource';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ loadSchemaMetadata: vi.fn() }));

const load = vi.mocked(loadSchemaMetadata);
const store = () => useSqlHintStore.getState();
const META = { schemas: [], commands: [] } as unknown as SchemaMetadataOutput;

/** Lượt nạp chỉ hoàn tất khi test cho phép; trả lại signal của lượt đó. */
const pendingLoad = () => {
  let resolve!: (value: SchemaMetadataOutput | null) => void;
  let signal!: AbortSignal;
  load.mockImplementationOnce(((_p: string, _d: string | null, _s: string | null, s: AbortSignal) => {
    signal = s;
    return new Promise(r => {
      resolve = r;
    });
  }) as never);
  return { resolve: (v: SchemaMetadataOutput | null) => resolve(v), signal: () => signal };
};

beforeEach(() => {
  vi.clearAllMocks();
  store().reset();
  vi.mocked(invalidateLoads).mockClear();
  load.mockResolvedValue(META);
});

describe('ensureHints', () => {
  it('loads once per profile and database, with showMessage false, and keeps the metadata as ready', async () => {
    await store().ensureHints('p1', 'postgres', 'app');
    await store().ensureHints('p1', 'postgres', 'app');

    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('p1', 'app', null, expect.any(AbortSignal), false);
    expect(store().hints['p1|app']).toEqual({ status: 'ready', meta: META });
    expect(Object.isFrozen(store().hints['p1|app']?.meta)).toBe(true);
  });

  it('is `loading` with no metadata while the call is in flight, and does not start a second call', async () => {
    const call = pendingLoad();
    const first = store().ensureHints('p1', 'postgres', 'app');
    expect(store().hints['p1|app']).toEqual({ status: 'loading', meta: null });

    await store().ensureHints('p1', 'postgres', 'app');
    expect(load).toHaveBeenCalledTimes(1);

    call.resolve(META);
    await first;
    expect(store().hints['p1|app']?.status).toBe('ready');
  });

  it('keeps each database separate', async () => {
    await store().ensureHints('p1', 'postgres', 'app');
    await store().ensureHints('p1', 'postgres', 'sales');
    expect(load).toHaveBeenCalledTimes(2);
    expect(Object.keys(store().hints).sort()).toEqual(['p1|app', 'p1|sales']);
  });

  it('turns a failed call into `error` and does not call again', async () => {
    load.mockResolvedValueOnce(null);
    await store().ensureHints('p1', 'postgres', 'app');
    expect(store().hints['p1|app']).toEqual({ status: 'error', meta: null });

    await store().ensureHints('p1', 'postgres', 'app');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('uses a null database for SQLite and one key per profile for Redis', async () => {
    await store().ensureHints('lite', 'sqlite', null);
    expect(load).toHaveBeenLastCalledWith('lite', null, null, expect.any(AbortSignal), false);
    expect(store().hints['lite|']?.status).toBe('ready');

    await store().ensureHints('r1', 'redis', '3');
    await store().ensureHints('r1', 'redis', '7');
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith('r1', null, null, expect.any(AbortSignal), false);
    expect(Object.keys(store().hints)).toContain('r1|');
  });

  it('does not set state when the call was aborted meanwhile', async () => {
    const call = pendingLoad();
    const pending = store().ensureHints('p1', 'postgres', 'app');
    store().invalidateHints('p1');
    expect(call.signal().aborted).toBe(true);
    expect(store().hints).toEqual({});

    call.resolve(META);
    await pending;
    expect(store().hints).toEqual({});
  });
});

describe('invalidateHints', () => {
  const seed = async () => {
    await store().ensureHints('p1', 'postgres', 'app');
    await store().ensureHints('p1', 'postgres', 'sales');
    await store().ensureHints('p10', 'postgres', 'app');
  };

  it('removes every entry of the profile and nothing of a profile whose id only starts the same', async () => {
    await seed();
    store().invalidateHints('p1');
    expect(Object.keys(store().hints)).toEqual(['p10|app']);
  });

  it.each([[null], [undefined]])('treats database %s as the whole profile', async database => {
    await seed();
    store().invalidateHints('p1', database);
    expect(Object.keys(store().hints)).toEqual(['p10|app']);
  });

  it('removes only the given database', async () => {
    await seed();
    store().invalidateHints('p1', 'app');
    expect(Object.keys(store().hints).sort()).toEqual(['p10|app', 'p1|sales']);
  });

  it('allows loading again afterwards', async () => {
    await seed();
    store().invalidateHints('p1', 'app');
    await store().ensureHints('p1', 'postgres', 'app');
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('aborts only the in-flight loads it removes', async () => {
    const a = pendingLoad();
    const b = pendingLoad();
    const pa = store().ensureHints('p1', 'postgres', 'app');
    const pb = store().ensureHints('p1', 'postgres', 'sales');

    store().invalidateHints('p1', 'app');
    expect(a.signal().aborted).toBe(true);
    expect(b.signal().aborted).toBe(false);

    a.resolve(META);
    b.resolve(META);
    await Promise.all([pa, pb]);
    expect(Object.keys(store().hints)).toEqual(['p1|sales']);
  });

  it('aborts the in-flight loads of the whole profile', async () => {
    const a = pendingLoad();
    const pa = store().ensureHints('p1', 'postgres', 'app');
    store().invalidateHints('p1');
    expect(a.signal().aborted).toBe(true);
    a.resolve(META);
    await pa;
  });
});

describe('reset', () => {
  it('clears every entry, aborts every load and invalidates the scope', async () => {
    await store().ensureHints('p1', 'postgres', 'app');
    const call = pendingLoad();
    const pending = store().ensureHints('p2', 'postgres', 'app');

    store().reset();

    expect(call.signal().aborted).toBe(true);
    expect(store().hints).toEqual({});
    expect(invalidateLoads).toHaveBeenCalledWith('sqlHint');
    call.resolve(META);
    await pending;
    expect(store().hints).toEqual({});
  });
});
