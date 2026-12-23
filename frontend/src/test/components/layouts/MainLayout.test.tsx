import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import controlClasses from '@/components/inputs/segmentedControl.module.css';
import MainLayout from '@/components/layouts/MainLayout';
import layoutClasses from '@/components/layouts/MainLayout.module.css';
import { showHistoryModal, showSettingModal } from '@/components/modals/lazyModals';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { styleRules } from '@/test/_helpers/styleRules';

const rt = vi.hoisted(() => ({ toggleMaximise: vi.fn() }));
const sql = vi.hoisted(() => ({ fail: false }));

vi.mock('@/pages/s3/transfer/downloader/DownloaderWindow', () => ({
  default: () => <div>downloader window</div>,
}));
vi.mock('@/pages/s3/transfer/uploader/UploaderWindow', () => ({ default: () => <div>uploader window</div> }));
vi.mock('@/pages/s3/S3Workspace', () => ({ default: () => <div>s3 workspace</div> }));
vi.mock('@/pages/sql/SqlWorkspace', () => {
  if (sql.fail) throw new Error('chunk failed');
  return { default: () => <div>sql workspace</div> };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/components/modals/lazyModals', () => ({
  showConnectModal: vi.fn(),
  showHistoryModal: vi.fn(),
  showSettingModal: vi.fn(),
}));

vi.mock('@wailsio/runtime', async () => {
  const { wailsRuntimeMock } = await import('@/test/_helpers/wailsRuntimeMock');
  return wailsRuntimeMock({
    Window: {
      IsMaximised: () => Promise.resolve(false),
      Minimise: vi.fn(),
      ToggleMaximise: rt.toggleMaximise,
      Close: vi.fn(),
    },
    Events: {
      On: () => () => {},
      Types: { Common: { WindowMaximise: 'max', WindowUnMaximise: 'unmax', WindowRestore: 'restore' } },
    },
  });
});

const segment = vi.hoisted(() => ({ onChange: vi.fn() }));
// Giữ SegmentedControl thật, chỉ đếm lời gọi onChange của nơi dùng.
vi.mock('@/components/inputs/SegmentedControl', async importOriginal => {
  const { default: Actual } = await importOriginal<typeof import('@/components/inputs/SegmentedControl')>();
  return {
    default: (props: React.ComponentProps<typeof Actual>) => (
      <Actual
        {...props}
        onChange={value => {
          segment.onChange(value);
          props.onChange?.(value);
        }}
      />
    ),
  };
});

const renderLayout = () => renderWithProviders(<MainLayout />);

