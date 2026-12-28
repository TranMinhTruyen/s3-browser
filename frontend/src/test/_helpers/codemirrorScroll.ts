import type { EditorView } from '@codemirror/view';
import { vi } from 'vitest';

/** Chiều cao và rộng khung cuộn của editor giả; khớp trace đo trên app (max 7288 với 400 dòng cỡ 14). */
const VIEWPORT_HEIGHT = 560;
const VIEWPORT_WIDTH = 800;
/** Cỡ chữ khi chưa đặt biến CSS: `--mantine-font-size-sm` theo `data-ui-size` (design.css). */
const DEFAULT_PX: Record<string, number> = { small: 12, medium: 14, large: 17 };

export const lineHeight = () => {
  const { style, dataset } = document.documentElement;
  const chosen = parseFloat(style.getPropertyValue('--sql-editor-font-size'));
  return (chosen || DEFAULT_PX[dataset.uiSize ?? 'medium']) * 1.4;
};

const isHidden = (element: Element) => element.closest('[data-hidden="true"]') !== null;
const isScroller = (element: Element) => element.classList.contains('cm-scroller');

/** Khung có kích thước như trên app: khung cuộn, `.cm-editor` và các thẻ bao editor (trừ `<body>`, `<html>`). */
const isFrame = (element: Element) =>
  isScroller(element) ||
  element.classList.contains('cm-editor') ||
  (element !== document.body && element !== document.documentElement && !!element.querySelector('.cm-editor'));

const hasSize = (element: Element) => isFrame(element) && !isHidden(element);

const contentOf = (element: Element) =>
  element.closest('.cm-editor')?.querySelector<HTMLElement>('.cm-content') as HTMLElement;

const padding = (content: Element) => parseInt(getComputedStyle(content).paddingTop, 10) || 0;

/** Dòng cao theo cỡ chữ hiện tại; khoảng đệm của dòng chưa dựng giữ chiều cao CodeMirror đã ghi. */
const blockHeight = (block: Element) => {
  if (block.classList.contains('cm-line')) return lineHeight();
  return parseFloat((block as HTMLElement).style.height) || 0;
};

const contentHeight = (content: Element) =>
  Array.from(content.children).reduce((sum, block) => sum + blockHeight(block), 2 * padding(content));

const maxScroll = (scroller: Element) => Math.max(0, contentHeight(contentOf(scroller)) - VIEWPORT_HEIGHT);

const positions = new WeakMap<Element, number>();

/** Trình duyệt kẹp vị trí cuộn về [0, max] mỗi khi bố trí lại, và phát `scroll` khi vị trí đổi. */
function moveTo(scroller: Element, top: number) {
  const next = Math.min(maxScroll(scroller), Math.max(0, top));
  const previous = positions.get(scroller) ?? 0;
  positions.set(scroller, next);
  if (next !== previous) setTimeout(() => scroller.dispatchEvent(new Event('scroll')), 0);
}

/** Phần tử ẩn (`display: none`) đọc `scrollTop` 0 nhưng giữ vị trí px cũ tới lúc hiện lại. */
function readScrollTop(scroller: Element) {
  if (isHidden(scroller)) return 0;
  moveTo(scroller, positions.get(scroller) ?? 0);
  return positions.get(scroller) as number;
}

const rect = (top: number, width: number, height: number) =>
  ({ x: 0, y: top, top, left: 0, right: width, bottom: top + height, width, height, toJSON: () => ({}) }) as DOMRect;

