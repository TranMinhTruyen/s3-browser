import { CommitTableChanges } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import type { ChangeSet } from '@/pages/sql/hooks/useTableEdits';
import { commitTableChanges, toCommitInput } from '@/pages/sql/utils/tableCommit';

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CommitTableChanges: vi.fn() }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), showOutputMessages: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const callIPCMock = vi.mocked(callIPC);

const ref = { tabId: 't1', profileId: 'p1', database: null as string | null, schema: 'main', table: 'users' };
const cs: ChangeSet = {
  updates: [{ rowIndex: 3, original: ['1', 'a'], changes: { name: 'b' } }],
  inserts: [
    ['3', 'newest'],
    ['2', 'older'],
  ],
  deletes: [{ rowIndex: 5, original: ['9', 'z'] }],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('toCommitInput', () => {
  it('drops rowIndex and puts inserts in the order they were added (oldest first)', () => {
    const input = toCommitInput(ref, ['id', 'name'], cs);
    expect(input).toEqual({
      tabId: 't1',
      profileId: 'p1',
      schema: 'main',
      table: 'users',
      columns: ['id', 'name'],
      updates: [{ original: ['1', 'a'], changes: { name: 'b' } }],
      inserts: [
        ['2', 'older'],
        ['3', 'newest'],
      ],
      deletes: [{ original: ['9', 'z'] }],
    });
    expect(input.updates[0]).not.toHaveProperty('rowIndex');
    expect(input.deletes[0]).not.toHaveProperty('rowIndex');
    // Không đảo chỗ mảng gốc của view.
    expect(cs.inserts[0]).toEqual(['3', 'newest']);
  });

  it('omits database when it is null and sends it otherwise', () => {
    expect(toCommitInput(ref, [], cs)).not.toHaveProperty('database');
    expect(toCommitInput({ ...ref, database: 'sales' }, [], cs)).toHaveProperty('database', 'sales');
  });

  it('keeps the single document column of a MongoDB collection', () => {
    const input = toCommitInput({ ...ref, database: 'shop' }, ['document'], {
      updates: [],
      inserts: [['{"a":1}']],
      deletes: [],
    });
    expect(input.columns).toEqual(['document']);
    expect(input.inserts).toEqual([['{"a":1}']]);
    expect(input.updates).toEqual([]);
    expect(input.deletes).toEqual([]);
  });
});

describe('commitTableChanges', () => {
  const input = toCommitInput(ref, ['id', 'name'], cs);
  const dbRequest = (cancelled = false) => ({ requestId: 'r-1', cancelled, cancel: vi.fn() });
  type Output = { result: boolean; messageList: { messageCode: string }[]; body?: unknown };
  const output = (result: boolean, ...codes: string[]): Output => ({
    result,
    messageList: codes.map(messageCode => ({ messageCode })),
    body: { applied: 1 },
  });
  /** callIPC thật gọi resolveAction khi output thành công, rejectAction khi lỗi. */
  const answer = (value: Output | undefined) =>
    callIPCMock.mockImplementation(async (_b, _a, options) => {
      if (value?.result) options?.resolveAction?.(value as never);
      else options?.rejectAction?.(value as never);
      return (value?.result ? value.body : null) as never;
    });

  it('F18 step 1: sends the request id with the input, silently and without signal', async () => {
    callIPCMock.mockResolvedValue({ applied: 3 } as never);

    await expect(commitTableChanges(input, dbRequest())).resolves.toEqual({ ok: true, applied: 0 });

    expect(callIPCMock).toHaveBeenCalledWith(
      CommitTableChanges,
      [{ ...input, requestId: 'r-1' }],
      expect.objectContaining({ showMessage: false })
    );
    expect(callIPCMock.mock.calls[0][2]).not.toHaveProperty('signal');
  });

  it('F18 step 4: ignores a thrown error only after the request was canceled', async () => {
    callIPCMock.mockResolvedValue(null);
    const request = dbRequest();

    await commitTableChanges(input, request);
    const options = callIPCMock.mock.calls[0][2];

    expect(options?.ignoreError?.()).toBe(false);
    request.cancelled = true;
    expect(options?.ignoreError?.()).toBe(true);
  });

  it.each([
    ['while the tab is still open', false, 1],
    ['after the tab was closed', true, 0],
  ])('F18 step 4: a commit call that throws %s (canceled=%s) shows %i toast', async (_name, closed, toasts) => {
    const actual = await vi.importActual<typeof import('@/common/utils/ipcUtils')>('@/common/utils/ipcUtils');
    callIPCMock.mockImplementation(actual.callIPC as never);
    let fail!: (reason: unknown) => void;
    vi.mocked(CommitTableChanges).mockReturnValue(
      new Promise((_resolve, reject) => {
        fail = reject;
      }) as never
    );
    const request = dbRequest();

    const pending = commitTableChanges(input, request);
    request.cancelled = closed;
    fail(new Error('boom'));

    await expect(pending).resolves.toEqual({ ok: false, applied: 0 });
    expect(toast.error).toHaveBeenCalledTimes(toasts);
  });

  it.each([
    ['not canceled, committed', false, output(true, 'DBS001'), true],
    ['not canceled, failed', false, output(false, 'DBE006'), true],
    ['canceled but committed', true, output(true, 'DBS001'), true],
    ['canceled, part already saved (DBW001)', true, output(false, 'DBE006', 'DBW001'), true],
    ['canceled, nothing saved', true, output(false, 'DBE006'), false],
    ['canceled, no output', true, undefined, false],
  ])('F18 step 1: messages when %s', async (_name, cancelled, value, shown) => {
    answer(value);

    await commitTableChanges(input, dbRequest(cancelled));

    expect(vi.mocked(showOutputMessages).mock.calls).toEqual(shown ? [[value]] : []);
  });

  it.each([
    ['body with applied', { body: { applied: 2 } }, 2],
    ['body without applied', { body: {} }, 0],
    ['output without body', {}, 0],
    ['no output (call error)', undefined, 0],
  ])('reports not ok and the applied count on failure: %s', async (_name, value, applied) => {
    callIPCMock.mockImplementation(async (_b, _a, options) => {
      options?.rejectAction?.(value as never);
      return null;
    });
    await expect(commitTableChanges(input, dbRequest())).resolves.toEqual({ ok: false, applied });
  });

  it('reports not ok with nothing applied when the call returns nothing (no reject callback)', async () => {
    callIPCMock.mockResolvedValue(null);
    await expect(commitTableChanges(input, dbRequest())).resolves.toEqual({ ok: false, applied: 0 });
  });
});
