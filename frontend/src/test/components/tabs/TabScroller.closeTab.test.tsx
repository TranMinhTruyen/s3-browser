import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INSET, layout, renderStrip, resetStripLayout, resizeContent, TAB, wait } from '@/test/_helpers/tabStripLayout';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// SP-22 F2 ND2: đóng tab bên trái làm tab đang chọn xích về mép trái mà không có sự kiện scroll nào.
// Vùng nhìn 400px nên tab đang chọn luôn nằm trọn: lần `scrollIntoView` khi số tab đổi không tự cuộn. Mỗi lần tab
// đang đóng hẹp lại, ResizeObserver được báo như trên trình duyệt.

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  });
  resetStripLayout();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Cuộn để tab đang chọn cách mép trái `before` px, bấm nút đóng tab đầu dải rồi chạy hết animation thoát.
const closeLeftTab = async (before: number) => {
  const view = renderStrip();
  await resizeContent(view.viewport);
  view.viewport.scrollLeft = INSET + 4 * TAB - before;
  fireEvent.scroll(view.viewport);
  await wait(1000);
  expect(view.gap()).toBe(before);

  layout.closing = { index: 0, width: TAB };
  const tab = screen.getByRole('tab', { name: /label-t0/ });
  await act(async () => {
    fireEvent.click(within(tab).getByRole('button', { hidden: true }));
  });
  for (const width of [TAB / 2, 0]) {
    layout.closing = { index: 0, width };
    await resizeContent(view.viewport);
  }
  await wait(1000);
  expect(screen.queryByRole('tab', { name: /label-t0/ })).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /label-t4/ })).toHaveAttribute('aria-selected', 'true');
  return view;
};

describe('selected tab keeps its curved feet when a tab on its left is closed (S3, SQL, ERD tab strip)', () => {
  it.each([8, 20, 32])('adjusts the scroll when closing leaves the selected tab %i px from the edge', async left => {
    const { gap } = await closeLeftTab(TAB + left);
    expect(gap()).toBeGreaterThan(2 * INSET);
    expect(gap()).toBeLessThanOrEqual(40);
  });

  it('leaves the scroll alone when closing leaves the selected tab 40 px from the edge', async () => {
    const { viewport, gap } = await closeLeftTab(TAB + 40);
    expect(gap()).toBe(40);
    expect(viewport.scrollLeft).toBe(INSET + 4 * TAB - TAB - 40);
  });
});
