import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CloseDatabase,
  ConnectDb,
  DeleteDbProfileById,
  DisconnectDb,
  ExportDbProfile,
  OpenDatabase,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type UiSizeKey } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { showExportProfileModal } from '@/components/modals/lazyModals';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import DbProfiles from '@/pages/sql/navbar/DbProfiles';
import classes from '@/pages/sql/navbar/DbProfiles.module.css';
import { type DbProfile, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { buildDatabaseNodes } from '@/pages/sql/utils/dbObjectSource';
import { setTableDirty } from '@/pages/sql/utils/dirtyTables';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// jsdom không có layout nên render mọi hàng. Mock tính kích thước mỗi hàng bằng `estimateSize(index)` như virtualizer thật.
const virtual = vi.hoisted(() => ({ measure: vi.fn(), sizes: [] as number[] }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: {
    count: number;
    getItemKey: (i: number) => string;
    estimateSize: (i: number) => number;
  }) => {
    const sizes = Array.from({ length: options.count }, (_, index) => options.estimateSize(index));
    virtual.sizes = sizes;
    return {
      measure: () => virtual.measure(),
      getVirtualItems: () =>
        sizes.map((size, index) => ({
          key: options.getItemKey(index),
          index,
          size,
          start: sizes.slice(0, index).reduce((sum, s) => sum + s, 0),
        })),
      getTotalSize: () => sizes.reduce((sum, s) => sum + s, 0),
    };
  },
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  CloseDatabase: vi.fn(),
  OpenDatabase: vi.fn(),
  ListDatabases: vi.fn(),
  ConnectDb: vi.fn(),
  DeleteDbProfileById: vi.fn(),
  DisconnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  GetSchemaTree: vi.fn(),
  GetAllDbProfile: vi.fn(),
  ExportDbProfile: vi.fn(),
}));
vi.mock('@/components/modals/lazyModals', () => ({ showExportProfileModal: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));

const confirmMock = vi.mocked(ConfirmModal.show);
const modalMock = vi.mocked(DbProfileModal.show);
const exportModalMock = vi.mocked(showExportProfileModal);
const callIPCMock = vi.mocked(callIPC);

const PG_PROFILES = [
  pgProfile('mock-pg-local', { name: 'Local PostgreSQL', hasSecret: true }),
  pgProfile('mock-pg-staging', { name: 'Staging PostgreSQL', color: '#d3f9d8', hasSecret: true }),
];

const addSqlite = (extra: Partial<DbProfile> = {}) =>
  useDbProfileStore.setState(state => ({
    dbProfiles: {
      ...state.dbProfiles,
      'sqlite-1': sqliteProfile('sqlite-1', { name: 'Local SQLite', ...extra }),
    },
  }));
const flush = () => act(async () => {});

const card = (name: string) => screen.getByText(name).closest<HTMLElement>('.mantine-Card-root')!;
const profile = (id: string) => useDbProfileStore.getState().dbProfiles[id];

async function openMenu(name: string) {
  fireEvent.contextMenu(card(name));
  return await screen.findAllByRole('menuitem');
}

async function clickMenuItem(user: ReturnType<typeof userEvent.setup>, name: string, item: string) {
  const items = await openMenu(name);
  await user.click(items.find(i => i.textContent === item)!);
}

describe('DbProfiles', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({ dbProfiles: toProfileMap(...PG_PROFILES) });
    callIPCMock.mockReset();
    modalMock.mockClear();
    confirmMock.mockClear();
    useSqlTabStore.getState().reset();
    useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    confirmMock.mockResolvedValue(true as never);
  });

  it('lists every profile in store order', () => {
    renderWithProviders(<DbProfiles />);
    expect(screen.getAllByText(/PostgreSQL$|SQLite$/).filter(e => e.closest('.mantine-Card-root'))).not.toHaveLength(0);
    for (const p of PG_PROFILES) expect(screen.getByText(p.name)).toBeInTheDocument();
    expect(screen.queryByText(/No database profiles yet/)).not.toBeInTheDocument();
  });

  it('shows the empty message when there are no profiles', () => {
    useDbProfileStore.setState({ dbProfiles: {} });
    renderWithProviders(<DbProfiles />);
    expect(screen.getByText('No database profiles yet. Use the buttons above to create one.')).toBeInTheDocument();
  });

  describe('interface size', () => {
    const row = (name: string) => card(name).parentElement as HTMLElement;
    const setSize = (size: UiSizeKey) => act(() => useSettingStore.setState(st => ({ draft: { ...st.draft, size } })));

    it('keeps the 68px card and the 8px gap above the next card at the medium size', () => {
      renderWithProviders(<DbProfiles />);
      // Khoảng cách được tính vào chiều cao của mọi thẻ trừ thẻ đầu (trước đây đặt bằng `gap` của virtualizer).
      expect(virtual.sizes).toEqual([68, 76]);
      expect(row('Local PostgreSQL')).toHaveStyle({ height: '68px', transform: 'translateY(0px)' });
      expect(row('Staging PostgreSQL')).toHaveStyle({ height: '76px', transform: 'translateY(68px)' });
    });

    it.each([
      ['small', 60, 67],
      ['large', 77, 86],
    ] as const)('rounds the scaled card height and gap to whole px at the %s size', (size, height, second) => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size } });
      renderWithProviders(<DbProfiles />);
      expect(virtual.sizes).toEqual([height, second]);
      expect(row('Local PostgreSQL')).toHaveStyle({ height: `${height}px` });
      expect(row('Staging PostgreSQL')).toHaveStyle({ height: `${second}px`, transform: `translateY(${height}px)` });
    });

    it('measures once after the size changes and not on mount', async () => {
      renderWithProviders(<DbProfiles />);
      expect(virtual.measure).not.toHaveBeenCalled();

      await setSize('large');

      expect(virtual.measure).toHaveBeenCalledTimes(1);
    });
  });

  describe('double click', () => {
    it('connects a disconnected profile through the backend and toasts', async () => {
      callIPCMock.mockResolvedValue(true as never);
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Local PostgreSQL'));
      await flush();
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'mock-pg-local' }]);
      expect(profile('mock-pg-local')?.isConnected).toBe(true);
      expect(toast.success).toHaveBeenCalledWith('Connected to Local PostgreSQL');
    });

    it('connects a SQLite profile without a saved password directly', async () => {
      callIPCMock.mockResolvedValue(true as never);
      addSqlite();
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Local SQLite'));
      await flush();
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'sqlite-1' }]);
      expect(modalMock).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Connected to Local SQLite');
    });

    it.each([
      ['postgres', pgProfile('pg-nosecret', { name: 'No Secret PG' })],
      ['mysql', pgProfile('my-nosecret', { name: 'No Secret MySQL', provider: 'mysql' })],
    ])('opens the connect modal for a %s profile without a saved password', async (_p, noSecret) => {
      useDbProfileStore.setState({ dbProfiles: toProfileMap(noSecret) });
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card(noSecret.name));
      await flush();
      expect(modalMock).toHaveBeenCalledWith({ profile: noSecret, mode: 'connect' });
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('opens the connect modal from the Connect menu item for a profile without a saved password', async () => {
      const noSecret = pgProfile('pg-nosecret', { name: 'No Secret PG' });
      useDbProfileStore.setState({ dbProfiles: toProfileMap(noSecret) });
      renderWithProviders(<DbProfiles />);
      await clickMenuItem(userEvent.setup(), 'No Secret PG', 'Connect');
      expect(modalMock).toHaveBeenCalledWith({ profile: noSecret, mode: 'connect' });
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('does not open the modal for a connected profile without a saved password', async () => {
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(pgProfile('pg-c', { name: 'Conn PG', isConnected: true })),
      });
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Conn PG'));
      await flush();
      expect(modalMock).not.toHaveBeenCalled();
    });

    it('does not open the modal for a busy profile without a saved password', async () => {
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(pgProfile('pg-b', { name: 'Busy PG' })),
        busy: { 'pg-b': true },
      });
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Busy PG'));
      await flush();
      expect(modalMock).not.toHaveBeenCalled();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('does nothing for an already connected profile', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Local PostgreSQL'));
      await flush();
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  describe('busy profile', () => {
    const setBusy = (key: string) => useDbProfileStore.setState({ busy: { [key]: true } });

    it('disables Connect, Edit and Delete in the menu while connecting, and Export stays enabled', async () => {
      setBusy('mock-pg-local');
      renderWithProviders(<DbProfiles />);
      const items = await openMenu('Local PostgreSQL');
      const byName = (n: string) => items.find(i => i.textContent === n)!;
      expect(byName('Connect')).toBeDisabled();
      expect(byName('Edit')).toBeDisabled();
      expect(byName('Delete')).toBeDisabled();
      expect(byName('Export')).toBeEnabled();
    });

    it('disables Disconnect, Refresh and Delete in the menu of a connected profile while busy', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      setBusy('mock-pg-local');
      renderWithProviders(<DbProfiles />);
      const items = await openMenu('Local PostgreSQL');
      for (const n of ['Disconnect', 'Refresh', 'Delete']) {
        expect(items.find(i => i.textContent === n)).toBeDisabled();
      }
    });

    it('keeps the menu items enabled when the profile is not busy', async () => {
      renderWithProviders(<DbProfiles />);
      const items = await openMenu('Local PostgreSQL');
      for (const i of items) expect(i).toBeEnabled();
    });

    it('does not disable the menu of a profile that is not the busy one', async () => {
      setBusy('mock-pg-local');
      renderWithProviders(<DbProfiles />);
      const items = await openMenu('Staging PostgreSQL');
      for (const i of items) expect(i).toBeEnabled();
    });

    it('double click on a busy profile does not connect', async () => {
      setBusy('mock-pg-local');
      renderWithProviders(<DbProfiles />);
      fireEvent.doubleClick(card('Local PostgreSQL'));
      await flush();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it('shows a loader on the card while connecting and removes it afterwards', async () => {
      let release!: (value: unknown) => void;
      callIPCMock.mockReturnValue(new Promise(resolve => (release = resolve)) as never);
      renderWithProviders(<DbProfiles />);
      expect(card('Local PostgreSQL').querySelector('.mantine-Loader-root')).toBeNull();

      fireEvent.doubleClick(card('Local PostgreSQL'));
      await flush();
      expect(card('Local PostgreSQL').querySelector('.mantine-Loader-root')).not.toBeNull();

      fireEvent.doubleClick(card('Local PostgreSQL'));
      await act(async () => release(true));
      expect(callIPCMock).toHaveBeenCalledTimes(1);
      expect(card('Local PostgreSQL').querySelector('.mantine-Loader-root')).toBeNull();
    });

    // Trong cùng một act, handler còn giữ props cũ (chưa bận) nên chỉ guard đọc từ store mới chặn được.
    it('the double click handler returns early when the profile became busy before the re-render', async () => {
      renderWithProviders(<DbProfiles />);
      act(() => {
        setBusy('mock-pg-local');
        fireEvent.doubleClick(card('Local PostgreSQL'));
      });
      await flush();
      expect(callIPCMock).not.toHaveBeenCalled();
    });

    it.each(['Connect', 'Disconnect', 'Edit', 'Delete'])(
      'menu %s returns early when the profile became busy before the re-render',
      async name => {
        useDbProfileStore.getState().setConnected('mock-pg-local', name === 'Disconnect' || name === 'Delete');
        renderWithProviders(<DbProfiles />);
        const item = (await openMenu('Local PostgreSQL')).find(i => i.textContent === name)!;
        act(() => {
          setBusy('mock-pg-local');
          fireEvent.click(item);
        });
        await flush();
        expect(callIPCMock).not.toHaveBeenCalled();
        expect(modalMock).not.toHaveBeenCalled();
        expect(confirmMock).not.toHaveBeenCalled();
        expect(profile('mock-pg-local')).toBeDefined();
      }
    );
  });

  describe('SQLite profile (real backend)', () => {
    beforeEach(() => addSqlite());

    it('double click connects through ConnectDb, sets the flag and toasts', async () => {
      callIPCMock.mockResolvedValue(true as never);
      renderWithProviders(<DbProfiles />);

      fireEvent.doubleClick(card('Local SQLite'));
      await flush();

      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'sqlite-1' }]);
      expect(profile('sqlite-1')?.isConnected).toBe(true);
      expect(toast.success).toHaveBeenCalledWith('Connected to Local SQLite');
    });

    it('does not change the flag nor toast when the connect fails', async () => {
      callIPCMock.mockResolvedValue(null);
      renderWithProviders(<DbProfiles />);

      fireEvent.doubleClick(card('Local SQLite'));
      await flush();

      expect(profile('sqlite-1')?.isConnected).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('Disconnect calls DisconnectDb, clears the flag and toasts', async () => {
      addSqlite({ isConnected: true });
      callIPCMock.mockResolvedValue(true as never);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Disconnect');

      await waitFor(() => expect(profile('sqlite-1')?.isConnected).toBe(false));
      expect(callIPCMock).toHaveBeenCalledWith(DisconnectDb, [{ profileId: 'sqlite-1' }]);
      expect(toast.success).toHaveBeenCalledWith('Disconnected from Local SQLite');
    });

    it('keeps the profile connected and silent when the disconnect fails', async () => {
      addSqlite({ isConnected: true });
      callIPCMock.mockResolvedValue(null);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Disconnect');

      await waitFor(() => expect(callIPCMock).toHaveBeenCalled());
      expect(profile('sqlite-1')?.isConnected).toBe(true);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('deleting a connected profile asks twice, calls DeleteDbProfileById, then removes it and clears tabs', async () => {
      addSqlite({ isConnected: true });
      const tabId = useSqlTabStore.getState().activeTab;
      useSqlTabStore.getState().setTabProfile(tabId, 'sqlite-1');
      callIPCMock.mockResolvedValue(true as never);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Delete');

      await waitFor(() => expect(profile('sqlite-1')).toBeUndefined());
      expect(confirmMock).toHaveBeenCalledTimes(2);
      expect(callIPCMock).toHaveBeenCalledWith(DeleteDbProfileById, [
        { id: 'sqlite-1', name: 'Local SQLite', config: {} },
      ]);
      expect(useSqlTabStore.getState().tabList[tabId].profileId).toBeNull();
      expect(toast.success).toHaveBeenCalledWith('Deleted Local SQLite');
    });

    it('keeps the profile, the tab link and shows no toast when the backend refuses to delete', async () => {
      const tabId = useSqlTabStore.getState().activeTab;
      useSqlTabStore.getState().setTabProfile(tabId, 'sqlite-1');
      callIPCMock.mockResolvedValue(null);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Delete');

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(DeleteDbProfileById, expect.anything()));
      await flush();
      expect(profile('sqlite-1')).toBeDefined();
      expect(useSqlTabStore.getState().tabList[tabId].profileId).toBe('sqlite-1');
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  describe('context menu', () => {
    it('offers Connect, Edit, Export and Delete for a disconnected profile', async () => {
      renderWithProviders(<DbProfiles />);
      expect((await openMenu('Local PostgreSQL')).map(i => i.textContent)).toEqual([
        'Connect',
        'Edit',
        'Export',
        'Delete',
      ]);
    });

    it('offers Disconnect, Refresh, Export and Delete (no Edit) for a connected profile', async () => {
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderWithProviders(<DbProfiles />);
      expect((await openMenu('Local PostgreSQL')).map(i => i.textContent)).toEqual([
        'Disconnect',
        'Refresh',
        'Export',
        'Delete',
      ]);
    });

    it('Connect connects the right-clicked profile', async () => {
      callIPCMock.mockResolvedValue(true as never);
      renderWithProviders(<DbProfiles />);
      await clickMenuItem(userEvent.setup(), 'Staging PostgreSQL', 'Connect');
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'mock-pg-staging' }]);
      expect(profile('mock-pg-staging')?.isConnected).toBe(true);
      expect(profile('mock-pg-local')?.isConnected).toBe(false);
      expect(toast.success).toHaveBeenCalledWith('Connected to Staging PostgreSQL');
    });

    it('Disconnect disconnects the profile through the backend and toasts', async () => {
      callIPCMock.mockResolvedValue(true as never);
      useDbProfileStore.getState().setConnected('mock-pg-local', true);
      renderWithProviders(<DbProfiles />);
      await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Disconnect');
      await waitFor(() => expect(profile('mock-pg-local')?.isConnected).toBe(false));
      expect(callIPCMock).toHaveBeenCalledWith(DisconnectDb, [{ profileId: 'mock-pg-local' }]);
      expect(toast.success).toHaveBeenCalledWith('Disconnected from Local PostgreSQL');
    });

    it('Edit opens the profile modal with the current profile', async () => {
      renderWithProviders(<DbProfiles />);
      await clickMenuItem(userEvent.setup(), 'Staging PostgreSQL', 'Edit');
      expect(modalMock).toHaveBeenCalledWith({ profile: profile('mock-pg-staging') });
    });

    describe('Export (R2)', () => {
      const exportProps = () =>
        exportModalMock.mock.calls[0]?.[0] as unknown as {
          profile: unknown;
          hasSecret: boolean;
          onExport: (input: unknown, signal: AbortSignal) => Promise<string | null>;
        };

      it('opens the export modal with id, name and hasSecret, without a toast or backend call', async () => {
        renderWithProviders(<DbProfiles />);
        await clickMenuItem(userEvent.setup(), 'Staging PostgreSQL', 'Export');

        expect(exportModalMock).toHaveBeenCalledExactlyOnceWith({
          profile: expect.objectContaining({ id: 'mock-pg-staging', name: 'Staging PostgreSQL' }),
          hasSecret: true,
          onExport: expect.any(Function),
        });
        expect(toast.info).not.toHaveBeenCalled();
        expect(callIPCMock).not.toHaveBeenCalled();
      });

      it('passes hasSecret=false for a profile without a saved password (SQLite)', async () => {
        addSqlite({ name: 'Disk' });
        renderWithProviders(<DbProfiles />);
        await clickMenuItem(userEvent.setup(), 'Disk', 'Export');

        expect(exportProps().hasSecret).toBe(false);
      });

      it('onExport calls ExportDbProfile with the input and the signal and returns the path', async () => {
        callIPCMock.mockResolvedValue('C:/out/s.json' as never);
        renderWithProviders(<DbProfiles />);
        await clickMenuItem(userEvent.setup(), 'Staging PostgreSQL', 'Export');
        const signal = new AbortController().signal;
        const input = { id: 'mock-pg-staging', includeSecret: true, password: 'password1' };

        await expect(exportProps().onExport(input, signal)).resolves.toBe('C:/out/s.json');

        expect(callIPCMock).toHaveBeenCalledExactlyOnceWith(ExportDbProfile, [input], { signal });
      });

      it('does not open the export modal when the profile was removed while the menu was open', async () => {
        renderWithProviders(<DbProfiles />);
        const items = await openMenu('Staging PostgreSQL');
        act(() => useDbProfileStore.setState({ dbProfiles: {} }));

        await userEvent.click(items.find(i => i.textContent === 'Export')!);

        expect(exportModalMock).not.toHaveBeenCalled();
      });

      it('onExport returns null when the backend fails', async () => {
        callIPCMock.mockResolvedValue(null as never);
        renderWithProviders(<DbProfiles />);
        await clickMenuItem(userEvent.setup(), 'Staging PostgreSQL', 'Export');

        await expect(
          exportProps().onExport({ id: 'mock-pg-staging', includeSecret: false }, new AbortController().signal)
        ).resolves.toBeNull();
      });
    });

    describe('Delete', () => {
      beforeEach(() => callIPCMock.mockResolvedValue(true as never));

      it('deletes a PostgreSQL profile through the backend too', async () => {
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(profile('mock-pg-local')).toBeUndefined());
        expect(callIPCMock).toHaveBeenCalledWith(DeleteDbProfileById, [
          { id: 'mock-pg-local', name: 'Local PostgreSQL', config: {} },
        ]);
      });

      it('confirms once for a disconnected profile, deletes it and clears it from tabs', async () => {
        const tabId = useSqlTabStore.getState().activeTab;
        useSqlTabStore.getState().setTabProfile(tabId, 'mock-pg-local');
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(profile('mock-pg-local')).toBeUndefined());
        expect(confirmMock).toHaveBeenCalledTimes(1);
        expect(confirmMock).toHaveBeenCalledWith({ type: 'warning', confirmCode: 'C000002', danger: true });
        expect(useSqlTabStore.getState().tabList[tabId].profileId).toBeNull();
        expect(toast.success).toHaveBeenCalledWith('Deleted Local PostgreSQL');
        await waitFor(() => expect(screen.queryByText('Local PostgreSQL')).not.toBeInTheDocument());
      });

      it('asks to disconnect first, then to delete, for a connected profile', async () => {
        useDbProfileStore.getState().setConnected('mock-pg-local', true);
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(profile('mock-pg-local')).toBeUndefined());
        expect(confirmMock.mock.calls.map(c => (c[0] as { confirmCode: string }).confirmCode)).toEqual([
          'C000003',
          'C000002',
        ]);
      });

      it('keeps a connected profile when the disconnect warning is declined', async () => {
        useDbProfileStore.getState().setConnected('mock-pg-local', true);
        confirmMock.mockResolvedValueOnce(false as never);
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
        expect(profile('mock-pg-local')).toBeDefined();
        expect(toast.success).not.toHaveBeenCalled();
      });

      it('keeps the profile and tab link when the delete confirmation is declined', async () => {
        const tabId = useSqlTabStore.getState().activeTab;
        useSqlTabStore.getState().setTabProfile(tabId, 'mock-pg-local');
        confirmMock.mockResolvedValue(false as never);
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
        expect(profile('mock-pg-local')).toBeDefined();
        expect(useSqlTabStore.getState().tabList[tabId].profileId).toBe('mock-pg-local');
        expect(toast.success).not.toHaveBeenCalled();
      });

      it('SP-22 F7: marks only the delete confirmation as dangerous, not the disconnect one', async () => {
        useDbProfileStore.getState().setConnected('mock-pg-local', true);
        renderWithProviders(<DbProfiles />);

        await clickMenuItem(userEvent.setup(), 'Local PostgreSQL', 'Delete');

        await waitFor(() => expect(profile('mock-pg-local')).toBeUndefined());
        expect(confirmMock.mock.calls.map(c => c[0])).toEqual([
          { type: 'warning', confirmCode: 'C000003' },
          { type: 'warning', confirmCode: 'C000002', danger: true },
        ]);
      });
    });

    it('does not open a menu, and suppresses the native one, on the empty area of the list', async () => {
      renderWithProviders(<DbProfiles />);
      const list = card('Local PostgreSQL').parentElement!.parentElement!;

      const notPrevented = fireEvent.contextMenu(list);
      await flush();

      expect(notPrevented).toBe(false);
      expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    });

    it('closes the menu when its profile is deleted from the store', async () => {
      renderWithProviders(<DbProfiles />);
      await openMenu('Local PostgreSQL');

      act(() => useDbProfileStore.getState().deleteDbProfile('mock-pg-local'));

      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    describe('stale menu (the profile changed while the menu was open)', () => {
      it('Disconnect does nothing when the profile is no longer connected', async () => {
        useDbProfileStore.getState().setConnected('mock-pg-local', true);
        renderWithProviders(<DbProfiles />);
        const items = await openMenu('Local PostgreSQL');
        const disconnect = items.find(i => i.textContent === 'Disconnect')!;

        act(() => {
          useDbProfileStore.getState().setConnected('mock-pg-local', false);
          fireEvent.click(disconnect);
        });

        expect(profile('mock-pg-local')?.isConnected).toBe(false);
        expect(toast.success).not.toHaveBeenCalled();
      });

      it('Edit and Delete do nothing when the profile was removed', async () => {
        renderWithProviders(<DbProfiles />);
        await openMenu('Local PostgreSQL');
        act(() => useDbProfileStore.getState().deleteDbProfile('mock-pg-local'));
        const hidden = screen.getAllByRole('menuitem', { hidden: true });

        fireEvent.click(hidden.find(i => i.textContent === 'Edit')!);
        fireEvent.click(hidden.find(i => i.textContent === 'Delete')!);
        await flush();

        expect(modalMock).not.toHaveBeenCalled();
        expect(confirmMock).not.toHaveBeenCalled();
      });
    });

    it('closes the open menu when the list scrolls', async () => {
      renderWithProviders(<DbProfiles />);
      const scroller = card('Local PostgreSQL').parentElement!.parentElement!.parentElement!;
      await openMenu('Local PostgreSQL');

      fireEvent.scroll(scroller);

      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it('closes the menu with Escape', async () => {
      renderWithProviders(<DbProfiles />);
      await openMenu('Local PostgreSQL');

      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });
  });

  describe('uncommitted row changes in the tables of a profile', () => {
    const codes = () => confirmMock.mock.calls.map(c => (c[0] as { confirmCode: string }).confirmCode);
    const dirtyTabs: string[] = [];

    /** Mở tab bảng của profile và đánh dấu có thay đổi; `dirty` false thì giữ nguyên trạng thái sạch. */
    const openTable = (profileId: string, dirty = true) => {
      useSqlTabStore.getState().openTableTab(profileId, null, 'main', `t${dirtyTabs.length}`);
      const tab = useSqlTabStore.getState().activeTab as string;
      if (dirty) setTableDirty(tab, true);
      dirtyTabs.push(tab);
      return tab;
    };

    beforeEach(() => {
      addSqlite({ isConnected: true });
      callIPCMock.mockResolvedValue(true as never);
    });

    afterEach(() => {
      for (const tab of dirtyTabs.splice(0)) setTableDirty(tab, false);
    });

    it('Disconnect asks C000013 with the profile name, then disconnects and closes the tables when confirmed', async () => {
      const tab = openTable('sqlite-1');
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Disconnect');

      await waitFor(() => expect(profile('sqlite-1')?.isConnected).toBe(false));
      expect(confirmMock).toHaveBeenCalledWith({
        type: 'warning',
        confirmCode: 'C000013',
        params: { name: 'Local SQLite' },
      });
      expect(callIPCMock).toHaveBeenCalledWith(DisconnectDb, [{ profileId: 'sqlite-1' }]);
      expect(useSqlTabStore.getState().tabList[tab]).toBeUndefined();
      expect(toast.success).toHaveBeenCalledWith('Disconnected from Local SQLite');
    });

    it('Disconnect declined keeps the connection, the tables and stays silent', async () => {
      const tab = openTable('sqlite-1');
      confirmMock.mockResolvedValue(false as never);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Disconnect');

      await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
      await flush();
      expect(callIPCMock).not.toHaveBeenCalledWith(DisconnectDb, expect.anything());
      expect(profile('sqlite-1')?.isConnected).toBe(true);
      expect(useSqlTabStore.getState().tabList[tab]).toBeDefined();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([
      ['a clean table tab', () => openTable('sqlite-1', false)],
      ['a dirty table tab of another profile', () => openTable('mock-pg-local')],
      [
        'a plain SQL tab marked dirty',
        () => {
          const tab = useSqlTabStore.getState().activeTab as string;
          useSqlTabStore.getState().setTabProfile(tab, 'sqlite-1');
          setTableDirty(tab, true);
          dirtyTabs.push(tab);
        },
      ],
    ])('Disconnect does not ask with %s', async (_name, setup) => {
      setup();
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Disconnect');

      await waitFor(() => expect(profile('sqlite-1')?.isConnected).toBe(false));
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it('Delete asks C000002, then C000013, then deletes when both are confirmed (connected: C000003 first)', async () => {
      openTable('sqlite-1');
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Delete');

      await waitFor(() => expect(profile('sqlite-1')).toBeUndefined());
      expect(codes()).toEqual(['C000003', 'C000002', 'C000013']);
    });

    it('Delete declined at the discard question keeps the profile and the tables', async () => {
      const tab = openTable('sqlite-1');
      useDbProfileStore.getState().setConnected('sqlite-1', false);
      confirmMock.mockResolvedValueOnce(true as never).mockResolvedValueOnce(false as never);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Delete');

      await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(2));
      await flush();
      expect(codes()).toEqual(['C000002', 'C000013']);
      expect(profile('sqlite-1')).toBeDefined();
      expect(callIPCMock).not.toHaveBeenCalledWith(DeleteDbProfileById, expect.anything());
      expect(useSqlTabStore.getState().tabList[tab]).toBeDefined();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('Delete without dirty tables asks only the old questions', async () => {
      openTable('sqlite-1', false);
      useDbProfileStore.getState().setConnected('sqlite-1', false);
      renderWithProviders(<DbProfiles />);

      await clickMenuItem(userEvent.setup(), 'Local SQLite', 'Delete');

      await waitFor(() => expect(profile('sqlite-1')).toBeUndefined());
      expect(codes()).toEqual(['C000002']);
    });
  });

  describe('group frame classes', () => {
    const wrapper = (text: string) => screen.getByText(text).closest<HTMLElement>('[style*="translateY"]')!;
    /** Mọi hàng của danh sách phẳng theo thứ tự (thẻ, khoảng đệm đầu cây, node, khoảng đệm cuối cây). */
    const wrappers = (container: HTMLElement) =>
      Array.from(container.querySelectorAll<HTMLElement>('[style*="translateY"]'));
    const meta = (kind: 'schema' | 'table', name: string) => ({ kind, database: null, schema: 'db', name });
    const nodes = [
      {
        value: 'db',
        label: 'Node db',
        nodeProps: meta('schema', 'Node db'),
        children: [{ value: 'db.t1', label: 'Node t1', nodeProps: meta('table', 'Node t1') }],
      },
    ];

    const openTree = (profileId: string, tree: { status: 'loading' | 'ready' | 'error'; nodes: typeof nodes }) =>
      useDbTreeStore.setState(state => ({
        opened: { ...state.opened, [profileId]: true },
        trees: { ...state.trees, [profileId]: { ...tree, databases: [], dbs: {} } },
        expanded: { ...state.expanded, db: true },
      }));

    beforeEach(() => useDbTreeStore.getState().reset());

    it('gives no class to a card whose tree is closed', () => {
      renderWithProviders(<DbProfiles />);
      for (const name of ['Local PostgreSQL', 'Staging PostgreSQL']) {
        expect(wrapper(name)).not.toHaveClass(classes.cardOpen, classes.inGroup, classes.groupEnd);
        expect(wrapper(name).className).toBe(classes.item);
      }
    });

    it('marks the card open, the spacers and nodes inGroup and only the closing spacer groupEnd', () => {
      openTree('mock-pg-local', { status: 'ready', nodes });
      const { container } = renderWithProviders(<DbProfiles />);

      const [card1, start, db, t1, end, card2] = wrappers(container);
      expect(card1).toHaveClass(classes.cardOpen);
      expect(start).toHaveClass(classes.inGroup);
      expect(db).toHaveClass(classes.inGroup);
      expect(db).not.toHaveClass(classes.groupEnd);
      expect(t1).toHaveClass(classes.inGroup);
      expect(t1).not.toHaveClass(classes.groupEnd);
      expect(end).toHaveClass(classes.inGroup, classes.groupEnd);
      expect(card2.className).toBe(classes.item);
      expect(wrapper('Staging PostgreSQL')).toBe(card2);
    });

    it.each([
      ['loading', 'Loading objects…'],
      ['error', 'Could not load the objects'],
    ] as const)('closes the group with a spacer after the %s status row', async (status, text) => {
      openTree('mock-pg-local', { status, nodes: [] });
      const { container } = renderWithProviders(<DbProfiles />);

      expect(wrapper('Local PostgreSQL')).toHaveClass(classes.cardOpen);
      expect(await screen.findByText(text)).toBeInTheDocument();
      const list = wrappers(container);
      expect(wrapper(text)).toHaveClass(classes.inGroup);
      expect(wrapper(text)).not.toHaveClass(classes.groupEnd);
      expect(list[list.indexOf(wrapper(text)) + 1]).toHaveClass(classes.inGroup, classes.groupEnd);
    });

    it('closes the group with a spacer after the empty status row of a ready tree without nodes', () => {
      openTree('mock-pg-local', { status: 'ready', nodes: [] });
      const { container } = renderWithProviders(<DbProfiles />);

      expect(wrapper('Local PostgreSQL')).toHaveClass(classes.cardOpen);
      const list = wrappers(container);
      expect(wrapper('No objects')).toHaveClass(classes.inGroup);
      expect(list[list.indexOf(wrapper('No objects')) + 1]).toHaveClass(classes.groupEnd);
    });

    it('closes the last group of the list at the end of the rows', () => {
      openTree('mock-pg-staging', { status: 'ready', nodes });
      const { container } = renderWithProviders(<DbProfiles />);

      const list = wrappers(container);
      expect(wrapper('Local PostgreSQL').className).toBe(classes.item);
      expect(wrapper('Staging PostgreSQL')).toHaveClass(classes.cardOpen);
      expect(list[list.length - 1]).toHaveClass(classes.inGroup, classes.groupEnd);
    });
  });

  describe('open/close animation', () => {
    const NODES = Array.from({ length: 9 }, (_, i) => ({
      value: `n${i}`,
      label: `Node ${i}`,
      nodeProps: { kind: 'table', database: null, schema: 'db', name: `Node ${i}` },
    }));
    const openTree = (nodes = NODES, profileId = 'mock-pg-local') =>
      useDbTreeStore.setState(state => ({
        opened: { ...state.opened, [profileId]: true },
        trees: {
          ...state.trees,
          [profileId]: { status: 'ready' as const, nodes, databases: [], dbs: {} },
        },
      }));
    const closeTree = () => useDbTreeStore.setState({ opened: {} });
    const wrappers = (container: HTMLElement) =>
      Array.from(container.querySelectorAll<HTMLElement>('[style*="translateY"]'));
    const entering = (container: HTMLElement) => wrappers(container).filter(w => w.classList.contains(classes.rowIn));
    const listOf = (container: HTMLElement) => container.querySelector<HTMLElement>(`.${classes.list}`)!;

    beforeEach(() => useDbTreeStore.getState().reset());
    afterEach(() => vi.useRealTimers());

    it('gives no row the enter class on the first render, even with an open tree', () => {
      openTree();
      const { container } = renderWithProviders(<DbProfiles />);
      expect(wrappers(container).length).toBeGreaterThan(2);
      expect(entering(container)).toHaveLength(0);
      expect(listOf(container)).not.toHaveAttribute('data-slide');
    });

    it('gives only the new rows the enter class, with delays 0, 25, ... capped at 150ms, when a tree opens', () => {
      const { container } = renderWithProviders(<DbProfiles />);
      const before = wrappers(container);
      expect(entering(container)).toHaveLength(0);

      act(() => openTree());

      const fresh = entering(container);
      // Khoảng đệm đầu + 9 node + khoảng đệm cuối = 11 hàng mới; 2 thẻ đã có từ trước.
      expect(fresh).toHaveLength(11);
      expect(fresh.map(w => w.style.animationDelay)).toEqual([
        '',
        '25ms',
        '50ms',
        '75ms',
        '100ms',
        '125ms',
        '150ms',
        '150ms',
        '150ms',
        '150ms',
        '150ms',
      ]);
      for (const old of before) expect(old).not.toHaveClass(classes.rowIn);
    });

    it('keeps rows that already existed free of the enter class when more rows are added', () => {
      openTree(NODES.slice(0, 2));
      const { container } = renderWithProviders(<DbProfiles />);

      act(() => openTree(NODES.slice(0, 4)));

      const names = entering(container).map(w => w.textContent);
      expect(names).toEqual(['Node 2', 'Node 3']);
    });

    it('does not mark any row as entering when a tree closes', () => {
      openTree();
      const { container } = renderWithProviders(<DbProfiles />);

      act(() => closeTree());

      expect(wrappers(container)).toHaveLength(2);
      expect(entering(container)).toHaveLength(0);
    });

    it('treats the list as new (no enter class, no slide) when the previous list was empty', () => {
      useDbProfileStore.setState({ dbProfiles: {} });
      const { container } = renderWithProviders(<DbProfiles />);
      expect(wrappers(container)).toHaveLength(0);

      act(() => useDbProfileStore.setState({ dbProfiles: toProfileMap(...PG_PROFILES) }));

      expect(wrappers(container)).toHaveLength(2);
      expect(entering(container)).toHaveLength(0);
      expect(listOf(container)).not.toHaveAttribute('data-slide');
    });

    const loadingTree = () =>
      useDbTreeStore.setState(state => ({
        opened: { ...state.opened, 'mock-pg-local': true },
        trees: {
          ...state.trees,
          'mock-pg-local': { status: 'loading' as const, nodes: [], databases: [], dbs: {} },
        },
      }));

    it('turns data-slide on when a tree opens and removes it after 300ms', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      const list = listOf(container);
      expect(list).not.toHaveAttribute('data-slide');

      act(() => openTree());
      expect(list).toHaveAttribute('data-slide');

      act(() => vi.advanceTimersByTime(299));
      expect(list).toHaveAttribute('data-slide');
      act(() => vi.advanceTimersByTime(1));
      expect(list).not.toHaveAttribute('data-slide');
    });

    it('drops the enter class of every row once the animation has settled, and keeps it off on later renders', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);

      act(() => openTree());
      expect(entering(container)).toHaveLength(11);
      act(() => vi.advanceTimersByTime(300));
      expect(entering(container)).toHaveLength(0);

      // Render lại mà không đổi rows (đổi node được chọn): hàng không animate lại.
      act(() => useDbTreeStore.getState().selectNode('n0'));
      expect(entering(container)).toHaveLength(0);
      expect(wrappers(container)).toHaveLength(13);
    });

    it('cancels the previous settle timer and restarts it when the rows change before 300ms', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      const list = listOf(container);

      act(() => openTree(NODES.slice(0, 2)));
      act(() => vi.advanceTimersByTime(200));
      act(() => openTree(NODES.slice(0, 4)));
      // Timer cũ (còn 100ms) đã bị huỷ: mốc 300ms tính từ lần đổi mới, nên 2 hàng mới vẫn còn lớp vào.
      act(() => vi.advanceTimersByTime(200));
      expect(list).toHaveAttribute('data-slide');
      expect(entering(container).map(w => w.textContent)).toEqual(['Node 2', 'Node 3']);

      act(() => vi.advanceTimersByTime(100));
      expect(list).not.toHaveAttribute('data-slide');
      expect(entering(container)).toHaveLength(0);
    });

    it('unmounting before the 300ms end cancels the timer without error', () => {
      vi.useFakeTimers();
      const { container, unmount } = renderWithProviders(<DbProfiles />);
      const base = vi.getTimerCount();
      act(() => openTree());
      expect(listOf(container)).toHaveAttribute('data-slide');
      expect(vi.getTimerCount()).toBeGreaterThan(base);

      unmount();

      expect(vi.getTimerCount()).toBeLessThanOrEqual(base);
      expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    });

    it('does not turn data-slide on nor start a timer when a tree closes after settling', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      act(() => openTree());
      act(() => vi.advanceTimersByTime(300));
      const base = vi.getTimerCount();

      act(() => closeTree());

      expect(listOf(container)).not.toHaveAttribute('data-slide');
      expect(vi.getTimerCount()).toBeLessThanOrEqual(base);
      expect(wrappers(container)).toHaveLength(2);
    });

    it('skips data-slide but still animates the new rows and settles after 300ms when rows are added and removed together', () => {
      vi.useFakeTimers();
      loadingTree();
      const { container } = renderWithProviders(<DbProfiles />);
      const list = listOf(container);
      expect(screen.getByText('Loading objects…')).toBeInTheDocument();

      act(() => openTree(NODES.slice(0, 2)));

      expect(screen.queryByText('Loading objects…')).not.toBeInTheDocument();
      expect(list).not.toHaveAttribute('data-slide');
      expect(entering(container).map(w => w.textContent)).toEqual(['Node 0', 'Node 1']);

      act(() => vi.advanceTimersByTime(300));
      expect(entering(container)).toHaveLength(0);
    });

    it('removes data-slide and the settle timer at once when a tree closes during the slide', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      act(() => vi.advanceTimersByTime(100)); // để các timer lúc mount (Mantine) chạy hết
      const base = vi.getTimerCount();

      act(() => openTree());
      act(() => vi.advanceTimersByTime(100));
      expect(listOf(container)).toHaveAttribute('data-slide');
      act(() => closeTree());

      expect(listOf(container)).not.toHaveAttribute('data-slide');
      expect(vi.getTimerCount()).toBe(base);
    });

    it('removes data-slide when the rows change during the slide without any new key', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      act(() => openTree(NODES.slice(0, 2)));
      act(() => vi.advanceTimersByTime(100));
      expect(listOf(container)).toHaveAttribute('data-slide');

      // Object `trees` mới với cùng node: rows đổi tham chiếu nhưng không có key mới.
      act(() => openTree(NODES.slice(0, 2)));

      expect(listOf(container)).not.toHaveAttribute('data-slide');
      expect(entering(container)).toHaveLength(0);
    });

    it('replacing all nodes during the slide skips data-slide but the new rows still enter', () => {
      vi.useFakeTimers();
      const { container } = renderWithProviders(<DbProfiles />);
      act(() => openTree(NODES.slice(0, 2)));
      act(() => vi.advanceTimersByTime(100));

      act(() => openTree(NODES.slice(2, 4)));

      expect(listOf(container)).not.toHaveAttribute('data-slide');
      expect(entering(container).map(w => w.textContent)).toEqual(['Node 2', 'Node 3']);
      expect(screen.queryByText('Node 0')).not.toBeInTheDocument();

      act(() => vi.advanceTimersByTime(300));
      expect(entering(container)).toHaveLength(0);
    });

    it('starts no timer on the first render nor when the previous list was empty', () => {
      vi.useFakeTimers();
      useDbProfileStore.setState({ dbProfiles: {} });
      const base = vi.getTimerCount();
      const { container } = renderWithProviders(<DbProfiles />);
      const afterMount = vi.getTimerCount();

      act(() => useDbProfileStore.setState({ dbProfiles: toProfileMap(...PG_PROFILES) }));

      expect(vi.getTimerCount()).toBe(afterMount);
      expect(afterMount).toBeLessThanOrEqual(base + 2);
      expect(listOf(container)).not.toHaveAttribute('data-slide');
    });
  });

  describe('database nodes of a PostgreSQL tree', () => {
    const PG = 'mock-pg-local';
    const SEP = '\u001f';
    const dbValue = (database: string) => `${PG}${SEP}${database}`;
    const schemas = [{ name: 'public', tables: ['orders'], views: [], indexes: [], triggers: [] }];
    const dirtyTabs: string[] = [];

    const seedTree = (dbs: Record<string, 'loading' | 'ready'>) => {
      const databases = ['app', 'hr', 'sales'];
      const entries = Object.fromEntries(
        Object.entries(dbs).map(([name, status]) => [name, { status, schemas: status === 'ready' ? schemas : [] }])
      );
      useDbProfileStore.getState().setConnected(PG, true);
      useDbTreeStore.setState({
        opened: { [PG]: true },
        trees: {
          [PG]: {
            status: 'ready',
            provider: 'postgres',
            nodes: buildDatabaseNodes(PG, databases, entries as never, 'postgres'),
            databases,
            dbs: entries as never,
          },
        },
        expanded: {},
        selected: null,
      });
    };
    const dbRow = (name: string) => screen.getByText(name).closest<HTMLElement>('[data-database]')!;
    const openDbMenu = async (name: string) => {
      fireEvent.contextMenu(dbRow(name));
      return await screen.findAllByRole('menuitem');
    };
    const openTable = (database: string | null, dirty: boolean) => {
      useSqlTabStore.getState().openTableTab(PG, database, 'public', `t${dirtyTabs.length}`);
      const tab = useSqlTabStore.getState().activeTab as string;
      if (dirty) setTableDirty(tab, true);
      dirtyTabs.push(tab);
      return tab;
    };

    beforeEach(() => {
      useDbTreeStore.getState().reset();
      callIPCMock.mockImplementation((async (binding: unknown) =>
        binding === OpenDatabase || binding === CloseDatabase ? true : { schemas }) as never);
    });

    afterEach(() => {
      for (const tab of dirtyTabs.splice(0)) setTableDirty(tab, false);
    });

    it('offers only Open database on a closed database, and opens it', async () => {
      seedTree({});
      renderWithProviders(<DbProfiles />);

      const items = await openDbMenu('hr');
      expect(items.map(i => i.textContent)).toEqual(['Open database']);
      await userEvent.click(items[0]);

      await waitFor(() => expect(useDbTreeStore.getState().trees[PG]?.dbs.hr?.status).toBe('ready'));
      expect(callIPCMock).toHaveBeenCalledWith(OpenDatabase, [{ profileId: PG, database: 'hr' }], expect.anything());
    });

    it('shows Open database disabled while the database is opening', async () => {
      seedTree({ hr: 'loading' });
      renderWithProviders(<DbProfiles />);

      const items = await openDbMenu('hr');

      expect(items.map(i => i.textContent)).toEqual(['Open database']);
      expect(items[0]).toBeDisabled();
    });

    it('offers only Close database on an open database', async () => {
      seedTree({ sales: 'ready' });
      renderWithProviders(<DbProfiles />);

      const items = await openDbMenu('sales');

      expect(items.map(i => i.textContent)).toEqual(['Close database']);
    });

    it('closes an open database and only the table tabs of that database, without asking when nothing is dirty', async () => {
      seedTree({ sales: 'ready', app: 'ready' });
      const sales = openTable('sales', false);
      const app = openTable('app', false);
      renderWithProviders(<DbProfiles />);

      await userEvent.click((await openDbMenu('sales'))[0]);

      await waitFor(() => expect(useDbTreeStore.getState().trees[PG]?.dbs.sales).toBeUndefined());
      expect(confirmMock).not.toHaveBeenCalled();
      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: PG, database: 'sales' }]);
      expect(useSqlTabStore.getState().tabList[sales]).toBeUndefined();
      expect(useSqlTabStore.getState().tabList[app]).toBeDefined();
      expect(useDbTreeStore.getState().trees[PG]?.dbs.app?.status).toBe('ready');
    });

    it('asks C000015 with the database name when its tables have uncommitted changes, then closes when confirmed', async () => {
      seedTree({ sales: 'ready' });
      const tab = openTable('sales', true);
      renderWithProviders(<DbProfiles />);

      await userEvent.click((await openDbMenu('sales'))[0]);

      await waitFor(() => expect(useSqlTabStore.getState().tabList[tab]).toBeUndefined());
      expect(confirmMock).toHaveBeenCalledWith({
        type: 'warning',
        confirmCode: 'C000015',
        params: { database: 'sales' },
      });
      expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, [{ profileId: PG, database: 'sales' }]);
    });

    it('keeps the database and the tables when the C000015 question is declined', async () => {
      seedTree({ sales: 'ready' });
      const tab = openTable('sales', true);
      confirmMock.mockResolvedValue(false as never);
      renderWithProviders(<DbProfiles />);

      await userEvent.click((await openDbMenu('sales'))[0]);

      await waitFor(() => expect(confirmMock).toHaveBeenCalledTimes(1));
      await flush();
      expect(callIPCMock).not.toHaveBeenCalledWith(CloseDatabase, expect.anything(), expect.anything());
      expect(useDbTreeStore.getState().trees[PG]?.dbs.sales?.status).toBe('ready');
      expect(useSqlTabStore.getState().tabList[tab]).toBeDefined();
    });

    it.each([
      ['a dirty table of another database', () => openTable('app', true)],
      [
        'a dirty table of another profile',
        () => {
          useSqlTabStore.getState().openTableTab('other', 'sales', 'public', 'x');
          const tab = useSqlTabStore.getState().activeTab as string;
          setTableDirty(tab, true);
          dirtyTabs.push(tab);
        },
      ],
    ])('does not ask for %s', async (_n, setup) => {
      seedTree({ sales: 'ready' });
      setup();
      renderWithProviders(<DbProfiles />);

      await userEvent.click((await openDbMenu('sales'))[0]);

      await waitFor(() => expect(useDbTreeStore.getState().trees[PG]?.dbs.sales).toBeUndefined());
      expect(confirmMock).not.toHaveBeenCalled();
    });

    it('keeps the table tabs when the backend refuses to close the database', async () => {
      seedTree({ sales: 'ready' });
      const tab = openTable('sales', false);
      callIPCMock.mockImplementation((async () => null) as never);
      renderWithProviders(<DbProfiles />);

      await userEvent.click((await openDbMenu('sales'))[0]);

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(CloseDatabase, expect.anything()));
      await flush();
      expect(useSqlTabStore.getState().tabList[tab]).toBeDefined();
      expect(useDbTreeStore.getState().trees[PG]?.dbs.sales?.status).toBe('ready');
    });

    it('closes the database menu with Escape', async () => {
      seedTree({ sales: 'ready' });
      renderWithProviders(<DbProfiles />);

      await openDbMenu('sales');
      await userEvent.keyboard('{Escape}');

      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it('closes the database menu when the list scrolls', async () => {
      seedTree({ sales: 'ready' });
      renderWithProviders(<DbProfiles />);
      await openDbMenu('sales');

      fireEvent.scroll(dbRow('sales').parentElement!.parentElement!.parentElement!);

      await waitFor(() => expect(screen.queryByRole('menuitem')).not.toBeInTheDocument());
    });

    it('double click on a closed database row opens it', async () => {
      seedTree({});
      renderWithProviders(<DbProfiles />);

      fireEvent.doubleClick(dbRow('hr'));

      await waitFor(() => expect(useDbTreeStore.getState().trees[PG]?.dbs.hr?.status).toBe('ready'));
    });

    it('opens a table tab with the database of the node on double click', async () => {
      seedTree({ sales: 'ready' });
      useDbTreeStore.setState({
        expanded: {
          [dbValue('sales')]: true,
          [`${dbValue('sales')}${SEP}public`]: true,
          [`${dbValue('sales')}${SEP}public${SEP}tables`]: true,
        },
      });
      renderWithProviders(<DbProfiles />);

      fireEvent.doubleClick(screen.getByText('orders'));

      const tab = useSqlTabStore.getState().tabList[useSqlTabStore.getState().activeTab];
      expect(tab).toEqual({ profileId: PG, database: 'sales', table: { schema: 'public', name: 'orders' } });
    });
  });
});
