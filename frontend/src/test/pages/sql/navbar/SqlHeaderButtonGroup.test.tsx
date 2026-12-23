import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChooseDbImportFile, GetAllDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import SqlHeaderButtonGroup from '@/pages/sql/navbar/SqlHeaderButtonGroup';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { fillsByName } from '@/test/_helpers/buttonFill';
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

describe('SqlHeaderButtonGroup', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({
      dbProfiles: toProfileMap(
        pgProfile('mock-pg-local', { name: 'Local PostgreSQL' }),
        pgProfile('mock-pg-staging', { name: 'Staging PostgreSQL' })
      ),
    });
  });

  it('opens the create-profile modal without a profile', async () => {
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Create database profile' }));

    expect(DbProfileModal.show).toHaveBeenCalledWith();
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('Connect opens the connect-mode modal without a toast', async () => {
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Connect' }));

    expect(DbProfileModal.show).toHaveBeenCalledTimes(1);
    expect(DbProfileModal.show).toHaveBeenCalledWith({ mode: 'connect' });
    expect(toast.info).not.toHaveBeenCalled();
    expect(callIPC).not.toHaveBeenCalled();
  });

  it('Import database profile no longer shows the no-backend toast', async () => {
    vi.mocked(callIPC).mockResolvedValue(null as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Import database profile' }));

    await waitFor(() => expect(callIPC).toHaveBeenCalledWith(ChooseDbImportFile, []));
    expect(toast.info).not.toHaveBeenCalled();
    expect(DbProfileModal.show).not.toHaveBeenCalled();
  });

  it('Refresh reloads the profiles from the backend without the no-backend toast', async () => {
    vi.mocked(callIPC).mockResolvedValue({
      dbProfiles: [
        {
          id: 's1',
          name: 'Disk',
          color: '#fff',
          provider: 'sqlite',
          config: { filePath: 'C:/a.db', readOnly: true },
          hasSecret: false,
        },
      ],
    } as never);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Refresh database profile list' }));

    await waitFor(() => expect(useDbProfileStore.getState().dbProfiles.s1?.name).toBe('Disk'));
    expect(callIPC).toHaveBeenCalledWith(GetAllDbProfile, [], expect.anything());
    expect(toast.info).not.toHaveBeenCalled();
    expect(DbProfileModal.show).not.toHaveBeenCalled();
  });

  it('Refresh keeps the current profiles when the backend fails', async () => {
    vi.mocked(callIPC).mockResolvedValue(null);
    renderWithProviders(<SqlHeaderButtonGroup />);

    await userEvent.click(screen.getByRole('button', { name: 'Refresh database profile list' }));

    await waitFor(() => expect(callIPC).toHaveBeenCalled());
    expect(Object.keys(useDbProfileStore.getState().dbProfiles)).toEqual(['mock-pg-local', 'mock-pg-staging']);
  });

  it('shows the four buttons with create second', () => {
    renderWithProviders(<SqlHeaderButtonGroup />);
    expect(screen.getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual([
      'Connect',
      'Create database profile',
      'Import database profile',
      'Refresh database profile list',
    ]);
  });

  it('SP-22 F8: every header button is filled blue', () => {
    renderWithProviders(<SqlHeaderButtonGroup />);

    expect(
      fillsByName('Connect', 'Create database profile', 'Import database profile', 'Refresh database profile list')
    ).toEqual({
      Connect: 'blue',
      'Create database profile': 'blue',
      'Import database profile': 'blue',
      'Refresh database profile list': 'blue',
    });
  });

  it.each(['Connect', 'Create database profile', 'Import database profile', 'Refresh database profile list'])(
    'RG-F8-01: "%s" keeps its tooltip and stays enabled',
    async name => {
      renderWithProviders(<SqlHeaderButtonGroup />);
      const button = screen.getByRole('button', { name });
      expect(button).toBeEnabled();

      fireEvent.mouseEnter(button.parentElement as HTMLElement);

      expect(await screen.findByRole('tooltip', { name })).toBeInTheDocument();
    }
  );
});
