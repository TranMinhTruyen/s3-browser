import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GetDownloadHistory, OpenDownloadDest } from '@wails/S3Browser/internal/handlers/buckethandler';
import { DownloadHistoryItem, DownloadHistoryOutput } from '@wails/S3Browser/models/bucket';
import dayjs from 'dayjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FULL_DATE_TIME_FORMAT } from '@/common/cnst/commonConst';
import { DEFAULT_SETTINGS, type UiSizeKey } from '@/common/cnst/settingConst';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import HistoryModal from '@/pages/s3/modals/history/HistoryModal';
import { fillOf } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// jsdom không có layout nên virtualizer thật sẽ không render hàng nào: thay bằng cách render mọi hàng.
// `endIndex` là hàng cuối người dùng "nhìn thấy"; null nghĩa là cuối danh sách.
const virtual = vi.hoisted(() => ({
  endIndex: null as number | null,
  estimates: [] as number[],
  scrollEls: [] as unknown[],
  measure: vi.fn(),
}));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({
    count,
    getItemKey,
    estimateSize,
    getScrollElement,
    gap,
  }: {
    count: number;
    getItemKey: (i: number) => string;
    estimateSize: () => number;
    getScrollElement: () => unknown;
    gap: number;
  }) => ({
    measure: () => virtual.measure(),
    getVirtualItems: () => {
      virtual.estimates.push(estimateSize());
      virtual.scrollEls.push(getScrollElement());
      return Array.from({ length: count }, (_, index) => ({ key: getItemKey(index), index, start: index * gap }));
    },
    getTotalSize: () => count * 100,
    measureElement: () => {},
    range: count === 0 ? null : { startIndex: 0, endIndex: virtual.endIndex ?? count - 1 },
  }),
}));
vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({
  GetDownloadHistory: vi.fn(),
  OpenDownloadDest: vi.fn(),
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const flush = () => act(async () => {});

const item = (id: string, extra: Partial<DownloadHistoryItem> = {}) =>
  new DownloadHistoryItem({
    id,
    fileName: `${id}.bin`,
    destPath: `/dl/${id}.bin`,
    status: 'DONE',
    size: 2048,
    updatedAt: '2026-01-02T03:04:05.000Z',
    ...extra,
  });

const pageOf = (items: DownloadHistoryItem[], afterID = '') =>
  new DownloadHistoryOutput({ downloadHistoryList: items, afterID });

function open() {
  const view = renderWithProviders(<div />);
  act(() => {
    HistoryModal.show();
  });
  return view;
}

const closeFooterButton = () =>
  screen.getAllByRole('button', { name: 'Close' }).find(button => button.textContent === 'Close')!;
const closeHeaderButton = () =>
  screen.getAllByRole('button', { name: 'Close' }).find(button => button.textContent === '')!;

describe('HistoryModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
    virtual.endIndex = null;
    virtual.estimates = [];
    virtual.scrollEls = [];
    virtual.measure.mockClear();
  });

  afterEach(() => {
    act(() => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    });
  });

  it('requests the first page and renders every column of the items', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a'), item('b', { destPath: '', size: undefined })]));
    open();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(callIPCMock.mock.calls[0][0]).toBe(GetDownloadHistory);
    expect(callIPCMock.mock.calls[0][1]).toEqual([{ afterID: '', pageSize: 10 }]);

    expect(screen.getByText('Download history')).toBeInTheDocument();
    expect(screen.getByText('a.bin')).toBeInTheDocument();
    expect(screen.getByText('b.bin')).toBeInTheDocument();
    expect(screen.getByText('2.00 KiB')).toBeInTheDocument();
    expect(screen.getByText('0 bytes')).toBeInTheDocument();
    expect(screen.getAllByText(dayjs('2026-01-02T03:04:05.000Z').format(FULL_DATE_TIME_FORMAT))).toHaveLength(2);
    expect(screen.getAllByText('DONE')).toHaveLength(2);
    expect(screen.getByText('/dl/a.bin')).toBeInTheDocument();
    // Mục không có đích đến hiển thị nội dung giữ chỗ thay vì liên kết.
    expect(screen.getByText('EMPTY')).toBeInTheDocument();
  });

  it('names the dialog after its title', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')]));
    open();
    await flush();

    expect(screen.getByRole('dialog', { name: 'Download history' })).toBeInTheDocument();
  });

  it('loads nothing more when the backend returns an empty afterID', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')], ''));
    open();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('copes with a page that has neither a list nor an afterID', async () => {
    callIPCMock.mockResolvedValueOnce({} as never);
    open();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/\.bin/)).not.toBeInTheDocument();
  });

  it('keeps the list empty when the first page fails', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    open();
    await flush();

    expect(screen.queryByText(/\.bin/)).not.toBeInTheDocument();
    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('loads the next page with the cursor when the end of the list is in view and appends it', async () => {
    callIPCMock
      .mockResolvedValueOnce(pageOf([item('a'), item('b')], 'cursor-1'))
      .mockResolvedValueOnce(pageOf([item('c')], ''));
    open();
    await flush();

    await waitFor(() => expect(screen.getByText('c.bin')).toBeInTheDocument());
    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(callIPCMock.mock.calls[1][1]).toEqual([{ afterID: 'cursor-1', pageSize: 10 }]);
    expect(screen.getByText('a.bin')).toBeInTheDocument();
    expect(screen.getByText('b.bin')).toBeInTheDocument();
  });

  it('appends nothing and clears the cursor when the next page has no list and no afterID', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')], 'cursor-1')).mockResolvedValueOnce({} as never);
    open();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText(/\.bin/)).toHaveLength(2); // file name + destination path of "a" only
  });

  it('does not load the next page while the end of the list is far from the viewport', async () => {
    virtual.endIndex = 0;
    const items = Array.from({ length: 10 }, (_, i) => item(`i${i}`));
    callIPCMock.mockResolvedValueOnce(pageOf(items, 'cursor-1'));
    open();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('shows a loader while the next page loads', async () => {
    let resolveNext!: (v: DownloadHistoryOutput) => void;
    callIPCMock
      .mockResolvedValueOnce(pageOf([item('a')], 'cursor-1'))
      .mockReturnValueOnce(new Promise(resolve => (resolveNext = resolve)) as never);
    open();
    await flush();

    expect(document.querySelector('.mantine-Loader-root')).toBeInTheDocument();

    await act(async () => resolveNext(pageOf([item('b')])));
    expect(document.querySelector('.mantine-Loader-root')).not.toBeInTheDocument();
    expect(screen.getByText('b.bin')).toBeInTheDocument();
  });

  it('stops requesting after a failed next page instead of retrying in a loop', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')], 'cursor-1')).mockResolvedValueOnce(null);
    open();
    await flush();
    await flush();

    expect(callIPCMock).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.mantine-Loader-root')).not.toBeInTheDocument();
    expect(screen.getByText('a.bin')).toBeInTheDocument();
  });

  it('ignores a page that arrives after the modal was unmounted', async () => {
    let resolveFirst!: (v: DownloadHistoryOutput) => void;
    callIPCMock.mockReturnValueOnce(new Promise(resolve => (resolveFirst = resolve)) as never);
    const { unmount } = open();
    await flush();
    const signal = (callIPCMock.mock.calls[0][2] as { signal: AbortSignal }).signal;
    expect(signal.aborted).toBe(false);

    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => resolveFirst(pageOf([item('late')], 'cursor-1')));

    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('drops a next page that was aborted while it loaded', async () => {
    let resolveNext!: (v: DownloadHistoryOutput) => void;
    callIPCMock
      .mockResolvedValueOnce(pageOf([item('a')], 'cursor-1'))
      .mockReturnValueOnce(new Promise(resolve => (resolveNext = resolve)) as never);
    const { unmount } = open();
    await flush();

    unmount();
    await act(async () => resolveNext(pageOf([item('late')])));

    expect(callIPCMock).toHaveBeenCalledTimes(2);
  });

  it('opens the destination of an item through the backend', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')]));
    open();
    await flush();
    callIPCMock.mockResolvedValue(null);

    await userEvent.click(screen.getByText('/dl/a.bin'));

    expect(callIPCMock).toHaveBeenLastCalledWith(OpenDownloadDest, ['a.bin', '/dl/a.bin']);
  });

  it('does not open anything when the item has no file name', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a', { fileName: undefined })]));
    open();
    await flush();

    await userEvent.click(screen.getByText('/dl/a.bin'));

    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('shows the placeholder and opens nothing for an item without destination', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a', { destPath: '' })]));
    open();
    await flush();

    await userEvent.click(screen.getByText('EMPTY'));

    expect(callIPCMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('/dl/a.bin')).not.toBeInTheDocument();
  });

  it('does not open anything when the file name is empty', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a', { fileName: '' })]));
    open();
    await flush();

    await userEvent.click(screen.getByText('/dl/a.bin'));

    expect(callIPCMock).toHaveBeenCalledTimes(1);
  });

  it('closes the modal with the Close button', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([]));
    renderWithProviders(<div />);
    act(() => {
      HistoryModal.show();
    });
    await flush();

    await userEvent.click(closeFooterButton());

    await waitFor(() => expect(screen.queryByText('Download history')).not.toBeInTheDocument());
  });

  it('puts the Close button alone on the left of a non-wrapping footer', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([]));
    open();
    await flush();

    const footer = closeFooterButton().parentElement as HTMLElement;
    expect(footer.style.getPropertyValue('--group-wrap')).toBe('nowrap');
    expect(footer.style.getPropertyValue('--group-justify')).toBe('space-between');
    expect(footer.querySelectorAll('button')).toHaveLength(1);
  });

  it('resolves false from the Close button', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([]));
    renderWithProviders(<div />);
    let result!: Promise<false | null>;
    act(() => {
      result = HistoryModal.show();
    });
    await flush();

    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(2);
    await userEvent.click(closeFooterButton());

    await expect(result).resolves.toBe(false);
  });

  it('resolves null when closed with the X button', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([]));
    renderWithProviders(<div />);
    let result!: Promise<false | null>;
    act(() => {
      result = HistoryModal.show();
    });
    await flush();

    await userEvent.click(closeHeaderButton());

    await expect(result).resolves.toBeNull();
  });

  it('gives the virtualizer the row estimate and the modal scroll container', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')]));
    open();
    await flush();

    expect(virtual.estimates).toContain(100);
    expect(virtual.scrollEls.at(-1)).toBeInstanceOf(HTMLElement);
  });

  describe('interface size', () => {
    const secondRowOffset = () => (screen.getByText('b.bin').closest('[data-index]') as HTMLElement).style.transform;

    it.each([
      ['small', 7, 88],
      ['medium', 8, 100],
      ['large', 9, 113],
    ] as const)('scales the row gap and estimate at the %s size', async (size, gap, estimate) => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size } });
      callIPCMock.mockResolvedValueOnce(pageOf([item('a'), item('b')]));
      open();
      await flush();

      expect(secondRowOffset()).toBe(`translateY(${gap}px)`);
      expect(virtual.estimates).toContain(estimate);
    });

    it('re-reads the list offset when the size changes', async () => {
      let top = 10;
      const spy = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
        return this.style.position === 'relative' ? top : 0;
      });
      callIPCMock.mockResolvedValueOnce(pageOf([item('a'), item('b')]));
      open();
      await flush();
      top = 14;
      act(() => useSettingStore.setState(st => ({ draft: { ...st.draft, size: 'large' } })));

      expect(secondRowOffset()).toBe('translateY(-5px)');
      spy.mockRestore();
    });

    it('measures again once after the size changes, not on mount', async () => {
      callIPCMock.mockResolvedValueOnce(pageOf([item('a'), item('b')]));
      open();
      await flush();
      expect(virtual.measure).not.toHaveBeenCalled();

      const size: UiSizeKey = 'large';
      act(() => useSettingStore.setState(st => ({ draft: { ...st.draft, size } })));

      expect(virtual.measure).toHaveBeenCalledTimes(1);
      expect(secondRowOffset()).toBe('translateY(9px)');
    });
  });

  it('SP-22 F7: fills the footer Close button gray and leaves the header X without a fill', async () => {
    callIPCMock.mockResolvedValueOnce(pageOf([item('a')]));
    open();
    await flush();

    expect(fillOf(closeFooterButton())).toBe('gray');
    expect(closeHeaderButton()).toHaveClass('ds-quiet');
  });
});
