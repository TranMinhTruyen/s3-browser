import { SetSqlEditorFontSize } from '@wails/S3Browser/internal/handlers/settinghandler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type UiSizeKey } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const state = () => useSettingStore.getState();
const size = () => state().sqlEditorFontSize;
const setSaved = (sqlEditorFontSize: number) => useSettingStore.setState({ sqlEditorFontSize });
const uiSize = (value: UiSizeKey) => useSettingStore.setState({ applied: { ...DEFAULT_SETTINGS, size: value } });
const saved = () => callIPCMock.mock.calls.filter(call => call[0] === SetSqlEditorFontSize).map(call => call[1]);
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('settingStore: setSqlEditorFontSize (F5)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    state().reset();
    setSaved(0);
    callIPCMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await vi.runOnlyPendingTimersAsync();
    vi.useRealTimers();
  });

  it('shows the chosen size at once and saves it once, 300 ms later', async () => {
    state().setSqlEditorFontSize(20);
    expect(size()).toBe(20);

    await wait(299);
    expect(saved()).toEqual([]);
    await wait(1);

    expect(saved()).toEqual([[20]]);
  });

  it.each([
    [4, 8],
    [0, 8],
    [8, 8],
    [32, 32],
    [99, 32],
  ])('keeps %i px inside the range as %i px', async (input, expected) => {
    state().setSqlEditorFontSize(input);
    await wait(300);

    expect(size()).toBe(expected);
    expect(saved()).toEqual([[expected]]);
  });

  it.each([
    ['small', 12],
    ['medium', 14],
    ['large', 17],
  ] as const)('keeps the default (0) when the %s UI already shows %i px', async (ui, px) => {
    uiSize(ui);

    state().setSqlEditorFontSize(px);
    await wait(300);

    expect(size()).toBe(0);
    expect(saved()).toEqual([]);
  });

  it.each([
    [20, 20],
    [32, 99],
    [8, 4],
  ])('writes nothing when %i px is already shown and %i is asked for', async (current, input) => {
    setSaved(current);

    state().setSqlEditorFontSize(input);
    await wait(300);

    expect(size()).toBe(current);
    expect(saved()).toEqual([]);
  });

  it('keeps the pending save when the same size is asked for again', async () => {
    state().setSqlEditorFontSize(20);
    await wait(100);
    state().setSqlEditorFontSize(20);
    await wait(200);

    expect(saved()).toEqual([[20]]);
  });

  it('PERF-F5-01: five calls within 300 ms make one IPC with the last size', async () => {
    for (const px of [10, 12, 16, 18, 24]) {
      state().setSqlEditorFontSize(px);
      await wait(50);
    }
    await wait(1000);

    expect(saved()).toEqual([[24]]);
  });

  it('shares the save timer with the step shortcuts', async () => {
    state().setSqlEditorFontSize(20);
    state().changeSqlEditorFontSize(1);
    await wait(300);
    state().changeSqlEditorFontSize(1);
    state().setSqlEditorFontSize(10);
    await wait(300);

    expect(saved()).toEqual([[21], [10]]);
  });
});
