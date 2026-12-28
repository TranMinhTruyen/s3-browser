import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TabFrame from '@/components/tabs/TabFrame';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded, styleRules } from '@/test/_helpers/styleRules';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
// Chỉ đo bố cục ngang của dải: không cần kéo thả thật.
vi.mock('@dnd-kit/sortable', async importOriginal => ({
  ...(await importOriginal<typeof import('@dnd-kit/sortable')>()),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => {},
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

// Cỡ ô chân cong (--chrome-foot) và khe (--ds-tab-gap) ở ba cỡ giao diện, tính từ design.css và chromeTab.module.css.
const SIZES = [
  { size: 'Small', foot: 15, gap: 4 },
  { size: 'Medium', foot: 16, gap: 4 },
  { size: 'Large', foot: 18, gap: 5 },
];
type Size = (typeof SIZES)[number];

const TABS = ['a', 'b', 'c'];
const getTabIds = () => TABS;
const renderLabel = (id: string) => <span>label {id}</span>;

function renderFrame(activeTab = 'c') {
  renderWithProviders(
    <TabFrame
      tabIds={TABS}
      activeTab={activeTab}
      closable
      renderLabel={renderLabel}
      getTabIds={getTabIds}
      onChangeTab={vi.fn()}
      addTab={vi.fn()}
      closeTab={vi.fn()}
      moveTab={vi.fn()}
    />
  );
  const list = screen.getByRole('tablist');
  const scroller = list.firstElementChild as HTMLElement;
  const row = scroller.firstElementChild as HTMLElement;
  const tabs = screen.getAllByRole('tab');
  return { list, scroller, row, first: tabs[0] as HTMLElement, last: tabs[tabs.length - 1] as HTMLElement };
}

/**
 * jsdom không tính layout: cho khung cuộn hẹp hơn hàng tab rồi để TabScroller đo lại và hiện hai mũi tên. Tab đang chọn
 * được đặt cách mép trái 200px: để mọi rect bằng 0 thì TabScroller tưởng tab sát mép và hẹn cuộn lại giữ chân, lượt
 * cuộn đó đè lên vị trí test đặt sau, tuỳ máy nhanh chậm.
 */
async function overflow(scroller: HTMLElement) {
  const selected = scroller.querySelector('[data-active]') as HTMLElement;
  selected.getBoundingClientRect = () => ({ left: 200, width: 100 }) as DOMRect;
  Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 800 });
  Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 300 });
  fireEvent.scroll(scroller);
  await screen.findByRole('button', { name: 'Scroll left' });
}

/**
 * Cuộn tới vị trí lớn nhất. `writable`: TabScroller tự ghi `scrollLeft` khi nó chỉnh vị trí dải.
 */
function putAtEnd(scroller: HTMLElement) {
  Object.defineProperty(scroller, 'scrollLeft', { configurable: true, writable: true, value: 500 });
  fireEvent.scroll(scroller);
}

