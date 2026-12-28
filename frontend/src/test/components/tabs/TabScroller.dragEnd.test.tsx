import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motionState } from '@/test/_helpers/mockMotion';
import {
  CLIENT_WIDTH,
  INSET,
  layout,
  renderStrip,
  resetStripLayout,
  resizeContent,
  TAB,
  useStore,
  VIEW_LEFT,
  wait,
} from '@/test/_helpers/tabStripLayout';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// SP-22 F2 ND2: trong khoảng ngắn sau khi thả tab hoặc bấm Esc, dải còn cuộn tab đang chọn vào tầm nhìn. Người dùng
// đã tự cuộn (bằng bất kỳ cách nào) hoặc đang nhấn chuột trên dải thì dải phải đứng nguyên chỗ; không đụng vào thì tab
// đang chọn vẫn phải hiện đủ, có chân trái.

const pointer = { isPrimary: true, button: 0, clientY: 10 };
// Giữa vùng nhìn, ngoài hai vùng autoscroll của dnd-kit.
const POINTER_X = VIEW_LEFT + 190;
const MAX_SCROLL = 2 * INSET + 10 * TAB - CLIENT_WIDTH;
const shield = () => document.querySelector('[data-tab-drag-shield]');
const tabNamed = (id: string) => screen.getByRole('tab', { name: new RegExp(`label-${id}$`) });

/** `scrollLeft` để cạnh trái của `t4` cách mép trái vùng nhìn `gap` px (âm = bị khuất). */
const scrolledSoThat = (gap: number) => INSET + 4 * TAB - gap;

const FINISHERS = [
  { name: 'the drop', finish: () => fireEvent.pointerUp(shield() as Element, { ...pointer, clientX: POINTER_X }) },
  { name: 'Escape', finish: () => fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' }) },
];
const [DROP] = FINISHERS;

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
  fireEvent.pointerUp(document, pointer);
  // dnd-kit gỡ bộ chặn click 50ms sau khi kết thúc kéo.
  await wait(100);
  motionState.reducedMotion = false;
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const userScroll = (viewport: HTMLElement, left: number) => {
  viewport.scrollLeft = left;
  fireEvent.scroll(viewport);
};

/** Bắt đầu kéo tab `id` (nhấn rồi đưa con trỏ tới giữa vùng nhìn), chưa thả. */
const startDrag = async (id: string) => {
  fireEvent.pointerDown(tabNamed(id), { ...pointer, clientX: POINTER_X + 10 });
  fireEvent.pointerMove(document, { ...pointer, clientX: POINTER_X });
  await wait(50);
  expect(shield()).toBeInTheDocument();
};

// Dải đang đứng yên với `t4` (đang chọn) hiện đủ, người dùng đang giữ kéo nó.
const dragSelectedTab = async () => {
  const view = renderStrip();
  await resizeContent(view.viewport);
  userScroll(view.viewport, scrolledSoThat(34));
  await wait(500);
  await startDrag('t4');
  return view;
};

// Đang kéo thì ô của tab đang chọn bị đẩy khuất bên trái 20px: kết thúc kéo phải tự kéo nó về.
const dragThenHideSelectedTab = async () => {
  const view = await dragSelectedTab();
  userScroll(view.viewport, scrolledSoThat(-20));
  await wait(500);
  expect(view.gap()).toBe(-20);
  return view;
};

/** Tab đang chọn hiện đủ và không bị CSS ẩn chân trái. */
const expectWholeWithFoot = (gap: number) => {
  expect(gap).toBeGreaterThan(2 * INSET);
  expect(gap).toBeLessThanOrEqual(CLIENT_WIDTH - TAB - INSET);
};

describe.each(FINISHERS)('scrolling by hand right after $name (S3, SQL, ERD tab strip)', ({ finish }) => {
  // Trackpad, bánh xe ngang: sự kiện `wheel` có `deltaX` rồi trình duyệt tự cuộn.
  it.each([
    { delay: 0, to: MAX_SCROLL },
    { delay: 0, to: 0 },
    { delay: 150, to: MAX_SCROLL },
    { delay: 280, to: 0 },
  ])('stays where a sideways wheel left it ($delay ms later, position $to)', async ({ delay, to }) => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(delay);

    fireEvent.wheel(viewport, { deltaX: to - viewport.scrollLeft });
    userScroll(viewport, to);
    await wait(1000);

    expect(shield()).not.toBeInTheDocument();
    expect(viewport.scrollLeft).toBe(to);
  });

  // Vuốt cảm ứng, cuộn giữa chuột: không có `wheel`, chỉ có `pointerdown` rồi `scrollLeft` đổi và sự kiện `scroll`.
  it.each([
    { delay: 20, to: MAX_SCROLL },
    { delay: 250, to: 0 },
    // Tab đang chọn chỉ bị cắt một phần.
    { delay: 20, to: scrolledSoThat(-60) },
  ])('stays where a scroll without a wheel event left it ($delay ms later, position $to)', async ({ delay, to }) => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(delay);

    fireEvent.pointerDown(viewport, { ...pointer, pointerType: 'touch', clientX: POINTER_X });
    userScroll(viewport, to);
    await wait(1000);

    expect(viewport.scrollLeft).toBe(to);
  });

  // Trackpad còn đà: cuộn từng bước nhỏ, kéo dài qua mốc hẹn giờ.
  it('lets a sideways scroll that goes on for half a second finish where the user sends it', async () => {
    const { viewport } = await dragSelectedTab();
    finish();

    for (let i = 0; i < 25; i += 1) {
      await wait(20);
      fireEvent.wheel(viewport, { deltaX: 10 });
      userScroll(viewport, viewport.scrollLeft + 10);
    }
    await wait(1000);

    expect(viewport.scrollLeft).toBe(scrolledSoThat(34) + 250);
  });
});

