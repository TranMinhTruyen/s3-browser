import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSqlTabPersistence } from '@/pages/sql/hooks/useSqlTabPersistence';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { isSqlTabRestoreFailed, saveSqlTabState } from '@/pages/sql/utils/sqlTabPersistence';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CloseDbTab: vi.fn() }));
vi.mock('@/pages/sql/utils/sqlTabPersistence', () => ({
  isSqlTabRestoreFailed: vi.fn(() => false),
  saveSqlTabState: vi.fn(() => Promise.resolve()),
}));

const store = () => useSqlTabStore.getState();
const saveMock = vi.mocked(saveSqlTabState);
const failedMock = vi.mocked(isSqlTabRestoreFailed);

describe('useSqlTabPersistence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    saveMock.mockClear();
    failedMock.mockReturnValue(false);
    store().reset();
  });
  afterEach(() => vi.useRealTimers());

  it('does nothing while disabled', () => {
    renderHook(() => useSqlTabPersistence(false));
    store().setQuery(store().activeTab, 'x');
    vi.advanceTimersByTime(1000);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('saves the serialized state 500ms after the query changes', () => {
    renderHook(() => useSqlTabPersistence(true));
    const id = store().activeTab;
    store().setQuery(id, 'select 1');
    vi.advanceTimersByTime(499);
    expect(saveMock).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock.mock.calls[0][0]).toMatchObject({ tabs: [{ id, query: 'select 1' }], activeTab: id });
  });

  it('schedules a save when only fileEncodings changes and includes the map', () => {
    renderHook(() => useSqlTabPersistence(true));
    useSqlTabStore.setState({ fileEncodings: { 'c:\\a.sql': 'Shift_JIS' } });
    vi.advanceTimersByTime(500);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(saveMock.mock.calls[0][0]).toMatchObject({ fileEncodings: { 'c:\\a.sql': 'Shift_JIS' } });
  });

  it('does not schedule when none of the watched fields change', () => {
    renderHook(() => useSqlTabPersistence(true));
    useSqlTabStore.setState({ fileEncodings: store().fileEncodings, activeTab: store().activeTab });
    vi.advanceTimersByTime(1000);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('skips saving when the restore failed or the payload equals the last saved one', () => {
    renderHook(() => useSqlTabPersistence(true));
    failedMock.mockReturnValue(true);
    store().setQuery(store().activeTab, 'a');
    vi.advanceTimersByTime(500);
    expect(saveMock).not.toHaveBeenCalled();

    failedMock.mockReturnValue(false);
    store().setQuery(store().activeTab, 'b');
    vi.advanceTimersByTime(500);
    expect(saveMock).toHaveBeenCalledTimes(1);

    store().setQuery(store().activeTab, 'c');
    store().setQuery(store().activeTab, 'b');
    vi.advanceTimersByTime(500);
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it('flushes on pagehide, and flush with nothing pending does nothing', () => {
    renderHook(() => useSqlTabPersistence(true));
    window.dispatchEvent(new Event('pagehide'));
    expect(saveMock).not.toHaveBeenCalled();

    store().setQuery(store().activeTab, 'x');
    window.dispatchEvent(new Event('pagehide'));
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes and cancels the timer on unmount', () => {
    const { unmount } = renderHook(() => useSqlTabPersistence(true));
    store().setQuery(store().activeTab, 'x');
    unmount();
    vi.advanceTimersByTime(1000);
    store().setQuery(store().activeTab, 'y');
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(1000);
    expect(saveMock).not.toHaveBeenCalled();
  });
});
