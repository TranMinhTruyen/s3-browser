import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_S3_TABS, useTabListStore } from '@/pages/s3/stores/tabListStore';

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));

const state = () => useTabListStore.getState();
const count = () => Object.keys(state().tabList).length;

describe('tabListStore tab limit', () => {
  beforeEach(() => {
    state().reset();
    vi.clearAllMocks();
  });

  it('allows up to 100 tabs, the 100th without a toast', () => {
    expect(MAX_S3_TABS).toBe(100);
    for (let i = count(); i < MAX_S3_TABS; i++) state().addTab();
    expect(count()).toBe(100);
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('blocks the 101st tab with exactly one toast and leaves the state unchanged', () => {
    for (let i = count(); i < MAX_S3_TABS; i++) state().addTab();
    const before = { tabList: state().tabList, activeTab: state().activeTab };

    state().addTab();

    expect(count()).toBe(100);
    expect(state().tabList).toBe(before.tabList);
    expect(state().activeTab).toBe(before.activeTab);
    expect(toast.warning).toHaveBeenCalledTimes(1);
    expect(toast.warning).toHaveBeenCalledWith('At most 100 tabs can be open. Close a tab to open a new one.');
  });

  it('accepts a new tab again after one is closed', () => {
    for (let i = count(); i < MAX_S3_TABS; i++) state().addTab();
    state().closeTab(Object.keys(state().tabList)[0]);
    state().addTab();
    expect(count()).toBe(100);
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
