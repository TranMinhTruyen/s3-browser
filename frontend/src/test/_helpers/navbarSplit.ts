import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// `miw="15rem"` của pane navbar ở cỡ chữ gốc 16px.
const MIN_PX = 240;

/**
 * Navbar mặc định: 18% cửa sổ, không hẹp hơn 15rem. Trước khi sửa SP1, flex chia 18% : 85% nên bề rộng thật là 18/103;
 * chấp nhận cả hai.
 */
function expectDefaultWidth(windowWidth: number) {
  expect(shownWidth()).toBeGreaterThan(Math.max(MIN_PX, (18 / 103) * windowWidth) - 0.5);
  expect(shownWidth()).toBeLessThan(Math.max(MIN_PX, 0.18 * windowWidth) + 0.5);
}

const panes = () => Array.from(document.querySelectorAll<HTMLElement>('.mantine-Splitter-pane'));
const separator = () => screen.getByRole('separator');

/** jsdom không tính layout: suy ra bề rộng navbar (px) từ flex mà Splitter đặt, sàn là `miw`. */
function shownWidth() {
  const [navbar, content] = panes() as [HTMLElement, HTMLElement];
  const { flexBasis, flexGrow } = navbar.style;
  let width: number;
  if (flexBasis.endsWith('rem')) width = Number.parseFloat(flexBasis) * 16;
  else if (flexBasis.endsWith('%')) {
    // Tổng flex-basis quá 100% thì trình duyệt co hai pane theo tỷ lệ.
    const own = Number.parseFloat(flexBasis);
    const total = own + (Number.parseFloat(content.style.flexBasis) || 0);
    width = (own / Math.max(total, 100)) * window.innerWidth;
  } else if (Number(flexGrow) === 0) width = Number.parseFloat(flexBasis);
  else width = (Number(flexGrow) / (Number(flexGrow) + Number(content.style.flexGrow))) * window.innerWidth;
  return Math.max(width, MIN_PX);
}

const press = (key: 'ArrowLeft' | 'ArrowRight', times = 1) => {
  for (let i = 0; i < times; i++) fireEvent.keyDown(separator(), { key });
};

// jsdom không có PointerEvent: dùng MouseEvent mang tên sự kiện pointer để có `button` và `clientX`.
const drag = (delta: number) => {
  const at = (type: string, clientX: number) => new MouseEvent(type, { bubbles: true, button: 0, clientX });
  fireEvent(separator(), at('pointerdown', 500));
  fireEvent(document, at('pointerup', 500 + delta));
};

const resizeWindow = (width: number) =>
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });

/**
 * Hành vi thanh chia navbar, dùng chung cho workspace S3 và SQL (SP-22 F2, SP1).
 * `ready` chờ phần tải bất đồng bộ của workspace xong sau khi render.
 */
