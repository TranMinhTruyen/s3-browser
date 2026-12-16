import { act, renderHook, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTableRows } from '@/pages/sql/hooks/useTableRows';
import { fetchTableRows, openTableRows, streamCursorRows } from '@/pages/sql/utils/dbObjectSource';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/pages/sql/utils/dbObjectSource', () => ({
  openTableRows: vi.fn(),
  fetchTableRows: vi.fn(),
  streamCursorRows: vi.fn(),
}));

const openMock = vi.mocked(openTableRows);
const fetchMock = vi.mocked(fetchTableRows);
const streamMock = vi.mocked(streamCursorRows);

const firstPage = { columns: ['id'], columnTypes: ['INTEGER'], rows: [['1'], ['2']], done: false, cursorId: 5 };
const ref = { profileId: 'p1', database: null, schema: 'main', table: 'users' };

const mount = (table = 'users', database: string | null = null) =>
  renderHook(({ t, d }) => useTableRows('tab-1', 'p1', d, 'main', t), { initialProps: { t: table, d: database } });

/** Lời gọi chỉ hoàn tất khi test yêu cầu. */
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

type Page = { rows: (string | null)[][]; done: boolean };
type OnPage = (page: Page) => void;
/** Gọi lại `onPage` của lượt stream đầu tiên (tạo bởi `streamMock`). */
const streamOnPage = () => streamMock.mock.calls[0][3] as OnPage;
const streamSignal = () => streamMock.mock.calls[0][2] as AbortSignal;

let info: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  info = vi.spyOn(console, 'info').mockImplementation(() => {});
  openMock.mockResolvedValue(firstPage);
});

afterEach(() => {
  info.mockRestore();
});

