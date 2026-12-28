import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChooseDbImportFile, ImportDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { showImportPasswordModal } from '@/components/modals/lazyModals';
import SqlHeaderButtonGroup from '@/pages/sql/navbar/SqlHeaderButtonGroup';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { pgProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  GetAllDbProfile: vi.fn(),
  ChooseDbImportFile: vi.fn(),
  ImportDbProfile: vi.fn(),
}));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/components/modals/lazyModals', () => ({ showImportPasswordModal: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const passwordModalMock = vi.mocked(showImportPasswordModal);

const imported = {
  id: 'imp-1',
  name: 'Imported',
  color: '#fff',
  provider: 'postgres',
  config: { host: 'db', port: 5432, database: 'orders', username: 'app', sslMode: 'prefer' },
  hasSecret: true,
};

const importBtn = () => screen.getByRole('button', { name: 'Import database profile' });
const profileIds = () => Object.keys(useDbProfileStore.getState().dbProfiles);

/** callIPC theo binding: ChooseDbImportFile -> `choose`, ImportDbProfile -> `importResult`. */
function mockIpc(choose: unknown, importResult: unknown = imported) {
  callIPCMock.mockImplementation((async (binding: unknown) => {
    if (binding === ChooseDbImportFile) return choose;
    if (binding === ImportDbProfile) return importResult;
    return null;
  }) as never);
}
const importCalls = () => callIPCMock.mock.calls.filter(c => c[0] === ImportDbProfile);

describe('SqlHeaderButtonGroup: Import database profile (R2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({ dbProfiles: toProfileMap(pgProfile('a'), pgProfile('b')) });
  });

  it.each([
    ['an empty path (dialog canceled)', { path: '', name: '', encrypted: false }],
    ['null (backend failed)', null],
  ])('stops after the file dialog returns %s', async (_n, choose) => {
    mockIpc(choose);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());

    await waitFor(() => expect(callIPCMock).toHaveBeenCalledWith(ChooseDbImportFile, []));
    expect(importCalls()).toHaveLength(0);
    expect(passwordModalMock).not.toHaveBeenCalled();
    expect(profileIds()).toEqual(['a', 'b']);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('imports a plain file with an empty password and adds the card last, not connected', async () => {
    mockIpc({ path: 'C:/in/o.json', name: 'o.json', encrypted: false });
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());

    await waitFor(() => expect(profileIds()).toEqual(['a', 'b', 'imp-1']));
    expect(importCalls()).toHaveLength(1);
    expect(importCalls()[0]?.[1]).toEqual([{ path: 'C:/in/o.json', password: '' }]);
    expect(passwordModalMock).not.toHaveBeenCalled();
    const added = useDbProfileStore.getState().dbProfiles['imp-1'];
    expect(added?.isConnected).toBe(false);
    expect(added?.name).toBe('Imported');
  });

  it('does not add a card when the import fails', async () => {
    mockIpc({ path: 'C:/in/o.json', name: 'o.json', encrypted: false }, null);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());

    await waitFor(() => expect(importCalls()).toHaveLength(1));
    await waitFor(() => expect(importBtn()).toBeEnabled());
    expect(profileIds()).toEqual(['a', 'b']);
  });

  it('opens the password modal for an encrypted file without calling ImportDbProfile itself', async () => {
    mockIpc({ path: 'C:/in/e.json', name: 'e.json', encrypted: true });
    passwordModalMock.mockResolvedValue(imported as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());

    await waitFor(() => expect(profileIds()).toEqual(['a', 'b', 'imp-1']));
    expect(passwordModalMock).toHaveBeenCalledExactlyOnceWith({
      path: 'C:/in/e.json',
      name: 'e.json',
      onImport: expect.any(Function),
    });
    expect(importCalls()).toHaveLength(0);
    expect(useDbProfileStore.getState().dbProfiles['imp-1']?.isConnected).toBe(false);
  });

  it('the onImport given to the modal calls ImportDbProfile with the input and the signal', async () => {
    mockIpc({ path: 'C:/in/e.json', name: 'e.json', encrypted: true });
    passwordModalMock.mockResolvedValue(null as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());
    await waitFor(() => expect(passwordModalMock).toHaveBeenCalledTimes(1));
    const { onImport } = passwordModalMock.mock.calls[0][0] as unknown as {
      onImport: (input: unknown, signal: AbortSignal) => Promise<unknown>;
    };
    const signal = new AbortController().signal;
    const input = { path: 'C:/in/e.json', password: 'password1' };

    await expect(onImport(input, signal)).resolves.toEqual(imported);

    expect(callIPCMock).toHaveBeenCalledWith(ImportDbProfile, [input], { signal });
  });

  it.each([
    ['canceled (null)', null],
    ['not loaded (undefined)', undefined],
  ])('does not add a card when the password modal is %s', async (_n, result) => {
    mockIpc({ path: 'C:/in/e.json', name: 'e.json', encrypted: true });
    passwordModalMock.mockResolvedValue(result as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());

    await waitFor(() => expect(passwordModalMock).toHaveBeenCalledTimes(1));
    expect(profileIds()).toEqual(['a', 'b']);
  });

  it('ignores a click fired in the same tick as the first, before the button shows loading', async () => {
    mockIpc({ path: '', name: '', encrypted: false });
    renderWithProviders(<SqlHeaderButtonGroup />);

    const btn = importBtn();
    act(() => {
      fireEvent.click(btn);
      fireEvent.click(btn);
    });

    await waitFor(() => expect(importBtn()).toBeEnabled());
    expect(callIPCMock.mock.calls.filter(c => c[0] === ChooseDbImportFile)).toHaveLength(1);
  });

  it('ignores a second click while an import is running, then allows a new one', async () => {
    let release!: (v: unknown) => void;
    callIPCMock.mockImplementationOnce((() => new Promise(r => (release = r))) as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(importBtn());
    await userEvent.click(importBtn());
    expect(callIPCMock.mock.calls.filter(c => c[0] === ChooseDbImportFile)).toHaveLength(1);

    mockIpc({ path: '', name: '', encrypted: false });
    release({ path: '', name: '', encrypted: false });
    await waitFor(async () => {
      await userEvent.click(importBtn());
      expect(callIPCMock.mock.calls.filter(c => c[0] === ChooseDbImportFile)).toHaveLength(2);
    });
  });
});
