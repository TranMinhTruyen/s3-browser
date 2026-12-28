import { CancelDbRequest } from '@wails/S3Browser/internal/handlers/dbhandler';
import { callIPC } from '@/common/utils/ipcUtils';

/** Một thao tác SQL huỷ được: gửi `requestId` kèm lời gọi, `cancel` yêu cầu backend dừng thao tác đó. */
export type DbRequest = { requestId: string; readonly cancelled: boolean; cancel: () => void };

/**
 * Huỷ qua `CancelDbRequest` thay vì `signal` của `callIPC`: lời gọi gốc vẫn nhận được phản hồi của server (đã ghi gì,
 * trang nào đã đọc xong).
 */
export const createDbRequest = (): DbRequest => {
  const requestId = crypto.randomUUID();
  let cancelled = false;
  return {
    requestId,
    get cancelled() {
      return cancelled;
    },
    cancel: () => {
      if (cancelled) return;
      cancelled = true;
      void callIPC(CancelDbRequest, [{ requestId }], { showMessage: false });
    },
  };
};
