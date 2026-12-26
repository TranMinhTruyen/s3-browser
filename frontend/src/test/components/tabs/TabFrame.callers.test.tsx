import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import TabStrip from '@/components/tabs/TabStrip';
import ErdTabs from '@/pages/erd/components/ErdTabs';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const erdLabel = vi.hoisted(() => ({ renders: 0 }));
vi.mock('@/components/display/TruncatedText', () => ({
  default: ({ children }: { children?: ReactNode }) => {
    erdLabel.renders += 1;
    return <span>{children}</span>;
  },
}));
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
// `useSortable` thật làm mọi tab render lại theo context của dnd-kit, che mất việc prop truyền vào tab có ổn định không.
vi.mock('@dnd-kit/sortable', async importOriginal => ({
  ...(await importOriginal<typeof import('@dnd-kit/sortable')>()),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

type State = {
  activeTab: string;
  tabList: Record<string, unknown>;
  addTab: () => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string | null) => void;
  moveTab: (a: string, b: string) => void;
};
const useStore = create<State>(() => ({
  activeTab: 'a',
  tabList: { a: {}, b: {} },
  addTab: vi.fn(),
  closeTab: vi.fn(),
  setActiveTab: vi.fn(),
  moveTab: vi.fn(),
}));

describe('RG-F12-01: callers of the shared tab strip', () => {
  beforeEach(() => {
    erdLabel.renders = 0;
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
  });

  it('TabStrip does not render the tabs again when the active tab or a tab value changes', () => {
    const renderLabel = vi.fn((id: string) => <span>{`label-${id}`}</span>);
    renderWithProviders(<TabStrip useTabStore={useStore} renderLabel={renderLabel} renderDetail={() => null} />);
    renderLabel.mockClear();

    act(() => useStore.setState({ activeTab: 'b' }));
    act(() => useStore.setState({ tabList: { a: { dirty: true }, b: {} } }));

    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
    expect(renderLabel).not.toHaveBeenCalled();
  });

  it('ErdTabs does not render the tabs again when the active tab changes', () => {
    seedErdTab();
    const second = erdRequest({ schema: 'sales' });
    useErdStore.setState(s => ({
      tabs: { ...s.tabs, [erdTabId(second)]: { ...s.tabs[erdTabId()]!, request: second } },
      order: [erdTabId(), erdTabId(second)],
    }));
    renderWithProviders(<ErdTabs />);
    erdLabel.renders = 0;

    act(() => useErdStore.setState({ activeTab: erdTabId(second) }));

    expect(screen.getAllByRole('tab')[1]).toHaveAttribute('aria-selected', 'true');
    expect(erdLabel.renders).toBe(0);
  });

  it('ErdTabs can close its only tab', async () => {
    seedErdTab();
    renderWithProviders(<ErdTabs />);

    await userEvent.click(screen.getByRole('button', { name: 'Close tab' }));

    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(useErdStore.getState().order).toEqual([]);
  });
});