describe('scroll controls of the strip right after a drop', () => {
  const CONTROLS = [
    {
      control: 'the right arrow',
      use: () => fireEvent.click(screen.getByRole('button', { name: 'Scroll right' })),
      to: MAX_SCROLL,
    },
    {
      control: 'the left arrow',
      use: () => fireEvent.click(screen.getByRole('button', { name: 'Scroll left' })),
      to: 100,
    },
    {
      control: 'a vertical wheel to the right',
      use: (viewport: HTMLElement) => fireEvent.wheel(viewport, { deltaY: 300 }),
      to: MAX_SCROLL,
    },
    {
      control: 'a vertical wheel to the left',
      use: (viewport: HTMLElement) => fireEvent.wheel(viewport, { deltaY: -300 }),
      to: scrolledSoThat(34) - 300,
    },
  ];

  // Giảm chuyển động: các nút và bánh xe gán thẳng `scrollLeft`, không có vòng lặp nào ghi đè lại.
  describe.each([
    { motion: 'full', reducedMotion: false },
    { motion: 'reduced', reducedMotion: true },
  ])('with $motion motion', ({ reducedMotion }) => {
    it.each(CONTROLS)('keeps the position reached with $control', async ({ use, to }) => {
      motionState.reducedMotion = reducedMotion;
      const { viewport } = await dragSelectedTab();
      DROP.finish();
      // dnd-kit chặn click trong 50ms sau khi thả.
      await wait(100);

      use(viewport);
      await wait(1500);

      expect(viewport.scrollLeft).toBe(to);
    });
  });
});