describe('MainLayout', () => {
  beforeEach(() => {
    rt.toggleMaximise.mockClear();
    vi.mocked(toast.error).mockClear();
  });

  it('renders the S3 workspace and the transfer windows, SQL is not loaded yet', async () => {
    renderLayout();

    expect(await screen.findByText('s3 workspace')).toBeInTheDocument();
    expect(screen.queryByText('sql workspace')).not.toBeInTheDocument();
    expect(screen.getByText('downloader window')).toBeInTheDocument();
    expect(screen.getByText('uploader window')).toBeInTheDocument();
  });

  it('labels the mode switch with the appMode.s3 / appMode.sql translations', () => {
    renderLayout();

    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'S3' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'SQL' })).toBeInTheDocument();
  });

  it('opens the download history modal from the header button', async () => {
    renderLayout();

    await userEvent.click(screen.getByRole('button', { name: 'Download history' }));

    expect(showHistoryModal).toHaveBeenCalledTimes(1);
  });

  it('opens the setting modal from the header button and no longer shows the language switch', async () => {
    renderLayout();

    await userEvent.click(screen.getByRole('button', { name: 'Settings' }));

    expect(showSettingModal).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('VI')).not.toBeInTheDocument();
  });

  it('places the setting button before the history button', () => {
    renderLayout();

    const buttons = screen.getAllByRole('button');
    const setting = buttons.indexOf(screen.getByRole('button', { name: 'Settings' }));
    const history = buttons.indexOf(screen.getByRole('button', { name: 'Download history' }));
    expect(setting).toBeLessThan(history);
  });

  it('has no empty group in the header', () => {
    renderLayout();

    const header = screen.getByRole('banner');
    const groups = Array.from(header.querySelectorAll('.mantine-Group-root'));
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) expect(group).not.toBeEmptyDOMElement();
  });

  it('shows the app name and the window controls in the header', async () => {
    renderLayout();

    expect(screen.getByText('S3Browser')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Maximise' })).toBeInTheDocument();
  });

  it('toggles maximise when the empty header area is double-clicked', async () => {
    renderLayout();
    await screen.findByRole('button', { name: 'Maximise' });

    fireEvent.doubleClick(screen.getByText('S3Browser'));

    expect(rt.toggleMaximise).toHaveBeenCalledTimes(1);
  });

  it('does not toggle maximise when a header button is double-clicked', async () => {
    renderLayout();
    const button = await screen.findByRole('button', { name: 'Settings' });

    fireEvent.doubleClick(button);

    expect(rt.toggleMaximise).not.toHaveBeenCalled();
  });

  // lazyWorkspaces là trạng thái cấp module: kiểm thử này để SQL trong cache ở trạng thái đã tải, nên phải chạy trước các kiểm thử SQL khác.
  it('shows a toast when the SQL chunk fails, then loads it when SQL is selected again', async () => {
    sql.fail = true;
    renderLayout();

    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Could not open SQL mode. Please try again.', {
        description: expect.any(String),
      })
    );
    expect(screen.queryByText('sql workspace')).not.toBeInTheDocument();

    sql.fail = false;
    vi.doMock('@/pages/sql/SqlWorkspace', () => ({ default: () => <div>sql workspace</div> }));
    await userEvent.click(screen.getByRole('radio', { name: 'S3' }));
    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));

    expect(await screen.findByText('sql workspace')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it('keeps both workspaces and the transfer windows mounted across S3 -> SQL -> S3', async () => {
    renderLayout();
    const s3 = await screen.findByText('s3 workspace');
    const uploader = screen.getByText('uploader window');
    const downloader = screen.getByText('downloader window');

    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));
    const sqlWorkspace = await screen.findByText('sql workspace');
    expect(screen.getByText('uploader window')).toBe(uploader);
    expect(uploader).toBeVisible();
    expect(downloader).toBeVisible();

    await userEvent.click(screen.getByRole('radio', { name: 'S3' }));
    expect(screen.getByText('s3 workspace')).toBe(s3);
    expect(screen.getByText('sql workspace')).toBe(sqlWorkspace);
    expect(screen.getByText('uploader window')).toBe(uploader);
    expect(screen.getByText('downloader window')).toBe(downloader);
  });

  it('loads the SQL workspace on the first visit and keeps S3 mounted', async () => {
    renderLayout();

    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));

    expect(await screen.findByText('sql workspace')).toBeInTheDocument();
    expect(screen.getByText('s3 workspace')).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('SP-22 F8: fills Settings and Download history gray', () => {
    renderLayout();

    expect(fillsByName('Settings', 'Download history')).toEqual({ Settings: 'gray', 'Download history': 'gray' });
  });

  it('SP-22 F8: the mode switch indicator is filled blue', () => {
    renderLayout();

    const group = screen.getByRole('radiogroup', { name: 'Mode' });
    expect(group.style.getPropertyValue('--sc-color')).toBe('var(--mantine-color-blue-filled)');
  });

  it('SP-22 F8: the layout CSS no longer overrides the indicator or the active label colour', () => {
    renderLayout();

    expect(styleRules(s => s.includes('segmentIndicator'))).toEqual([]);
    expect(styleRules(s => s.includes('segmentLabel') && s.includes('[data-active]'))).toEqual([]);
  });

  it('RG-F8-03: one change of the mode switch calls onChange once and keeps the text classes', async () => {
    segment.onChange.mockClear();
    renderLayout();

    await userEvent.click(screen.getByRole('radio', { name: 'SQL' }));

    expect(segment.onChange).toHaveBeenCalledExactlyOnceWith('SQL');
    expect(screen.getByRole('radio', { name: 'SQL' })).toBeChecked();
    expect(screen.getByRole('radiogroup', { name: 'Mode' })).toBeInTheDocument();
    for (const name of ['S3', 'SQL']) {
      const inner = within(screen.getByRole('radiogroup', { name: 'Mode' })).getByText(name);
      expect(inner).toHaveClass(controlClasses.innerLabel);
      expect(inner.closest('label')).toHaveClass(controlClasses.label, layoutClasses.segmentLabel);
    }
  });
});
