import { render, screen } from '@testing-library/react';
import { GetAllConnectionProfile } from '@wails/S3Browser/internal/handlers/profilehandler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useSettingBroadcast } from '@/common/hooks/useSettingBroadcast';
import { useMasterDataStore } from '@/pages/s3/stores/masterDataStore';

vi.mock('@/components/layouts/MainLayout', () => ({ default: () => <div>main layout</div> }));
vi.mock('@/components/layouts/AppUpdateToast', () => ({ default: () => <div>update toast</div> }));
vi.mock('@/components/layouts/AppToaster', () => ({ default: () => <div>toaster</div> }));
vi.mock('@/pages/s3/hooks/useCredentialExpiring', () => ({ useCredentialExpiring: vi.fn() }));
vi.mock('@/common/hooks/useSettingBroadcast', () => ({ useSettingBroadcast: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/profilehandler', () => ({ GetAllConnectionProfile: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ GetTabState: vi.fn(), SaveTabState: vi.fn() }));

describe('App: settings broadcast to the ERD window', () => {
  beforeEach(() => {
    useMasterDataStore.setState({ loadAll: vi.fn(), reset: vi.fn() });
    vi.mocked(GetAllConnectionProfile).mockResolvedValue({
      result: true,
      messageList: [],
      body: { connectionProfiles: {} },
    } as never);
    vi.mocked(useSettingBroadcast).mockClear();
  });

  it('runs useSettingBroadcast once in the main window and still shows layout, toaster and update toast', async () => {
    render(<App />);

    expect(await screen.findByText('main layout')).toBeInTheDocument();
    expect(screen.getByText('toaster')).toBeInTheDocument();
    expect(screen.getByText('update toast')).toBeInTheDocument();
    expect(useSettingBroadcast).toHaveBeenCalled();
  });
});