describe.each(FINISHERS)('the selected tab is still brought back after $name', ({ finish }) => {
  it.each([
    { name: 'nothing else happens', act: () => {} },
    // Sự kiện `scroll` của bước autoscroll cuối tới trễ, sau khi đã thả: không phải người dùng cuộn.
    { name: 'a late scroll event arrives without any movement', act: (v: HTMLElement) => fireEvent.scroll(v) },
    { name: 'the wheel turns somewhere else', act: () => fireEvent.wheel(document.body, { deltaY: 100 }) },
  ])('when $name', async ({ act }) => {
    const { viewport, gap } = await dragThenHideSelectedTab();
    finish();
    await wait(20);

    act(viewport);
    await wait(1000);

    expectWholeWithFoot(gap());
  });

  it('when the user had only scrolled with the trackpad during the drag', async () => {
    const { viewport, gap } = await dragSelectedTab();
    fireEvent.wheel(viewport, { deltaX: 54 });
    userScroll(viewport, scrolledSoThat(-20));
    await wait(100);

    finish();
    await wait(1000);

    expectWholeWithFoot(gap());
  });

  it('when the user had scrolled by hand right after an earlier drag', async () => {
    const { viewport, gap } = await dragSelectedTab();
    finish();
    await wait(20);
    fireEvent.wheel(viewport, { deltaX: 200 });
    userScroll(viewport, MAX_SCROLL);
    await wait(1000);

    userScroll(viewport, scrolledSoThat(34));
    await wait(500);
    await startDrag('t4');
    userScroll(viewport, scrolledSoThat(-20));
    await wait(500);
    finish();
    await wait(1000);

    expectWholeWithFoot(gap());
  });
});

describe('other actions right after a drop (S3, SQL, ERD tab strip)', () => {
  it('does not move the strip under a new drag, and brings the tab back once that one ends', async () => {
    const { viewport, gap } = await dragThenHideSelectedTab();
    DROP.finish();
    await wait(100);
    const before = viewport.scrollLeft;

    await startDrag('t6');
    await wait(1000);
    expect(viewport.scrollLeft).toBe(before);

    userScroll(viewport, INSET + 6 * TAB + 20);
    await wait(500);
    DROP.finish();
    await wait(1000);

    expect(tabNamed('t6')).toHaveAttribute('aria-selected', 'true');
    expectWholeWithFoot(gap());
  });

  // Nhấn và giữ (chưa đi đủ 5px để thành kéo): dải dịch lúc này thì tab chạy khỏi con trỏ.
  it('does not move the strip while the pointer is pressed on a tab', async () => {
    const { viewport } = await dragThenHideSelectedTab();
    DROP.finish();
    await wait(100);
    const before = viewport.scrollLeft;

    fireEvent.pointerDown(tabNamed('t6'), { ...pointer, clientX: POINTER_X });
    await wait(1000);

    expect(viewport.scrollLeft).toBe(before);
  });

  it('shows another tab that the user clicks, whole and with its foot', async () => {
    const { gap } = await dragSelectedTab();
    DROP.finish();
    await wait(100);

    // `t7` đang bị cắt ở mép phải.
    fireEvent.click(tabNamed('t7'));
    await wait(1000);

    expect(tabNamed('t7')).toHaveAttribute('aria-selected', 'true');
    expectWholeWithFoot(gap());
  });

  it('shows a tab added meanwhile', async () => {
    const { gap } = await dragSelectedTab();
    DROP.finish();
    await wait(100);

    useStore.setState(s => ({ activeTab: 't10', tabList: { ...s.tabList, t10: {} } }));
    await wait(1000);

    expect(tabNamed('t10')).toHaveAttribute('aria-selected', 'true');
    expect(gap()).toBeGreaterThanOrEqual(0);
    expect(gap()).toBeLessThanOrEqual(CLIENT_WIDTH - TAB);
  });

  it('keeps the selected tab whole when a tab on its left is closed meanwhile', async () => {
    const { gap } = await dragSelectedTab();
    DROP.finish();
    await wait(100);

    useStore.getState().closeTab('t0');
    await wait(1000);

    expect(screen.queryByRole('tab', { name: /label-t0$/ })).not.toBeInTheDocument();
    expectWholeWithFoot(gap());
  });

  it('leaves nothing behind that still scrolls once the strip is gone', async () => {
    const { viewport } = await dragThenHideSelectedTab();
    DROP.finish();
    await wait(20);
    const before = viewport.scrollLeft;
    vi.mocked(HTMLElement.prototype.scrollIntoView).mockClear();

    cleanup();
    await wait(1000);

    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    expect(viewport.scrollLeft).toBe(before);
  });
});

