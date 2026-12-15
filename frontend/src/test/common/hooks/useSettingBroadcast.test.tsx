import { act, renderHook } from '@testing-library/react';
import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingBroadcast } from '@/common/hooks/useSettingBroadcast';
import { useSettingStore } from '@/common/stores/settingStore';

const onMock = vi.mocked(Events.On);
const emitMock = vi.mocked(Events.Emit);
const dark = { ...DEFAULT_SETTINGS, theme: 'dark' } as const;
const handlerOf = (name: string) => onMock.mock.calls.find(([event]) => event === name)?.[1] as unknown as () => void;

describe('useSettingBroadcast', () => {
  const off = vi.fn();

  beforeEach(() => {
    useSettingStore.setState({ applied: DEFAULT_SETTINGS });
    onMock.mockReset().mockReturnValue(off);
    emitMock.mockReset();
    off.mockReset();
  });

  it('emits the applied settings once on mount', () => {
    renderHook(() => useSettingBroadcast());

    expect(emitMock).toHaveBeenCalledTimes(1);
    expect(emitMock).toHaveBeenCalledWith(AppEvents.SettingApplied, DEFAULT_SETTINGS);
  });

  it('emits again when applied changes, but not when only the draft changes', () => {
    renderHook(() => useSettingBroadcast());
    emitMock.mockClear();

    act(() => useSettingStore.setState({ draft: dark }));
    expect(emitMock).not.toHaveBeenCalled();

    act(() => useSettingStore.setState({ applied: dark }));
    expect(emitMock).toHaveBeenCalledTimes(1);
    expect(emitMock).toHaveBeenCalledWith(AppEvents.SettingApplied, dark);
  });

  it('answers a sync request with the latest applied settings', () => {
    renderHook(() => useSettingBroadcast());
    emitMock.mockClear();
    useSettingStore.setState({ applied: dark });
    emitMock.mockClear();

    handlerOf(AppEvents.SettingSyncRequested)();

    expect(emitMock).toHaveBeenCalledTimes(1);
    expect(emitMock).toHaveBeenCalledWith(AppEvents.SettingApplied, dark);
  });

  it('stops listening for sync requests on unmount', () => {
    const { unmount } = renderHook(() => useSettingBroadcast());
    expect(onMock).toHaveBeenCalledWith(AppEvents.SettingSyncRequested, expect.any(Function));

    unmount();

    expect(off).toHaveBeenCalledTimes(1);
  });
});