/** Đổi một giá trị CSS (var, calc, round, max, min, px) thành số px. */
function px(value: string, element: Element, size: Size): number {
  let text = value.trim();
  if (!text || text === 'auto') return 0;
  for (let start = text.lastIndexOf('var('); start >= 0; start = text.lastIndexOf('var(')) {
    let depth = 0;
    let end = start + 3;
    for (; end < text.length; end++) {
      if (text[end] === '(') depth++;
      else if (text[end] === ')' && --depth === 0) break;
    }
    const [name = '', ...fallback] = text.slice(start + 4, end).split(',');
    text = `${text.slice(0, start)}(${variable(name.trim(), fallback.join(','), element, size)})${text.slice(end + 1)}`;
  }
  const source = text
    .replace(/round\(\s*nearest\s*,/g, 'round(')
    .replace(/calc\(/g, '(')
    .replace(/\b(max|min)\(/g, 'Math.$1(')
    .replace(/px\b/g, '');
  const round = (n: number, step: number) => Math.round(n / step) * step;
  const result = Number(new Function('round', `return ${source};`)(round));
  if (Number.isNaN(result)) throw new Error(`Cannot evaluate CSS value: ${value}`);
  return result;
}

function variable(name: string, fallback: string, element: Element, size: Size): number {
  if (name === '--chrome-foot') return size.foot;
  if (name === '--ds-tab-gap') return size.gap;
  for (let el: Element | null = element; el; el = el.parentElement) {
    const value = (el as HTMLElement).style.getPropertyValue(name) || cascaded(el, name);
    if (value) return px(value, el, size);
  }
  return px(fallback, element, size);
}

/** Tách giá trị shorthand theo khoảng trắng ở ngoài ngoặc. */
function parts(value: string) {
  const out: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value.trim()) {
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === ' ' && depth === 0) {
      if (current) out.push(current);
      current = '';
    } else current += char;
  }
  return current ? [...out, current] : out;
}

/** Margin hoặc padding một bên mà phần tử nhận (inline, rồi stylesheet theo độ ưu tiên), kể cả khai báo gộp. */
function box(element: HTMLElement, property: 'margin' | 'padding', side: 'left' | 'right', size: Size): number {
  const logical = side === 'left' ? 'start' : 'end';
  const read = (style: CSSStyleDeclaration) => {
    const long =
      style.getPropertyValue(`${property}-${side}`) || style.getPropertyValue(`${property}-inline-${logical}`);
    if (long) return long;
    const inline = parts(style.getPropertyValue(`${property}-inline`));
    if (inline.length) return inline[side === 'left' ? 0 : inline.length - 1] as string;
    const [top, right = top, , left = right] = parts(style.getPropertyValue(property));
    return (side === 'left' ? left : right) ?? '';
  };

  let value = read(element.style);
  if (!value) {
    let best = -1;
    for (const rule of styleRules(() => true)) {
      const declaredValue = read(rule.style);
      if (!declaredValue) continue;
      for (const selector of rule.selectorText.split(',').map(s => s.trim())) {
        const weight = selector.match(/\.[\w-]+|\[[^\]]*\]|:(?!not\(|where\()[\w-]+/g)?.length ?? 0;
        let matched = false;
        try {
          matched = !selector.includes('::') && element.matches(selector);
        } catch {
          // Selector toàn cục jsdom không hiểu: coi là không khớp.
        }
        if (matched && weight >= best) {
          best = weight;
          value = declaredValue;
        }
      }
    }
  }
  return px(value, element, size);
}

/** Các phần tử từ `element` lên tới trước `ancestor`. */
function upTo(element: HTMLElement, ancestor: HTMLElement) {
  const out: HTMLElement[] = [];
  for (let el: HTMLElement | null = element; el && el !== ancestor; el = el.parentElement) out.push(el);
  return out;
}

type Frame = ReturnType<typeof renderFrame>;

/** Từ mép phải tab cuối tới mép phải khung cuộn (chưa tính margin của khung). */
const insideEnd = ({ last, row, scroller }: Frame, size: Size) =>
  upTo(last, row).reduce((sum, el) => sum + box(el, 'margin', 'right', size), 0) +
  box(row, 'padding', 'right', size) +
  box(row, 'margin', 'right', size) +
  box(scroller, 'padding', 'right', size);

const before = (button: HTMLElement, list: HTMLElement, size: Size) =>
  upTo(button, list).reduce((sum, el) => sum + box(el, 'margin', 'left', size), 0);

const columnGap = (list: HTMLElement, size: Size) =>
  px(list.style.columnGap || list.style.gap || cascaded(list, 'column-gap', 'gap'), list, size);

/** Khoảng trống thấy được giữa mép phải tab cuối và mép trái của nút đứng ngay sau khung cuộn. */
const gapAfterLastTab = (frame: Frame, button: HTMLElement, size: Size) =>
  insideEnd(frame, size) +
  box(frame.scroller, 'margin', 'right', size) +
  columnGap(frame.list, size) +
  before(button, frame.list, size);

const button = (name: string) => screen.getByRole('button', { name });

describe('SP-22 UI-18: the space after the last tab is just enough for its curved foot', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /** Cuộn tới cuối dải (mũi tên phải khoá): chỗ tab cuối đứng cạnh nút "<". */
  async function scrollToEnd(scroller: HTMLElement) {
    await overflow(scroller);
    putAtEnd(scroller);
    await waitFor(() => expect(button('Scroll right')).toBeDisabled());
  }

  // SP-22 ND7 (người dùng yêu cầu): tràn hay không, nút đứng sau tab cuối cũng cách nó đúng khe giữa hai tab.
  it.each(SIZES)('$size, tabs overflow: the "<" button is one tab gap after the last tab', async size => {
    const frame = renderFrame();
    await scrollToEnd(frame.scroller);

    expect(gapAfterLastTab(frame, button('Scroll left'), size)).toBe(size.gap);
  });

  // SP-22 ND7: thu khe lại không được cắt chân phải. Ô chân rộng `foot` đè lên cột viền 1px của tab nên thò ra ngoài
  // hộp tab `foot - 1`.
  it.each(SIZES)('$size, end of an overflowing strip: the right foot of the last tab is not cut', async size => {
    const frame = renderFrame();
    await scrollToEnd(frame.scroller);
    const cut =
      px(cascaded(frame.scroller, '--chrome-clip-end') || '1px', frame.scroller, size) +
      px(cascaded(frame.scroller, '--chrome-clip-gap') || '0px', frame.scroller, size);

    expect(insideEnd(frame, size) - cut).toBeGreaterThanOrEqual(size.foot - 1);
  });

  // SP-22 F2 ND4 (người dùng yêu cầu): "+" cách tab cuối bằng khe giữa hai tab; chân cong nằm thấp hơn nút.
  it.each(SIZES)('$size, no overflow: the + button is one tab gap after the last tab', size => {
    const frame = renderFrame();
    expect(screen.queryByRole('button', { name: 'Scroll left' })).not.toBeInTheDocument();

    expect(gapAfterLastTab(frame, button('Add tab'), size)).toBe(size.gap);
  });

  // SP-22 F2 ND3: tab bị cắt không dính nút cuộn; ở cuối dải không cắt lấn vào chân phải của tab cuối.
  it.each(SIZES)('$size: a tab cut on the right stays one tab gap away from the "<" button', async size => {
    const frame = renderFrame();
    await overflow(frame.scroller);
    const cut = () =>
      px(cascaded(frame.scroller, '--chrome-clip-end') || '1px', frame.scroller, size) +
      px(cascaded(frame.scroller, '--chrome-clip-gap') || '0px', frame.scroller, size);
    const space = () =>
      cut() +
      box(frame.scroller, 'margin', 'right', size) +
      columnGap(frame.list, size) +
      before(button('Scroll left'), frame.list, size);

    expect(space()).toBeGreaterThanOrEqual(size.gap);

    putAtEnd(frame.scroller);
    await waitFor(() => expect(button('Scroll right')).toBeDisabled());
    expect(cut()).toBe(0);
  });

  it.each(SIZES)('$size: the scrolling frame does not cut the right foot of the last tab', async size => {
    const frame = renderFrame();
    // Phần đáy (chỗ chân cong) của khung bị cắt vào `--chrome-clip-end`, chưa khai thì 1px.
    const room = () =>
      insideEnd(frame, size) - px(cascaded(frame.scroller, '--chrome-clip-end') || '1px', frame.scroller, size);

    expect(room()).toBeGreaterThanOrEqual(size.foot - 1);
    await overflow(frame.scroller);
    expect(room()).toBeGreaterThanOrEqual(size.foot - 1);
  });

  it.each(SIZES)('$size: the first tab still starts at the left edge of the strip', async size => {
    const frame = renderFrame('a');
    const start = () =>
      box(frame.scroller, 'margin', 'left', size) +
      box(frame.scroller, 'padding', 'left', size) +
      box(frame.row, 'margin', 'left', size) +
      box(frame.row, 'padding', 'left', size) +
      upTo(frame.first, frame.row).reduce((sum, el) => sum + box(el, 'margin', 'left', size), 0);

    expect(start()).toBe(0);
    await overflow(frame.scroller);
    expect(start()).toBe(0);
  });

  it.each(SIZES)('$size: the two arrows and the + button keep the tab gap between each other', async size => {
    const frame = renderFrame();
    await overflow(frame.scroller);

    for (const name of ['Scroll right', 'Add tab']) {
      expect(columnGap(frame.list, size) + before(button(name), frame.list, size), name).toBe(size.gap);
    }
  });
});