// Đang kéo thì tab đang chọn bị đẩy tới cách mép trái `left` px; kết thúc kéo rồi nhả chuột.
const finishDragAt = async (finish: () => void, left: number) => {
  const view = await dragSelectedTab();
  userScroll(view.viewport, scrolledSoThat(left));
  await wait(500);
  expect(view.gap()).toBe(left);
  finish();
  // Escape: chuột còn đang giữ, người dùng nhả ra rồi mới làm việc khác.
  fireEvent.pointerUp(document, pointer);
  // Lớp xem trước của dnd-kit gỡ bằng một promise: chạy nó trong `act`.
  await wait(0);
  return view;
};

// Tab đang chọn còn chân trái bị CSS ẩn (cách mép không quá 2 lần đệm). Người dùng nhấn giữ một tab, sau đó mới có sự
// kiện không làm dải xê dịch: dải không được chạy khỏi con trỏ.
describe.each(FINISHERS)('pressing on a tab right after $name (S3, SQL, ERD tab strip)', ({ finish }) => {
  const slideEnds = async (viewport: HTMLElement) => {
    fireEvent.transitionEnd(viewport.firstElementChild?.children[6] as Element, { propertyName: 'transform' });
  };
  const lateScroll = async (viewport: HTMLElement) => {
    fireEvent.scroll(viewport);
  };

  it.each([
    { event: 'a tab finishes sliding', fire: slideEnds, left: 0 },
    { event: 'a tab finishes sliding', fire: slideEnds, left: 32 },
    { event: 'a scroll event arrives without movement', fire: lateScroll, left: 8 },
    { event: 'a scroll event arrives without movement', fire: lateScroll, left: 20 },
    { event: 'the tab row is measured again', fire: resizeContent, left: 20 },
  ])('keeps the strip still when $event ($left px from the edge)', async ({ fire, left }) => {
    const { viewport, gap } = await finishDragAt(finish, left);
    await wait(50);
    fireEvent.pointerDown(tabNamed('t6'), { ...pointer, clientX: POINTER_X });
    await wait(100);

    await fire(viewport);
    await wait(1000);

    expect(viewport.scrollLeft).toBe(scrolledSoThat(left));
    expect(gap()).toBe(left);
  });

  // Máy chậm: phần cuộn dư tới sau lượt đưa tab về đầu tiên (400ms), rồi người dùng mới nhấn giữ một tab.
  it.each(
    [
      { event: 'a tab finishes sliding', fire: slideEnds },
      { event: 'a scroll event arrives without movement', fire: lateScroll },
      { event: 'the tab row is measured again', fire: resizeContent },
    ].flatMap(c => [-78, 0, 20].map(left => ({ ...c, left })))
  )('keeps the strip still when pressed after a late leftover step and $event ($left px)', async ({ fire, left }) => {
    const { viewport } = await finishDragAt(finish, 34);
    await wait(400);
    userScroll(viewport, scrolledSoThat(left));
    await wait(200);
    fireEvent.pointerDown(tabNamed('t6'), { ...pointer, clientX: POINTER_X });
    await wait(100);

    await fire(viewport);
    await wait(1000);

    expect(viewport.scrollLeft).toBe(scrolledSoThat(left));
  });
});

