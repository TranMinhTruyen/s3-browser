import { Tabs } from '@mantine/core';
import { act, fireEvent, screen } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import TabFrame from '@/components/tabs/TabFrame';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded } from '@/test/_helpers/styleRules';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);

// SP-22 ND8: kéo tab đang chọn về đầu dải thì góc trên trái của khung nội dung phải vuông (như khi tab đầu được chọn),
// trong lúc kéo lẫn sau khi thả; nếu không góc bo lộ ra dưới chân tab. Dùng dnd-kit thật trên một bố cục giả.
// Khung cuộn từ 84 tới 1084, đệm hàng 16px nên tab đầu bắt đầu ở 100; mỗi tab rộng 100.
const FRAME_LEFT = 84;
const INSET = 16;
const TAB = 100;
const IDS = ['a', 'b', 'c'];

const renderLabel = (id: string) => <span>label {id}</span>;

/** Trang tab S3, SQL, ERD thu nhỏ: thứ tự tab đổi thật khi thả. */
function Page({ selected }: { selected: string }) {
  const [ids, setIds] = useState(IDS);
  const [activeTab, setActiveTab] = useState(selected);
  const getTabIds = useCallback(() => ids, [ids]);
  const onChangeTab = useCallback((tabId: string | null) => setActiveTab(tabId ?? ''), []);
  const moveTab = useCallback(
    (from: string, to: string) =>
      setIds(prev => {
        const next = prev.filter(id => id !== from);
        next.splice(prev.indexOf(to), 0, from);
        return next;
      }),
    []
  );
  return (
    <TabFrame
      tabIds={ids}
      activeTab={activeTab}
      closable
      renderLabel={renderLabel}
      getTabIds={getTabIds}
      onChangeTab={onChangeTab}
      addTab={vi.fn()}
      closeTab={vi.fn()}
      moveTab={moveTab}
    >
      {ids.map(id => (
        <Tabs.Panel key={id} value={id} className={chrome.panel}>
          <div data-testid={`content-${id}`} />
        </Tabs.Panel>
      ))}
    </TabFrame>
  );
}

const rect = (left: number, width: number) =>
  ({ x: left, y: 0, left, width, right: left + width, top: 0, bottom: 40, height: 40 }) as DOMRect;

function renderPage(selected: string) {
  renderWithProviders(<Page selected={selected} />);
  const row = document.querySelector<HTMLElement>(`.${chrome.row}`) as HTMLElement;
  row.style.paddingLeft = `${INSET}px`;
  const startLeft = (index: number) => FRAME_LEFT + INSET + index * TAB;
  // Ảnh kéo được đặt tại chỗ tab được nhấc lên (dnd-kit tự cộng quãng đã kéo).
  let picked = rect(0, 0);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === row.parentElement) return rect(FRAME_LEFT, 1000);
    if (this.closest('[data-tab-drag-picture]')) return picked;
    const index = Array.from(row.children).findIndex(child => child.contains(this));
    return index < 0 ? rect(0, 0) : rect(startLeft(index), TAB);
  });

  const pointer = { isPrimary: true, button: 0, clientY: 10 };
  const PRESS_X = 500;
  const tab = (id: string) => screen.getByRole('tab', { name: new RegExp(`label ${id}`) });
  const moveBy = async (dx: number) => {
    fireEvent.pointerMove(document, { ...pointer, clientX: PRESS_X + dx });
    await wait(20);
  };
  return {
    /** Nhấc tab `id` lên và đưa đi `dx` px, chưa thả. */
    async drag(id: string, dx: number) {
      picked = rect(startLeft(IDS.indexOf(id)), TAB);
      fireEvent.pointerDown(tab(id), { ...pointer, clientX: PRESS_X });
      await moveBy(dx);
      await moveBy(dx);
      expect(document.querySelector('[data-tab-drag-shield]')).toBeInTheDocument();
    },
    moveBy,
    async drop() {
      fireEvent.pointerUp(document, pointer);
      await wait(500);
      expect(document.querySelector('[data-tab-drag-shield]')).not.toBeInTheDocument();
    },
    async escape() {
      fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
      await wait(500);
      expect(document.querySelector('[data-tab-drag-shield]')).not.toBeInTheDocument();
    },
    order: () => screen.getAllByRole('tab').map(el => el.textContent),
  };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Animation mà khung nội dung nhận: ở trình duyệt thật `chrome-corner` thắng bán kính khai báo thường. */
const animation = (id: string) => {
  const content = screen.getByTestId(`content-${id}`);
  // jsdom tách shorthand `animation` thành `animation-name`, trừ `animation: none`.
  return content.style.animationName || cascaded(content, 'animation-name', 'animation');
};

/** Bán kính góc trên trái mà khung nội dung của tab đang chọn nhận: '0px' là vuông, '' là bo như các góc kia. */
const corner = (id: string) => {
  const content = screen.getByTestId(`content-${id}`);
  return content.style.borderStartStartRadius || cascaded(content, 'border-start-start-radius');
};

describe('SP-22 ND8: the content joins the selected tab that is dragged to the start of the strip', () => {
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
  });

  afterEach(async () => {
    fireEvent.pointerUp(document, { isPrimary: true, button: 0 });
    // dnd-kit gỡ bộ chặn click 50ms sau khi kết thúc kéo.
    await wait(100);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    { id: 'b', dx: -TAB },
    { id: 'c', dx: -2 * TAB },
    // Kéo quá đầu dải: ảnh kéo dừng ở đầu.
    { id: 'c', dx: -5 * TAB },
  ])('has a square corner while tab $id is held at the start ($dx px)', async ({ id, dx }) => {
    const page = renderPage(id);
    expect(corner(id)).toBe('');
    expect(animation(id)).toContain('chrome-corner');

    await page.drag(id, dx);

    expect(corner(id)).toBe('0px');
    expect(animation(id)).toBe('none');
  });

  it('keeps the square corner after the tab is dropped on the first place', async () => {
    const page = renderPage('c');
    await page.drag('c', -2 * TAB);

    await page.drop();

    expect(page.order()).toEqual(['label c', 'label a', 'label b']);
    expect(corner('c')).toBe('0px');
  });

  it('keeps the square corner while the first tab is picked up and barely moved, and after it is put back', async () => {
    const page = renderPage('a');
    expect(corner('a')).toBe('0px');

    await page.drag('a', -6);
    expect(corner('a')).toBe('0px');
    await page.drop();

    expect(corner('a')).toBe('0px');
  });

  it('keeps the round corner while the tab is dragged between other places', async () => {
    const page = renderPage('c');

    await page.drag('c', -TAB);

    expect(corner('c')).toBe('');
  });

  it('rounds the corner again when the tab leaves the start before being dropped', async () => {
    const page = renderPage('c');
    await page.drag('c', -2 * TAB);

    await page.moveBy(-TAB);
    expect(corner('c')).toBe('');
    await page.drop();

    expect(page.order()).toEqual(['label a', 'label c', 'label b']);
    expect(corner('c')).toBe('');
  });

  it('rounds the corner again when Escape sends the tab back from the start', async () => {
    const page = renderPage('b');
    await page.drag('b', -TAB);

    await page.escape();

    expect(page.order()).toEqual(['label a', 'label b', 'label c']);
    expect(corner('b')).toBe('');
  });
});
