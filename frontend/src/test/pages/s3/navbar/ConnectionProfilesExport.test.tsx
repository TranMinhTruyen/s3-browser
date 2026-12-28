import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExportProfile } from '@wails/S3Browser/internal/handlers/profilehandler';
import { ConnectionProfileOutput } from '@wails/S3Browser/models';
import { Events } from '@wailsio/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { showExportProfileModal } from '@/components/modals/lazyModals';
import ConnectionProfiles from '@/pages/s3/navbar/ConnectionProfiles';
import { useProfileStore } from '@/pages/s3/stores/profileStore';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// RG-F1-01: Export của S3 sau khi modal không còn gắn cứng handler.
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number; getItemKey: (i: number) => string; estimateSize: () => number }) => ({
    measure: vi.fn(),
    getVirtualItems: () =>
      Array.from({ length: options.count }, (_, index) => ({
        key: options.getItemKey(index),
        index,
        start: index * options.estimateSize(),
      })),
    getTotalSize: () => options.count * options.estimateSize(),
  }),
}));
vi.mock('@wails/S3Browser/internal/handlers/buckethandler', () => ({
  ConnectS3ByProfile: vi.fn(),
  Disconnect: vi.fn(),
}));
vi.mock('@wails/S3Browser/internal/handlers/profilehandler', () => ({
  DeleteProfileById: vi.fn(),
  GetAllConnectionProfile: vi.fn(),
  ExportProfile: vi.fn(),
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/components/modals/lazyModals', () => ({
  showConnectModal: vi.fn(),
  showExportProfileModal: vi.fn(),
  showHistoryModal: vi.fn(),
}));

const callIPCMock = vi.mocked(callIPC);
const exportModalMock = vi.mocked(showExportProfileModal);

const profile = (id: string, extra: Partial<ConnectionProfileOutput> = {}) =>
  new ConnectionProfileOutput({
    id,
    name: `${id}-name`,
    provider: 'aws',
    color: '#d0ebff',
    accessKey: 'AK',
    savedSecrets: ['secretKey'],
    isConnected: false,
    ...extra,
  });

async function exportOf(p: ConnectionProfileOutput) {
  useProfileStore.setState({ connectionProfiles: { [p.id]: p }, loaded: true, loadConnectionProfiles: vi.fn() });
  renderWithProviders(<ConnectionProfiles />);
  const card = screen.getByText(`${p.id}-name`).closest<HTMLElement>('.mantine-Card-root') as HTMLElement;
  fireEvent.contextMenu(card);
  const items = await screen.findAllByRole('menuitem');
  await userEvent.click(items.find(i => i.textContent === 'Export') as HTMLElement);
  return exportModalMock.mock.calls[0]?.[0] as unknown as {
    profile: unknown;
    hasSecret: boolean;
    onExport: (input: unknown, signal: AbortSignal) => Promise<string | null>;
  };
}

describe('ConnectionProfiles: Export (RG-F1-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    vi.mocked(Events.On).mockImplementation((() => vi.fn()) as never);
  });

  it.each([
    ['saved secrets', ['secretKey'], true],
    ['an empty list of secrets', [], false],
    ['no list of secrets', undefined, false],
  ])('passes the profile id and name, and hasSecret for %s', async (_n, savedSecrets, hasSecret) => {
    const props = await exportOf(profile('a', { savedSecrets }));

    expect(props.profile).toMatchObject({ id: 'a', name: 'a-name' });
    expect(props.hasSecret).toBe(hasSecret);
  });

  async function openExportItem() {
    useProfileStore.setState({
      connectionProfiles: { a: profile('a') },
      loaded: true,
      loadConnectionProfiles: vi.fn(),
    });
    renderWithProviders(<ConnectionProfiles />);
    fireEvent.contextMenu(screen.getByText('a-name').closest<HTMLElement>('.mantine-Card-root') as HTMLElement);
    const items = await screen.findAllByRole('menuitem');
    return items.find(i => i.textContent === 'Export') as HTMLElement;
  }

  it('falls back to an empty name when the profile has none', async () => {
    const exportItem = await openExportItem();
    act(() => useProfileStore.setState({ connectionProfiles: { a: profile('a', { name: undefined }) } }));

    await userEvent.click(exportItem);

    expect(exportModalMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ profile: { id: 'a', name: '' } })
    );
  });

  it('does not open the export modal when the profile was removed while the menu was open', async () => {
    const exportItem = await openExportItem();
    act(() => useProfileStore.setState({ connectionProfiles: {} }));

    await userEvent.click(exportItem);

    expect(exportModalMock).not.toHaveBeenCalled();
  });

  it('onExport calls the S3 ExportProfile binding with the input and the signal, and returns the path', async () => {
    callIPCMock.mockResolvedValue('C:/out/a.json' as never);
    const props = await exportOf(profile('a'));
    const signal = new AbortController().signal;
    const input = { id: 'a', includeSecret: true, password: 'password1' };

    await expect(props.onExport(input, signal)).resolves.toBe('C:/out/a.json');

    expect(callIPCMock).toHaveBeenCalledExactlyOnceWith(ExportProfile, [input], { signal });
  });

  it('onExport returns null when the backend fails', async () => {
    callIPCMock.mockResolvedValue(null as never);
    const props = await exportOf(profile('a'));

    await expect(props.onExport({ id: 'a', includeSecret: false }, new AbortController().signal)).resolves.toBeNull();
  });
});
