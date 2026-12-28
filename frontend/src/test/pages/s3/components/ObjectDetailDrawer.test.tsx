import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ObjectDetailOutput, ObjectItem } from '@wails/S3Browser/models/bucket';
import { callIPC } from '@/common/utils/ipcUtils';
import ObjectDetailDrawer from '@/pages/s3/components/ObjectDetailDrawer';
import { useTabListStore } from '@/pages/s3/stores/tabListStore';
import { fillOf } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({ GetObjectDetail: vi.fn() }));
vi.mock('@/common/utils/ipcUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/ipcUtils')>()),
  callIPC: vi.fn(),
}));

const TAB_ID = 'tab-1';
const callIPCMock = vi.mocked(callIPC);

const itemA = new ObjectItem({
  key: 'a.txt',
  name: 'a.txt',
  size: 2048,
  lastModified: '2026-01-02T03:04:05Z',
  etag: 'etag-a',
});
const itemB = new ObjectItem({ key: 'b.txt', name: 'b.txt', size: 1, etag: '' });

const detail = new ObjectDetailOutput({
  key: 'a.txt',
  contentType: 'text/plain',
  storageClass: 'GLACIER',
  metadata: { zeta: 'last', alpha: 'first' },
});

function renderDrawer() {
  return renderWithProviders(<ObjectDetailDrawer tabId={TAB_ID} connectionId="conn" profileName="p" bucket="bkt" />);
}

// Các cặp [key, value] của DataList metadata lồng nhau, theo thứ tự hiển thị.
function metadataEntries() {
  const metadataTerm = screen.getByText('Metadata');
  const nested = metadataTerm.nextElementSibling!.querySelector('dl')!;
  return Array.from(nested.querySelectorAll(':scope > div')).map(item => [
    item.querySelector('dt')!.textContent,
    item.querySelector('dd')!.textContent,
  ]);
}

function openItem(item: ObjectItem) {
  act(() => useTabListStore.getState().openDetail(TAB_ID, item));
}

