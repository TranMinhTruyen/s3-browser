import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Bucket } from '@wails/S3Browser/models/bucket';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import BucketItem from '@/pages/s3/bucket/BucketItem';
import { BUCKET_ITEM_LABELS } from '@/test/_helpers/bucketItemLabels';
import { hoverCutText } from '@/test/_helpers/cutText';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));

const bucket = new Bucket({ name: 'my-bucket', creationDate: '2026-01-02T03:04:05' });

describe('BucketItem', () => {
  it('shows the bucket name and its formatted creation date', () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);
    expect(screen.getByText('my-bucket')).toBeInTheDocument();
    expect(screen.getByText('Create date:')).toBeInTheDocument();
    expect(screen.getByText(/02-01-2026 03:04:05/)).toBeInTheDocument();
  });

  it('reports the bucket name when clicked', async () => {
    const onSelectBucket = vi.fn();
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} onSelectBucket={onSelectBucket} />);
    await userEvent.click(screen.getByText('my-bucket'));
    expect(onSelectBucket).toHaveBeenCalledExactlyOnceWith('my-bucket');
  });

  it('does nothing on click without a handler', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);
    await userEvent.click(screen.getByText('my-bucket'));
    expect(screen.getByText('my-bucket')).toBeInTheDocument();
  });
});

describe('BucketItem anonymous buckets', () => {
  const MESSAGE = 'Cannot access this bucket (no permission or it does not exist).';

  it('shows no warning for an accessible bucket', () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);
    expect(screen.queryByLabelText(MESSAGE)).not.toBeInTheDocument();
  });

  it('marks an inaccessible bucket with a warning icon and an explanatory tooltip', async () => {
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={new Bucket({ name: 'private', inaccessible: true })} />
    );

    const icon = screen.getByLabelText(MESSAGE);
    expect(screen.getByText('private')).toBeInTheDocument();

    await userEvent.hover(icon);

    expect(await screen.findByText(MESSAGE)).toBeInTheDocument();
  });

  it.each([
    ['the zero date of an unknown creation date', '0001-01-01T00:00:00Z'],
    ['the zero date with a positive timezone offset', '0001-01-01T00:00:00+09:00'],
  ])('hides the date row for %s', (_name, creationDate) => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={new Bucket({ name: 'anon', creationDate })} />);

    expect(screen.getByText('anon')).toBeInTheDocument();
    expect(screen.queryByText('Create date:')).not.toBeInTheDocument();
  });

  it('still shows the date of an inaccessible bucket that has a valid one', () => {
    renderWithProviders(
      <BucketItem
        labels={BUCKET_ITEM_LABELS}
        item={new Bucket({ name: 'old', creationDate: '2026-01-02T03:04:05', inaccessible: true })}
      />
    );

    expect(screen.getByText('Create date:')).toBeInTheDocument();
    expect(screen.getByText(/02-01-2026 03:04:05/)).toBeInTheDocument();
    expect(screen.getByLabelText(MESSAGE)).toBeInTheDocument();
  });
});

describe('BucketItem inaccessible click', () => {
  beforeEach(() => {
    vi.mocked(ConfirmModal.show).mockClear();
  });

  it.each([
    ['opens', true, 1],
    ['does not open', false, 0],
  ])('%s an inaccessible bucket when the confirmation resolves %s', async (_name, confirmed, calls) => {
    vi.mocked(ConfirmModal.show).mockResolvedValue(confirmed);
    const onSelectBucket = vi.fn();
    renderWithProviders(
      <BucketItem
        labels={BUCKET_ITEM_LABELS}
        item={new Bucket({ name: 'private', inaccessible: true })}
        onSelectBucket={onSelectBucket}
      />
    );

    await userEvent.click(screen.getByText('private'));

    expect(ConfirmModal.show).toHaveBeenCalledExactlyOnceWith({
      type: 'warning',
      confirmCode: 'C000007',
      params: { bucket: 'private' },
    });
    await waitFor(() => expect(ConfirmModal.show).toHaveBeenCalled());
    await act(async () => {});
    if (calls) expect(onSelectBucket).toHaveBeenCalledExactlyOnceWith('private');
    else expect(onSelectBucket).not.toHaveBeenCalled();
  });

  it('does nothing after confirming an inaccessible bucket without a handler', async () => {
    vi.mocked(ConfirmModal.show).mockResolvedValue(true);
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={new Bucket({ name: 'private', inaccessible: true })} />
    );
    await userEvent.click(screen.getByText('private'));
    await waitFor(() => expect(ConfirmModal.show).toHaveBeenCalledTimes(1));
  });

  it('opens an accessible bucket without showing the modal', async () => {
    const onSelectBucket = vi.fn();
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} onSelectBucket={onSelectBucket} />);

    await userEvent.click(screen.getByText('my-bucket'));

    expect(onSelectBucket).toHaveBeenCalledExactlyOnceWith('my-bucket');
    expect(ConfirmModal.show).not.toHaveBeenCalled();
  });
});

