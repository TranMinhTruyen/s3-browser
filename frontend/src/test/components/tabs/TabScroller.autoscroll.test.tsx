import { arrayMove } from '@dnd-kit/sortable';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLIENT_WIDTH,
  INSET,
  renderStrip,
  resetStripLayout,
  resizeContent,
  TAB,
  useStore,
  VIEW_LEFT,
  wait,
} from '@/test/_helpers/tabStripLayout';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// SP-22 F2 ND2: thả tab đúng lúc dải đang tự cuộn (autoscroll của dnd-kit) sang trái. Chỗ tab rơi vào có thể khuất
// một phần bên trái; thả xong tab đang chọn phải hiện đủ, có chân trái.

const pointer = { isPrimary: true, button: 0, clientY: 10 };
// Nắm `t4` (đang cách mép trái 150px) gần cạnh phải rồi đưa con trỏ vào vùng autoscroll trái (80px đầu vùng nhìn):
// ảnh kéo bị giữ ở đầu dải, dải cuộn khoảng 1,25px mỗi 5ms.
const GRAB_X = VIEW_LEFT + 230;
const EDGE_X = VIEW_LEFT + 70;
const shield = () => document.querySelector('[data-tab-drag-shield]');
const tabIds = () => Object.keys(useStore.getState().tabList);

// Helper bố cục chỉ biết các mục trong hàng: ảnh kéo (DragOverlay) cần hộp thật thì dnd-kit mới tính được chỗ thả.
// Hộp không tính transform, lấy từ vị trí `fixed` mà dnd-kit đặt cho khung ảnh.
const measureDragPicture = () => {
  const spy = vi.mocked(Element.prototype.getBoundingClientRect);
  const inStrip = spy.getMockImplementation() as (this: Element) => DOMRect;
  spy.mockImplementation(function (this: Element) {
    const picture = this.closest<HTMLElement>('[data-tab-drag-picture] > div');
    if (!picture) return inStrip.call(this);
    const left = Number.parseFloat(picture.style.left);
    const width = Number.parseFloat(picture.style.width);
    return { left, width, right: left + width, top: 0, bottom: 40, height: 40 } as DOMRect;
  });
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'performance',
    ],
  });
  resetStripLayout();
  useStore.setState({
    moveTab: (activeId, overId) =>
      useStore.setState(s => {
        const ids = Object.keys(s.tabList);
        const next = arrayMove(ids, ids.indexOf(activeId), ids.indexOf(overId));
        return { tabList: Object.fromEntries(next.map(id => [id, s.tabList[id]])) };
      }),
  });
});

afterEach(async () => {
  if (shield()) fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  // dnd-kit gỡ bộ chặn click 50ms sau khi kết thúc kéo.
  await wait(100);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Kéo `t4` về đầu dải và thả ngay khi dải tự cuộn tới `releaseAt`, không tạm dừng.
const dropWhileAutoscrolling = async (releaseAt: number, install?: (viewport: HTMLElement) => unknown) => {
  const view = renderStrip();
  measureDragPicture();
  const { viewport } = view;
  // jsdom không có `scrollBy`: như trình duyệt, đổi `scrollLeft` rồi phát `scroll` (dnd-kit cần cả hai).
  const scrollBy = vi.fn((x: number) => {
    const before = viewport.scrollLeft;
    viewport.scrollLeft = before + x;
    if (viewport.scrollLeft !== before) fireEvent.scroll(viewport);
  });
  Object.defineProperty(viewport, 'scrollBy', { configurable: true, value: scrollBy });
  install?.(viewport);
  await resizeContent(viewport);
  viewport.scrollLeft = INSET + 4 * TAB - 150;
  fireEvent.scroll(viewport);
  await wait(500);

  fireEvent.pointerDown(screen.getByRole('tab', { name: /label-t4/ }), { ...pointer, clientX: GRAB_X });
  fireEvent.pointerMove(document, { ...pointer, clientX: GRAB_X - 10 });
  await wait(50);
  expect(shield()).toBeInTheDocument();
  fireEvent.pointerMove(document, { ...pointer, clientX: EDGE_X });
  for (let i = 0; i < 300 && viewport.scrollLeft > releaseAt; i += 1) await wait(5);
  // Đang tự cuộn thật sự lúc thả. `install` thay `scrollBy` bằng bản trễ: mỗi lần đổi một bước lớn hơn.
  expect(viewport.scrollLeft).toBeLessThanOrEqual(releaseAt);
  if (!install) {
    expect(scrollBy).toHaveBeenCalled();
    expect(viewport.scrollLeft).toBeGreaterThan(releaseAt - 3);
  }

  fireEvent.pointerUp(shield() as Element, { ...pointer, clientX: EDGE_X });
  await wait(1000);
  expect(shield()).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /label-t4/ })).toHaveAttribute('aria-selected', 'true');
  return view;
};

