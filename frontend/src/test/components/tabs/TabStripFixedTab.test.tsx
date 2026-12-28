import { Tabs } from '@mantine/core';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import chrome from '@/components/tabs/chromeTab.module.css';
import TabFrame from '@/components/tabs/TabFrame';
import TabStrip from '@/components/tabs/TabStrip';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const dnd = vi.hoisted(() => ({ props: {} as any, sortableProps: {} as any }));

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
vi.mock('@dnd-kit/core', () => ({
  DndContext: (props: any) => {
    dnd.props = props;
    return <>{props.children}</>;
  },
  DragOverlay: (props: any) => <>{props.children}</>,
  PointerSensor: class {},
  useSensor: () => ({}),
  useSensors: () => [],
}));
vi.mock('@dnd-kit/modifiers', () => ({ restrictToHorizontalAxis: vi.fn() }));
vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: (props: any) => {
    dnd.sortableProps = props;
    return <>{props.children}</>;
  },
  horizontalListSortingStrategy: 'horizontal',
  useSortable: ({ id, disabled }: { id: string; disabled: boolean }) => ({
    attributes: { 'data-sortable': disabled ? undefined : id },
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));
vi.mock('@dnd-kit/utilities', () => ({ CSS: { Translate: { toString: () => undefined } } }));

type State = {
  activeTab: string;
  tabList: Record<string, object>;
  addTab: () => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string | null) => void;
  moveTab: (a: string, b: string) => void;
};

/** Store giả nhưng hành xử như store tab thật: đóng tab đang chọn thì chọn tab kế bên, kéo thả đổi thứ tự key. */
const createStore = (ids: string[]) =>
  create<State>((set, get) => ({
    activeTab: ids[0],
    tabList: Object.fromEntries(ids.map(id => [id, {}])),
    addTab: () => set({ tabList: { ...get().tabList, d: {} }, activeTab: 'd' }),
    closeTab: id => {
      const keys = Object.keys(get().tabList);
      const index = keys.indexOf(id);
      const rest = { ...get().tabList };
      delete rest[id];
      const next = id === get().activeTab ? (keys[index + 1] ?? keys[index - 1]) : get().activeTab;
      set({ tabList: rest, activeTab: next });
    },
    setActiveTab: id => id && set({ activeTab: id }),
    moveTab: (a, b) => {
      const keys = Object.keys(get().tabList);
      const [from, to] = [keys.indexOf(a), keys.indexOf(b)];
      if (from < 0 || to < 0) return;
      keys.splice(to, 0, ...keys.splice(from, 1));
      set({ tabList: Object.fromEntries(keys.map(key => [key, get().tabList[key]])) });
    },
  }));

type Store = ReturnType<typeof createStore>;

const order = (store: Store) => Object.keys(store.getState().tabList);
const label = (id: string) => <span>{`label-${id}`}</span>;
const detail = (id: string, active: boolean) => <div data-testid={`detail-${id}`}>{String(active)}</div>;
const tabTexts = () => screen.getAllByRole('tab').map(tab => tab.textContent);
const tab = (name: string) => screen.getByRole('tab', { name: new RegExp(name) });
const closeButtonOf = (name: string) => tab(name).querySelector('[aria-label="Close tab"]') as HTMLElement | null;
const reorder = (name: string, key: 'ArrowLeft' | 'ArrowRight') =>
  fireEvent.keyDown(tab(name), { key, ctrlKey: true, shiftKey: true });
const drag = (from: string, to: string) => {
  act(() => dnd.props.onDragStart({ active: { id: from } }));
  act(() => dnd.props.onDragEnd({ active: { id: from }, over: { id: to } }));
};

describe('RG-F2-01 tab strips without a fixed tab behave as before', () => {
  let store: Store;
  const scrollIntoView = () => vi.mocked(window.HTMLElement.prototype.scrollIntoView);
  const scrolledTo = () => (scrollIntoView().mock.contexts.at(-1) as HTMLElement | undefined)?.textContent;

  beforeEach(() => {
    store = createStore(['a', 'b', 'c']);
    scrollIntoView().mockClear();
  });

  const strips: [string, () => ReactElement][] = [
    ['TabStrip (S3 page)', () => <TabStrip useTabStore={store} renderLabel={label} renderDetail={detail} />],
    [
      'TabFrame (ERD window)',
      () => {
        function Frame() {
          const activeTab = store(state => state.activeTab);
          const tabList = store(state => state.tabList);
          const { setActiveTab, addTab, closeTab, moveTab } = store.getState();
          return (
            <TabFrame
              tabIds={Object.keys(tabList)}
              activeTab={activeTab}
              closable
              renderLabel={label}
              getTabIds={() => order(store)}
              onChangeTab={setActiveTab}
              addTab={addTab}
              closeTab={closeTab}
              moveTab={moveTab}
            >
              {null}
            </TabFrame>
          );
        }
        return <Frame />;
      },
    ],
  ];

  describe.each(strips)('%s with three tabs', (_name, ui) => {
    it('shows only the three tabs, each closable and sortable', () => {
      renderWithProviders(ui());

      expect(tabTexts()).toEqual(['label-a', 'label-b', 'label-c']);
      expect(screen.getAllByRole('button', { name: 'Close tab' })).toHaveLength(3);
      expect(dnd.sortableProps.items).toEqual(['a', 'b', 'c']);
    });

    it('drag selects the dragged tab and drops it at the target', () => {
      renderWithProviders(ui());

      drag('c', 'a');

      expect(order(store)).toEqual(['c', 'a', 'b']);
      expect(store.getState().activeTab).toBe('c');
      expect(tabTexts()).toEqual(['label-c', 'label-a', 'label-b']);
    });

    it('closing the active tab hands the selection to its right neighbour', async () => {
      renderWithProviders(ui());

      await userEvent.click(closeButtonOf('label-a') as HTMLElement);

      expect(order(store)).toEqual(['b', 'c']);
      expect(store.getState().activeTab).toBe('b');
      expect(tab('label-b')).toHaveAttribute('aria-selected', 'true');
    });

    it('closing another tab keeps the active one', async () => {
      renderWithProviders(ui());

      await userEvent.click(closeButtonOf('label-c') as HTMLElement);

      expect(order(store)).toEqual(['a', 'b']);
      expect(store.getState().activeTab).toBe('a');
    });

    it('scrolls to the active tab on change, and wheel scrolling changes neither order nor selection', async () => {
      renderWithProviders(ui());

      await userEvent.click(tab('label-c'));
      expect(scrolledTo()).toBe('label-c');

      fireEvent.wheel(tab('label-c'), { deltaY: 120 });
      expect(order(store)).toEqual(['a', 'b', 'c']);
      expect(store.getState().activeTab).toBe('c');
    });

    it('Ctrl+Shift+arrows move a tab by one and stop at both ends', () => {
      renderWithProviders(ui());

      reorder('label-a', 'ArrowLeft');
      expect(order(store)).toEqual(['a', 'b', 'c']);
      reorder('label-a', 'ArrowRight');
      expect(order(store)).toEqual(['b', 'a', 'c']);
      reorder('label-c', 'ArrowRight');
      expect(order(store)).toEqual(['b', 'a', 'c']);
      expect(store.getState().activeTab).toBe('a');
    });
  });
});

