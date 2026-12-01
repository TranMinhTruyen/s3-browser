import { screen } from '@testing-library/react';
import { GetAllDbProfile } from '@wails/S3Browser/internal/handlers/dbhandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlWorkspace from '@/pages/sql/SqlWorkspace';
import { restoreSqlTabsFromDisk, saveSqlTabState } from '@/pages/sql/utils/sqlTabPersistence';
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
});
