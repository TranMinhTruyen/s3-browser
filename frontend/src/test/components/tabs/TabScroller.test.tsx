import { act, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TabScroller from '@/components/tabs/TabScroller';
import { motionState } from '@/test/_helpers/mockMotion';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// Nút thường đồng thời lưu onClick mới nhất để test có thể gọi sau khi component unmount.
const clicks = vi.hoisted(() => ({}) as Record<string, () => void>);
vi.mock('@/components/buttons/ActionIcon', () => ({
  default: ({ children, onClick, disabled, tooltip, ...rest }: any) => {
    clicks[tooltip] = onClick;
    return (
      <button type="button" disabled={disabled} onClick={onClick} aria-label={tooltip} {...rest}>
        {children}
      </button>
    );
  },
}));

type Metrics = { scrollWidth: number; clientWidth: number; scrollLeft: number };
type Box = { left: number; width: number };

const ro = vi.hoisted(() => ({ callbacks: [] as (() => void)[], observed: [] as Element[], disconnect: vi.fn() }));
const raf = vi.hoisted(() => ({ queue: new Map<number, (now: number) => void>(), next: 1 }));

class FakeResizeObserver {
  constructor(cb: () => void) {
    ro.callbacks.push(cb);
  }
  observe(el: Element) {
    ro.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    ro.disconnect();
  }
}

// Đồng hồ giả dùng chung cho performance.now và timestamp của rAF.
const clock = { now: 1000 };
let roundScroll = false;

// Chạy một lần các khung hình đang xếp hàng, sau khi tăng đồng hồ thêm `dt` ms.
const flushFrames = (dt = 16) =>
  act(() => {
    clock.now += dt;
    const cbs = [...raf.queue.values()];
    raf.queue.clear();
    for (const cb of cbs) cb(clock.now);
  });

// Chạy khung hình cho đến khi hàng đợi rỗng; trả về số khung hình đã chạy.
const runToEnd = (limit = 500) => {
  let frames = 0;
  while (raf.queue.size > 0 && frames < limit) {
    flushFrames();
    frames += 1;
  }
  return frames;
};

let metrics: Metrics;
let viewportLeft: number;
let itemBoxes: Box[];

// Render vùng cuộn rồi gắn các chỉ số DOM và rect cho viewport (jsdom không có layout).
const setup = (opts: { items?: number; withChildren?: boolean; active?: number; exiting?: number } = {}) => {
  const { items = 4, withChildren = true, active, exiting } = opts;
  const ref = createRef<HTMLDivElement>();
  const view = renderWithProviders(
    <TabScroller ref={ref}>
      {withChildren && (
        <div data-testid="row">
          {Array.from({ length: items }, (_, i) => (
            // Tab đang thoát vẫn còn `data-active` như SortableTab thật.
            <span
              key={i}
              data-active={i === active || i === exiting || undefined}
              data-exiting={i === exiting || undefined}
            />
          ))}
        </div>
      )}
    </TabScroller>
  );
  const viewport = ref.current as HTMLDivElement;
  for (const key of ['scrollWidth', 'clientWidth', 'scrollLeft'] as const) {
    Object.defineProperty(viewport, key, {
      configurable: true,
      get: () => metrics[key],
      set: v => {
        metrics[key] = roundScroll && key === 'scrollLeft' ? Math.round(v) : v;
      },
    });
  }
  viewport.getBoundingClientRect = () => ({ left: viewportLeft, width: metrics.clientWidth }) as DOMRect;
  Array.from(viewport.firstElementChild?.children ?? []).forEach((c, i) => {
    (c as HTMLElement).getBoundingClientRect = () =>
      ({ left: viewportLeft - metrics.scrollLeft + itemBoxes[i].left, width: itemBoxes[i].width }) as DOMRect;
  });
  return { ...view, viewport };
};

const resize = () => {
  act(() => ro.callbacks[0]());
  flushFrames();
};

// Di chuyển vị trí cuộn và để listener scroll đo lại trong một khung hình.
const scrollToLeft = (viewport: HTMLElement, left: number) => {
  metrics.scrollLeft = left;
  fireEvent.scroll(viewport);
  flushFrames();
};

const makeItems = (count: number) => Array.from({ length: count }, (_, i) => ({ left: i * 100, width: 100 }));

beforeEach(() => {
  ro.callbacks = [];
  ro.observed = [];
  ro.disconnect.mockClear();
  raf.queue.clear();
  raf.next = 1;
  clock.now = 1000;
  roundScroll = false;
  motionState.reducedMotion = false;
  vi.mocked(HTMLElement.prototype.scrollIntoView).mockReset();
  vi.spyOn(performance, 'now').mockImplementation(() => clock.now);
  for (const key of Object.keys(clicks)) delete clicks[key];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((cb: (now: number) => void) => {
      const id = raf.next++;
      raf.queue.set(id, cb);
      return id;
    })
  );
  vi.stubGlobal(
    'cancelAnimationFrame',
    vi.fn((id: number) => {
      raf.queue.delete(id);
    })
  );
  // 4 mục, mỗi mục 100px; viewport rộng 250px, nội dung rộng 400px.
  metrics = { scrollWidth: 400, clientWidth: 250, scrollLeft: 0 };
  viewportLeft = 50;
  itemBoxes = makeItems(4);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  motionState.reducedMotion = false;
});

