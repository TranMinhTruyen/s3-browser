import { GetSettings, SetSqlEditorFontSize } from '@wails/S3Browser/internal/handlers/settinghandler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SQL_EDITOR_DEFAULT_PX,
  SQL_EDITOR_FONT_MAX,
  SQL_EDITOR_FONT_MIN,
  type UiSizeKey,
} from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/common/utils/settingUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/settingUtils')>()),
  applySettings: vi.fn(),
}));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({
  GetSettings: vi.fn(),
  SaveSettings: vi.fn(),
  SetLaunchOnStartup: vi.fn(),
  SetSqlEditorFontSize: vi.fn(),
}));
vi.mock('@wails/S3Browser/internal/handlers/updatehandler', () => ({ SetUpdateOptions: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const state = () => useSettingStore.getState();
const size = () => state().sqlEditorFontSize;
const setSize = (sqlEditorFontSize: number) => useSettingStore.setState({ sqlEditorFontSize });
const uiSize = (value: UiSizeKey) => useSettingStore.setState({ applied: { ...DEFAULT_SETTINGS, size: value } });
const saveCalls = () => callIPCMock.mock.calls.filter(call => call[0] === SetSqlEditorFontSize);
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('settingStore: SQL editor font size (F3)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    state().reset();
    setSize(0);
    callIPCMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await vi.runOnlyPendingTimersAsync();
    vi.useRealTimers();
  });

  it('allows 8 to 32 px and follows the UI size by default', () => {
    expect(SQL_EDITOR_FONT_MIN).toBe(8);
    expect(SQL_EDITOR_FONT_MAX).toBe(32);
    expect(SQL_EDITOR_DEFAULT_PX).toEqual({ small: 12, medium: 14, large: 17 });
    expect(size()).toBe(0);
  });

  it.each([
    [{ sqlEditorFontSize: 21 }, 21],
    [{}, 0],
  ])('load takes the saved size from %j', async (settings, expected) => {
    setSize(9);
    callIPCMock.mockResolvedValueOnce({ settings: { ...DEFAULT_SETTINGS, ...settings }, autostartSupported: false });

    await state().load();

    expect(callIPCMock).toHaveBeenCalledWith(GetSettings, [], expect.anything());
    expect(size()).toBe(expected);
  });

  it.each([
    ['small', 1, 13],
    ['medium', 1, 15],
    ['large', 1, 18],
    ['medium', -1, 13],
  ] as const)('starts from the %s UI size on step %i', (ui, step, expected) => {
    uiSize(ui);

    state().changeSqlEditorFontSize(step);

    expect(size()).toBe(expected);
  });

  it.each([
    [32, 1, 32],
    [8, -1, 8],
    [31, 1, 32],
    [9, -1, 8],
    [20, 0, 0],
  ] as const)('from %i step %i gives %i', (from, step, expected) => {
    setSize(from);

    state().changeSqlEditorFontSize(step);

    expect(size()).toBe(expected);
  });

  it('saves only the final size, 300 ms after the last of several quick changes', async () => {
    for (let i = 0; i < 5; i++) {
      state().changeSqlEditorFontSize(1);
      await wait(50);
    }
    expect(size()).toBe(19);

    await wait(249);
    expect(saveCalls()).toHaveLength(0);

    await wait(1);
    expect(saveCalls()).toHaveLength(1);
    expect(saveCalls()[0][1]).toEqual([19]);
  });

  it('saves 0 once when the size is reset right after being changed', async () => {
    state().changeSqlEditorFontSize(1);
    state().changeSqlEditorFontSize(0);
    await wait(300);

    expect(saveCalls()).toHaveLength(1);
    expect(saveCalls()[0][1]).toEqual([0]);
  });

  it('keeps the shown size and lets the error toast show when saving fails', async () => {
    callIPCMock.mockResolvedValue(null);

    state().changeSqlEditorFontSize(1);
    await wait(300);

    expect(size()).toBe(15);
    expect(saveCalls()).toHaveLength(1);
    expect(saveCalls()[0][2]?.showMessage).not.toBe(false);
  });
});