describe.each(FINISHERS)('closing a tab on the left right after $name (S3, SQL, ERD tab strip)', ({ finish }) => {
  // Bấm nút đóng tab đầu dải (nhấn, nhả, click) rồi chạy hết animation thoát.
  const closeFirstTab = async (viewport: HTMLElement) => {
    layout.closing = { index: 0, width: TAB };
    const button = within(tabNamed('t0')).getByRole('button', { hidden: true });
    fireEvent.pointerDown(button, pointer);
    fireEvent.pointerUp(button, pointer);
    await act(async () => {
      fireEvent.click(button);
    });
    for (const width of [TAB / 2, 0]) {
      layout.closing = { index: 0, width };
      await resizeContent(viewport);
    }
    await wait(1000);
    expect(screen.queryByRole('tab', { name: /label-t0$/ })).not.toBeInTheDocument();
    expect(tabNamed('t4')).toHaveAttribute('aria-selected', 'true');
  };

  // 100ms: còn trong khoảng chờ sau thả/Escape; 600ms: đã hết khoảng chờ (đối chứng).
  describe.each([{ delay: 100 }, { delay: 600 }])('$delay ms later', ({ delay }) => {
    it.each([8, 20, 32])(
      'gives the selected tab its foot back when closing leaves it %i px from the edge',
      async left => {
        const { viewport, gap } = await finishDragAt(finish, TAB + left);
        await wait(delay);

        await closeFirstTab(viewport);

        expect(gap()).toBeGreaterThan(2 * INSET);
        expect(gap()).toBeLessThanOrEqual(40);
      }
    );

    it('leaves the strip alone when closing leaves the selected tab 40 px from the edge', async () => {
      const { viewport, gap } = await finishDragAt(finish, TAB + 40);
      await wait(delay);

      await closeFirstTab(viewport);

      expect(gap()).toBe(40);
      expect(viewport.scrollLeft).toBe(scrolledSoThat(TAB + 40));
    });
  });
});

// Trình duyệt còn áp nốt phần cuộn của autoscroll vài ms sau khi thả / Escape: chỉ `scrollLeft` đổi và có sự kiện
// `scroll`, không có thao tác nào của người dùng.
type Autoscroll = {
  name: string;
  /** Các vị trí dải tự cuộn qua trong lúc kéo (dải đứng ở 382 khi bắt đầu kéo). */
  during: number[];
  /** Phần cuộn còn lại: `[ms sau bước trước, vị trí]`. */
  after: [number, number][];
};

const finishWhileAutoscrolling = async (finish: () => void, { during, after }: Autoscroll) => {
  const view = await dragSelectedTab();
  for (const left of during) {
    userScroll(view.viewport, left);
    await wait(5);
  }
  finish();
  // Escape: chuột còn đang giữ, người dùng nhả ra.
  fireEvent.pointerUp(document, pointer);
  for (const [ms, left] of after) {
    await wait(ms);
    userScroll(view.viewport, left);
  }
  return view;
};

const RIGHT_STEP: Autoscroll = { name: '', during: [410, 436], after: [[5, 494]] };