const arrowLeft = () => screen.queryByRole('button', { name: 'Scroll left' });
const arrowRight = () => screen.queryByRole('button', { name: 'Scroll right' });

describe('TabScroller', () => {
  it('renders children inside the viewport returned by the ref', () => {
    const { viewport } = setup();
    expect(screen.getByTestId('row').parentElement).toBe(viewport);
  });

  it('shows no arrows when the content fits', () => {
    metrics.scrollWidth = 250;
    setup();
    resize();
    expect(arrowLeft()).not.toBeInTheDocument();
    expect(arrowRight()).not.toBeInTheDocument();
  });

  it('at the start of overflowing content the left arrow is disabled', () => {
    setup();
    resize();
    expect(arrowLeft()).toBeDisabled();
    expect(arrowRight()).toBeEnabled();
  });

  it('at the end of overflowing content the right arrow is disabled', () => {
    const { viewport } = setup();
    resize();
    scrollToLeft(viewport, 150);
    expect(arrowLeft()).toBeEnabled();
    expect(arrowRight()).toBeDisabled();
  });

  it('in the middle of overflowing content both arrows are shown', () => {
    const { viewport } = setup();
    resize();
    scrollToLeft(viewport, 50);
    expect(arrowLeft()).toBeInTheDocument();
    expect(arrowRight()).toBeInTheDocument();
  });

  it('observes the viewport and its first child', () => {
    const { viewport } = setup();
    expect(ro.observed).toEqual([viewport, screen.getByTestId('row')]);
  });

  it('observes only the viewport when there is no child', () => {
    const { viewport } = setup({ withChildren: false });
    expect(ro.observed).toEqual([viewport]);
  });

  it('keeps the same state when the measured values do not change', () => {
    const { viewport } = setup();
    resize();
    scrollToLeft(viewport, 0);
    resize();
    expect(arrowLeft()).toBeDisabled();
    expect(arrowRight()).toBeEnabled();
  });

  it('throttles measuring to one frame at a time', () => {
    const { viewport } = setup();
    const rafMock = vi.mocked(requestAnimationFrame);
    rafMock.mockClear();
    fireEvent.scroll(viewport);
    fireEvent.scroll(viewport);
    act(() => ro.callbacks[0]());
    expect(rafMock).toHaveBeenCalledTimes(1);
    flushFrames();
    fireEvent.scroll(viewport);
    expect(rafMock).toHaveBeenCalledTimes(2);
  });

  it('disconnects the observer and cancels the pending frame on unmount', () => {
    const { viewport, unmount } = setup();
    fireEvent.scroll(viewport);
    expect(raf.queue.size).toBe(1);
    unmount();
    expect(ro.disconnect).toHaveBeenCalled();
    expect(raf.queue.size).toBe(0);
  });

  describe('after unmount (viewport ref cleared)', () => {
    it('ignores a late measure frame callback', () => {
      const { viewport, unmount } = setup();
      fireEvent.scroll(viewport);
      const late = [...raf.queue.values()];
      unmount();
      expect(() => act(() => late.forEach(cb => cb(clock.now + 16)))).not.toThrow();
    });

    it('ignores late arrow clicks', () => {
      const { viewport, unmount } = setup();
      resize();
      scrollToLeft(viewport, 50);
      const handlers = [clicks['Scroll left'], clicks['Scroll right']];
      unmount();
      for (const h of handlers) h();
      expect(raf.queue.size).toBe(0);
    });

    it('ignores a late animation frame', () => {
      const { viewport, unmount } = setup();
      fireEvent.wheel(viewport, { deltaY: 40 });
      const late = [...raf.queue.values()];
      unmount();
      expect(() => act(() => late.forEach(cb => cb(clock.now + 16)))).not.toThrow();
      expect(metrics.scrollLeft).toBe(0);
      expect(raf.queue.size).toBe(0);
    });
  });

  describe('arrow wrappers', () => {
    const tapOf = (button: HTMLElement | null) => (button as HTMLElement).parentElement?.dataset.whileTap;
    const tap = JSON.stringify({ scale: 0.9 });

    it('always has a tap animation on the visible arrow at the start', () => {
      setup();
      resize();
      expect(tapOf(arrowRight())).toBe(tap);
    });

    it('always has a tap animation on both arrows in the middle', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 50);
      expect(tapOf(arrowLeft())).toBe(tap);
      expect(tapOf(arrowRight())).toBe(tap);
    });

    it('always has a tap animation on the visible arrow at the end', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 150);
      expect(tapOf(arrowLeft())).toBe(tap);
    });

    it('does not shrink a disabled arrow when it is pressed, and shrinks it again once enabled', () => {
      const { viewport } = setup();
      resize();
      expect(tapOf(arrowLeft())).toBeUndefined();
      scrollToLeft(viewport, 150);
      expect(tapOf(arrowRight())).toBeUndefined();
      expect(tapOf(arrowLeft())).toBe(tap);
    });

    it('removes the arrows when the content stops overflowing', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 50);
      expect(arrowLeft()).toBeInTheDocument();
      expect(arrowRight()).toBeInTheDocument();
      metrics.scrollWidth = 250;
      resize();
      expect(arrowLeft()).not.toBeInTheDocument();
      expect(arrowRight()).not.toBeInTheDocument();
    });
  });

  describe('UI-10: arrows grouped after the viewport', () => {
    const button = (get: () => HTMLElement | null) => get() as HTMLElement;
    const follows = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

    it('places both arrows after the viewport so the left edge of the tabs never moves', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 50);
      expect(follows(viewport, button(arrowLeft))).toBe(true);
      expect(follows(button(arrowLeft), button(arrowRight))).toBe(true);
    });

    it('centres each arrow with the tabs by giving its wrapper a flex box', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 50);
      expect(button(arrowLeft).parentElement?.style.display).toBe('flex');
      expect(button(arrowRight).parentElement?.style.display).toBe('flex');
    });

    it('keeps the very same two buttons while scrolling from one end to the other', () => {
      const { viewport } = setup();
      resize();
      const left = arrowLeft();
      const right = arrowRight();
      expect(left).toBeInTheDocument();
      expect(right).toBeInTheDocument();
      for (const position of [50, 150, 0]) {
        scrollToLeft(viewport, position);
        expect(arrowLeft()).toBe(left);
        expect(arrowRight()).toBe(right);
      }
    });

    it('disables an arrow as soon as the running scroll is heading to that edge', () => {
      setup();
      resize();
      fireEvent.click(button(arrowRight));
      expect(metrics.scrollLeft).toBe(0);
      expect(arrowRight()).toBeDisabled();
      expect(arrowLeft()).toBeEnabled();
    });

    it('does not keep room for an arrow that is leaving', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 50);
      expect(button(arrowLeft).parentElement).not.toHaveAttribute('data-exit');
      expect(button(arrowRight).parentElement).not.toHaveAttribute('data-exit');
    });
  });

  describe('UI-10: repeated arrow clicks', () => {
    // 10 mục rộng 100px, nội dung 1000px, vùng nhìn 250px (đích xa nhất 750).
    const setupLong = (from: number) => {
      itemBoxes = makeItems(10);
      metrics.scrollWidth = 1000;
      const view = setup({ items: 10 });
      resize();
      scrollToLeft(view.viewport, from);
      return view;
    };
    const click = (get: () => HTMLElement | null) => fireEvent.click(get() as HTMLElement);

    it('two quick right clicks page twice', () => {
      setupLong(0);
      click(arrowRight);
      click(arrowRight);
      runToEnd();
      expect(metrics.scrollLeft).toBe(400);
    });

    it('two quick left clicks page twice', () => {
      setupLong(750);
      click(arrowLeft);
      click(arrowLeft);
      runToEnd();
      expect(metrics.scrollLeft).toBe(300);
    });

    it('a quick left click after a right click goes back from where the right click was heading', () => {
      setupLong(400);
      click(arrowRight);
      click(arrowLeft);
      runToEnd();
      expect(metrics.scrollLeft).toBe(400);
    });

    it('clicking again half way never moves backwards and reaches the second page', () => {
      setupLong(0);
      click(arrowRight);
      flushFrames(150);
      const seen = [metrics.scrollLeft];
      click(arrowRight);
      while (raf.queue.size > 0 && seen.length < 500) {
        flushFrames();
        seen.push(metrics.scrollLeft);
      }
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      expect(metrics.scrollLeft).toBe(400);
    });

    it('clicking again half way keeps moving on the very next frame instead of stalling', () => {
      setupLong(0);
      click(arrowRight);
      flushFrames(150);
      const before = metrics.scrollLeft;
      // Bấm 15ms sau khung hình trước, khung kế tiếp tới sau đó 1ms (16ms mỗi khung).
      clock.now += 15;
      click(arrowRight);
      flushFrames(1);
      // Đích mới cách hơn 250px: một khung 16ms tính từ khung trước đi hơn 15px; tính từ lúc bấm chỉ đi khoảng 2px.
      expect(metrics.scrollLeft - before).toBeGreaterThan(15);
    });
  });

  describe('UI-10: scroll animation', () => {
    const setupItems = (count: number, clientWidth = 250) => {
      itemBoxes = makeItems(count);
      metrics.scrollWidth = count * 100;
      metrics.clientWidth = clientWidth;
      const view = setup({ items: count });
      resize();
      return view;
    };
    const clickRight = () => fireEvent.click(arrowRight() as HTMLElement);

    it('an arrow click never moves backwards on a frame stamped before the click', () => {
      const { viewport } = setupItems(10);
      scrollToLeft(viewport, 200);
      clickRight();
      flushFrames(-10);
      expect(metrics.scrollLeft).toBeGreaterThanOrEqual(200);
      runToEnd();
      expect(metrics.scrollLeft).toBe(400);
    });

    it('the wheel never moves backwards on a frame stamped before the event', () => {
      const { viewport } = setupItems(10);
      scrollToLeft(viewport, 200);
      fireEvent.wheel(viewport, { deltaY: 40 });
      flushFrames(-10);
      expect(metrics.scrollLeft).toBeGreaterThanOrEqual(200);
      runToEnd();
      expect(metrics.scrollLeft).toBe(240);
    });

    it('an arrow click starts gently', () => {
      setupItems(6);
      clickRight();
      flushFrames(16);
      // Dưới 5% của quãng 200px.
      expect(metrics.scrollLeft).toBeLessThan(10);
    });

    it.each([
      { items: 6, clientWidth: 250, distance: 200 },
      { items: 20, clientWidth: 650, distance: 600 },
    ])('an arrow click covering $distance px takes 300 ms with no tail', ({ items, clientWidth, distance }) => {
      setupItems(items, clientWidth);
      clickRight();
      flushFrames(16);
      flushFrames(134);
      expect(metrics.scrollLeft).toBeGreaterThan(distance * 0.4);
      expect(metrics.scrollLeft).toBeLessThan(distance * 0.6);
      flushFrames(150);
      expect(metrics.scrollLeft).toBe(distance);
      expect(raf.queue.size).toBe(0);
    });

    it('the wheel during an arrow scroll adds to where the arrow was heading', () => {
      const { viewport } = setupItems(6);
      clickRight();
      flushFrames(50);
      fireEvent.wheel(viewport, { deltaY: 40 });
      runToEnd();
      expect(metrics.scrollLeft).toBe(240);
    });

    it('the wheel keeps its own easing after an arrow scroll', () => {
      const { viewport } = setupItems(6);
      clickRight();
      runToEnd();
      fireEvent.wheel(viewport, { deltaY: 100 });
      flushFrames(90);
      expect(metrics.scrollLeft).toBeCloseTo(200 + 100 * (1 - Math.exp(-1)), 5);
    });

    it('a scroll heading to the end still reaches it when the content grows on the way', () => {
      setup();
      resize();
      clickRight();
      flushFrames();
      metrics.scrollWidth = 430;
      runToEnd();
      expect(metrics.scrollLeft).toBe(180);
    });
  });

  describe('UI-10: the active tab stays visible when the arrows appear', () => {
    const intoView = () => vi.mocked(HTMLElement.prototype.scrollIntoView);

    it('scrolls the active tab (not the one leaving) into view once the arrows are on screen', () => {
      const arrowsShown: boolean[] = [];
      const { viewport } = setup({ active: 2, exiting: 0 });
      intoView().mockImplementation(() => arrowsShown.push(arrowRight() !== null));
      resize();
      expect(intoView().mock.contexts).toEqual([viewport.firstElementChild?.children[2]]);
      expect(intoView()).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
      expect(arrowsShown).toEqual([true]);
    });

    it('does not pull the view back to the active tab while the user scrolls', () => {
      const { viewport } = setup({ active: 0 });
      resize();
      for (const position of [50, 150, 0]) scrollToLeft(viewport, position);
      resize();
      expect(intoView()).toHaveBeenCalledTimes(1);
    });

    it('scrolls it into view again when the strip overflows a second time', () => {
      setup({ active: 3 });
      resize();
      metrics.scrollWidth = 250;
      resize();
      expect(intoView()).toHaveBeenCalledTimes(1);
      metrics.scrollWidth = 400;
      resize();
      expect(intoView()).toHaveBeenCalledTimes(2);
    });

    it('does nothing when there is no active tab', () => {
      setup();
      resize();
      expect(arrowRight()).toBeInTheDocument();
      expect(intoView()).not.toHaveBeenCalled();
    });
  });

  describe('right arrow', () => {
    it('smoothly aligns the first clipped tab to the left edge over several frames', () => {
      itemBoxes = makeItems(6);
      metrics.scrollWidth = 600;
      setup({ items: 6 });
      resize();
      fireEvent.click(arrowRight() as HTMLElement);
      // Không có chuyển động đồng bộ; mép nhìn thấy ở 250 nên mục nằm trong khoảng 200..300 là đích.
      expect(metrics.scrollLeft).toBe(0);
      flushFrames();
      expect(metrics.scrollLeft).toBeGreaterThan(0);
      expect(metrics.scrollLeft).toBeLessThan(200);
      expect(raf.queue.size).toBe(1);
      expect(runToEnd()).toBeGreaterThan(2);
      expect(metrics.scrollLeft).toBe(200);
    });

    it('clamps the target to the maximum scroll position', () => {
      setup();
      resize();
      fireEvent.click(arrowRight() as HTMLElement);
      // Mục ở vị trí 200 sẽ vượt quá giới hạn: tối đa là 400 - 250 = 150.
      runToEnd();
      expect(metrics.scrollLeft).toBe(150);
    });

    it('does nothing when no item is clipped', () => {
      setup();
      resize();
      metrics.scrollWidth = 400;
      metrics.clientWidth = 400;
      fireEvent.click(arrowRight() as HTMLElement);
      expect(raf.queue.size).toBe(0);
      expect(metrics.scrollLeft).toBe(0);
    });

    it('does nothing when the viewport has no child', () => {
      setup({ withChildren: false });
      resize();
      fireEvent.click(arrowRight() as HTMLElement);
      expect(raf.queue.size).toBe(0);
      expect(metrics.scrollLeft).toBe(0);
    });
  });

  describe('left arrow', () => {
    it('pages back by about one viewport, aligning a tab to the left edge', () => {
      itemBoxes = makeItems(6);
      metrics.scrollWidth = 600;
      const { viewport } = setup({ items: 6 });
      resize();
      scrollToLeft(viewport, 350);
      fireEvent.click(arrowLeft() as HTMLElement);
      // Đích 350 - 250 = 100: chọn mục ở vị trí 100.
      runToEnd();
      expect(metrics.scrollLeft).toBe(100);
    });

    it('steps back one more item when the aligned tab is the current position', () => {
      metrics.clientWidth = 50;
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 100);
      fireEvent.click(arrowLeft() as HTMLElement);
      // Đích 50: vị trí trái đầu tiên >= 49 là 100 (vị trí hiện tại), nên lùi về mục trước ở vị trí 0.
      runToEnd();
      expect(metrics.scrollLeft).toBe(0);
    });

    it('goes to 0 when no item matches (index -1)', () => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 150);
      metrics.scrollLeft = 1000;
      metrics.clientWidth = 10;
      fireEvent.click(arrowLeft() as HTMLElement);
      runToEnd();
      expect(metrics.scrollLeft).toBe(0);
    });

    it('never scrolls to a negative position', () => {
      itemBoxes = [{ left: -20, width: 100 }, ...makeItems(4).slice(1)];
      metrics.clientWidth = 50;
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, 100);
      // Đích 50 -> mục ở vị trí 100 trùng vị trí hiện tại -> mục trước ở -20 -> giới hạn về 0.
      fireEvent.click(arrowLeft() as HTMLElement);
      runToEnd();
      expect(metrics.scrollLeft).toBe(0);
    });
  });

  describe('wheel', () => {
    it('animates horizontally by deltaY and lands exactly on the target', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaX: 0, deltaY: 40 });
      expect(metrics.scrollLeft).toBe(0);
      flushFrames();
      expect(metrics.scrollLeft).toBeGreaterThan(0);
      expect(metrics.scrollLeft).toBeLessThan(40);
      runToEnd();
      expect(metrics.scrollLeft).toBe(40);
    });

    it('eases by 1 - exp(-dt / 90) per frame', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 100 });
      flushFrames(90);
      expect(metrics.scrollLeft).toBeCloseTo(100 * (1 - Math.exp(-1)), 5);
    });

    it('snaps to the target and stops when closer than half a pixel', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 0.3 });
      expect(raf.queue.size).toBe(1);
      flushFrames();
      expect(metrics.scrollLeft).toBe(0.3);
      expect(raf.queue.size).toBe(0);
    });

    it('still stops when the browser rounds scrollLeft to integers', () => {
      roundScroll = true;
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 100 });
      const frames = runToEnd(200);
      expect(raf.queue.size).toBe(0);
      expect(frames).toBeLessThan(200);
      expect(metrics.scrollLeft).toBe(100);
    });

    it('starts from the current scrollLeft when idle (externally changed position)', () => {
      const { viewport } = setup();
      metrics.scrollLeft = 50;
      fireEvent.wheel(viewport, { deltaY: 20 });
      runToEnd();
      expect(metrics.scrollLeft).toBe(70);
    });

    it('accumulates deltas on the running target without starting another loop', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 40 });
      flushFrames();
      const rafMock = vi.mocked(requestAnimationFrame);
      rafMock.mockClear();
      fireEvent.wheel(viewport, { deltaY: 40 });
      expect(rafMock).not.toHaveBeenCalled();
      expect(raf.queue.size).toBe(1);
      runToEnd();
      // 80 (đích + 40), không phải scrollLeft + 40 khi cuộn vẫn đang chạy.
      expect(metrics.scrollLeft).toBe(80);
    });

    it('starts a new loop from the current position after the previous one finished', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 40 });
      runToEnd();
      fireEvent.wheel(viewport, { deltaY: 30 });
      runToEnd();
      expect(metrics.scrollLeft).toBe(70);
    });

    it('clamps to 0', () => {
      const { viewport } = setup();
      metrics.scrollLeft = 30;
      fireEvent.wheel(viewport, { deltaY: -500 });
      runToEnd();
      expect(metrics.scrollLeft).toBe(0);
    });

    it('clamps to the maximum scroll position', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 1000 });
      runToEnd();
      expect(metrics.scrollLeft).toBe(150);
    });

    it('leaves native horizontal wheel scrolling alone', () => {
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaX: 30, deltaY: 40 });
      expect(metrics.scrollLeft).toBe(0);
      expect(raf.queue.size).toBe(0);
    });

    it('cancels the running animation on unmount', () => {
      const { viewport, unmount } = setup();
      fireEvent.wheel(viewport, { deltaY: 40 });
      expect(raf.queue.size).toBe(1);
      unmount();
      expect(raf.queue.size).toBe(0);
    });
  });

  describe('reduced motion', () => {
    it('sets scrollLeft directly from the wheel without animating', () => {
      motionState.reducedMotion = true;
      const { viewport } = setup();
      fireEvent.wheel(viewport, { deltaY: 40 });
      expect(metrics.scrollLeft).toBe(40);
      expect(raf.queue.size).toBe(0);
    });

    it('jumps straight to the clamped target on arrow click', () => {
      motionState.reducedMotion = true;
      setup();
      resize();
      fireEvent.click(arrowRight() as HTMLElement);
      expect(metrics.scrollLeft).toBe(150);
      expect(raf.queue.size).toBe(0);
    });
  });
});