describe('dropping a tab while the strip is autoscrolling left (S3, SQL, ERD tab strip)', () => {
  // Chỗ tab rơi vào (vị trí 1) lúc thả bị khuất 30 / 20 / 10px bên trái.
  it.each([
    { releaseAt: 146, hidden: 30 },
    { releaseAt: 136, hidden: 20 },
    { releaseAt: 126, hidden: 10 },
  ])('shows the whole selected tab and its foot when it lands $hidden px past the left edge', async ({ releaseAt }) => {
    const { gap } = await dropWhileAutoscrolling(releaseAt);

    expect(tabIds().indexOf('t4')).toBe(1);
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(gap()).toBeLessThanOrEqual(40);
  });

  it('goes back to the start of the strip when the tab lands first and partly hidden', async () => {
    const { viewport, gap } = await dropWhileAutoscrolling(30);

    expect(tabIds().indexOf('t4')).toBe(0);
    expect(viewport.scrollLeft).toBe(0);
    expect(gap()).toBe(INSET);
  });

  it('does not move the strip when the tab lands whole', async () => {
    const { viewport, gap } = await dropWhileAutoscrolling(60);
    const released = INSET + TAB - gap();

    expect(tabIds().indexOf('t4')).toBe(1);
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(released).toBeLessThanOrEqual(60);
    expect(released).toBeGreaterThan(57);
    expect(viewport.scrollLeft).toBe(released);
  });
});

// Bấm Esc sau khi dải đã tự cuộn: ô của tab đang chọn trượt từ chỗ đang giữ về chỗ cũ (transition `transform 200ms
// ease` của dnd-kit). Trong lúc trượt, hộp của tab còn lệch: cuộn theo số đo lúc đó thì hết trượt tab vẫn bị khuất.
const SLIDE_MS = 200;

/** Đường cong `ease` của CSS: cubic-bezier(0.25, 0.1, 0.25, 1). */
const ease = (time: number) => {
  const at = (a: number, b: number, s: number) => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s ** 2 * b + s ** 3;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 30; i += 1) {
    const s = (low + high) / 2;
    if (at(0.25, 0.25, s) < time) low = s;
    else high = s;
  }
  return at(0.1, 1, high);
};

// Bấm Esc và chạy transition như trình duyệt (jsdom không chạy): hộp của mỗi ô đi dần từ `transform` cũ về `transform`
// mới, xong thì phát `transitionend`.
const pressEscape = (row: HTMLElement) => {
  const shifts = Array.from(row.children as HTMLCollectionOf<HTMLElement>, cell => ({
    cell,
    x: Number.parseFloat(cell.style.transform.replace('translate3d(', '')) || 0,
  })).filter(({ x }) => x !== 0);
  fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  // dnd-kit thật sự trượt các ô này về.
  for (const { cell } of shifts) expect(cell.style.transition).toContain('transform 200ms');

  const spy = vi.mocked(Element.prototype.getBoundingClientRect);
  const settled = spy.getMockImplementation() as (this: Element) => DOMRect;
  const start = performance.now();
  spy.mockImplementation(function (this: Element) {
    const rect = settled.call(this);
    const moving = shifts.find(({ cell }) => cell.contains(this));
    if (!moving) return rect;
    const x = moving.x * (1 - ease(Math.min(1, (performance.now() - start) / SLIDE_MS)));
    return { ...rect, left: rect.left + x, right: rect.right + x } as DOMRect;
  });
  window.setTimeout(() => {
    for (const { cell } of shifts) fireEvent.transitionEnd(cell, { propertyName: 'transform' });
  }, SLIDE_MS);
};