describe('BucketItem menu', () => {
  // jsdom không có layout, nên Mantine đánh dấu dropdown bị cắt (display: none); truy vấn với hidden: true.
  const moreActions = () => screen.getByRole('button', { name: 'More actions' });

  it('does not mount the menu until the button is clicked', () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit />);

    expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { hidden: true, name: 'Details' })).not.toBeInTheDocument();
  });

  it('opens the menu from the button without selecting the bucket', async () => {
    const onSelectBucket = vi.fn();
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit onSelectBucket={onSelectBucket} />
    );

    await userEvent.click(moreActions());

    expect((await screen.findAllByRole('menuitem', { hidden: true })).map(i => i.textContent)).toEqual([
      'Details',
      'Access permission',
      'Delete',
    ]);
    expect(onSelectBucket).not.toHaveBeenCalled();
  });

  it('deletes the bucket by name from "Delete" and closes the menu', async () => {
    const onDeleteBucket = vi.fn();
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit onDeleteBucket={onDeleteBucket} />
    );

    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Delete' }));

    expect(onDeleteBucket).toHaveBeenCalledExactlyOnceWith('my-bucket');
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
  });

  it('hides "Delete" when the account may not delete the bucket', async () => {
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={{ ...bucket, deleteDenied: true } as never} canEdit />
    );

    await userEvent.click(moreActions());

    expect((await screen.findAllByRole('menuitem', { hidden: true })).map(i => i.textContent)).toEqual([
      'Details',
      'Access permission',
    ]);
  });

  it('opens the detail of the bucket from "Details" and closes the menu', async () => {
    const onOpenDetail = vi.fn();
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit onOpenDetail={onOpenDetail} />);

    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Details' }));

    expect(onOpenDetail).toHaveBeenCalledExactlyOnceWith(bucket);
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
  });

  it('edits the policy of the bucket by name from "Access permission" and closes the menu', async () => {
    const onEditPolicy = vi.fn();
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit onEditPolicy={onEditPolicy} />);

    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Access permission' }));

    expect(onEditPolicy).toHaveBeenCalledExactlyOnceWith('my-bucket');
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
  });

  it('does nothing when an item is chosen without a handler', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit />);

    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Details' }));
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Access permission' }));
    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
    await userEvent.click(moreActions());
    await userEvent.click(await screen.findByRole('menuitem', { hidden: true, name: 'Delete' }));

    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
  });

  it('gives the focus back to the button when the menu closes', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} canEdit />);

    await userEvent.click(moreActions());
    await screen.findByRole('menu', { hidden: true });
    await userEvent.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('menu', { hidden: true })).not.toBeInTheDocument());
    await waitFor(() => expect(moreActions()).toHaveFocus());
  });

  it('only has "Details" without edit permission (anonymous connection)', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);

    await userEvent.click(moreActions());

    expect(await screen.findByRole('menuitem', { hidden: true, name: 'Details' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { hidden: true, name: 'Access permission' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { hidden: true, name: 'Delete' })).not.toBeInTheDocument();
  });
});

