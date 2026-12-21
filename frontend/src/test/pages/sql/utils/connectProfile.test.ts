import { ConnectDb } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { connectProfile } from '@/pages/sql/utils/connectProfile';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';

vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ConnectDb: vi.fn(),
  DisconnectDb: vi.fn(),
  GetAllDbProfile: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);
const modalMock = vi.mocked(DbProfileModal.show);

const seed = (...profiles: ReturnType<typeof pgProfile>[]) =>
  useDbProfileStore.setState({ dbProfiles: toProfileMap(...profiles), busy: {} });
const pg = (extra = {}) => pgProfile('pg-1', { name: 'My PG', ...extra });

describe('connectProfile', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    callIPCMock.mockResolvedValue(true as never);
  });

  it('returns false for an unknown profile without any call', async () => {
    seed();
    expect(await connectProfile('nope')).toBe(false);
    expect(callIPCMock).not.toHaveBeenCalled();
    expect(modalMock).not.toHaveBeenCalled();
  });

  it('returns false for an already connected profile, even without a saved password', async () => {
    seed(pg({ isConnected: true }));
    expect(await connectProfile('pg-1')).toBe(false);
    expect(callIPCMock).not.toHaveBeenCalled();
    expect(modalMock).not.toHaveBeenCalled();
  });

  it('returns false for a busy profile', async () => {
    seed(pg({ hasSecret: true }));
    useDbProfileStore.setState({ busy: { 'pg-1': true } });
    expect(await connectProfile('pg-1')).toBe(false);
    expect(callIPCMock).not.toHaveBeenCalled();
    expect(modalMock).not.toHaveBeenCalled();
  });

  it('connects a network profile with a saved password through ConnectDb and toasts its name', async () => {
    seed(pg({ hasSecret: true }));
    expect(await connectProfile('pg-1')).toBe(true);
    expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'pg-1' }]);
    expect(modalMock).not.toHaveBeenCalled();
    expect(useDbProfileStore.getState().dbProfiles['pg-1']?.isConnected).toBe(true);
    expect(toast.success).toHaveBeenCalledWith('Connected to My PG');
  });

  it('connects a SQLite profile directly, with no saved password', async () => {
    seed(sqliteProfile('sqlite-1', { name: 'Local SQLite' }));
    expect(await connectProfile('sqlite-1')).toBe(true);
    expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'sqlite-1' }]);
    expect(modalMock).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Connected to Local SQLite');
  });

  it('returns false and does not toast when ConnectDb fails', async () => {
    seed(pg({ hasSecret: true }));
    callIPCMock.mockResolvedValue(null);
    expect(await connectProfile('pg-1')).toBe(false);
    expect(useDbProfileStore.getState().dbProfiles['pg-1']?.isConnected).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  describe('network profile flagged noPassword (server needs no password)', () => {
    const flagged = (extra = {}) => pg({ config: { ...pgProfile().config, noPassword: true }, ...extra });

    it('connects directly through ConnectDb without opening the modal, and toasts', async () => {
      seed(flagged());
      expect(await connectProfile('pg-1')).toBe(true);
      expect(modalMock).not.toHaveBeenCalled();
      expect(callIPCMock).toHaveBeenCalledWith(ConnectDb, [{ profileId: 'pg-1' }]);
      expect(toast.success).toHaveBeenCalledWith('Connected to My PG');
    });

    it('clears the local flag when the server rejects, so the next click opens the modal', async () => {
      seed(flagged());
      callIPCMock.mockResolvedValue(null);
      expect(await connectProfile('pg-1')).toBe(false);
      expect(useDbProfileStore.getState().dbProfiles['pg-1']?.config.noPassword).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();

      modalMock.mockResolvedValue(true);
      await connectProfile('pg-1');
      expect(modalMock).toHaveBeenCalledTimes(1);
    });
  });

  // RG-F1-01: modal chỉ mở khi mạng, không secret, không cờ.
  it.each([
    ['network, no secret, no flag', pgProfile('pg-1', { name: 'My PG' }), true],
    ['network with secret', pgProfile('pg-1', { name: 'My PG', hasSecret: true }), false],
    ['sqlite', sqliteProfile('pg-1', { name: 'My PG' }), false],
  ])('RG-F1-01 modal opens only when needed: %s', async (_n, profile, opens) => {
    seed(profile as never);
    modalMock.mockResolvedValue(true);
    await connectProfile('pg-1');
    expect(modalMock).toHaveBeenCalledTimes(opens ? 1 : 0);
  });

  describe('network profile without a saved password', () => {
    it('opens the connect modal with the profile and returns true once the modal connected', async () => {
      const profile = pg();
      seed(profile);
      modalMock.mockResolvedValue(true);

      expect(await connectProfile('pg-1')).toBe(true);

      expect(modalMock).toHaveBeenCalledWith({ profile, mode: 'connect' });
      // Modal tự kết nối và tự toast: connectProfile không gọi ConnectDb và không toast thêm.
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([false, undefined])('returns false when the modal is closed (%s)', async closed => {
      seed(pg());
      modalMock.mockResolvedValue(closed as never);
      expect(await connectProfile('pg-1')).toBe(false);
      expect(callIPCMock).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });
  });
});
