import * as AppEvents from '@wails/events';
import { TakeErdRequests } from '@wails/S3Browser/internal/handlers/dbhandler';
import { Events } from '@wailsio/runtime';
import { useEffect } from 'react';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { normalizeSettings } from '@/common/utils/settingUtils';
import { useErdStore } from '@/pages/erd/stores/erdStore';

/** Lấy các yêu cầu mở ERD đang chờ ở backend (chỉ lấy được một lần) và ghi vào store. Không dùng `scope`: lượt sau không được huỷ kết quả lượt trước. */
const takeRequests = async () => {
  const requests = await callIPC(TakeErdRequests, [], { showMessage: false });
  for (const request of requests ?? []) useErdStore.getState().openErd(request);
  // Sau khi có tab, để tab của hồ sơ đã ngắt kết nối trong lúc chờ được đánh dấu đúng.
  await useErdStore.getState().loadProfiles();
};

/**
 * Cửa sổ ERD nghe event từ cửa sổ chính: yêu cầu mở tab, đổi trạng thái kết nối (kèm danh sách hồ sơ), đổi thiết lập.
 * Đăng ký event trước rồi mới lấy yêu cầu đang chờ và xin đồng bộ thiết lập, để không lỡ yêu cầu đến giữa chừng.
 * Kết quả của `TakeErdRequests` luôn được ghi vào store dù effect đã dọn (StrictMode chạy effect hai lần).
 */
export function useErdEvents(): void {
  useEffect(() => {
    const unsubscribes = [
      Events.On(AppEvents.DbErdRequested, () => {
        void takeRequests();
      }),
      Events.On(AppEvents.DbConnectionChanged, e => {
        const { profileId, database, connected } = e.data;
        useErdStore.getState().setConnected(profileId, database, connected);
        void useErdStore.getState().loadProfiles();
      }),
      Events.On(AppEvents.SettingApplied, e => {
        useSettingStore.getState().sync(normalizeSettings(e.data));
      }),
    ];
    void takeRequests();
    void Events.Emit(AppEvents.SettingSyncRequested);
    return () => unsubscribes.forEach(unsubscribe => unsubscribe());
  }, []);
}
