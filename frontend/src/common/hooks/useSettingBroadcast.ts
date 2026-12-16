import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { useEffect } from 'react';
import { useSettingStore } from '@/common/stores/settingStore';

/** Phát thiết lập đang áp dụng cho cửa sổ ERD: khi nó đổi, và khi cửa sổ ERD vừa mở yêu cầu đồng bộ. */
export function useSettingBroadcast(): void {
  const applied = useSettingStore(s => s.applied);

  useEffect(() => {
    void Events.Emit(AppEvents.SettingApplied, applied);
  }, [applied]);

  useEffect(
    () =>
      Events.On(AppEvents.SettingSyncRequested, () => {
        void Events.Emit(AppEvents.SettingApplied, useSettingStore.getState().applied);
      }),
    []
  );
}
