import { CancelDbRequest } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDbRequest } from '@/common/utils/dbRequest';
import { callIPC } from '@/common/utils/ipcUtils';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CancelDbRequest: vi.fn() }));

describe('createDbRequest (F17 step 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(callIPC).mockResolvedValue(true as never);
  });

  it('gives every request its own id, not canceled, without calling the backend', () => {
    const first = createDbRequest();
    const second = createDbRequest();

    expect(first.requestId).toMatch(/\S/);
    expect(second.requestId).not.toBe(first.requestId);
    expect(first.cancelled).toBe(false);
    expect(callIPC).not.toHaveBeenCalled();
  });

  it('asks the backend once and silently to cancel its id, however often cancel is called', () => {
    const request = createDbRequest();
    const other = createDbRequest();

    request.cancel();
    request.cancel();

    expect(request.cancelled).toBe(true);
    expect(other.cancelled).toBe(false);
    expect(callIPC).toHaveBeenCalledExactlyOnceWith(CancelDbRequest, [{ requestId: request.requestId }], {
      showMessage: false,
    });
  });
});
