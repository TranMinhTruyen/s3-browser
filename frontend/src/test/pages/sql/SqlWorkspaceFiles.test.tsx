import { act, screen, waitFor } from '@testing-library/react';
import { GetAllDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { Events } from '@wailsio/runtime';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlWorkspace from '@/pages/sql/SqlWorkspace';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { normalizeSqlTabProfiles, restoreSqlTabsFromDisk, saveSqlTabState } from '@/pages/sql/utils/sqlTabPersistence';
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

const DROP_EVENT = 'db:sql-files-dropped';
const original = {
  openFiles: useSqlTabStore.getState().openFiles,
  checkMissingFiles: useSqlTabStore.getState().checkMissingFiles,
};
const openFiles = vi.fn(async (_paths: string[]) => {});
const checkMissingFiles = vi.fn(async () => {});
const off = vi.fn();
const onMock = vi.mocked(Events.On);

type DropHandler = (e: { data: { paths: string[]; skipped: number } }) => void;
const dropHandler = () => {
  const call = onMock.mock.calls.find(([name]) => name === DROP_EVENT);
  return call?.[1] as unknown as DropHandler | undefined;
};

/** Chờ effect đăng ký listener (chạy sau lần render có tab page) rồi trả handler. */
const registered = async () => {
  await waitFor(() => expect(dropHandler()).toBeTypeOf('function'));
  return dropHandler() as DropHandler;
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => (resolve = r));
  return { promise, resolve };
};

describe('SqlWorkspace file support', () => {
  beforeEach(() => {
    openFiles.mockReset();
    checkMissingFiles.mockReset();
    off.mockReset();
    onMock.mockReturnValue(off as never);
    vi.mocked(callIPC).mockResolvedValue({ dbProfiles: [] } as never);
    vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(true);
    vi.mocked(normalizeSqlTabProfiles).mockReturnValue(false);
    useSqlTabStore.setState({ openFiles, checkMissingFiles } as never);
  });

  afterEach(() => {
    useSqlTabStore.setState(original);
  });

  describe('checking files at startup', () => {
    it('checks the missing files once after the workspace was restored', async () => {
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      expect(checkMissingFiles).toHaveBeenCalledTimes(1);
    });

    it('does not check them when the restore failed', async () => {
      vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(false);
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      expect(checkMissingFiles).not.toHaveBeenCalled();
    });

    it('still saves the normalised tabs when profiles and tabs loaded and a profile was dropped', async () => {
      vi.mocked(normalizeSqlTabProfiles).mockReturnValue(true);
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      expect(callIPC).toHaveBeenCalledWith(GetAllDbProfile, [], expect.anything());
      expect(saveSqlTabState).toHaveBeenCalledTimes(1);
      expect(checkMissingFiles).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['profiles failed to load', () => vi.mocked(callIPC).mockResolvedValue(null as never)],
      ['tabs failed to restore', () => vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(false)],
    ])('does not save the tab state when %s', async (_name, arrange) => {
      vi.mocked(normalizeSqlTabProfiles).mockReturnValue(true);
      arrange();
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      expect(saveSqlTabState).not.toHaveBeenCalled();
    });

    it('does not call the backend for file stats when no tab has a file (real store)', async () => {
      useSqlTabStore.setState(original);
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      expect(callIPC).toHaveBeenCalledTimes(1);
    });
  });

  describe('dropped files', () => {
    it('registers the listener only after the tabs were restored', async () => {
      const gate = deferred<boolean>();
      vi.mocked(restoreSqlTabsFromDisk).mockReturnValue(gate.promise);
      renderWithProviders(<SqlWorkspace />);

      expect(screen.queryByText('sql tab page')).not.toBeInTheDocument();
      expect(dropHandler()).toBeUndefined();

      gate.resolve(true);
      await screen.findByText('sql tab page');

      await registered();
      expect(onMock.mock.calls.filter(([name]) => name === DROP_EVENT)).toHaveLength(1);
    });

    it('opens the dropped paths without a toast when nothing was skipped', async () => {
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      const handler = await registered();
      act(() => handler({ data: { paths: ['a.sql'], skipped: 0 } }));

      expect(openFiles).toHaveBeenCalledWith(['a.sql']);
      expect(toast.warning).not.toHaveBeenCalled();
    });

    it('only warns when every dropped item was skipped', async () => {
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      const handler = await registered();
      act(() => handler({ data: { paths: [], skipped: 2 } }));

      expect(toast.warning).toHaveBeenCalledWith(
        '2 dropped item(s) were skipped because they are not query files (.sql, .js, .mongodb, .redis, .txt).'
      );
      expect(openFiles).not.toHaveBeenCalled();
    });

    it('warns about the skipped items and still opens the others', async () => {
      renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');

      const handler = await registered();
      act(() => handler({ data: { paths: ['a.sql', 'b.sql'], skipped: 1 } }));

      expect(toast.warning).toHaveBeenCalledTimes(1);
      expect(openFiles).toHaveBeenCalledWith(['a.sql', 'b.sql']);
    });

    it('unregisters the listener when unmounted', async () => {
      const { unmount } = renderWithProviders(<SqlWorkspace />);
      await screen.findByText('sql tab page');
      await registered();
      expect(off).not.toHaveBeenCalled();

      unmount();

      // Mọi listener đã đăng ký (kéo thả file và event từ cửa sổ ERD) đều được gỡ.
      expect(off).toHaveBeenCalledTimes(vi.mocked(Events.On).mock.calls.length);
    });

    it('does not register a listener when unmounted before the restore finished', async () => {
      const gate = deferred<boolean>();
      vi.mocked(restoreSqlTabsFromDisk).mockReturnValue(gate.promise);
      const { unmount } = renderWithProviders(<SqlWorkspace />);

      unmount();
      await act(async () => gate.resolve(true));

      expect(dropHandler()).toBeUndefined();
      expect(checkMissingFiles).not.toHaveBeenCalled();
    });
  });
});
