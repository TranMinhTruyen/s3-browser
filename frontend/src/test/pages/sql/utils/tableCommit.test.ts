import { CommitTableChanges } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import type { ChangeSet } from '@/pages/sql/hooks/useTableEdits';
import { commitTableChanges, toCommitInput } from '@/pages/sql/utils/tableCommit';

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ CommitTableChanges: vi.fn() }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn() }));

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

  it('passes the input and the abort signal to the binding and reports ok', async () => {
    callIPCMock.mockResolvedValue({ applied: 3 } as never);
    const controller = new AbortController();
    await expect(commitTableChanges(input, controller.signal)).resolves.toEqual({ ok: true, applied: 0 });
    expect(callIPCMock).toHaveBeenCalledWith(
      CommitTableChanges,
      [input],
      expect.objectContaining({ signal: controller.signal })
    );
  });

  it.each([
    ['body with applied', { body: { applied: 2 } }, 2],
    ['body without applied', { body: {} }, 0],
    ['output without body', {}, 0],
    ['no output (call error)', undefined, 0],
  ])('reports not ok and the applied count on failure: %s', async (_name, output, applied) => {
    callIPCMock.mockImplementation(async (_b, _a, options) => {
      options?.rejectAction?.(output as never);
      return null;
    });
    await expect(commitTableChanges(input, new AbortController().signal)).resolves.toEqual({ ok: false, applied });
  });

  it('reports not ok with nothing applied when the call was cancelled (no reject callback)', async () => {
    callIPCMock.mockResolvedValue(null);
    await expect(commitTableChanges(input, new AbortController().signal)).resolves.toEqual({
      ok: false,
      applied: 0,
    });
  });
});