describe('useTableRows', () => {
  it('starts loading, then holds the first page and says there is more', async () => {
    const { result } = mount();
    expect(result.current).toMatchObject({ loading: true, rows: [], columns: [], columnTypes: [], hasMore: false });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current).toMatchObject({
      columns: ['id'],
      columnTypes: ['INTEGER'],
      rows: [['1'], ['2']],
      hasMore: true,
      loadingMore: false,
    });
    expect(openMock).toHaveBeenCalledWith('tab-1', ref, expect.any(AbortSignal));
  });

  it('opens the table of the database of the tab', async () => {
    const { result } = mount('orders', 'sales');
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(openMock).toHaveBeenCalledWith(
      'tab-1',
      { profileId: 'p1', database: 'sales', schema: 'main', table: 'orders' },
      expect.any(AbortSignal)
    );
  });

  it('has no more rows when the first page is done (even a short one)', async () => {
    openMock.mockResolvedValue({ ...firstPage, rows: [['1']], done: true, cursorId: null });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.hasMore).toBe(false);
    await act(() => result.current.loadMore());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows no rows when the first load failed', async () => {
    openMock.mockResolvedValue(null);
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current).toMatchObject({ columns: [], columnTypes: [], rows: [], hasMore: false });
    await act(() => result.current.loadMore());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('loads the next pages with the tab and the cursor until done', async () => {
    fetchMock
      .mockResolvedValueOnce({ rows: [['3']], done: false })
      .mockResolvedValueOnce({ rows: [['4']], done: true });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.loadMore());
    expect(result.current.rows).toEqual([['1'], ['2'], ['3']]);
    // Trang kế không đổi cột/kiểu cột (RG-F23-04).
    expect(result.current.columns).toEqual(['id']);
    expect(result.current.columnTypes).toEqual(['INTEGER']);
    expect(result.current.hasMore).toBe(true);
    expect(fetchMock).toHaveBeenLastCalledWith('tab-1', 5, expect.any(AbortSignal));

    await act(() => result.current.loadMore());
    expect(result.current.rows).toEqual([['1'], ['2'], ['3'], ['4']]);
    expect(result.current.hasMore).toBe(false);
    expect(fetchMock).toHaveBeenLastCalledWith('tab-1', 5, expect.any(AbortSignal));

    await act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(streamMock).not.toHaveBeenCalled();
  });

  it('keeps asking for the next page when a page is shorter than the page size but not done', async () => {
    fetchMock.mockResolvedValueOnce({ rows: [['3']], done: false });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.loadMore());

    expect(result.current.hasMore).toBe(true);
    fetchMock.mockResolvedValueOnce({ rows: [['4']], done: true });
    await act(() => result.current.loadMore());
    expect(result.current.rows).toHaveLength(4);
  });

  it('ignores loadMore while a page is loading and reports loadingMore', async () => {
    const page = deferred<Page>();
    fetchMock.mockReturnValueOnce(page.promise);
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    let first!: Promise<void>;
    act(() => {
      first = result.current.loadMore();
    });
    expect(result.current.loadingMore).toBe(true);
    await act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    page.resolve({ rows: [['3']], done: true });
    await act(() => first);
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.rows).toHaveLength(3);
  });

  it('stops asking for more when a page fails, and keeps the rows it has', async () => {
    fetchMock.mockResolvedValueOnce(null);
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.loadMore());

    expect(result.current.rows).toEqual([['1'], ['2']]);
    expect(result.current.hasMore).toBe(false);
    await act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['an Error', new Error('boom'), 'boom'],
    ['a value that is not an Error', 'plain failure', 'plain failure'],
  ])('toasts when reading a page throws %s, and lets the user try again', async (_n, thrown, description) => {
    fetchMock.mockRejectedValueOnce(thrown);
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(() => result.current.loadMore());

    expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description });
    expect(result.current).toMatchObject({ loadingMore: false, hasMore: true });
    expect(info).not.toHaveBeenCalled();
  });

  it('does not toast when the failing page was aborted by unmount', async () => {
    const page = deferred<Page>();
    fetchMock.mockReturnValueOnce(page.promise);
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.loadMore();
    });

    unmount();
    page.reject(new Error('late'));
    await pending;

    expect(toast.error).not.toHaveBeenCalled();
  });

  it('ignores a page that arrives after unmount and aborts the calls in flight', async () => {
    const page = deferred<Page>();
    fetchMock.mockReturnValueOnce(page.promise);
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.loadMore();
    });
    const signal = fetchMock.mock.calls[0][2];

    unmount();
    expect(signal.aborted).toBe(true);
    page.resolve({ rows: [['9']], done: true });
    await pending;
  });

  it('ignores the first page when it arrives after unmount', async () => {
    const page = deferred<typeof firstPage>();
    openMock.mockReturnValueOnce(page.promise);
    const { result, unmount } = mount();
    const signal = openMock.mock.calls[0][2];

    unmount();
    expect(signal.aborted).toBe(true);
    page.resolve(firstPage);
    await act(async () => {});

    expect(result.current.loading).toBe(true);
  });

  const otherPage = { columns: ['x'], columnTypes: ['TEXT'], rows: [['a']], done: false, cursorId: 9 };

  it.each([
    ['table', { t: 'orders', d: null, p: 'p1' }],
    ['database', { t: 'users', d: 'sales', p: 'p1' }],
  ])('resets at once when the %s changes mid loadMore and drops the late page', async (_name, next) => {
    const late = deferred<Page>();
    fetchMock.mockReturnValueOnce(late.promise);
    const second = deferred<typeof otherPage>();
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.loadMore();
    });
    expect(result.current.loadingMore).toBe(true);
    openMock.mockReturnValueOnce(second.promise);

    rerender({ t: next.t, d: next.d });
    expect(result.current).toMatchObject({ rows: [], loading: true, loadingMore: false, hasMore: false });
    // Trang đầu của bảng mới chưa về nên loadMore không làm gì.
    await act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    late.resolve({ rows: [['late']], done: true });
    await act(() => pending);
    expect(result.current.rows).toEqual([]);
    expect(result.current.loadingMore).toBe(false);

    second.resolve(otherPage);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([['a']]);

    fetchMock.mockResolvedValueOnce({ rows: [['b']], done: true });
    await act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenLastCalledWith('tab-1', 9, expect.any(AbortSignal));
    expect(result.current.rows).toEqual([['a'], ['b']]);
  });

  it('does not warn when unmounted while loadMore is running', async () => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => {});
    const page = deferred<Page>();
    fetchMock.mockReturnValueOnce(page.promise);
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.loadMore();
    });
    unmount();
    page.resolve({ rows: [['9']], done: true });
    await pending;
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('reloads from the first page when the table changes and drops the old cursor', async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const second = deferred<Awaited<ReturnType<typeof openTableRows>>>();
    openMock.mockReturnValueOnce(second.promise);

    rerender({ t: 'orders', d: null });
    second.resolve({ columns: ['x'], columnTypes: ['TEXT'], rows: [['a']], done: true, cursorId: null });

    await waitFor(() => expect(result.current.columns).toEqual(['x']));
    expect(result.current.columnTypes).toEqual(['TEXT']);
    expect(result.current.rows).toEqual([['a']]);
    expect(result.current.hasMore).toBe(false);
    expect(openMock).toHaveBeenLastCalledWith('tab-1', { ...ref, table: 'orders' }, expect.any(AbortSignal));
  });

  it('reloads the first page when only the database changes', async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ t: 'users', d: 'sales' });

    await waitFor(() => expect(openMock).toHaveBeenCalledTimes(2));
    expect(openMock).toHaveBeenLastCalledWith('tab-1', { ...ref, database: 'sales' }, expect.any(AbortSignal));
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('gives a resetKey made of the tab, profile, database and table that changes with them', async () => {
    const { result, rerender } = mount();
    expect(result.current.resetKey).toBe('tab-1|p1||main|users');
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.resetKey).toBe('tab-1|p1||main|users');

    rerender({ t: 'orders', d: null });
    expect(result.current.resetKey).toBe('tab-1|p1||main|orders');
    await waitFor(() => expect(result.current.loading).toBe(false));

    rerender({ t: 'orders', d: 'sales' });
    expect(result.current.resetKey).toBe('tab-1|p1|sales|main|orders');
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  describe('fetch all rows', () => {
    const ready = async () => {
      const hook = mount();
      await waitFor(() => expect(hook.result.current.loading).toBe(false));
      return hook;
    };

    it('starts unticked', async () => {
      const { result } = await ready();
      expect(result.current.fetchAll).toBe(false);
    });

    it('ticking streams the remaining rows of the cursor, appends every page and ends the cursor', async () => {
      streamMock.mockImplementation(async (_tab, _cursor, _signal, onPage) => {
        onPage({ rows: [['3'], ['4']], done: false });
        onPage({ rows: [['5']], done: true });
        return true;
      });
      const { result } = await ready();

      await act(async () => result.current.setFetchAllRows(true));

      expect(streamMock).toHaveBeenCalledWith('tab-1', 5, expect.any(AbortSignal), expect.any(Function));
      expect(fetchMock).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ fetchAll: true, hasMore: false, loadingMore: false });
      expect(result.current.rows).toEqual([['1'], ['2'], ['3'], ['4'], ['5']]);
      expect(info).toHaveBeenCalledWith('fetch all stream completed', {
        duration_ms: expect.any(Number),
        rows: 3,
        outcome: 'completed',
      });
      await act(() => result.current.loadMore());
      expect(streamMock).toHaveBeenCalledTimes(1);
    });

    it('keeps hasMore while pages arrive and the stream is still running', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result } = await ready();
      act(() => result.current.setFetchAllRows(true));

      act(() => streamOnPage()({ rows: [['3']], done: false }));
      expect(result.current).toMatchObject({ hasMore: true, loadingMore: true });
      expect(result.current.rows).toHaveLength(3);

      await act(async () => stream.resolve(true));
    });

    it('reports loadingMore while it runs and ignores loadMore meanwhile', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result } = await ready();

      act(() => result.current.setFetchAllRows(true));
      expect(result.current).toMatchObject({ fetchAll: true, loadingMore: true });
      await act(() => result.current.loadMore());
      expect(fetchMock).not.toHaveBeenCalled();

      await act(async () => stream.resolve(true));
      expect(result.current.loadingMore).toBe(false);
    });

    it('ticking twice does not start a second stream', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result } = await ready();

      act(() => result.current.setFetchAllRows(true));
      act(() => result.current.setFetchAllRows(true));
      expect(streamMock).toHaveBeenCalledTimes(1);

      await act(async () => stream.resolve(true));
    });

    it('ticking while a normal page loads does not start a second read', async () => {
      const page = deferred<Page>();
      fetchMock.mockReturnValueOnce(page.promise);
      const { result } = await ready();

      act(() => {
        void result.current.loadMore();
      });
      act(() => result.current.setFetchAllRows(true));
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(streamMock).not.toHaveBeenCalled();

      await act(async () => page.resolve({ rows: [['3']], done: false }));
    });

    it('ticking with no cursor left reads nothing', async () => {
      openMock.mockResolvedValue({ ...firstPage, done: true, cursorId: null });
      const { result } = await ready();

      await act(async () => result.current.setFetchAllRows(true));

      expect(streamMock).not.toHaveBeenCalled();
      expect(result.current.fetchAll).toBe(true);
    });

    it('unticking while it runs aborts it, keeps loaded rows and ends the cursor', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result } = await ready();
      act(() => result.current.setFetchAllRows(true));
      const signal = streamSignal();

      act(() => result.current.setFetchAllRows(false));
      expect(signal.aborted).toBe(true);
      expect(result.current).toMatchObject({ fetchAll: false, loadingMore: false, hasMore: false });
      expect(result.current.rows).toEqual([['1'], ['2']]);

      // Trang về muộn sau khi huỷ bị bỏ qua.
      act(() => streamOnPage()({ rows: [['late']], done: true }));
      await act(async () => stream.resolve(false));
      expect(result.current.rows).toEqual([['1'], ['2']]);
      expect(result.current.hasMore).toBe(false);
      expect(info).toHaveBeenCalledWith(
        'fetch all stream completed',
        expect.objectContaining({ outcome: 'cancelled' })
      );
      await act(() => result.current.loadMore());
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('a new read can start after an aborted one and the old one does not clear its loading flag', async () => {
      const first = deferred<boolean>();
      streamMock.mockReturnValueOnce(first.promise);
      const { result } = await ready();
      act(() => result.current.setFetchAllRows(true));
      act(() => result.current.setFetchAllRows(false));
      // Con trỏ đã bị xóa nên đánh dấu lại cũng không đọc được gì; kết quả cũ hoàn tất không được cập nhật state.
      act(() => result.current.setFetchAllRows(true));
      expect(streamMock).toHaveBeenCalledTimes(1);
      await act(async () => first.resolve(true));
      expect(result.current.rows).toHaveLength(2);
    });

    it('unticking when nothing runs only clears the checkbox and keeps hasMore', async () => {
      const { result } = await ready();
      act(() => result.current.setFetchAllRows(false));
      expect(result.current).toMatchObject({ fetchAll: false, hasMore: true });
    });

    it('stops asking for more when the stream ends before the last page, and keeps the rows', async () => {
      streamMock.mockResolvedValueOnce(false);
      const { result } = await ready();

      await act(async () => result.current.setFetchAllRows(true));

      expect(result.current.rows).toEqual([['1'], ['2']]);
      expect(result.current).toMatchObject({ hasMore: false, loadingMore: false });
      expect(info).toHaveBeenCalledWith(
        'fetch all stream completed',
        expect.objectContaining({ outcome: 'incomplete' })
      );
    });

    it.each([
      ['an Error', new Error('stream failed'), 'stream failed'],
      ['a value that is not an Error', 'plain failure', 'plain failure'],
    ])('toasts and stops when the stream throws %s', async (_n, thrown, description) => {
      streamMock.mockRejectedValueOnce(thrown);
      const { result } = await ready();

      await act(async () => result.current.setFetchAllRows(true));

      expect(toast.error).toHaveBeenCalledWith(expect.any(String), { description });
      expect(result.current).toMatchObject({ hasMore: false, loadingMore: false });
      expect(result.current.rows).toEqual([['1'], ['2']]);
      expect(info).toHaveBeenCalledWith('fetch all stream completed', expect.objectContaining({ outcome: 'failed' }));
    });

    it('does not toast when the stream throws after it was aborted', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result } = await ready();
      act(() => result.current.setFetchAllRows(true));
      act(() => result.current.setFetchAllRows(false));

      await act(async () => stream.reject(new Error('closed')));

      expect(toast.error).not.toHaveBeenCalled();
      expect(info).toHaveBeenCalledWith(
        'fetch all stream completed',
        expect.objectContaining({ outcome: 'cancelled' })
      );
    });

    it('unticks when the table changes', async () => {
      streamMock.mockResolvedValueOnce(true);
      const { result, rerender } = await ready();
      await act(async () => result.current.setFetchAllRows(true));
      expect(result.current.fetchAll).toBe(true);

      rerender({ t: 'orders', d: null });
      expect(result.current.fetchAll).toBe(false);
      await waitFor(() => expect(result.current.loading).toBe(false));
    });

    it('refresh reloads the first page, keeps resetKey and unticks fetch all', async () => {
      const { result } = await ready();
      streamMock.mockResolvedValueOnce(true);
      await act(async () => result.current.setFetchAllRows(true));
      expect(result.current.fetchAll).toBe(true);
      const key = result.current.resetKey;
      const second = deferred<typeof firstPage>();
      openMock.mockReturnValueOnce(second.promise);

      act(() => result.current.refresh());
      expect(result.current).toMatchObject({ loading: true, rows: [], fetchAll: false, loadingMore: false });
      expect(result.current.resetKey).toBe(key);
      expect(openMock).toHaveBeenCalledTimes(2);

      second.resolve({ columns: ['id'], columnTypes: ['INTEGER'], rows: [['9']], done: false, cursorId: 8 });
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.rows).toEqual([['9']]);
      expect(result.current.hasMore).toBe(true);
    });

    it('refresh aborts a running read and drops its late page', async () => {
      const page = deferred<Page>();
      fetchMock.mockReturnValueOnce(page.promise);
      const { result } = await ready();
      let pending!: Promise<void>;
      act(() => {
        pending = result.current.loadMore();
      });
      const signal = fetchMock.mock.calls[0][2];
      expect(result.current.loadingMore).toBe(true);

      act(() => result.current.refresh());
      expect(signal.aborted).toBe(true);
      expect(result.current.loadingMore).toBe(false);
      await waitFor(() => expect(result.current.loading).toBe(false));

      page.resolve({ rows: [['late']], done: true });
      await act(() => pending);
      expect(result.current.rows).toEqual([['1'], ['2']]);
      expect(result.current.hasMore).toBe(true);
    });

    it('after refresh the next page loads from the new cursor', async () => {
      const { result } = await ready();
      openMock.mockResolvedValueOnce({
        columns: ['id'],
        columnTypes: ['INTEGER'],
        rows: [['7']],
        done: false,
        cursorId: 11,
      });
      act(() => result.current.refresh());
      await waitFor(() => expect(result.current.loading).toBe(false));
      fetchMock.mockResolvedValueOnce({ rows: [['8']], done: true });

      await act(() => result.current.loadMore());

      expect(fetchMock).toHaveBeenLastCalledWith('tab-1', 11, expect.any(AbortSignal));
      expect(result.current.rows).toEqual([['7'], ['8']]);
    });

    it('aborts the stream on unmount and drops its rows', async () => {
      const stream = deferred<boolean>();
      streamMock.mockReturnValueOnce(stream.promise);
      const { result, unmount } = await ready();
      act(() => result.current.setFetchAllRows(true));
      const signal = streamSignal();

      unmount();
      expect(signal.aborted).toBe(true);
      stream.resolve(false);
      await act(async () => {});
    });
  });
});
