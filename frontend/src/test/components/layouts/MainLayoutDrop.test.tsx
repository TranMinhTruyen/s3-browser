import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MainLayout from '@/components/layouts/MainLayout';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/pages/s3/transfer/downloader/DownloaderWindow', () => ({ default: () => <div /> }));
vi.mock('@/pages/s3/transfer/uploader/UploaderWindow', () => ({ default: () => <div /> }));
vi.mock('@/pages/s3/S3Workspace', () => ({ default: () => <div>s3 workspace</div> }));
vi.mock('@/pages/sql/SqlWorkspace', () => ({ default: () => <div>sql workspace</div> }));
vi.mock('@/components/modals/lazyModals', () => ({
  showConnectModal: vi.fn(),
  showHistoryModal: vi.fn(),
  showSettingModal: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@wailsio/runtime', async () => {
  const { wailsRuntimeMock } = await import('@/test/_helpers/wailsRuntimeMock');
  return wailsRuntimeMock({
    Window: { IsMaximised: () => Promise.resolve(false), Minimise: vi.fn(), ToggleMaximise: vi.fn(), Close: vi.fn() },
    Events: {
      On: () => () => {},
      Types: { Common: { WindowMaximise: 'max', WindowUnMaximise: 'unmax', WindowRestore: 'restore' } },
    },
  });
});

const root = (container: HTMLElement) => container.querySelector<HTMLElement>('.mantine-AppShell-root') as HTMLElement;

describe('MainLayout file drop target', () => {
  it('sets no drop attributes and no drop class in S3 mode, so the S3 drop zones keep working', async () => {
    const { container } = renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');

    expect(root(container)).toBeInTheDocument();
    expect(root(container)).not.toHaveAttribute('data-file-drop-target');
    expect(root(container)).not.toHaveAttribute('data-drop-kind');
    expect(root(container).className).not.toContain('sqlDrop');
    expect(container.querySelector('[data-file-drop-target]')).toBeNull();
  });

  it('marks the root as the sql drop target in SQL mode and removes it when going back to S3', async () => {
    const { container } = renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');

    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));
    await screen.findByText('sql workspace');

    expect(root(container)).toHaveAttribute('data-file-drop-target', '');
    expect(root(container)).toHaveAttribute('data-drop-kind', 'sql');
    expect(root(container).className).toContain('sqlDrop');
    expect(container.querySelectorAll('[data-file-drop-target]')).toHaveLength(1);
    expect(container.querySelector('[data-tab-id]')).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'S3' }));

    expect(root(container)).not.toHaveAttribute('data-file-drop-target');
    expect(root(container)).not.toHaveAttribute('data-drop-kind');
    expect(root(container).className).not.toContain('sqlDrop');
  });
});
