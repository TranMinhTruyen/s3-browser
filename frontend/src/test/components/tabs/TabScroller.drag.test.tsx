import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INSET,
  renderStrip,
  resetStripLayout,
  resizeContent,
  TAB,
  VIEW_LEFT,
  wait,
} from '@/test/_helpers/tabStripLayout';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// SP-22 F2 ND2: kéo tab rồi tạm dừng. Dải cuộn (autoscroll) tới chỗ ô của tab đang kéo cách mép trái 0..32px rồi người
// dùng giữ yên: dải không được tự cuộn dưới con trỏ. Thả hoặc huỷ xong thì tab đang chọn phải đủ chân trái.

const pointer = { isPrimary: true, button: 0, clientY: 10 };
// Giữa vùng nhìn, ngoài hai vùng autoscroll của dnd-kit.
const POINTER_X = VIEW_LEFT + 190;
const shield = () => document.querySelector('[data-tab-drag-shield]');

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
});

afterEach(async () => {
  if (shield()) fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
  // dnd-kit gỡ bộ chặn click 50ms sau khi kết thúc kéo.
  await wait(100);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Giữ con trỏ kéo tab đang chọn, dải tự cuộn cho ô của nó cách mép trái `left` px rồi dừng 1 giây.
const dragThenPause = async (left: number) => {
  const view = renderStrip();
  await resizeContent(view.viewport);
  view.viewport.scrollLeft = INSET + 4 * TAB - 150;
  fireEvent.scroll(view.viewport);
  await wait(500);

  fireEvent.pointerDown(screen.getByRole('tab', { name: /label-t4/ }), { ...pointer, clientX: POINTER_X + 10 });
  fireEvent.pointerMove(document, { ...pointer, clientX: POINTER_X });
  await wait(50);
  expect(shield()).toBeInTheDocument();

  const parked = INSET + 4 * TAB - left;
  view.viewport.scrollLeft = parked;
  fireEvent.scroll(view.viewport);
  await wait(1000);
  expect(shield()).toBeInTheDocument();
  return { ...view, parked };
};

describe('dragging a tab and pausing (S3, SQL, ERD tab strip)', () => {
  it.each([0, 8, 32])('does not scroll by itself while the tab is held %i px from the edge', async left => {
    const { viewport, gap, parked } = await dragThenPause(left);

    expect(viewport.scrollLeft).toBe(parked);
    expect(gap()).toBe(left);
  });

  it.each([
    { name: 'the drop', finish: () => fireEvent.pointerUp(shield() as Element, pointer) },
    { name: 'Escape', finish: () => fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' }) },
  ])('shows the foot of the selected tab again after $name', async ({ finish }) => {
    const { gap } = await dragThenPause(8);

    finish();
    await wait(1000);

    expect(shield()).not.toBeInTheDocument();
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(gap()).toBeLessThanOrEqual(40);
  });
});

// Kéo tab chưa chọn `t3` đang cách mép trái `left` px rồi thả đúng chỗ cũ: từ lúc bắt đầu kéo không có sự kiện
// scroll hay resize nào.
describe('dropping an unselected tab where it was picked up (S3, SQL, ERD tab strip)', () => {
  it.each([0, 8, 16, 31])('shows the foot of the tab picked up %i px from the edge', async left => {
    const { viewport, gap } = renderStrip();
    await resizeContent(viewport);
    viewport.scrollLeft = INSET + 3 * TAB - left;
    fireEvent.scroll(viewport);
    await wait(500);
    const tab = screen.getByRole('tab', { name: /label-t3/ });
    expect(tab).toHaveAttribute('aria-selected', 'false');
    // Phần phải của tab: ngoài vùng autoscroll của dnd-kit.
    const clientX = VIEW_LEFT + left + 90;

    fireEvent.pointerDown(tab, { ...pointer, clientX });
    fireEvent.pointerMove(document, { ...pointer, clientX: clientX + 6 });
    await wait(50);
    fireEvent.pointerMove(document, { ...pointer, clientX });
    await wait(300);
    fireEvent.pointerUp(shield() as Element, { ...pointer, clientX });
    await wait(1000);

    expect(shield()).not.toBeInTheDocument();
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(gap()).toBeLessThanOrEqual(40);
  });
});

const SLIDE_FROM = 200;
const SLIDE_MS = 200;

// Sau Escape, khung bọc của tab đang chọn trượt về chỗ cũ bằng transform (transition của dnd-kit): hộp của tab còn ở
// xa trong lúc trượt, và không có sự kiện scroll hay resize nào.
const slideBack = (viewport: HTMLElement) => {
  const wrapper = viewport.querySelector('[role="tab"][data-active]')?.parentElement?.parentElement as HTMLElement;
  const spy = vi.mocked(Element.prototype.getBoundingClientRect);
  const settled = spy.getMockImplementation() as (this: Element) => DOMRect;
  const start = performance.now();
  const offset = () => SLIDE_FROM * Math.max(0, 1 - (performance.now() - start) / SLIDE_MS);
  spy.mockImplementation(function (this: Element) {
    const rect = settled.call(this);
    if (!wrapper.contains(this)) return rect;
    const x = offset();
    return { ...rect, left: rect.left + x, right: rect.right + x } as DOMRect;
  });
  const paint = () => {
    wrapper.style.transform = offset() ? `translate3d(${offset()}px, 0px, 0px)` : '';
  };
  paint();
  const frames = window.setInterval(() => {
    paint();
    if (offset()) return;
    window.clearInterval(frames);
    fireEvent.transitionEnd(wrapper, { propertyName: 'transform' });
  }, 10);
};

describe('Escape while the tab is still sliding back (S3, SQL, ERD tab strip)', () => {
  it.each([0, 8, 16, 32])('shows the foot once the tab has slid back to %i px from the edge', async left => {
    const { viewport, gap } = await dragThenPause(left);

    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
    slideBack(viewport);
    expect(gap()).toBe(left + SLIDE_FROM);
    await wait(1000);

    expect(shield()).not.toBeInTheDocument();
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(gap()).toBeLessThanOrEqual(40);
  });
});