describe('ObjectDetailDrawer', () => {
  beforeEach(() => {
    callIPCMock.mockReset();
    useTabListStore.setState({
      tabList: { [TAB_ID]: { currentView: 'objectList', prefix: '', selectionItem: {}, deletingItems: {} } },
    });
  });

  it('renders nothing when no item is open', () => {
    renderDrawer();
    expect(screen.queryByText('Object details')).not.toBeInTheDocument();
    expect(callIPCMock).not.toHaveBeenCalled();
  });

  it('shows list fields immediately, then content type and sorted metadata', async () => {
    callIPCMock.mockResolvedValue(detail);
    openItem(itemA);
    renderDrawer();

    expect(screen.getByText('etag-a')).toBeInTheDocument();
    expect(screen.getByText('2.00 KiB (2048 bytes)')).toBeInTheDocument();
    expect(callIPCMock).toHaveBeenCalledWith(
      expect.anything(),
      [{ connectionId: 'conn', profileName: 'p', bucket: 'bkt', key: 'a.txt' }],
      { signal: expect.any(AbortSignal) }
    );

    expect(await screen.findByText('text/plain')).toBeInTheDocument();
    expect(screen.getByText('GLACIER')).toBeInTheDocument();
    expect(metadataEntries()).toEqual([
      ['alpha', 'first'],
      ['zeta', 'last'],
    ]);
  });

  it('shows "-" for empty values and empty metadata, and hides empty storage class', async () => {
    callIPCMock.mockResolvedValue(new ObjectDetailOutput({ key: 'b.txt', contentType: 'x/y' }));
    openItem(itemB);
    renderDrawer();

    expect(await screen.findByText('x/y')).toBeInTheDocument();
    expect(screen.queryByText('Storage class')).not.toBeInTheDocument();
    // etag, lastModified và metadata đều rỗng.
    expect(screen.getAllByText('-')).toHaveLength(3);
  });

  it('aborts the previous request when the item changes and ignores its late result', async () => {
    const signals: AbortSignal[] = [];
    const resolvers: ((v: ObjectDetailOutput) => void)[] = [];
    callIPCMock.mockImplementation((_b, _a, options) => {
      signals.push(options!.signal!);
      return new Promise(resolve => resolvers.push(resolve as (v: ObjectDetailOutput) => void));
    });
    openItem(itemA);
    renderDrawer();
    openItem(itemB);

    await waitFor(() => expect(signals).toHaveLength(2));
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);

    await act(async () => {
      resolvers[0](new ObjectDetailOutput({ contentType: 'old/type' }));
      resolvers[1](new ObjectDetailOutput({ contentType: 'new/type' }));
    });
    expect(screen.getByText('new/type')).toBeInTheDocument();
    expect(screen.queryByText('old/type')).not.toBeInTheDocument();
  });

  it('does not show the previous item detail while the next item loads', async () => {
    callIPCMock.mockResolvedValueOnce(detail).mockImplementationOnce(() => new Promise(() => {}));
    openItem(itemA);
    renderDrawer();
    expect(await screen.findByText('text/plain')).toBeInTheDocument();

    openItem(itemB);
    expect(screen.queryByText('text/plain')).not.toBeInTheDocument();
    expect(screen.queryByText('GLACIER')).not.toBeInTheDocument();
  });

  it('aborts the request and hides the drawer when closed', async () => {
    let signal: AbortSignal | undefined;
    callIPCMock.mockImplementation((_b, _a, options) => {
      signal = options!.signal;
      return new Promise(() => {});
    });
    openItem(itemA);
    renderDrawer();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    expect(signal?.aborted).toBe(true);
    expect(useTabListStore.getState().tabList[TAB_ID].detailItem).toBeUndefined();
    expect(screen.queryByText('Object details')).not.toBeInTheDocument();
  });

  it('does not show the old detail when the same item is reopened after closing', async () => {
    callIPCMock.mockResolvedValueOnce(detail).mockImplementationOnce(() => new Promise(() => {}));
    openItem(itemA);
    renderDrawer();
    expect(await screen.findByText('text/plain')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Close' }));
    openItem(itemA);
    expect(screen.queryByText('text/plain')).not.toBeInTheDocument();
    expect(callIPCMock).toHaveBeenCalledTimes(2);
  });

  it('shows an error and retries', async () => {
    callIPCMock.mockResolvedValueOnce(null).mockResolvedValueOnce(detail);
    openItem(itemA);
    renderDrawer();

    expect(await screen.findByText('Could not load details')).toBeInTheDocument();
    expect(screen.getAllByText('a.txt')).toHaveLength(2);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('text/plain')).toBeInTheDocument();
    expect(callIPCMock).toHaveBeenCalledTimes(2);
  });

  it('copies a value to the clipboard and shows it was copied', async () => {
    callIPCMock.mockResolvedValue(detail);
    openItem(itemA);
    renderDrawer();
    const user = userEvent.setup();

    const copyButton = screen.getAllByRole('button', { name: 'Copy' })[0];
    // Nút nằm trong span bọc, bên cạnh phần văn bản chứa giá trị.
    const value = copyButton.parentElement!.parentElement!.textContent;
    await user.click(copyButton);

    // Chờ tooltip ngay sau click rồi unmount luôn: hiệu ứng tooltip tiếp tục cập nhật bằng timer riêng,
    // và bất kỳ await nào giữa click với unmount đều có thể khiến cập nhật chạy ngoài act.
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    cleanup();

    expect(value).toBeTruthy();
    expect(await navigator.clipboard.readText()).toBe(value);
  });

  it('shows "-" for a metadata entry with an empty value', async () => {
    callIPCMock.mockResolvedValue(new ObjectDetailOutput({ contentType: 'x/y', metadata: { empty: '' } }));
    openItem(itemA);
    renderDrawer();

    expect(await screen.findByText('empty')).toBeInTheDocument();
    expect(metadataEntries()).toEqual([['empty', '-']]);
  });

  it('SP-22 F8: the retry button after a failed load is filled blue', async () => {
    callIPCMock.mockResolvedValueOnce(null);
    openItem(itemA);
    renderDrawer();

    expect(fillOf(await screen.findByRole('button', { name: 'Retry' }))).toBe('blue');
  });
});
