import { act, screen, waitFor } from '@testing-library/react';
import { GetAllDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { Events } from '@wailsio/runtime';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlWorkspace from '@/pages/sql/SqlWorkspace';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { normalizeSqlTabProfiles, restoreSqlTabsFromDisk } from '@/pages/sql/utils/sqlTabPersistence';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ GetAllDbProfile: vi.fn() }));
vi.mock('@wailsio/runtime', async () => {
  const { wailsRuntimeMock } = await import('@/test/_helpers/wailsRuntimeMock');
  return wailsRuntimeMock({ Events: { On: vi.fn() } });
});
vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));
vi.mock('@/pages/sql/navbar/SqlNavbar', () => ({ default: () => <div>sql navbar</div> }));
vi.mock('@/pages/sql/SqlTabPage', () => ({ default: () => <div>sql tab page</div> }));
vi.mock('@/pages/sql/utils/sqlTabPersistence', () => ({
  restoreSqlTabsFromDisk: vi.fn(),
  saveSqlTabState: vi.fn(),
  normalizeSqlTabProfiles: vi.fn(),
  isSqlTabRestoreFailed: vi.fn(() => false),
}));

type Handler = (e: { data: Record<string, unknown> }) => void;
const onMock = vi.mocked(Events.On);
const off = vi.fn();
const invalidateHints = vi.fn();
const originalInvalidate = useSqlHintStore.getState().invalidateHints;
const handlerOf = (name: string) =>
  onMock.mock.calls.find(([event]) => event === name)?.[1] as unknown as Handler | undefined;
const registered = async (name: string) => {
  await waitFor(() => expect(handlerOf(name)).toBeTypeOf('function'));
  return handlerOf(name) as Handler;
};
/** Tab bảng (store luôn có sẵn một tab query trống). */
const tabs = () => Object.values(useSqlTabStore.getState().tabList).filter(tab => tab.table);
const openTable = { profileId: 'p1', database: 'app', schema: 'public', table: 'orders' };

describe('SqlWorkspace: events from the ERD window', () => {
  beforeEach(() => {
    onMock.mockReset().mockReturnValue(off as never);
    off.mockReset();
    invalidateHints.mockReset();
    useSqlHintStore.setState({ invalidateHints });
    useSqlTabStore.getState().reset();
    vi.mocked(callIPC).mockResolvedValue({ dbProfiles: [] } as never);
    vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(true);
    vi.mocked(normalizeSqlTabProfiles).mockReturnValue(false);
    vi.mocked(GetAllDbProfile).mockReset();
  });

  afterEach(() => useSqlHintStore.setState({ invalidateHints: originalInvalidate }));

  it('listens only after the tabs were restored', async () => {
    let finish!: (value: boolean) => void;
    vi.mocked(restoreSqlTabsFromDisk).mockReturnValue(new Promise(resolve => (finish = resolve)));
    renderWithProviders(<SqlWorkspace />);

    expect(handlerOf('db:open-table')).toBeUndefined();
    expect(handlerOf('db:schema-changed')).toBeUndefined();

    await act(async () => finish(true));
    await screen.findByText('sql tab page');
    expect(await registered('db:open-table')).toBeTypeOf('function');
    expect(await registered('db:schema-changed')).toBeTypeOf('function');
  });

  describe('db:open-table', () => {
    it('opens the table structure tab of the table', async () => {
      renderWithProviders(<SqlWorkspace />);
      const handler = await registered('db:open-table');

      act(() => handler({ data: openTable }));

      expect(tabs()).toEqual([{ profileId: 'p1', database: 'app', table: { schema: 'public', name: 'orders' } }]);
    });

    it('turns an empty database (SQLite) into null', async () => {
      renderWithProviders(<SqlWorkspace />);
      const handler = await registered('db:open-table');

      act(() => handler({ data: { ...openTable, database: '', schema: 'main' } }));

      expect(tabs()[0]).toMatchObject({ profileId: 'p1', database: null, table: { schema: 'main', name: 'orders' } });
    });

    it('RG-F15-02: opening the same table again goes back to the old tab, a new table adds a tab', async () => {
      renderWithProviders(<SqlWorkspace />);
      const handler = await registered('db:open-table');

      act(() => handler({ data: openTable }));
      const first = useSqlTabStore.getState().activeTab;
      act(() => handler({ data: { ...openTable, table: 'users' } }));
      const second = useSqlTabStore.getState().activeTab;
      expect(second).not.toBe(first);

      act(() => handler({ data: openTable }));

      expect(useSqlTabStore.getState().activeTab).toBe(first);
      expect(tabs()).toHaveLength(2);
    });
  });

  describe('db:schema-changed', () => {
    it('drops the stale hints of the profile and database', async () => {
      renderWithProviders(<SqlWorkspace />);
      const handler = await registered('db:schema-changed');

      act(() => handler({ data: { profileId: 'p1', database: 'app' } }));

      expect(invalidateHints).toHaveBeenCalledWith('p1', 'app');
    });

    it('uses null for an empty database', async () => {
      renderWithProviders(<SqlWorkspace />);
      const handler = await registered('db:schema-changed');

      act(() => handler({ data: { profileId: 'p1', database: '' } }));

      expect(invalidateHints).toHaveBeenCalledWith('p1', null);
    });
  });

  it('unsubscribes both listeners on unmount', async () => {
    const { unmount } = renderWithProviders(<SqlWorkspace />);
    await registered('db:schema-changed');
    off.mockClear();

    unmount();

    expect(off.mock.calls.length).toBe(onMock.mock.calls.length);
  });
});