// Dải 20 tab (quãng tự cuộn dài như khi tab rộng trong app). Kéo tab đang chọn cách mép trái 150px vào vùng autoscroll,
// đợi dải tự cuộn đủ `distance` px rồi bấm Esc.
const escapeAfterAutoscroll = async (
  selected: number,
  { grab, edge, distance }: { grab: number; edge: number; distance: number },
  {
    install,
    midway,
  }: { install?: (viewport: HTMLElement) => unknown; midway?: (viewport: HTMLElement) => Promise<void> } = {}
) => {
  const id = `t${selected}`;
  useStore.setState({
    activeTab: id,
    tabList: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`t${i}`, {}])),
  });
  const view = renderStrip();
  measureDragPicture();
  const { viewport, row } = view;
  Object.defineProperty(viewport, 'scrollBy', {
    configurable: true,
    value: (x: number) => {
      const before = viewport.scrollLeft;
      viewport.scrollLeft = before + x;
      if (viewport.scrollLeft !== before) fireEvent.scroll(viewport);
    },
  });
  install?.(viewport);
  await resizeContent(viewport);
  const from = INSET + selected * TAB - 150;
  viewport.scrollLeft = from;
  fireEvent.scroll(viewport);
  await wait(500);

  const tab = screen.getByRole('tab', { name: new RegExp(`label-${id}$`) });
  fireEvent.pointerDown(tab, { ...pointer, clientX: VIEW_LEFT + grab });
  fireEvent.pointerMove(document, { ...pointer, clientX: VIEW_LEFT + grab + Math.sign(edge - grab) * 10 });
  await wait(50);
  expect(shield()).toBeInTheDocument();
  fireEvent.pointerMove(document, { ...pointer, clientX: VIEW_LEFT + edge });
  if (midway) {
    for (let i = 0; i < 1000 && Math.abs(viewport.scrollLeft - from) < distance / 2; i += 1) await wait(5);
    await midway(viewport);
  }
  for (let i = 0; i < 1000 && Math.abs(viewport.scrollLeft - from) < distance; i += 1) await wait(5);
  expect(Math.abs(viewport.scrollLeft - from)).toBeGreaterThanOrEqual(distance);

  const releasedAt = performance.now();
  pressEscape(row);
  await wait(1500);

  expect(shield()).not.toBeInTheDocument();
  expect(tab).toHaveAttribute('aria-selected', 'true');
  expect(tabIds().indexOf(id)).toBe(selected);
  /** Khoảng trống từ tab đang chọn tới mép trái / phải vùng nhìn (âm = bị khuất). */
  const space = () => ({ left: view.gap(), right: CLIENT_WIDTH - view.gap() - TAB });
  return { ...view, space, releasedAt };
};

const AUTOSCROLL_LEFT = { selected: 14, drag: { grab: 230, edge: 70 } };
const AUTOSCROLL_RIGHT = { selected: 4, drag: { grab: 170, edge: 330 } };

describe('Escape after the strip has autoscrolled (S3, SQL, ERD tab strip)', () => {
  // Chân phải cần 16px; chân trái bị CSS ẩn khi tab cách mép trái không quá 32px.
  it.each([
    { way: 'left', ...AUTOSCROLL_LEFT, distance: 600 },
    { way: 'left', ...AUTOSCROLL_LEFT, distance: 1100 },
    { way: 'right', ...AUTOSCROLL_RIGHT, distance: 600 },
    { way: 'right', ...AUTOSCROLL_RIGHT, distance: 1100 },
  ])(
    'shows the whole selected tab and both feet once it has slid back ($distance px to the $way)',
    async ({ selected, drag, distance }) => {
      const { space } = await escapeAfterAutoscroll(selected, { ...drag, distance });

      expect(space().left).toBeGreaterThan(2 * INSET);
      expect(space().right).toBeGreaterThanOrEqual(INSET);
    }
  );

  it('still lets the user scroll past the selected tab after the cancelled drag', async () => {
    const { viewport, row } = await escapeAfterAutoscroll(AUTOSCROLL_LEFT.selected, {
      ...AUTOSCROLL_LEFT.drag,
      distance: 600,
    });

    viewport.scrollLeft = 200;
    fireEvent.scroll(viewport);
    // Ô khác trượt xong (vd. đóng tab, đổi chỗ bằng bàn phím) cũng không được kéo dải về.
    fireEvent.transitionEnd(row.children[0], { propertyName: 'transform' });
    await wait(1000);

    expect(viewport.scrollLeft).toBe(200);
  });
});

