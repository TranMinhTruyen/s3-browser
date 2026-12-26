import { screen } from '@testing-library/react';
import { ConnectionProfileOutput } from '@wails/S3Browser/models';
import { ObjectItem } from '@wails/S3Browser/models/bucket';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import ObjectListView from '@/pages/s3/object/ObjectListView';
import { useTabListStore } from '@/pages/s3/stores/tabListStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({
  GetListObject: vi.fn(),
  SearchObject: vi.fn(),
  DeleteObject: vi.fn(),
  DeletePrefix: vi.fn(),
  DownloadObject: vi.fn(),
  UploadObject: vi.fn(),
}));
vi.mock('@/common/utils/ipcUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/ipcUtils')>()),
  callIPC: vi.fn(),
}));

// Virtualizer thật với khung cuộn giả 400x600, để đếm đúng số hàng được đưa vào DOM.
const sizes = [
  ['offsetHeight', 600],
  ['offsetWidth', 400],
  ['clientHeight', 600],
  ['clientWidth', 400],
] as const;

const profile = { id: 'conn', name: 'my-profile' } as ConnectionProfileOutput;
const objectList = Array.from(
  { length: 10_000 },
  (_, i) => new ObjectItem({ key: `file-${i}.txt`, name: `file-${i}.txt`, size: 1, etag: `e${i}` })
);

describe('ObjectListView with 10,000 objects', () => {
  beforeAll(() => {
    for (const [prop, value] of sizes) {
      Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, value });
    }
  });

  afterAll(() => {
    for (const [prop] of sizes) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[prop];
  });

  it('RG-F8-02: keeps only the visible rows plus overscan in the DOM', async () => {
    vi.mocked(callIPC).mockResolvedValue({ objectList, nextCursor: '' } as never);
    useTabListStore.setState({
      activeTab: 'tab-1',
      tabList: { 'tab-1': { currentView: 'objectList', prefix: '', selectionItem: {}, deletingItems: {} } },
    });
    const scrollRef = { current: document.createElement('div') };

    renderWithProviders(<ObjectListView tabId="tab-1" bucket="bkt" profile={profile} scrollRef={scrollRef} />);

    expect(await screen.findByText('file-0.txt')).toBeInTheDocument();
    expect(document.querySelectorAll('.mantine-Card-root')).toHaveLength(12);
  });
});
