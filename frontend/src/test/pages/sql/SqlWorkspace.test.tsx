import { screen } from '@testing-library/react';
import { GetAllDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlWorkspace from '@/pages/sql/SqlWorkspace';
import { restoreSqlTabsFromDisk, saveSqlTabState } from '@/pages/sql/utils/sqlTabPersistence';
import { describeNavbarSplit } from '@/test/_helpers/navbarSplit';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({ GetAllDbProfile: vi.fn() }));
vi.mock('@/pages/sql/navbar/SqlNavbar', () => ({ default: () => <div>sql navbar</div> }));
vi.mock('@/pages/sql/utils/sqlTabPersistence', () => ({
  restoreSqlTabsFromDisk: vi.fn(),
  saveSqlTabState: vi.fn(),
  normalizeSqlTabProfiles: vi.fn(() => false),
  isSqlTabRestoreFailed: vi.fn(() => false),
}));
vi.mock('@/pages/sql/SqlTabPage', () => ({ default: () => <div>sql tab page</div> }));

describe('SqlWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(true);
  });

  it('shows the profile navbar and the tab page side by side once tabs are restored', async () => {
    renderWithProviders(<SqlWorkspace />);
    expect(screen.getByText('sql navbar')).toBeInTheDocument();
    expect(await screen.findByText('sql tab page')).toBeInTheDocument();
  });

  it('loads the saved profiles and restores the tabs once when it mounts', async () => {
    renderWithProviders(<SqlWorkspace />);
    await screen.findByText('sql tab page');
    expect(callIPC).toHaveBeenCalledTimes(1);
    expect(callIPC).toHaveBeenCalledWith(GetAllDbProfile, [], expect.anything());
    expect(restoreSqlTabsFromDisk).toHaveBeenCalledTimes(1);
    expect(saveSqlTabState).not.toHaveBeenCalled();
  });

  it('keeps a 1px divider without a thumb, one separator, and the loader before tabs are ready (RG-F4-02)', async () => {
    let resolve: (v: boolean) => void = () => {};
    vi.mocked(restoreSqlTabsFromDisk).mockReturnValue(
      new Promise<boolean>(r => {
        resolve = r;
      })
    );
    renderWithProviders(<SqlWorkspace />);

    const root = document.querySelector<HTMLElement>('.mantine-Splitter-root');
    expect(root?.style.getPropertyValue('--splitter-line-size')).toBe('calc(0.0625rem * var(--mantine-scale))');
    expect(document.querySelector('.mantine-Splitter-thumb')).toBeNull();
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
    expect(document.querySelectorAll('.mantine-Splitter-pane')).toHaveLength(2);
    expect(screen.getByText('sql navbar').closest('.mantine-Splitter-pane')).not.toBe(
      document.querySelectorAll('.mantine-Splitter-pane')[1]
    );
    expect(document.querySelectorAll('.mantine-Splitter-pane')[1].querySelector('.mantine-Loader-root')).not.toBeNull();
    resolve(true);
    expect(await screen.findByText('sql tab page')).toBeInTheDocument();
  });

  // SP-22 F4 bước 3 (UI-5): dải kéo trong suốt thay đường kẻ.
  it('styles its separator with ds-split instead of a handle color', async () => {
    renderWithProviders(<SqlWorkspace />);
    await screen.findByText('sql tab page');

    const root = document.querySelector<HTMLElement>('.mantine-Splitter-root');
    expect(screen.getByRole('separator')).toHaveClass('ds-split');
    expect(root?.style.getPropertyValue('--splitter-handle-color')).toBe('');
  });
});

describeNavbarSplit(
  () => <SqlWorkspace />,
  () => {
    vi.mocked(restoreSqlTabsFromDisk).mockResolvedValue(true);
    return screen.findByText('sql tab page');
  }
);
