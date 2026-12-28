import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import { useSettingStore } from '@/common/stores/settingStore';
import { useUpdateStore } from '@/common/stores/updateStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { showUnsavedSettingModal } from '@/components/modals/lazyModals';
import SettingModal from '@/components/modals/setting/SettingModal';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/common/utils/settingUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/settingUtils')>()),
  applySettings: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/modals/lazyModals', () => ({ showUnsavedSettingModal: vi.fn() }));

const size = () => (useSettingStore.getState() as unknown as { sqlEditorFontSize?: number }).sqlEditorFontSize;

function open() {
  renderWithProviders(<div />);
  let result!: Promise<boolean | null>;
  act(() => {
    result = SettingModal.show();
  });
  return result;
}

describe('SettingModal with a custom editor size (RG-F3-03)', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
    useSettingStore.getState().reset();
    useUpdateStore.getState().reset();
    useSettingStore.setState({ sqlEditorFontSize: 20 } as never);
    vi.mocked(callIPC).mockResolvedValue({ settings: DEFAULT_SETTINGS });
  });

  afterEach(async () => {
    await act(async () => {});
  });

  it.each([['Cancel'], ['Save'], ['Apply']])('%s after Reset keeps the size and asks nothing', async action => {
    const user = userEvent.setup();
    open();

    await user.click(screen.getByRole('button', { name: 'Reset to default' }));
    await user.click(screen.getByRole('button', { name: action }));

    expect(size()).toBe(20);
    expect(showUnsavedSettingModal).not.toHaveBeenCalled();
  });

  it('closes from the header without reporting unsaved settings', async () => {
    const user = userEvent.setup();
    open();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(showUnsavedSettingModal).not.toHaveBeenCalled();
    expect(size()).toBe(20);
  });
});
