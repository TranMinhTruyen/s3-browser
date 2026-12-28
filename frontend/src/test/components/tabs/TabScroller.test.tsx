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

type ResizeCallback = (entries?: { target: Element }[]) => void;
const ro = vi.hoisted(() => ({ callbacks: [] as ResizeCallback[], observed: [] as Element[], disconnect: vi.fn() }));
const raf = vi.hoisted(() => ({ queue: new Map<number, (now: number) => void>(), next: 1 }));

class FakeResizeObserver {
  constructor(cb: ResizeCallback) {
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

    // Cửa sổ hoặc cỡ giao diện đổi: vùng nhìn đổi cỡ có thể che tab đang chọn; hàng tab đổi cỡ thì không kéo về.
    it.each([
      { resized: 'the viewport', pick: (v: HTMLElement) => v, calls: 1 },
      { resized: 'only the tab row', pick: (v: HTMLElement) => v.firstElementChild as Element, calls: 0 },
    ])('scrolls the active tab into view $calls time(s) when $resized is resized', ({ pick, calls }) => {
      const { viewport } = setup({ active: 2 });
      resize();
      intoView().mockClear();
      act(() => ro.callbacks[0]([{ target: pick(viewport) }]));
      flushFrames();
      expect(intoView().mock.contexts).toEqual(calls ? [viewport.firstElementChild?.children[2]] : []);
    });
  });

  // SP-22 F2 ND1, ND3.
  describe('scroll layer and hidden-tab marker', () => {
    it('is not a scroll layer while the content fits, and scrolls only horizontally once it overflows', () => {
      metrics.scrollWidth = 250;
      const { viewport } = setup();
      resize();
      expect(viewport.style.overflowX).toBe('hidden');
      expect(viewport.style.overflowY).toBe('hidden');

      metrics.scrollWidth = 400;
      resize();
      expect(viewport.style.overflowX).toBe('auto');
      expect(viewport.style.overflowY).toBe('hidden');

      metrics.scrollWidth = 250;
      resize();
      expect(viewport.style.overflowX).toBe('hidden');
    });

    it.each([
      { position: 0, more: true },
      { position: 50, more: true },
      { position: 150, more: false },
    ])('marks hidden tabs on the right at scroll position $position: $more', ({ position, more }) => {
      const { viewport } = setup();
      resize();
      scrollToLeft(viewport, position);
      expect(viewport.hasAttribute('data-more')).toBe(more);
    });

    it('has no hidden-tab marker when the content fits', () => {
      metrics.scrollWidth = 250;
      const { viewport } = setup();
      resize();
      expect(viewport).not.toHaveAttribute('data-more');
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

  // SP-22 F2 ND2 (TabScroller dùng chung cho S3, SQL, ERD): tab đang chọn cách mép trái không quá 2 lần đệm (tính cả
  // đúng mốc) thì CSS ẩn chân trái, nên vị trí cuộn dừng phải được chỉnh.
  describe('selected tab keeps its curved left foot in a scrolled strip', () => {
    const INSET = 16;
    const ACTIVE = 4;
    const ACTIVE_LEFT = INSET + ACTIVE * 100;
    // Khoảng cách từ mép trái vùng nhìn tới cạnh trái của tab đang chọn (âm: chính tab bị cắt).
    const gap = () => ACTIVE_LEFT - metrics.scrollLeft;

    // jsdom không cuộn: mô phỏng scrollIntoView `nearest` của trình duyệt (scroll-padding 18px + scroll-margin 16px).
    const fakeScrollIntoView = () =>
      vi.mocked(HTMLElement.prototype.scrollIntoView).mockImplementation(function (this: Element) {
        const { left, width } = this.getBoundingClientRect();
        const start = left - viewportLeft - 34;
        const end = left - viewportLeft + width + 34 - metrics.clientWidth;
        if (start < 0) metrics.scrollLeft = Math.max(0, metrics.scrollLeft + start);
        else if (end > 0) metrics.scrollLeft += Math.min(start, end);
      });

    const setupStrip = (opts: { from: number; active?: number; exiting?: number; clientWidth?: number }) => {
      const { from, active, exiting, clientWidth = 250 } = opts;
      itemBoxes = makeItems(10).map(box => ({ ...box, left: box.left + INSET }));
      metrics.scrollWidth = 1000 + 2 * INSET;
      metrics.clientWidth = clientWidth;
      fakeScrollIntoView();
      const view = setup({ items: 10, active, exiting });
      screen.getByTestId('row').style.paddingLeft = `${INSET}px`;
      resize();
      scrollToLeft(view.viewport, from);
      return view;
    };

    // Chờ việc cuộn dừng hẳn, dù phần chỉnh vị trí chạy theo rAF, `scroll`, `scrollend` hay hẹn giờ.
    const settle = (viewport: HTMLElement) => {
      for (let i = 0; i < 2; i += 1) {
        runToEnd();
        fireEvent.scroll(viewport);
        flushFrames();
        fireEvent(viewport, new Event('scrollend'));
        act(() => {
          vi.advanceTimersByTime(500);
        });
        runToEnd();
      }
    };

    const click = (get: () => HTMLElement | null) => fireEvent.click(get() as HTMLElement);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      { name: 'right arrow', from: 200, arrow: arrowRight, reduced: false },
      { name: 'left arrow', from: 600, arrow: arrowLeft, reduced: false },
      { name: 'right arrow with reduced motion', from: 200, arrow: arrowRight, reduced: true },
    ])('shows the foot after the $name aligns the selected tab', ({ from, arrow, reduced }) => {
      motionState.reducedMotion = reduced;
      const { viewport } = setupStrip({ from, active: ACTIVE });
      click(arrow);
      settle(viewport);
      expect(gap()).toBeGreaterThan(2 * INSET);
      expect(gap()).toBeLessThanOrEqual(40);
    });

    // Được phép: chỉnh cho tab có đủ chân, hoặc đi tiếp cho mép cuộn cắt vào tab; không lệch quá 32px so với chỗ cuộn tới.
    // Cách mép đúng 32px vẫn bị CSS cắt chân (mốc đầu của `exit` tính cả nó) nên phải lớn hơn hẳn.
    const expectAdjusted = (target: number) => {
      expect(gap()).toSatisfy((value: number) => value > 2 * INSET || value < 0);
      expect(Math.abs(metrics.scrollLeft - target)).toBeLessThanOrEqual(2 * INSET);
    };

    it.each([
      { landing: 32, reduced: false },
      { landing: 32, reduced: true },
      { landing: 31, reduced: false },
      { landing: 26, reduced: false },
      { landing: 16, reduced: false },
      { landing: 8, reduced: false },
      { landing: 26, reduced: true },
    ])(
      'adjusts a wheel scroll that stops $landing px from the edge (reduced motion: $reduced)',
      ({ landing, reduced }) => {
        motionState.reducedMotion = reduced;
        const { viewport } = setupStrip({ from: 340, active: ACTIVE });
        const target = ACTIVE_LEFT - landing;
        fireEvent.wheel(viewport, { deltaY: target - 340 });
        settle(viewport);
        expectAdjusted(target);
      }
    );

    it.each([32, 26, 16, 8])('adjusts a sideways (touchpad) scroll that stops %i px from the edge', landing => {
      const { viewport } = setupStrip({ from: 340, active: ACTIVE });
      const target = ACTIVE_LEFT - landing;
      scrollToLeft(viewport, target);
      settle(viewport);
      expectAdjusted(target);
    });

    it.each([33, 36, 80])('leaves a wheel scroll alone when it stops %i px from the edge', landing => {
      const { viewport } = setupStrip({ from: 300, active: ACTIVE });
      fireEvent.wheel(viewport, { deltaY: ACTIVE_LEFT - landing - 300 });
      settle(viewport);
      expect(gap()).toBe(landing);
    });

    it.each([450, 700])('does not pull the selected tab back once it is scrolled past (position %i)', position => {
      const { viewport } = setupStrip({ from: 340, active: ACTIVE });
      scrollToLeft(viewport, position);
      settle(viewport);
      expect(metrics.scrollLeft).toBe(position);
    });

    it.each([
      { name: 'there is no selected tab', exiting: undefined },
      { name: 'the selected tab is closing', exiting: ACTIVE },
    ])('keeps the arrow aligned to the tab edge when $name', ({ exiting }) => {
      const { viewport } = setupStrip({ from: 200, exiting });
      click(arrowRight);
      settle(viewport);
      expect(metrics.scrollLeft).toBe(400);
    });

    it('lets many small wheel steps carry on past the selected tab', () => {
      const { viewport } = setupStrip({ from: 370, active: ACTIVE });
      for (let i = 0; i < 10; i += 1) {
        fireEvent.wheel(viewport, { deltaY: 10 });
        flushFrames();
      }
      settle(viewport);
      expect(metrics.scrollLeft).toBeGreaterThan(430);
    });

    it('lets a slow sideways scroll pass the selected tab without holding it back', () => {
      const { viewport } = setupStrip({ from: 370, active: ACTIVE });
      for (let i = 0; i < 8; i += 1) scrollToLeft(viewport, metrics.scrollLeft + 10);
      settle(viewport);
      expect(metrics.scrollLeft).toBe(450);
    });

    it('still advances with the right arrow when only the selected tab fits', () => {
      const { viewport } = setupStrip({ from: 300, active: ACTIVE, clientWidth: 100 + 2 * INSET });
      click(arrowRight);
      settle(viewport);
      click(arrowRight);
      settle(viewport);
      expect(metrics.scrollLeft).toBeGreaterThanOrEqual(480);
    });

    const advance = (ms: number) =>
      act(() => {
        vi.advanceTimersByTime(ms);
      });

    it('does not adjust while the wheel scroll is still running, so it reaches where the user sent it', () => {
      const { viewport } = setupStrip({ from: 340, active: ACTIVE });
      fireEvent.wheel(viewport, { deltaY: 200 });
      // Khung hình đưa vị trí vào vùng mất chân (cách mép 0-32px) rồi khung kế tiếp bị trễ quá thời gian chờ.
      while (gap() >= 2 * INSET) flushFrames();
      expect(gap()).toBeGreaterThan(0);
      fireEvent.scroll(viewport);
      advance(500);
      runToEnd();
      expect(metrics.scrollLeft).toBe(540);
    });

    it('waits until the scroll events stop before adjusting', () => {
      const { viewport } = setupStrip({ from: 340, active: ACTIVE });
      scrollToLeft(viewport, ACTIVE_LEFT - 26);
      advance(100);
      scrollToLeft(viewport, ACTIVE_LEFT - 24);
      advance(100);
      runToEnd();
      expect(gap()).toBe(24);
      advance(100);
      runToEnd();
      expect(gap()).toBeGreaterThan(2 * INSET);
    });

    it('drops the pending adjustment when the strip is removed', () => {
      const { viewport, unmount } = setupStrip({ from: 340, active: ACTIVE });
      scrollToLeft(viewport, ACTIVE_LEFT - 26);
      expect(vi.getTimerCount()).toBe(1);
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    });

    // Cuối dải: vùng nhìn rộng `316 + d` thì ở vị trí cuộn lớn nhất, tab thứ 8 cách mép trái `d` px.
    describe('at the end of the strip', () => {
      const LAST_ACTIVE_LEFT = INSET + 7 * 100;
      const CONTENT_END = INSET + 10 * 100;
      const lastGap = () => LAST_ACTIVE_LEFT - metrics.scrollLeft;
      // Dung sai 1px như khi làm tròn vị trí cuộn: ở mốc đúng 16px, phần dư 1px của vị trí dừng lấn vào mục cuối.
      const lastTabShown = () => metrics.scrollLeft + metrics.clientWidth >= CONTENT_END - 1;

      it.each([
        { by: 'the right arrow', scroll: () => click(arrowRight), atEnd: 24 },
        { by: 'the wheel', scroll: (v: HTMLElement) => fireEvent.wheel(v, { deltaY: 1000 }), atEnd: 24 },
        { by: 'the wheel', scroll: (v: HTMLElement) => fireEvent.wheel(v, { deltaY: 1000 }), atEnd: 16 },
      ])(
        'keeps the foot, the last tab and locks the right arrow after $by (selected tab $atEnd px in)',
        ({ scroll, atEnd }) => {
          const { viewport } = setupStrip({ from: 500, active: 7, clientWidth: 316 + atEnd });
          scroll(viewport);
          settle(viewport);
          expect(lastGap()).toBeGreaterThan(2 * INSET);
          expect(lastTabShown()).toBe(true);
          expect(arrowRight()).toBeDisabled();
          expect(arrowLeft()).toBeEnabled();
        }
      );

      // Mũi tên phải: bấm tiếp khi nút còn bật, như người dùng muốn đi hết dải.
      const clickToEnd = (viewport: HTMLElement) => {
        for (let i = 0; i < 4 && !(arrowRight() as HTMLButtonElement).disabled; i += 1) {
          click(arrowRight);
          settle(viewport);
        }
      };

      // Chân đủ được ưu tiên hơn việc mục cuối hiện trọn: cuộn hết cỡ để tab cách mép dưới 16px thì phải lùi lại.
      it.each(
        // Đúng 32px: chỗ cần lùi tới chỉ cách cuối dải 1px, không được coi là "cuộn hết cỡ".
        [2, 8, 15, 32].flatMap(atEnd => [
          { by: 'the wheel', atEnd, scroll: (v: HTMLElement) => fireEvent.wheel(v, { deltaY: 1000 }) },
          { by: 'the right arrow', atEnd, scroll: clickToEnd },
          {
            by: 'a sideways scroll',
            atEnd,
            scroll: (v: HTMLElement) => scrollToLeft(v, metrics.scrollWidth - metrics.clientWidth),
          },
        ])
      )('shows the foot after $by reaches the end with the selected tab $atEnd px in', ({ scroll, atEnd }) => {
        const { viewport } = setupStrip({ from: 500, active: 7, clientWidth: 316 + atEnd });
        scroll(viewport);
        settle(viewport);
        expect(lastGap()).toBeGreaterThan(2 * INSET);
        expect(lastGap()).toBeLessThanOrEqual(40);
        expect(arrowRight()).toBeDisabled();
        expect(arrowLeft()).toBeEnabled();
        const parked = metrics.scrollLeft;
        settle(viewport);
        expect(metrics.scrollLeft).toBe(parked);
      });

      // SP-22 B2: lùi để giữ chân thì mũi tên phải khoá trong khi mục cuối còn khuất; thiếu `data-more` thì CSS không cắt
      // sớm và mục cuối chui xuống dưới nút "<".
      it.each(
        [2, 8, 16].flatMap(atEnd => [
          { by: 'the wheel', atEnd, scroll: (v: HTMLElement) => fireEvent.wheel(v, { deltaY: 1000 }) },
          { by: 'the right arrow', atEnd, scroll: clickToEnd },
          {
            by: 'a sideways scroll',
            atEnd,
            scroll: (v: HTMLElement) => scrollToLeft(v, metrics.scrollWidth - metrics.clientWidth),
          },
        ])
      )(
        'still marks hidden tabs on the right when $by locks the right arrow short of the end (selected tab $atEnd px in)',
        ({ scroll, atEnd }) => {
          const { viewport } = setupStrip({ from: 500, active: 7, clientWidth: 316 + atEnd });

          scroll(viewport);
          settle(viewport);

          expect(metrics.scrollWidth - metrics.clientWidth - metrics.scrollLeft).toBeGreaterThan(1);
          expect(arrowRight()).toBeDisabled();
          expect(viewport).toHaveAttribute('data-more');
        }
      );
    });
  });
});
