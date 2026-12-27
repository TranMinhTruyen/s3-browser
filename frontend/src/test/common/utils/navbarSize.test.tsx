import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useNavbarSplit } from '@/common/utils/navbarSize';

// SP-22 F2 SP1: hành vi kéo thật của thanh chia kiểm ở test S3/SQL workspace (`_helpers/navbarSplit`).
describe('useNavbarSplit', () => {
  const observers = new Set<() => void>();
  let width = 0;
  let split: ReturnType<typeof useNavbarSplit>;

  class FakeResizeObserver {
    constructor(private readonly callback: () => void) {}
    observe() {
      observers.add(this.callback);
    }
    unobserve() {}
    disconnect() {
      observers.delete(this.callback);
    }
  }

  function Harness() {
    split = useNavbarSplit();
    return <div ref={split.splitter.ref} />;
  }

  const resizeTo = (next: number) => {
    width = next;
    act(() => {
      for (const callback of observers) callback();
    });
  };

  const choose = (percent: number) => act(() => split.splitter.onSizeChange([percent, 100 - percent]));

  beforeEach(() => {
    observers.clear();
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.documentElement.style.fontSize = '';
  });

  // Sàn là 18% vùng chia, hoặc 15rem khi 18% hẹp hơn.
  it.each([
    { area: 1024, font: 16, floor: 23.4375 },
    { area: 1920, font: 16, floor: 18 },
    { area: 1440, font: 20, floor: (300 * 100) / 1440 },
    { area: 2560, font: 20, floor: 18 },
  ])('area $area px with a $font px root font: floor $floor %', ({ area, font, floor }) => {
    document.documentElement.style.fontSize = `${font}px`;
    width = area;

    render(<Harness />);

    expect(split.pane).toEqual({ defaultSize: 18, min: floor });
    expect(split.splitter.sizes).toEqual([floor, 100 - floor]);
  });

  it('keeps the chosen percentage while the area is resized, but never below the floor', () => {
    document.documentElement.style.fontSize = '16px';
    width = 1920;
    render(<Harness />);

    choose(20);
    expect(split.splitter.sizes).toEqual([20, 80]);

    resizeTo(1024);
    expect(split.splitter.sizes).toEqual([23.4375, 76.5625]);

    resizeTo(2560);
    expect(split.splitter.sizes).toEqual([20, 80]);
  });

  it('keeps the last floor while the workspace is hidden (width 0)', () => {
    document.documentElement.style.fontSize = '16px';
    width = 1024;
    render(<Harness />);

    resizeTo(0);

    expect(split.pane.min).toBe(23.4375);
  });

  it('stops observing when the workspace is removed', () => {
    width = 1024;
    const { unmount } = render(<Harness />);
    expect(observers.size).toBe(1);

    unmount();

    expect(observers.size).toBe(0);
  });
});
