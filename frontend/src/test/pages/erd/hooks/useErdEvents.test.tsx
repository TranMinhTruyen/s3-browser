import { renderHook } from '@testing-library/react';
import * as AppEvents from '@wails/events';
import { TakeErdRequests } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { ErdRequest } from '@wails/S3Browser/models';
import { Events } from '@wailsio/runtime';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { useErdEvents } from '@/pages/erd/hooks/useErdEvents';
import { useErdStore } from '@/pages/erd/stores/erdStore';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ TakeErdRequests: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const onMock = vi.mocked(Events.On);
const emitMock = vi.mocked(Events.Emit);

const req = (schema: string): ErdRequest =>
  ({ profileId: 'p1', profileName: 'P', provider: 'postgres', database: 'db', schema }) as ErdRequest;
const handlerOf = (name: string) =>
  onMock.mock.calls.find(([event]) => event === name)?.[1] as unknown as (e: { data: unknown }) => void;
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

describe('useErdEvents', () => {
  const off = vi.fn();
  const openErd = vi.fn();
  const setConnected = vi.fn();
  const sync = vi.fn();
  const loadProfiles = vi.fn();

  beforeEach(() => {
    off.mockReset();
    onMock.mockReset().mockReturnValue(off);
    emitMock.mockReset();
    callIPCMock.mockReset().mockResolvedValue([]);
    openErd.mockReset();
    setConnected.mockReset();
    sync.mockReset();
    loadProfiles.mockReset();
    useErdStore.setState({ tabs: {}, order: [], activeTab: '', openErd, setConnected, loadProfiles } as never);
    useSettingStore.setState({ sync } as never);
  });

  it('registers the three events first, then takes the pending requests and asks for the settings', () => {
    renderHook(() => useErdEvents());

    expect(onMock.mock.calls.map(c => c[0])).toEqual([
      AppEvents.DbErdRequested,
      AppEvents.DbConnectionChanged,
      AppEvents.SettingApplied,
    ]);
    expect(callIPCMock).toHaveBeenCalledWith(TakeErdRequests, [], { showMessage: false });
    expect(emitMock).toHaveBeenCalledWith(AppEvents.SettingSyncRequested);
    const lastOn = Math.max(...onMock.mock.invocationCallOrder);
    expect(callIPCMock.mock.invocationCallOrder[0]).toBeGreaterThan(lastOn);
    expect(emitMock.mock.invocationCallOrder[0]).toBeGreaterThan(lastOn);
  });

  it('opens a tab for every pending request', async () => {
    callIPCMock.mockResolvedValue([req('a'), req('b')]);
    renderHook(() => useErdEvents());
    await settle();

    expect(openErd.mock.calls.map(c => c[0])).toEqual([req('a'), req('b')]);
  });

  it('takes the requests again on db:erd-requested', async () => {
    renderHook(() => useErdEvents());
    await settle();
    callIPCMock.mockResolvedValue([req('later')]);

    handlerOf(AppEvents.DbErdRequested)({ data: null });
    await settle();

    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(openErd).toHaveBeenCalledWith(req('later'));
  });

  it('handles a failed take (null) without opening anything', async () => {
    callIPCMock.mockResolvedValue(null);
    renderHook(() => useErdEvents());
    await settle();

    expect(openErd).not.toHaveBeenCalled();
  });

  it('forwards connection changes to the store', () => {
    renderHook(() => useErdEvents());

    handlerOf(AppEvents.DbConnectionChanged)({ data: { profileId: 'p1', database: 'db', connected: false } });
    handlerOf(AppEvents.DbConnectionChanged)({ data: { profileId: 'p1', database: '', connected: true } });

    expect(setConnected).toHaveBeenNthCalledWith(1, 'p1', 'db', false);
    expect(setConnected).toHaveBeenNthCalledWith(2, 'p1', '', true);
  });

  it('loads the connected profiles on every connection change', () => {
    renderHook(() => useErdEvents());

    handlerOf(AppEvents.DbConnectionChanged)({ data: { profileId: 'p1', database: 'db', connected: true } });
    handlerOf(AppEvents.DbConnectionChanged)({ data: { profileId: 'p2', database: '', connected: false } });

    expect(loadProfiles).toHaveBeenCalledTimes(2);
  });

  it('loads the profiles on start only after every pending request was opened (B5)', async () => {
    callIPCMock.mockResolvedValue([req('a'), req('b')]);
    renderHook(() => useErdEvents());
    expect(loadProfiles).not.toHaveBeenCalled();
    await settle();

    expect(loadProfiles).toHaveBeenCalledTimes(1);
    expect(Math.min(...loadProfiles.mock.invocationCallOrder)).toBeGreaterThan(
      Math.max(...openErd.mock.invocationCallOrder)
    );
  });

  it('loads the profiles on start even when taking the requests failed', async () => {
    callIPCMock.mockResolvedValue(null);
    renderHook(() => useErdEvents());
    await settle();

    expect(openErd).not.toHaveBeenCalled();
    expect(loadProfiles).toHaveBeenCalledTimes(1);
  });

  it('syncs the setting store with the normalized settings of setting:applied', () => {
    renderHook(() => useErdEvents());

    handlerOf(AppEvents.SettingApplied)({ data: { ...DEFAULT_SETTINGS, theme: 'dark', size: 'bogus' } });

    expect(sync).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, theme: 'dark' });
  });

  it('unsubscribes every event on unmount', () => {
    const { unmount } = renderHook(() => useErdEvents());

    unmount();

    expect(off).toHaveBeenCalledTimes(3);
  });

  it('does not lose the request taken by the first StrictMode effect run (it can only be taken once)', async () => {
    callIPCMock.mockResolvedValueOnce([req('only-once')]).mockResolvedValue([]);

    renderHook(() => useErdEvents(), { wrapper: StrictMode });
    await settle();

    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(openErd).toHaveBeenCalledTimes(1);
    expect(openErd).toHaveBeenCalledWith(req('only-once'));
  });
});
