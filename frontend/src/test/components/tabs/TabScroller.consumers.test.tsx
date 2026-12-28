import { act, screen } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';
import TabStrip from '@/components/tabs/TabStrip';
import ErdTabs from '@/pages/erd/components/ErdTabs';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// UI-10: nơi dùng TabScroller. jsdom không có layout nên bề rộng được giả trên mọi phần tử, còn ResizeObserver
// và requestAnimationFrame được giữ lại để test tự báo "kích thước đã đổi".
const sizes = { scrollWidth: 400, clientWidth: 500 };
const observers: ((entries: unknown[]) => void)[] = [];
const frames: FrameRequestCallback[] = [];
const previous = {
  ResizeObserver: globalThis.ResizeObserver,
  requestAnimationFrame: globalThis.requestAnimationFrame,
  cancelAnimationFrame: globalThis.cancelAnimationFrame,
};

beforeAll(() => {
  for (const key of ['scrollWidth', 'clientWidth'] as const) {
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => sizes[key] });
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: (entries: unknown[]) => void) {
        observers.push(cb);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterAll(() => {
  for (const key of ['scrollWidth', 'clientWidth']) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  }
  for (const [name, value] of Object.entries(previous)) vi.stubGlobal(name, value);
});

/** Các lần cuộn-tới: tab nào và lúc đó hai nút mũi tên đã chiếm chỗ chưa. */
let calls: { tab: string | null; arrows: boolean }[] = [];
const scrollRight = () => screen.queryByRole('button', { name: 'Scroll right' });

beforeEach(() => {
  observers.length = 0;
  frames.length = 0;
  calls = [];
  Object.assign(sizes, { scrollWidth: 400, clientWidth: 500 });
  vi.mocked(HTMLElement.prototype.scrollIntoView)
    .mockReset()
    .mockImplementation(function (this: Element) {
      calls.push({ tab: this.textContent, arrows: scrollRight() !== null });
    });
});

const resize = (next: Partial<typeof sizes>) => {
  Object.assign(sizes, next);
  act(() => {
    for (const cb of observers) cb([]);
  });
  act(() => {
    for (const cb of frames.splice(0)) cb(0);
  });
};

const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const expectArrowsBeforeAddButton = () => {
  const lastTab = screen.getAllByRole('tab').at(-1) as HTMLElement;
  const left = screen.getByRole('button', { name: 'Scroll left' });
  const right = screen.getByRole('button', { name: 'Scroll right' });
  const add = screen.getByRole('button', { name: 'Add tab' });
  expect(follows(lastTab, left)).toBe(true);
  expect(follows(left, right)).toBe(true);
  expect(follows(right, add)).toBe(true);
};

describe('UI-10: TabStrip with an overflowing strip', () => {
  const useStore = create(() => ({
    activeTab: 'a',
    tabList: {} as Record<string, unknown>,
    addTab: () => {},
    closeTab: () => {},
    setActiveTab: () => {},
    moveTab: () => {},
  }));
  const setTabs = (ids: string[], activeTab: string) =>
    act(() => useStore.setState({ activeTab, tabList: Object.fromEntries(ids.map(id => [id, {}])) }));
  const renderStrip = () => {
    setTabs(['a', 'b', 'c'], 'a');
    renderWithProviders(
      <TabStrip useTabStore={useStore} renderLabel={id => <span>{`label-${id}`}</span>} renderDetail={() => null} />
    );
  };

  it('shows the arrows between the tabs and the + button', () => {
    renderStrip();
    resize({ scrollWidth: 600 });
    expectArrowsBeforeAddButton();
  });

  it('scrolls the tab that made the strip overflow into view after the arrows took their room', () => {
    renderStrip();
    resize({});
    setTabs(['a', 'b', 'c', 'd'], 'd');
    resize({ scrollWidth: 600 });
    expect(calls.at(-1)).toEqual({ tab: 'label-d', arrows: true });
  });

  it('scrolls the active tab into view when shrinking the window makes the strip overflow', () => {
    renderStrip();
    resize({});
    calls = [];
    resize({ clientWidth: 250 });
    expect(calls).toEqual([{ tab: 'label-a', arrows: true }]);
  });
});

describe('UI-10: ErdTabs with an overflowing strip', () => {
  const renderErd = () => {
    seedErdTab();
    const other = erdRequest({ schema: 'sales' });
    useErdStore.setState(s => ({
      tabs: { ...s.tabs, [erdTabId(other)]: { ...s.tabs[erdTabId()], request: other } },
      order: [erdTabId(), erdTabId(other)],
    }));
    renderWithProviders(<ErdTabs />);
  };

  it('shows the arrows between the tabs and the + button', () => {
    renderErd();
    resize({ scrollWidth: 600 });
    expectArrowsBeforeAddButton();
  });

  it('scrolls the active tab into view when the strip first overflows', () => {
    renderErd();
    calls = [];
    resize({ scrollWidth: 600 });
    expect(calls).toEqual([{ tab: 'ERD public', arrows: true }]);
  });
});