describe.each(FINISHERS)('the autoscroll still moves the strip just after $name (S3, SQL, ERD)', ({ finish }) => {
  it.each<Autoscroll>([
    // Đang tự cuộn sang phải: tab đang chọn khuất bên trái.
    { ...RIGHT_STEP, name: 'rightwards, one step 5 ms later' },
    { name: 'rightwards, one step 17 ms later', during: [410, 436], after: [[17, 494]] },
    { name: 'rightwards, one step 30 ms later', during: [410, 436], after: [[30, 494]] },
    { name: 'rightwards, one step 100 ms later', during: [410, 436], after: [[100, 494]] },
    {
      name: 'rightwards, several steps',
      during: [410, 436],
      after: [
        [5, 450],
        [5, 464],
        [7, 478],
        [13, 494],
      ],
    },
    { name: 'rightwards, to the very end of the strip', during: [500, 600], after: [[17, MAX_SCROLL]] },
    { name: 'rightwards, the tab still whole when released', during: [340, 382], after: [[17, 440]] },
    // Đang tự cuộn sang trái: tab đang chọn khuất bên phải.
    { name: 'leftwards, the last 16 px', during: [60, 16], after: [[5, 0]] },
    { name: 'leftwards, one step 17 ms later', during: [130, 100], after: [[17, 42]] },
    {
      name: 'leftwards, several steps',
      during: [130, 100],
      after: [
        [5, 80],
        [10, 60],
        [15, 42],
      ],
    },
    { name: 'leftwards, the tab still whole when released', during: [200, 150], after: [[17, 92]] },
  ])('brings the selected tab back, whole and with its foot ($name)', async autoscroll => {
    const { gap } = await finishWhileAutoscrolling(finish, autoscroll);

    await wait(1000);

    expect(shield()).not.toBeInTheDocument();
    expectWholeWithFoot(gap());
  });

  it('brings the tab back when the mouse only moves over the strip and is released on a tab', async () => {
    const { gap } = await finishWhileAutoscrolling(finish, RIGHT_STEP);

    await wait(20);
    fireEvent.pointerMove(tabNamed('t7'), { ...pointer, clientX: POINTER_X + 20 });
    fireEvent.pointerUp(tabNamed('t7'), { ...pointer, clientX: POINTER_X + 20 });
    await wait(1000);

    expectWholeWithFoot(gap());
  });

  it('stays where the user sends it with the trackpad after the leftover steps', async () => {
    const { viewport } = await finishWhileAutoscrolling(finish, RIGHT_STEP);

    await wait(15);
    fireEvent.wheel(viewport, { deltaX: -394 });
    userScroll(viewport, 100);
    await wait(1000);

    expect(viewport.scrollLeft).toBe(100);
  });

  it('does not move the strip once a tab is pressed after the leftover steps', async () => {
    const { viewport } = await finishWhileAutoscrolling(finish, RIGHT_STEP);
    await wait(100);
    const before = viewport.scrollLeft;

    fireEvent.pointerDown(tabNamed('t6'), { ...pointer, clientX: POINTER_X });
    await wait(1000);

    expect(viewport.scrollLeft).toBe(before);
  });

  // Máy chậm: phần cuộn dư tới muộn hơn lượt đưa tab về đầu tiên.
  it.each<Autoscroll>([
    { name: 'rightwards, 310 ms later', during: [410, 436], after: [[310, 494]] },
    { name: 'rightwards, 400 ms later', during: [410, 436], after: [[400, 494]] },
    { name: 'rightwards, 600 ms later', during: [410, 436], after: [[600, 494]] },
    { name: 'rightwards, 900 ms later', during: [410, 436], after: [[900, 494]] },
    {
      name: 'rightwards, steps on both sides of 300 ms',
      during: [410, 436],
      after: [
        [5, 450],
        [400, 494],
      ],
    },
    { name: 'leftwards, 400 ms later', during: [130, 100], after: [[400, 0]] },
    { name: 'leftwards, 900 ms later', during: [130, 100], after: [[900, 0]] },
    { name: 'only the foot hidden, 600 ms later', during: [340, 382], after: [[600, scrolledSoThat(20)]] },
  ])('brings the selected tab back after a late leftover step ($name)', async autoscroll => {
    const { gap } = await finishWhileAutoscrolling(finish, autoscroll);

    await wait(1500);

    expectWholeWithFoot(gap());
  });

  // Đối chứng của các bước cuộn dư ở trên: cùng thời điểm, nhưng có thao tác người dùng đi trước.
  describe.each([
    {
      input: 'a touch swipe',
      start: () => fireEvent.pointerDown(tabNamed('t6'), { ...pointer, pointerType: 'touch', clientX: POINTER_X }),
    },
    {
      input: 'a middle button press',
      start: () => fireEvent.pointerDown(tabNamed('t6'), { ...pointer, button: 1, clientX: POINTER_X }),
    },
    { input: 'a key press on a tab', start: () => fireEvent.keyDown(tabNamed('t6'), { key: 'Tab', code: 'Tab' }) },
  ])('when the user scrolls with $input', ({ start }) => {
    it.each([0, MAX_SCROLL])('stays at %i', async to => {
      const { viewport } = await finishWhileAutoscrolling(finish, { name: '', during: [410, 436], after: [] });
      await wait(5);

      start();
      userScroll(viewport, to);
      await wait(1000);

      expect(viewport.scrollLeft).toBe(to);
    });
  });
});

