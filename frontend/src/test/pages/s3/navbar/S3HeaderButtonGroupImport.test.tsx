import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChooseImportFile, ImportProfile } from '@wails/S3Browser/internal/handlers/profilehandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import { showImportPasswordModal } from '@/components/modals/lazyModals';
import S3HeaderButtonGroup from '@/pages/s3/navbar/S3HeaderButtonGroup';
import { useProfileStore } from '@/pages/s3/stores/profileStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// RG-F1-01: Import của S3 sau khi modal mật khẩu nhận onImport.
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

const callIPCMock = vi.mocked(callIPC);
const modalMock = vi.mocked(showImportPasswordModal);

describe('S3HeaderButtonGroup: Import (RG-F1-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useProfileStore.setState({ loadConnectionProfiles: vi.fn() });
  });

  it('onImport given to the password modal calls the S3 ImportProfile binding with the input and the signal', async () => {
    const imported = { id: 'p9', name: 'Imported' };
    callIPCMock
      .mockResolvedValueOnce({ path: 'C:/in/e.json', name: 'e.json', encrypted: true } as never)
      .mockResolvedValueOnce(imported as never);
    modalMock.mockResolvedValue(null as never);
    renderWithProviders(<S3HeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Import connection profile' }));
    await waitFor(() => expect(modalMock).toHaveBeenCalledTimes(1));
    const props = modalMock.mock.calls[0]?.[0] as unknown as {
      path: string;
      name: string;
      onImport: (input: unknown, signal: AbortSignal) => Promise<unknown>;
    };
    const signal = new AbortController().signal;
    const input = { path: 'C:/in/e.json', password: 'password1' };

    expect(props.path).toBe('C:/in/e.json');
    expect(props.name).toBe('e.json');
    await expect(props.onImport(input, signal)).resolves.toBe(imported);

    expect(callIPCMock).toHaveBeenNthCalledWith(1, ChooseImportFile, []);
    expect(callIPCMock).toHaveBeenNthCalledWith(2, ImportProfile, [input], { signal });
  });
});
