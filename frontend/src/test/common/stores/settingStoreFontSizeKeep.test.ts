import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@/common/utils/settingUtils', async importOriginal => ({
  ...(await importOriginal<typeof import('@/common/utils/settingUtils')>()),
  applySettings: vi.fn(),
}));

const state = () => useSettingStore.getState();
const size = () => (state() as unknown as { sqlEditorFontSize?: number }).sqlEditorFontSize;

describe('settingStore: the editor size is separate from the Settings draft (RG-F3-03)', () => {
  beforeEach(() => {
    state().reset();
    useSettingStore.setState({ sqlEditorFontSize: 20 } as never);
    vi.mocked(callIPC).mockResolvedValue({ settings: DEFAULT_SETTINGS });
  });

  it('stays after Reset, Cancel, Save and Apply and is not part of the draft', async () => {
    state().setDraft({ theme: 'dark' });
    state().resetDraft();
    expect(size()).toBe(20);
    state().revert();
    expect(size()).toBe(20);
    await state().save();
    expect(size()).toBe(20);
    await state().apply();
    expect(size()).toBe(20);
    expect(state().draft).toEqual(state().applied);
    expect(state().draft).not.toHaveProperty('sqlEditorFontSize');
  });
});