// Dải đã được đưa về một lần (300ms) và còn một lượt đề phòng cuộn dư (1000ms): người dùng đã đụng tới dải trong
// khoảng đó thì lượt sau không được kéo dải về.
describe.each(FINISHERS)('the user takes over between 300 and 1000 ms after $name (S3, SQL, ERD)', ({ finish }) => {
  const scrollWith = (start: (viewport: HTMLElement) => unknown) => (viewport: HTMLElement, to: number) => {
    start(viewport);
    userScroll(viewport, to);
  };
  const INPUTS = [
    {
      input: 'a sideways wheel',
      scroll: scrollWith(v => fireEvent.wheel(v, { deltaX: 100 })),
    },
    {
      input: 'a touch swipe',
      scroll: scrollWith(v => fireEvent.pointerDown(v, { ...pointer, pointerType: 'touch', clientX: POINTER_X })),
    },
    {
      input: 'a middle button press',
      scroll: scrollWith(() => fireEvent.pointerDown(tabNamed('t6'), { ...pointer, button: 1, clientX: POINTER_X })),
    },
    {
      input: 'a key press on a tab',
      scroll: scrollWith(() => fireEvent.keyDown(tabNamed('t6'), { key: 'Tab', code: 'Tab' })),
    },
  ];

  describe.each(INPUTS)('with $input', ({ scroll }) => {
    it.each([
      { delay: 350, to: MAX_SCROLL },
      { delay: 650, to: 0 },
      { delay: 950, to: MAX_SCROLL },
    ])('stays where the user scrolled ($delay ms later, position $to)', async ({ delay, to }) => {
      const { viewport } = await dragSelectedTab();
      finish();
      await wait(delay);

      scroll(viewport, to);
      await wait(1500);

      expect(viewport.scrollLeft).toBe(to);
    });
  });

  it.each([
    {
      control: 'the right arrow',
      to: MAX_SCROLL,
      use: () => fireEvent.click(screen.getByRole('button', { name: 'Scroll right' })),
    },
    {
      control: 'the left arrow',
      to: 100,
      use: () => fireEvent.click(screen.getByRole('button', { name: 'Scroll left' })),
    },
    { control: 'a vertical wheel', to: MAX_SCROLL, use: (v: HTMLElement) => fireEvent.wheel(v, { deltaY: 300 }) },
  ])('keeps the position reached with $control 650 ms later', async ({ use, to }) => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(650);

    use(viewport);
    await wait(1500);

    expect(viewport.scrollLeft).toBe(to);
  });

  it('lets a sideways scroll that runs past the second pass finish where the user sends it', async () => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(700);

    for (let i = 0; i < 25; i += 1) {
      await wait(20);
      fireEvent.wheel(viewport, { deltaX: 10 });
      userScroll(viewport, viewport.scrollLeft + 10);
    }
    await wait(1500);

    expect(viewport.scrollLeft).toBe(scrolledSoThat(34) + 250);
  });
});

// Ngay sau khi kết thúc kéo, ảnh kéo (con của `body`, nằm ngoài dải) còn bay về chỗ trong 150ms và con trỏ đang ở trên
// nó. jsdom không xác định phần tử dưới con trỏ và không tự cuộn, nên mô phỏng như trình duyệt: ảnh kéo nhận sự kiện
// trừ khi nó để chuột xuyên qua (khi đó tab bên dưới nhận); chỉ sự kiện rơi vào trong dải mới cuộn ngang được dải.
const dragPicture = () => document.querySelector<HTMLElement>('[data-tab-drag-picture] [data-active]');

const letsPointerThrough = (element: HTMLElement) => {
  for (let el: HTMLElement | null = element; el; el = el.parentElement) {
    if (el.style.pointerEvents) return el.style.pointerEvents === 'none';
    if (getComputedStyle(el).pointerEvents === 'none') return true;
  }
  return false;
};

