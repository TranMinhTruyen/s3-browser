import { GetSettings, SaveSettings, SetLaunchOnStartup } from '@wails/S3Browser/internal/handlers/settinghandler';
import { SetUpdateOptions } from '@wails/S3Browser/internal/handlers/updatehandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { applySettings } from '@/common/utils/settingUtils';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/common/utils/settingUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/settingUtils')>()),
  applySettings: vi.fn(),
}));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({
  GetSettings: vi.fn(),
  SaveSettings: vi.fn(),
  SetLaunchOnStartup: vi.fn(),
}));
vi.mock('@wails/S3Browser/internal/handlers/updatehandler', () => ({ SetUpdateOptions: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const state = () => useSettingStore.getState();
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const dark = { ...DEFAULT_SETTINGS, theme: 'dark', size: 'small', language: 'vi', autoUpdate: false } as const;

describe('settingStore sync (settings pushed from the main window to the ERD window)', () => {
  beforeEach(() => {
    state().reset();
    vi.clearAllMocks();
    callIPCMock.mockReset().mockResolvedValue(null);
  });

  it('replaces applied and draft, applies them and does not touch saved', () => {
    state().sync(dark);

    expect(state().applied).toEqual(dark);
    expect(state().draft).toEqual(dark);
    expect(state().saved).toEqual(DEFAULT_SETTINGS);
    expect(applySettings).toHaveBeenCalledTimes(1);
    expect(applySettings).toHaveBeenCalledWith(dark);
  });

  it('does not call the backend, even when the update switches differ (the ERD window saves nothing)', async () => {
    state().sync({ ...DEFAULT_SETTINGS, autoUpdate: false, betaUpdate: true });
    await settle();

    expect(callIPCMock).not.toHaveBeenCalled();
  });
});

describe('settingStore regression (RG-F26-02): load, save, apply, revert', () => {
  beforeEach(() => {
    state().reset();
    vi.clearAllMocks();
    callIPCMock.mockReset().mockResolvedValue(null);
  });

  it('keeps values and the number of IPC calls of the whole flow', async () => {
    callIPCMock.mockResolvedValueOnce({ settings: DEFAULT_SETTINGS, autostartSupported: true });
    await state().load();
    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(callIPCMock.mock.calls[0][0]).toBe(GetSettings);

    state().setDraft({ theme: 'dark', launchOnStartup: true });
    expect(callIPCMock).toHaveBeenCalledTimes(1);

    callIPCMock.mockResolvedValueOnce({ settings: { launchOnStartup: true } });
    await expect(state().apply()).resolves.toBe(true);
    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(callIPCMock.mock.calls[1][0]).toBe(SetLaunchOnStartup);
    expect(state().applied).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', launchOnStartup: true });
    expect(state().saved.theme).toBe(DEFAULT_SETTINGS.theme);

    callIPCMock.mockResolvedValueOnce({ settings: { ...DEFAULT_SETTINGS, theme: 'dark', launchOnStartup: true } });
    await expect(state().save()).resolves.toBe(true);
    expect(callIPCMock).toHaveBeenCalledTimes(3);
    expect(callIPCMock.mock.calls[2][0]).toBe(SaveSettings);
    expect(state().saved.theme).toBe('dark');

    state().setDraft({ theme: 'light' });
    state().revert();
    await settle();
    expect(state().draft.theme).toBe('dark');
    expect(callIPCMock).toHaveBeenCalledTimes(3);
    expect(callIPCMock.mock.calls.some(c => c[0] === SetUpdateOptions)).toBe(false);
  });
});