// Trình duyệt đang bận: lệnh `scrollBy` chỉ có hiệu lực sau `lag` ms, nên phần cuối của autoscroll tới khi đã thả.
// `batched`: các lệnh đang chờ gộp thành một lần đổi; không thì mỗi lệnh một lần đổi. Trả về thời điểm các lần đổi.
const lateScrollBy = ({ lag, batched }: { lag: number; batched: boolean }) => {
  const appliedAt: number[] = [];
  const install = (viewport: HTMLElement) => {
    let pending = 0;
    const apply = (x: number) => {
      const before = viewport.scrollLeft;
      viewport.scrollLeft = before + x;
      if (viewport.scrollLeft === before) return;
      appliedAt.push(performance.now());
      fireEvent.scroll(viewport);
    };
    const scrollBy = (x: number) => {
      if (!batched) {
        window.setTimeout(apply, lag, x);
        return;
      }
      if (pending === 0) {
        window.setTimeout(() => {
          const total = pending;
          pending = 0;
          apply(total);
        }, lag);
      }
      pending += x;
    };
    Object.defineProperty(viewport, 'scrollBy', { configurable: true, value: scrollBy });
  };
  return { install, appliedAt };
};

const LAGS = [
  { lag: 17, batched: true },
  { lag: 30, batched: true },
  { lag: 30, batched: false },
];

/** Đổi cỡ cửa sổ: trình quan sát của chính vùng cuộn được gọi. Gọi trước khi dải được vẽ. */
const watchViewportResize = () => {
  const observed: { target: Element; callback: ResizeObserverCallback }[] = [];
  const Base = window.ResizeObserver;
  vi.stubGlobal(
    'ResizeObserver',
    class extends Base {
      private readonly callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        super(callback);
        this.callback = callback;
      }
      observe(target: Element) {
        observed.push({ target, callback: this.callback });
        super.observe(target);
      }
    }
  );
  return async (viewport: HTMLElement) => {
    vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();
    await act(async () => {
      for (const { target, callback } of observed) {
        if (target === viewport) callback([{ target } as ResizeObserverEntry], {} as ResizeObserver);
      }
    });
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();
  };
};

describe('the last autoscroll steps arrive after the drag has ended (S3, SQL, ERD tab strip)', () => {
  describe.each(LAGS)('$lag ms late, batched: $batched', timing => {
    it.each([
      { way: 'left', ...AUTOSCROLL_LEFT },
      { way: 'right', ...AUTOSCROLL_RIGHT },
    ])('shows the whole selected tab and both feet after Escape (autoscrolling $way)', async ({ selected, drag }) => {
      const { install, appliedAt } = lateScrollBy(timing);
      const { space, releasedAt } = await escapeAfterAutoscroll(selected, { ...drag, distance: 600 }, { install });

      // Có phần cuộn dư thật sau khi bấm Esc.
      expect(appliedAt.some(time => time > releasedAt)).toBe(true);
      expect(space().left).toBeGreaterThan(2 * INSET);
      expect(space().right).toBeGreaterThanOrEqual(INSET);
    });

    it.each([146, 126])(
      'shows the whole selected tab and its foot after a drop near scroll position %i',
      async releaseAt => {
        const { install } = lateScrollBy(timing);
        const { gap } = await dropWhileAutoscrolling(releaseAt, install);

        expect(gap()).toBeGreaterThan(2 * INSET);
        expect(gap()).toBeLessThanOrEqual(CLIENT_WIDTH - TAB - INSET);
      }
    );
  });

  it.each([
    { way: 'left', ...AUTOSCROLL_LEFT },
    { way: 'right', ...AUTOSCROLL_RIGHT },
  ])(
    'still shows the selected tab after Escape when the window was resized during the drag (autoscrolling $way)',
    async ({ selected, drag }) => {
      const resizeWindow = watchViewportResize();
      const { install, appliedAt } = lateScrollBy({ lag: 17, batched: true });
      const { space, releasedAt } = await escapeAfterAutoscroll(
        selected,
        { ...drag, distance: 600 },
        { install, midway: resizeWindow }
      );

      expect(appliedAt.some(time => time > releasedAt)).toBe(true);
      expect(space().left).toBeGreaterThan(2 * INSET);
      expect(space().right).toBeGreaterThanOrEqual(INSET);
    }
  );
});
