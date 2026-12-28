import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChooseImportFile, ImportProfile } from '@wails/S3Browser/internal/handlers/profilehandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { showConnectModal, showImportPasswordModal } from '@/components/modals/lazyModals';
import S3HeaderButtonGroup from '@/pages/s3/navbar/S3HeaderButtonGroup';
import { useProfileStore } from '@/pages/s3/stores/profileStore';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/components/modals/lazyModals', () => ({
  showConnectModal: vi.fn(),
  showHistoryModal: vi.fn(),
  showImportPasswordModal: vi.fn(),
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({}));
vi.mock('@wails/S3Browser/internal/handlers/profilehandler', () => ({
  GetAllConnectionProfile: vi.fn(),
  ChooseImportFile: vi.fn(),
  ImportProfile: vi.fn(),
}));

describe('S3HeaderButtonGroup', () => {
  const loadConnectionProfiles = vi.fn();

  beforeEach(() => {
    loadConnectionProfiles.mockResolvedValue(undefined);
    useProfileStore.setState({ loadConnectionProfiles });
  });

  it('opens the connect modal in connect mode', async () => {
    renderWithProviders(<S3HeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(showConnectModal).toHaveBeenCalledWith({ mode: 'connect' });
  });

  it('opens the connect modal in createProfile mode', async () => {
    renderWithProviders(<S3HeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Create connection profile' }));

    expect(showConnectModal).toHaveBeenCalledWith({ mode: 'createProfile' });
  });

  it('reloads the connection profiles on refresh', async () => {
    renderWithProviders(<S3HeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Refresh connection profile list' }));

    expect(loadConnectionProfiles).toHaveBeenCalledTimes(1);
  });

  describe('import profile', () => {
    const updateConnectionProfiles = vi.fn();
    const callIPCMock = vi.mocked(callIPC);
    const modalMock = vi.mocked(showImportPasswordModal);
    const profile = { id: 'p9', name: 'Imported', autoConnect: true };
    const importBtn = () => screen.getByRole('button', { name: 'Import connection profile' });

    beforeEach(() => {
      vi.clearAllMocks();
      loadConnectionProfiles.mockResolvedValue(undefined);
      useProfileStore.setState({ loadConnectionProfiles, updateConnectionProfiles });
    });

    it('exposes the Import tooltip as the button name', () => {
      renderWithProviders(<S3HeaderButtonGroup />);

      expect(importBtn()).toBeInTheDocument();
    });

    it.each([
      ['null (failed or canceled)', null],
      ['an empty path', { path: '', name: '', encrypted: false }],
    ])('stops when ChooseImportFile returns %s', async (_n, file) => {
      callIPCMock.mockResolvedValueOnce(file as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(1));
      expect(callIPCMock).toHaveBeenCalledWith(ChooseImportFile, []);
      expect(modalMock).not.toHaveBeenCalled();
      expect(updateConnectionProfiles).not.toHaveBeenCalled();
    });

    it('imports a plain file with an empty password, adds it to the list and does not connect', async () => {
      callIPCMock
        .mockResolvedValueOnce({ path: 'C:/in/a.json', name: 'a.json', encrypted: false } as never)
        .mockResolvedValueOnce(profile as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());

      await waitFor(() => expect(updateConnectionProfiles).toHaveBeenCalledWith('p9', profile));
      expect(callIPCMock).toHaveBeenNthCalledWith(2, ImportProfile, [{ path: 'C:/in/a.json', password: '' }]);
      expect(modalMock).not.toHaveBeenCalled();
      expect(showConnectModal).not.toHaveBeenCalled();
      expect(callIPCMock).toHaveBeenCalledTimes(2);
    });

    it('does not update the store when the import returns null', async () => {
      callIPCMock
        .mockResolvedValueOnce({ path: 'C:/in/a.json', name: 'a.json', encrypted: false } as never)
        .mockResolvedValueOnce(null as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());

      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(2));
      expect(updateConnectionProfiles).not.toHaveBeenCalled();
    });

    it('opens the password modal for an encrypted file and adds the imported profile', async () => {
      callIPCMock.mockResolvedValueOnce({ path: 'C:/in/e.json', name: 'e.json', encrypted: true } as never);
      modalMock.mockResolvedValueOnce(profile as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());

      await waitFor(() => expect(updateConnectionProfiles).toHaveBeenCalledWith('p9', profile));
      expect(modalMock).toHaveBeenCalledWith({
        path: 'C:/in/e.json',
        name: 'e.json',
        onImport: expect.any(Function),
      });
      expect(callIPCMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['canceled (null)', null],
      ['not loaded (undefined)', undefined],
    ])('does not update the store when the password modal is %s', async (_n, result) => {
      callIPCMock.mockResolvedValueOnce({ path: 'C:/in/e.json', name: 'e.json', encrypted: true } as never);
      modalMock.mockResolvedValueOnce(result as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());

      await waitFor(() => expect(modalMock).toHaveBeenCalledTimes(1));
      expect(updateConnectionProfiles).not.toHaveBeenCalled();
    });

    it('ignores a second click while an import is running, then allows a new one', async () => {
      let release!: (v: unknown) => void;
      callIPCMock.mockReturnValueOnce(new Promise(r => (release = r)) as never);
      renderWithProviders(<S3HeaderButtonGroup />);

      // Cả hai click đến trong cùng batch trước khi React kịp vô hiệu hóa nút nên chỉ ref guard ngăn được lần thứ hai.
      act(() => {
        fireEvent.click(importBtn());
        fireEvent.click(importBtn());
      });
      expect(callIPCMock).toHaveBeenCalledTimes(1);

      release(null);
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(1));
      callIPCMock.mockResolvedValueOnce(null as never);
      await waitFor(async () => {
        await userEvent.click(importBtn());
        expect(callIPCMock).toHaveBeenCalledTimes(2);
      });
    });

    it('resets the guard when the import throws', async () => {
      callIPCMock.mockRejectedValueOnce(new Error('boom'));
      renderWithProviders(<S3HeaderButtonGroup />);

      await userEvent.click(importBtn());
      await waitFor(() => expect(callIPCMock).toHaveBeenCalledTimes(1));
      callIPCMock.mockResolvedValueOnce(null as never);
      await waitFor(async () => {
        await userEvent.click(importBtn());
        expect(callIPCMock).toHaveBeenCalledTimes(2);
      });
    });
  });

  it('SP-22 F8: every header button is filled blue', () => {
    renderWithProviders(<S3HeaderButtonGroup />);

    expect(
      fillsByName(
        'Connect',
        'Create connection profile',
        'Import connection profile',
        'Refresh connection profile list'
      )
    ).toEqual({
      Connect: 'blue',
      'Create connection profile': 'blue',
      'Import connection profile': 'blue',
      'Refresh connection profile list': 'blue',
    });
  });

  it.each(['Connect', 'Create connection profile', 'Import connection profile', 'Refresh connection profile list'])(
    'RG-F8-01: "%s" keeps its tooltip and stays enabled',
    async name => {
      renderWithProviders(<S3HeaderButtonGroup />);
      const button = screen.getByRole('button', { name });
      expect(button).toBeEnabled();

      fireEvent.mouseEnter(button.parentElement as HTMLElement);

      expect(await screen.findByRole('tooltip', { name })).toBeInTheDocument();
    }
  );
});