describe('F2 steps 1 to 3: fixed tab', () => {
  let store: Store;
  const renderFixed = vi.fn((active: boolean) => <div data-testid="fixed-panel">{String(active)}</div>);
  const fixedTab = { id: 'fixed', label: <span>Pinned</span>, render: renderFixed };
  const strip = () => <TabStrip useTabStore={store} renderLabel={label} renderDetail={detail} fixedTab={fixedTab} />;

  beforeEach(() => {
    store = createStore(['a', 'b']);
    renderFixed.mockClear();
  });

  it('step 1: TabFrame renders "leading" in the tab list, before the sortable tabs', () => {
    renderWithProviders(
      <TabFrame
        tabIds={['a', 'b']}
        activeTab="a"
        closable
        renderLabel={label}
        getTabIds={() => ['a', 'b']}
        onChangeTab={vi.fn()}
        addTab={vi.fn()}
        closeTab={vi.fn()}
        moveTab={vi.fn()}
        leading={<Tabs.Tab value="lead">Leading</Tabs.Tab>}
      >
        {null}
      </TabFrame>
    );

    expect(tabTexts()).toEqual(['Leading', 'label-a', 'label-b']);
    expect(screen.getByRole('tablist')).toContainElement(tab('Leading'));
    expect(dnd.sortableProps.items).toEqual(['a', 'b']);
  });

  it('step 2: comes first, has the tab look, no close button and is not sortable', () => {
    renderWithProviders(strip());

    expect(tabTexts()).toEqual(['Pinned', 'label-a', 'label-b']);
    expect(tab('label-a')).toHaveClass(chrome.tab);
    expect(tab('Pinned')).toHaveClass(chrome.tab);
    expect(closeButtonOf('Pinned')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Close tab' })).toHaveLength(2);
    expect(tab('Pinned')).not.toHaveAttribute('data-sortable');
    expect(dnd.sortableProps.items).toEqual(['a', 'b']);
  });

  it('step 2: keyboard reorder cannot move the fixed tab or put a tab before it', () => {
    renderWithProviders(strip());

    reorder('Pinned', 'ArrowRight');
    reorder('label-a', 'ArrowLeft');

    expect(order(store)).toEqual(['a', 'b']);
    expect(tabTexts()).toEqual(['Pinned', 'label-a', 'label-b']);
  });

  it('step 3: closable still counts only the store tabs (one normal tab has no close button)', () => {
    store = createStore(['a']);
    renderWithProviders(strip());

    expect(tabTexts()).toEqual(['Pinned', 'label-a']);
    expect(screen.queryByRole('button', { name: 'Close tab' })).not.toBeInTheDocument();
  });

  it('step 3: the panel mounts after the first activation and then stays mounted', async () => {
    renderWithProviders(strip());
    expect(screen.queryByTestId('fixed-panel')).not.toBeInTheDocument();

    await userEvent.click(tab('Pinned'));
    expect(store.getState().activeTab).toBe('fixed');
    expect(tab('Pinned')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('fixed-panel')).toHaveTextContent('true');

    await userEvent.click(tab('label-a'));
    expect(screen.getByTestId('fixed-panel')).toHaveTextContent('false');
  });

  it('step 3: the fixed panel precedes the other panels and uses the same class and style', async () => {
    renderWithProviders(strip());
    await userEvent.click(tab('Pinned'));

    const panelOf = (testId: string) => screen.getByTestId(testId).closest('[role="tabpanel"]') as HTMLElement;
    const fixed = panelOf('fixed-panel');
    const normal = panelOf('detail-a');

    expect(fixed.compareDocumentPosition(normal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fixed).toHaveClass(chrome.panel);
    expect(fixed.style.flex).toBe(normal.style.flex);
    expect(fixed.style.minHeight).toBe(normal.style.minHeight);
  });
});
