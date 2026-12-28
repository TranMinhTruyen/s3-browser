import { act, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { create } from 'zustand';
import TabStrip from '@/components/tabs/TabStrip';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// `TabStrip` thật trên một bố cục giả (jsdom không có layout): đệm hàng 16px, 10 tab mỗi tab 100px, vùng nhìn 400px,
// tab đang chọn là `t4`. Cần fake timers gồm cả `requestAnimationFrame` và `performance`.
export const INSET = 16;
export const TAB = 100;
export const CLIENT_WIDTH = 400;
export const VIEW_LEFT = 50;
const TAB_IDS = Array.from({ length: 10 }, (_, i) => `t${i}`);

const observers: { callback: (entries: { target: Element }[]) => void; targets: Set<Element> }[] = [];

class FakeResizeObserver {
  private readonly observer: (typeof observers)[number];
  constructor(callback: (entries: { target: Element }[]) => void) {
    this.observer = { callback, targets: new Set() };
    observers.push(this.observer);
  }
  observe(el: Element) {
    this.observer.targets.add(el);
  }
  unobserve(el: Element) {
    this.observer.targets.delete(el);
  }
  disconnect() {
    this.observer.targets.clear();
  }
}

/** Store của dải giả. `moveTab` mặc định không làm gì; test cần đổi chỗ thật thì ghi đè bằng `setState`. */
export const useStore = create<{
  activeTab: string;
  tabList: Record<string, unknown>;
  addTab: () => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string | null) => void;
  moveTab: (activeId: string, overId: string) => void;
}>(set => ({
  activeTab: 't4',
  tabList: {},
  addTab: () => {},
  closeTab: tabId =>
    set(s => ({ tabList: Object.fromEntries(Object.entries(s.tabList).filter(([id]) => id !== tabId)) })),
  setActiveTab: tabId => set({ activeTab: tabId ?? '' }),
  moveTab: () => {},
}));

/** `closing` là chỗ tab đang đóng còn chiếm trong lúc chạy animation thoát. */
export const layout = { scrollLeft: 0, closing: { index: 0, width: 0 } };

/** Gọi trong `beforeEach`, sau `vi.useFakeTimers`. */
export const resetStripLayout = () => {
  observers.length = 0;
  layout.scrollLeft = 0;
  layout.closing = { index: 0, width: 0 };
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.mocked(HTMLElement.prototype.scrollIntoView).mockReset();
  useStore.setState({ activeTab: 't4', tabList: Object.fromEntries(TAB_IDS.map(id => [id, {}])) });
};

export const renderStrip = () => {
  renderWithProviders(
    <TabStrip useTabStore={useStore} renderLabel={id => <span>{`label-${id}`}</span>} renderDetail={() => null} />
  );
  // Tab nằm trong hai lớp bọc (dnd-kit, motion) rồi mới tới hàng; hàng là con đầu của vùng cuộn.
  const row = screen.getAllByRole('tab')[0].parentElement?.parentElement?.parentElement as HTMLElement;
  const viewport = row.parentElement as HTMLElement;
  row.style.paddingLeft = `${INSET}px`;

  const tabLeft = (index: number) => INSET + index * TAB + (index >= layout.closing.index ? layout.closing.width : 0);
  const rect = (left: number, width: number) =>
    ({ left, width, right: left + width, top: 0, bottom: 40, height: 40 }) as DOMRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === viewport) return rect(VIEW_LEFT, CLIENT_WIDTH);
    const index = Array.from(row.children).findIndex(child => child.contains(this));
    return index < 0 ? rect(0, 0) : rect(VIEW_LEFT - layout.scrollLeft + tabLeft(index), TAB);
  });
  const scrollWidth = () => 2 * INSET + row.children.length * TAB + layout.closing.width;
  Object.defineProperties(viewport, {
    scrollWidth: { configurable: true, get: scrollWidth },
    clientWidth: { configurable: true, get: () => CLIENT_WIDTH },
    scrollLeft: {
      configurable: true,
      get: () => layout.scrollLeft,
      set: (value: number) => {
        layout.scrollLeft = Math.min(Math.max(0, value), scrollWidth() - CLIENT_WIDTH);
      },
    },
  });
  // Như `scrollIntoView` kiểu `nearest` của trình duyệt (scroll-padding 18px + scroll-margin 16px).
  vi.mocked(HTMLElement.prototype.scrollIntoView).mockImplementation(function (this: Element) {
    const { left, width } = this.getBoundingClientRect();
    const start = left - VIEW_LEFT - 34;
    const end = left - VIEW_LEFT + width + 34 - CLIENT_WIDTH;
    if (start < 0) viewport.scrollLeft = layout.scrollLeft + start;
    else if (end > 0) viewport.scrollLeft = layout.scrollLeft + Math.min(start, end);
  });

  /** Khoảng cách từ mép trái vùng nhìn tới cạnh trái của tab đang chọn. */
  const gap = () => {
    const active = viewport.querySelector('[data-active]:not([data-exiting])') as Element;
    return active.getBoundingClientRect().left - VIEW_LEFT;
  };
  return { viewport, row, gap };
};

export const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Báo mọi phần tử đang được theo dõi bên trong vùng cuộn đã đổi cỡ (bản thân vùng cuộn không đổi). */
export const resizeContent = async (viewport: Element) => {
  await act(async () => {
    for (const { callback, targets } of observers) {
      const entries = [...targets].filter(el => el !== viewport && viewport.contains(el)).map(target => ({ target }));
      if (entries.length) callback(entries);
    }
  });
  await wait(20);
};