function elementRect(element: Element): DOMRect {
  if (isHidden(element)) return rect(0, 0, 0);
  if (isFrame(element)) return rect(0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
  if (!element.closest('.cm-editor')) return rect(0, 0, 0);
  const content = contentOf(element);
  const contentTop = -readScrollTop(content.parentElement as Element);
  if (element === content) return rect(contentTop, VIEWPORT_WIDTH, contentHeight(content));
  if (element.parentElement !== content) return rect(0, 0, 0);
  let top = contentTop + padding(content);
  for (let block = content.firstElementChild; block && block !== element; block = block.nextElementSibling) {
    top += blockHeight(block);
  }
  return rect(top, VIEWPORT_WIDTH, blockHeight(element));
}

function rangeRects(range: Range): DOMRect[] {
  const node = range.startContainer;
  const line = (node instanceof Element ? node : node.parentElement)?.closest('.cm-line');
  if (!line || isHidden(line)) return [];
  const height = lineHeight();
  return [rect(elementRect(line).top + height * 0.1, (range.endOffset - range.startOffset) * 7, height * 0.8)];
}

type Watcher = { notify: (target: Element) => void; targets: Set<Element> };
const watchers = new Set<Watcher>();

function fakeObserver(entry: (target: Element) => object) {
  return class {
    private watcher: Watcher;
    constructor(callback: (entries: object[], observer: unknown) => void) {
      this.watcher = { targets: new Set(), notify: target => callback([entry(target)], this) };
    }
    observe(target: Element) {
      this.watcher.targets.add(target);
      watchers.add(this.watcher);
      setTimeout(() => this.watcher.targets.has(target) && this.watcher.notify(target), 0);
    }
    unobserve(target: Element) {
      this.watcher.targets.delete(target);
    }
    disconnect() {
      this.watcher.targets.clear();
      watchers.delete(this.watcher);
    }
  };
}

const intersects = (target: Element) => {
  const box = elementRect(target);
  return box.height > 0 && box.bottom > 0 && box.top < VIEWPORT_HEIGHT;
};

/**
 * jsdom không có layout: giả khung cuộn 560px của CodeMirror với đúng cách trình duyệt kẹp `scrollTop`, ẩn/hiện và
 * phát sự kiện của ResizeObserver/IntersectionObserver. Gọi trong `beforeEach`; gỡ bằng `vi.restoreAllMocks()` và
 * `vi.unstubAllGlobals()`.
 */
export function fakeScrollLayout() {
  watchers.clear();
  const proto = Element.prototype;
  vi.spyOn(proto, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return elementRect(this);
  });
  vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
    return rangeRects(this) as unknown as DOMRectList;
  });
  vi.spyOn(proto, 'clientHeight', 'get').mockImplementation(function (this: Element) {
    return hasSize(this) ? VIEWPORT_HEIGHT : 0;
  });
  vi.spyOn(proto, 'clientWidth', 'get').mockImplementation(function (this: Element) {
    return hasSize(this) ? VIEWPORT_WIDTH : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return hasSize(this) ? VIEWPORT_HEIGHT : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return hasSize(this) ? VIEWPORT_WIDTH : 0;
  });
  vi.spyOn(proto, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    if (!isScroller(this) || isHidden(this)) return 0;
    return Math.max(VIEWPORT_HEIGHT, contentHeight(contentOf(this)));
  });
  vi.spyOn(proto, 'scrollTop', 'get').mockImplementation(function (this: Element) {
    return isScroller(this) ? readScrollTop(this) : 0;
  });
  vi.spyOn(proto, 'scrollTop', 'set').mockImplementation(function (this: Element, top: number) {
    if (isScroller(this) && !isHidden(this)) moveTo(this, top);
  });
  vi.stubGlobal(
    'ResizeObserver',
    fakeObserver(target => ({ target, contentRect: elementRect(target) }))
  );
  vi.stubGlobal(
    'IntersectionObserver',
    fakeObserver(target => {
      const visible = intersects(target);
      return { target, isIntersecting: visible, intersectionRatio: visible ? 1 : 0 };
    })
  );
}

/** Ẩn hoặc hiện khung chứa editor như khi đổi tab, rồi báo cho các observer như trình duyệt. */
export function setPaneHidden(pane: HTMLElement, hidden: boolean) {
  pane.dataset.hidden = String(hidden);
  pane.style.display = hidden ? 'none' : '';
  for (const watcher of watchers) {
    for (const target of watcher.targets) if (pane.contains(target)) watcher.notify(target);
  }
}

/** Số của các dòng `row N` nằm ở mép trên khung (chừa 5px lề của `scrollIntoView`). */
export const topRows = (view: EditorView) =>
  Array.from(view.contentDOM.querySelectorAll('.cm-line'))
    .filter(line => {
      const box = line.getBoundingClientRect();
      return box.bottom > 1 && box.top <= 6;
    })
    .map(line => Number(line.textContent?.replace('row ', '')));

/** `scrollTop` để dòng `row` nằm trên cùng và đã cuộn khuất `hidden` px. */
export const scrollTopOfRow = (view: EditorView, row: number, hidden: number) =>
  padding(view.contentDOM) + (row - 1) * lineHeight() + hidden;

export const maxScrollTop = (view: EditorView) => maxScroll(view.scrollDOM);