export function describeNavbarSplit(workspace: () => ReactElement, ready?: () => Promise<unknown>) {
  describe('SP-22 F2 SP1: navbar divider', () => {
    const originalWidth = window.innerWidth;
    const originalObserver = globalThis.ResizeObserver;
    const observed = new Map<Element, ResizeObserverCallback>();
    // Workspace bị ẩn (đang ở chế độ kia) đo được bề rộng 0.
    let hidden = false;

    class FakeResizeObserver {
      private readonly elements: Element[] = [];
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(el: Element) {
        this.elements.push(el);
        observed.set(el, this.callback);
      }
      unobserve(el: Element) {
        observed.delete(el);
      }
      disconnect() {
        for (const el of this.elements) observed.delete(el);
      }
    }

    beforeEach(() => {
      hidden = false;
      observed.clear();
      globalThis.ResizeObserver = FakeResizeObserver;
      document.documentElement.style.fontSize = '16px';
      // Splitter đo khung bằng getBoundingClientRect: cho khung rộng bằng cửa sổ.
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
        () => ({ left: 0, top: 0, width: hidden ? 0 : window.innerWidth, height: 700 }) as DOMRect
      );
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
      globalThis.ResizeObserver = originalObserver;
      resizeWindow(originalWidth);
      document.documentElement.style.fontSize = '';
    });

    const open = async (width: number) => {
      resizeWindow(width);
      const view = renderWithProviders(workspace());
      await ready?.();
      return view;
    };

    // Báo cỡ mới cho mọi ResizeObserver đang theo dõi, kèm khung hình để Splitter đo lại.
    const measureAgain = (emitWindowResize = false) => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
      act(() => {
        if (emitWindowResize) fireEvent(window, new Event('resize'));
        for (const [target, callback] of observed) {
          const contentRect = target.getBoundingClientRect();
          const size = [{ inlineSize: contentRect.width, blockSize: contentRect.height }];
          const entry = { target, contentRect, borderBoxSize: size, contentBoxSize: size };
          callback([entry as unknown as ResizeObserverEntry], {} as ResizeObserver);
        }
        vi.advanceTimersByTime(20);
      });
      vi.useRealTimers();
    };

    const emitResize = (width: number) => {
      resizeWindow(width);
      measureAgain(true);
    };

    /** Từ bề rộng mặc định: bước đầu của mũi tên có tác dụng theo cả hai chiều, và dừng đúng ở sàn. */
    const expectArrowsWork = () => {
      const floor = shownWidth();
      press('ArrowRight');
      const widened = shownWidth();
      expect(widened).toBeGreaterThan(floor + 1);
      press('ArrowLeft');
      expect(shownWidth()).toBeLessThan(widened);
      press('ArrowLeft', 10);
      expect(shownWidth()).toBeCloseTo(floor, 0);
    };

    it('never lets the navbar get narrower than 15rem', async () => {
      await open(1024);

      expect((panes()[0] as HTMLElement).style.minWidth).toContain('15rem');
    });

    it('at 1024px moves from the first key press and stops at 15rem', async () => {
      await open(1024);
      expect(shownWidth()).toBe(MIN_PX);

      expectArrowsWork();
    });

    it('on a 1920px window starts at 18%, widens, and does not shrink below 18%', async () => {
      await open(1920);
      expectDefaultWidth(1920);
      const initial = shownWidth();

      press('ArrowRight');
      expect(shownWidth()).toBeGreaterThan(initial + 1);

      press('ArrowLeft', 5);
      expect(shownWidth()).toBeCloseTo(initial, 0);
    });

    it('keeps the width chosen by the user across a re-render of the same window', async () => {
      const view = await open(1024);
      press('ArrowRight', 5);
      const chosen = shownWidth();

      view.rerender(workspace());

      expect(shownWidth()).toBeCloseTo(chosen);
    });

    it.each([
      { from: 1024, to: 1920 },
      { from: 1920, to: 2560 },
      { from: 1920, to: 1600 },
      { from: 1920, to: 1024 },
    ])('follows 18% of the window, at least 15rem, when it is resized from $from to $to', async ({ from, to }) => {
      await open(from);

      emitResize(to);

      expectDefaultWidth(to);
    });

    // Chuyển S3/SQL làm MainLayout render lại cả hai workspace (vẫn mount).
    it.each([
      { from: 1920, via: 1920, to: 1920 },
      { from: 1920, via: 1920, to: 1024 },
      { from: 1024, via: 1024, to: 1920 },
      { from: 1920, via: 1024, to: 1920 },
      { from: 1024, via: 1920, to: 1024 },
    ])(
      'moves from the first key press after resizing $from, $via, $to and switching S3/SQL',
      async ({ from, via, to }) => {
        const view = await open(from);
        emitResize(via);
        emitResize(to);
        view.rerender(workspace());
        expectDefaultWidth(to);

        expectArrowsWork();
      }
    );

    it.each([
      { from: 1024, to: 1024 },
      { from: 1920, to: 1024 },
      { from: 1024, to: 1920 },
    ])('widens from the first drag step after resizing from $from to $to', async ({ from, to }) => {
      await open(from);
      emitResize(to);
      const before = shownWidth();

      drag(20);

      expect(shownWidth()).toBeGreaterThan(before + 10);
    });

    it.each([
      { from: 1920, to: 1024 },
      { from: 1024, to: 1920 },
    ])('is right after the window is resized from $from to $to while the other mode is shown', async ({ from, to }) => {
      await open(from);

      hidden = true;
      emitResize(to);
      hidden = false;
      measureAgain();

      expectDefaultWidth(to);
      expectArrowsWork();
    });

    // Bề rộng người dùng tự kéo co giãn theo cửa sổ (tỷ lệ), như trước khi sửa SP1.
    it.each([
      { from: 1920, to: 1600 },
      { from: 1024, to: 1920 },
    ])('scales the width chosen by the user when the window goes from $from to $to', async ({ from, to }) => {
      const view = await open(from);
      press('ArrowRight', 10);
      const expected = (shownWidth() / from) * to;

      emitResize(to);
      view.rerender(workspace());

      expect(Math.abs(shownWidth() - expected)).toBeLessThan(4);
      const before = shownWidth();
      press('ArrowLeft');
      expect(shownWidth()).toBeLessThan(before);
    });

    it('moves from the first key press when the chosen width falls under 15rem after shrinking', async () => {
      await open(1920);
      press('ArrowRight');

      emitResize(1024);
      expect(shownWidth()).toBeCloseTo(MIN_PX, 0);
      press('ArrowRight');

      expect(shownWidth()).toBeGreaterThan(MIN_PX + 1);
    });

    it.each([
      { name: 'only the height changes', from: 1920, to: 1920 },
      { name: 'the window grows', from: 1920, to: 2560 },
      { name: 'the window shrinks', from: 2560, to: 1920 },
    ])('keeps 18% as the floor when $name', async ({ from, to }) => {
      await open(from);

      emitResize(to);
      press('ArrowLeft', 10);

      expectDefaultWidth(to);
    });
  });
}