const wheelOverDragPicture = (viewport: HTMLElement, delta: { deltaX?: number; deltaY?: number }) => {
  const picture = dragPicture();
  // Ảnh kéo phải còn trên màn hình, nếu không thì ca test không kiểm được gì.
  expect(picture).toBeInTheDocument();
  // Đang kéo thì dưới ảnh kéo là lớp chắn chuột, kéo xong thì là tab của dải.
  const below = shield() ?? tabNamed('t6');
  const target = letsPointerThrough(picture as HTMLElement) ? below : (picture as HTMLElement);
  const notPrevented = fireEvent.wheel(target, delta);
  if (notPrevented && delta.deltaX && viewport.contains(target)) {
    userScroll(viewport, viewport.scrollLeft + delta.deltaX);
  }
};

// jsdom không có Web Animations và trả `transform` tính được nguyên dạng `translate3d` thay vì `matrix`, nên dnd-kit bỏ
// qua chuyển động bay về và gỡ ảnh kéo ngay. Giả lập hai thứ đó để ảnh còn trên màn hình đúng như trong trình duyệt.
const letDragPictureFlyBack = () => {
  const realStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = realStyle(element, pseudo);
    if (!element.parentElement?.hasAttribute('data-tab-drag-picture')) return style;
    return new Proxy(style, {
      get: (target, key) => {
        if (key === 'transform') return 'matrix(1, 0, 0, 1, 0, 0)';
        const value = target[key as keyof CSSStyleDeclaration];
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  });
  Element.prototype.animate = ((_keyframes: unknown, options: { duration: number }) => {
    const animation: { onfinish: null | (() => void) } = { onfinish: null };
    setTimeout(() => animation.onfinish?.(), options.duration);
    return animation;
  }) as unknown as Element['animate'];
};

describe.each(FINISHERS)('the wheel over the drag picture flying back after $name (S3, SQL, ERD)', ({ finish }) => {
  beforeEach(letDragPictureFlyBack);
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate');
  });

  it.each([
    { delay: 0, to: MAX_SCROLL },
    { delay: 20, to: 0 },
    { delay: 50, to: MAX_SCROLL },
  ])('scrolls the strip sideways and leaves it there ($delay ms later, position $to)', async ({ delay, to }) => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(delay);

    wheelOverDragPicture(viewport, { deltaX: to - viewport.scrollLeft });
    await wait(2000);

    expect(dragPicture()).not.toBeInTheDocument();
    expect(viewport.scrollLeft).toBe(to);
  });

  // Đối chứng: lăn dọc trên ảnh kéo vẫn cuộn dải như trước.
  it('still scrolls the strip with a vertical wheel', async () => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(20);

    wheelOverDragPicture(viewport, { deltaY: 300 });
    await wait(2000);

    expect(viewport.scrollLeft).toBe(MAX_SCROLL);
  });
});

it('still scrolls the strip with a vertical wheel over the drag picture while a tab is dragged', async () => {
  const { viewport } = await dragSelectedTab();

  wheelOverDragPicture(viewport, { deltaY: 300 });
  await wait(1000);

  expect(viewport.scrollLeft).toBe(MAX_SCROLL);
});

// Tab (Shift+Tab) từ ngoài vào dải: trình duyệt tự cuộn tới tab nhận focus, `keydown` nằm ngoài dải.
describe.each(FINISHERS)('focus moving into the strip from outside right after $name (S3, SQL, ERD)', ({ finish }) => {
  it.each([
    { delay: 50, id: 't8', to: 516 },
    { delay: 250, id: 't0', to: 0 },
    { delay: 400, id: 't8', to: 516 },
    { delay: 900, id: 't0', to: 0 },
  ])('stays where the browser scrolled to show $id ($delay ms later)', async ({ delay, id, to }) => {
    const { viewport } = await dragSelectedTab();
    finish();
    await wait(delay);

    act(() => tabNamed(id).focus());
    userScroll(viewport, to);
    await wait(1500);

    expect(tabNamed(id)).toHaveFocus();
    expect(viewport.scrollLeft).toBe(to);
  });
});
