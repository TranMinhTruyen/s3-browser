import { act, renderHook } from '@testing-library/react';
import { CloseDbTab, CountTableRows, ListTableStats } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { tableKey, useTableStats } from '@/pages/sql/hooks/useTableStats';
import type { ObjectScope } from '@/pages/sql/utils/dbObjectSource';

vi.mock('@/common/utils/ipcUtils', async importOriginal => ({
  ...(await importOriginal<object>()),
  callIPC: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);

const SCOPE: ObjectScope = { profileId: 'pg', provider: 'postgres', database: 'app', schema: null, ready: true };
const USERS = { schema: 'public', name: 'users', rows: 10, bytes: null, comment: null };
const KEY = tableKey(USERS);

type Call = { binding: unknown; input: unknown; signal?: AbortSignal; resolve: (body: unknown) => void };
let calls: Call[] = [];

const callsOf = (binding: unknown) => calls.filter(call => call.binding === binding);
const reply = (binding: unknown, index: number, body: unknown) =>
  act(async () => callsOf(binding)[index].resolve(body));

beforeEach(() => {
  calls = [];
  callIPCMock.mockReset();
  callIPCMock.mockImplementation(
    ((binding: unknown, args: unknown[], options?: { signal?: AbortSignal }) =>
      new Promise<unknown>(resolve => {
        calls.push({ binding, input: args[0], signal: options?.signal, resolve });
      })) as typeof callIPC
  );
});

const setup = (scope = SCOPE, active = true) =>
  renderHook(props => useTableStats(props.scope, props.active), { initialProps: { scope, active } });

describe('useTableStats', () => {
  it('loads only once it is active and does not reload after being hidden', async () => {
    const { result, rerender } = setup(SCOPE, false);
    expect(calls).toHaveLength(0);

    rerender({ scope: SCOPE, active: true });
    expect(callsOf(ListTableStats)[0].input).toEqual({ profileId: 'pg', database: 'app' });
    expect(result.current.tables).toBeUndefined();

    rerender({ scope: SCOPE, active: false });
    await reply(ListTableStats, 0, { tables: [USERS] });
    rerender({ scope: SCOPE, active: true });

    expect(result.current.tables).toEqual([USERS]);
    expect(calls).toHaveLength(1);
  });

  it('cancels the old load on a scope change and ignores its late answer', async () => {
    const { result, rerender } = setup();

    rerender({ scope: { ...SCOPE, schema: 'sales' }, active: true });
    expect(callsOf(ListTableStats)[0].signal?.aborted).toBe(true);
    await reply(ListTableStats, 1, null);
    await reply(ListTableStats, 0, { tables: [USERS] });

    expect(result.current.tables).toBeNull();
  });

  it('cancels the load on unmount without closing a connection that never counted', () => {
    const { unmount } = setup();

    unmount();

    expect(callsOf(ListTableStats)[0].signal?.aborted).toBe(true);
    expect(callsOf(CloseDbTab)).toHaveLength(0);
  });

  it('stores an exact count, keeps it when a later count fails and drops it on refresh', async () => {
    const { result } = setup();

    act(() => result.current.toggleCount(USERS));
    expect(result.current.counting).toBe(KEY);
    expect(callsOf(CountTableRows)[0].input).toEqual({
      profileId: 'pg',
      tabId: 'objects',
      database: 'app',
      schema: 'public',
      table: 'users',
    });
    await reply(CountTableRows, 0, 0);
    expect(result.current.counts).toEqual({ [KEY]: 0 });
    expect(result.current.counting).toBeNull();

    act(() => result.current.toggleCount(USERS));
    await reply(CountTableRows, 1, null);
    expect(result.current.counts).toEqual({ [KEY]: 0 });

    act(() => result.current.refresh());
    expect(result.current.counts).toEqual({});
    expect(callsOf(ListTableStats)).toHaveLength(2);
    expect(callsOf(CloseDbTab)).toHaveLength(0);
  });

  it('cancels a count on a second toggle and ignores its late answer', async () => {
    const { result } = setup();

    act(() => result.current.toggleCount(USERS));
    act(() => result.current.toggleCount(USERS));
    await reply(CountTableRows, 0, 5);

    expect(callsOf(CountTableRows)).toHaveLength(1);
    expect(callsOf(CountTableRows)[0].signal?.aborted).toBe(true);
    expect(result.current.counting).toBeNull();
    expect(result.current.counts).toEqual({});
  });

  it.each([
    ['database', { ...SCOPE, database: 'shop' }],
    ['profile', { ...SCOPE, profileId: 'other' }],
  ])('drops counts and closes the count connection when the %s changes', async (_name, next) => {
    const { result, rerender } = setup();
    act(() => result.current.toggleCount(USERS));
    await reply(CountTableRows, 0, 5);
    act(() => result.current.toggleCount({ ...USERS, name: 'orders' }));

    rerender({ scope: next, active: true });

    expect(callsOf(CountTableRows)[1].signal?.aborted).toBe(true);
    expect(result.current.counting).toBeNull();
    expect(result.current.counts).toEqual({});
    expect(callsOf(CloseDbTab).map(call => call.input)).toEqual([{ tabId: 'objects' }]);
  });
});