describe('BucketItem policy badge', () => {
  const withMode = (policyMode?: string, extra: Record<string, unknown> = {}) =>
    new Bucket({ name: 'my-bucket', creationDate: '2026-01-02T03:04:05', policyMode, ...extra });
  const skeleton = () => document.querySelector('.mantine-Skeleton-root');

  it('shows a skeleton next to the create date while the policy mode is unknown yet', () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={withMode()} canEdit />);

    expect(skeleton()).toBeInTheDocument();
    expect(screen.queryByText(/^(Private|Public|Custom)$/)).not.toBeInTheDocument();
  });

  it.each([
    ['private', 'Private', 'Private: no bucket policy.'],
    ['public', 'Public', 'Public: anyone can read and list objects.'],
    ['custom', 'Custom', 'Custom: the bucket has a custom policy.'],
  ])('shows the %s badge with its tooltip', async (mode, label, tooltip) => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={withMode(mode)} canEdit />);

    expect(skeleton()).not.toBeInTheDocument();
    await userEvent.hover(screen.getByText(label));
    expect(await screen.findByText(tooltip)).toBeInTheDocument();
  });

  it.each([['unknown'], ['something-else']])('shows neither a badge nor a skeleton for "%s"', mode => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={withMode(mode)} canEdit />);

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.queryByText(/^(Private|Public|Custom)$/)).not.toBeInTheDocument();
    expect(screen.getByText('Create date:')).toBeInTheDocument();
  });

  it.each([[undefined], ['public']])('shows nothing without edit permission (policy mode %s)', mode => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={withMode(mode)} />);

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.queryByText(/^(Private|Public|Custom)$/)).not.toBeInTheDocument();
  });

  it.each([[undefined], ['public']])('shows nothing without a create date (policy mode %s)', mode => {
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={withMode(mode, { creationDate: '0001-01-01T00:00:00Z' })} canEdit />
    );

    expect(skeleton()).not.toBeInTheDocument();
    expect(screen.queryByText('Public')).not.toBeInTheDocument();
  });

  it('still selects the bucket on click and opens the menu with a badge shown', async () => {
    const onSelectBucket = vi.fn();
    renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={withMode('public')} canEdit onSelectBucket={onSelectBucket} />
    );

    await userEvent.click(screen.getByText('Public'));
    expect(onSelectBucket).toHaveBeenCalledExactlyOnceWith('my-bucket');

    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { hidden: true, name: 'Details' })).toBeInTheDocument();
  });
});

describe('BucketItem cut text (SP-22 layout F2)', () => {
  it('shows the whole bucket name in a tooltip when it is cut', async () => {
    const name = 'a-very-long-bucket-name-that-does-not-fit-in-the-row-of-the-list';
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={new Bucket({ name })} />);
    const tooltip = await hoverCutText(screen.getByText(name));

    expect(tooltip).toHaveTextContent(name);
  });

  const getDateRow = () => screen.getByText('Create date:').parentElement as HTMLElement;

  it('shows the whole date row, label and date, in the app tooltip when it is cut', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);
    const row = getDateRow();

    const tooltip = await hoverCutText(row);

    expect(tooltip).toHaveTextContent('Create date: 02-01-2026 03:04:05');
    expect(row).not.toHaveAttribute('title');
  });

  // `Text` của Mantine tự đặt cỡ md, còn tooltip dùng cỡ sm: nhãn lồng bên trong phải kế thừa cỡ chữ của tooltip.
  // jsdom không tính được cỡ chữ từ CSS của Mantine nên kiểm thuộc tính `inherit`.
  it('writes the bold label in the same font size as the date inside the tooltip', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);

    const tooltip = await hoverCutText(getDateRow());
    const label = screen.getAllByText('Create date:').find(el => tooltip.contains(el));

    expect(label).toHaveAttribute('data-inherit');
    expect(label).toHaveStyle({ fontWeight: '500' });
  });

  it('shows no tooltip over the date row when it is not cut', async () => {
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} />);
    const row = getDateRow();

    // jsdom đo cả hai chiều rộng bằng 0, tức là chữ không bị cắt.
    await userEvent.hover(row);

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    // `title` gốc của hệ điều hành hiện cả khi chữ không bị cắt.
    expect(row).not.toHaveAttribute('title');
  });

  it('still selects the bucket when the date row is clicked', async () => {
    const onSelectBucket = vi.fn();
    renderWithProviders(<BucketItem labels={BUCKET_ITEM_LABELS} item={bucket} onSelectBucket={onSelectBucket} />);

    await userEvent.click(getDateRow());

    expect(onSelectBucket).toHaveBeenCalledExactlyOnceWith('my-bucket');
  });
});

describe('BucketItem icon colour (SP-22 F6)', () => {
  it.each([
    ['an accessible bucket', false],
    ['an inaccessible bucket', true],
  ])('strokes the icon of %s with the database colour and leaves the name uncoloured', (_name, inaccessible) => {
    const { container } = renderWithProviders(
      <BucketItem labels={BUCKET_ITEM_LABELS} item={new Bucket({ name: 'my-bucket', inaccessible })} />
    );
    expect(container.querySelector('svg.lucide-folder')).toHaveAttribute('stroke', 'var(--ds-kind-database)');
    expect(screen.getByText('my-bucket').style.color).toBe('');
  });
});
