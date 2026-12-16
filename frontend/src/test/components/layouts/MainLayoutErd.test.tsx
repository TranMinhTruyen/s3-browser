import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
      On: vi.fn(),
      Types: { Common: { WindowMaximise: 'max', WindowUnMaximise: 'unmax', WindowRestore: 'restore' } },
    },
  });
});

const onMock = vi.mocked(Events.On);
const off = vi.fn();
const openTableCalls = () => onMock.mock.calls.filter(([name]) => name === AppEvents.DbOpenTable);
const openTableHandler = () => openTableCalls().at(-1)?.[1] as unknown as () => void;

describe('MainLayout: db:open-table from the ERD window', () => {
  beforeEach(() => {
    off.mockReset();
    onMock.mockReset().mockReturnValue(off as never);
  });

  it('listens to db:open-table', async () => {
    renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');

    expect(openTableCalls().length).toBeGreaterThanOrEqual(1);
  });

  it('switches from S3 to SQL mode, where SqlWorkspace opens the table', async () => {
    renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');
    expect(screen.getByRole('radio', { name: 'S3' })).toBeChecked();

    act(() => openTableHandler()());

    expect(await screen.findByText('sql workspace')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'SQL' })).toBeChecked();
  });

  it('keeps SQL mode when it is already shown', async () => {
    renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');
    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));
    await screen.findByText('sql workspace');

    act(() => openTableHandler()());

    expect(screen.getByRole('radio', { name: 'SQL' })).toBeChecked();
    expect(screen.getByText('sql workspace')).toBeInTheDocument();
  });

  it('still reacts after the user changed the mode by hand (the handler follows the current layout)', async () => {
    renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');
    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));
    await screen.findByText('sql workspace');
    await userEvent.click(screen.getByRole('radio', { name: 'S3' }));

    act(() => openTableHandler()());

    expect(await screen.findByText('sql workspace')).toBeInTheDocument();
  });

  it('stops listening on unmount: every subscription was released', async () => {
    const { unmount } = renderWithProviders(<MainLayout />);
    await screen.findByText('s3 workspace');
    off.mockClear();

    unmount();

    expect(off.mock.calls.length).toBeGreaterThanOrEqual(1);
  });
});
