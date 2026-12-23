import { screen } from '@testing-library/react';
import { ConnectionProfileOutput } from '@wails/S3Browser/models';
import { Bucket } from '@wails/S3Browser/models/bucket';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import BucketListView from '@/pages/s3/bucket/BucketListView';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({
  GetListBucket: vi.fn(),
  SearchBucket: vi.fn(),
  CheckBucketAccess: vi.fn(),
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn() }));

// Virtualizer thật với khung cuộn giả 400x600, để đếm đúng số hàng được đưa vào DOM.
const sizes = [
  ['offsetHeight', 600],
  ['offsetWidth', 400],
  ['clientHeight', 600],
  ['clientWidth', 400],
] as const;

const profile = { id: 'conn', name: 'my-profile' } as ConnectionProfileOutput;
const bucketList = Array.from(
  { length: 10_000 },
  (_, i) => new Bucket({ name: `bucket-${i}`, creationDate: '2026-01-02T03:04:05', policyMode: 'private' })
);

describe('BucketListView with 10,000 buckets', () => {
  beforeAll(() => {
    for (const [prop, value] of sizes) {
      Object.defineProperty(HTMLElement.prototype, prop, { configurable: true, value });
    }
  });

  afterAll(() => {
    for (const [prop] of sizes) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[prop];
  });

  it('RG-F8-02: keeps only the visible rows plus overscan in the DOM', async () => {
    vi.mocked(callIPC).mockResolvedValue({ bucketList, nextCursor: '' } as never);
    const scrollRef = { current: document.createElement('div') };

    renderWithProviders(
      <BucketListView
        tabId="tab-1"
        profile={profile}
        active
        scrollRef={scrollRef}
        onSelectBucket={vi.fn()}
        onEditPolicy={vi.fn()}
        onDeleteBucket={vi.fn()}
      />
    );

    expect(await screen.findByText('bucket-0')).toBeInTheDocument();
    expect(document.querySelectorAll('.mantine-Card-root')).toHaveLength(12);
  });
});
