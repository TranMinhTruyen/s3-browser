import { Tabs } from '@mantine/core';
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import TabFrame from '@/components/tabs/TabFrame';
import { fillOf } from '@/test/_helpers/buttonFill';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded, declared, styleRules } from '@/test/_helpers/styleRules';

vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
// Giữ `DndContext` thật, chỉ ghi lại props để phát sự kiện kéo.
const dnd = vi.hoisted(() => ({ props: {} as Record<string, any> }));
vi.mock('@dnd-kit/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  return {
    ...actual,
    DndContext: (props: any) => {
      dnd.props = props;
      return <actual.DndContext {...props} />;
    },
  };
});
// `useSortable` thật làm mọi tab render lại theo context của dnd-kit, che mất việc prop truyền vào tab có ổn định không.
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

const addTab = vi.fn();
const closeTab = vi.fn();
const moveTab = vi.fn();
const onChangeTab = vi.fn();
const renderLabel = vi.fn((id: string) => <span>label {id}</span>);

const TWO = ['a', 'b'];
const THREE = ['a', 'b', 'c'];
const ONE = ['a'];
const NONE: string[] = [];

let currentIds = TWO;
const getTabIds = () => currentIds;

type FrameProps = { tabIds?: string[]; activeTab?: string; closable?: boolean; children?: ReactNode };

function frame({ tabIds = TWO, activeTab = tabIds[0] ?? '', closable = true, children }: FrameProps = {}) {
  currentIds = tabIds;
  return (
    <TabFrame
      tabIds={tabIds}
      activeTab={activeTab}
      closable={closable}
      renderLabel={renderLabel}
      getTabIds={getTabIds}
      onChangeTab={onChangeTab}
      addTab={addTab}
      closeTab={closeTab}
      moveTab={moveTab}
    >
      {children}
    </TabFrame>
  );
}
const renderFrame = (props?: FrameProps) => renderWithProviders(frame(props));

const tabs = () => screen.queryAllByRole('tab');
const addButton = () => screen.getByRole('button', { name: 'Add tab' });
const closeButtons = () => screen.queryAllByRole('button', { name: 'Close tab' });

describe('SP-22 F12: TabFrame, the tab strip shared by S3, SQL and ERD', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows one tab per id with its label and the active one selected', () => {
    renderFrame({ activeTab: 'b' });

    expect(tabs().map(t => t.textContent)).toEqual(['label a', 'label b']);
    expect(tabs().map(t => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
  });

  it('puts the scrolling row and the blue + button in one strip that owns the tablist role', () => {
    renderFrame();
    const list = screen.getByRole('tablist');
    const scroller = list.firstElementChild as HTMLElement;
    const row = tabs()[0]!.closest(`.${chrome.row}`) as HTMLElement;

    expect(list).toHaveClass(chrome.strip);
    expect(list.closest(`.${chrome.root}`)).not.toBeNull();
    expect(row).not.toBeNull();
    expect(scroller).toContainElement(row);
    for (const tab of tabs()) expect(row).toContainElement(tab);
    expect(list).toContainElement(addButton());
    expect(scroller).not.toContainElement(addButton());
    expect(fillOf(addButton())).toBe('blue');
  });

  it('keeps the spacing of the strip: gap under the tabs, join over the content border, full height column', () => {
    renderFrame();
    const list = screen.getByRole('tablist');
    const scroller = list.firstElementChild as HTMLElement;
    const row = tabs()[0]!.closest(`.${chrome.row}`) as HTMLElement;
    const root = list.closest(`.${chrome.root}`) as HTMLElement;

    expect(list.style.paddingBottom).toBe('var(--ds-tab-gap)');
    expect(list.style.alignItems).toBe('center');
    expect(list.style.flexWrap).toBe('nowrap');
    expect(list.style.getPropertyValue('--chrome-join')).toBe('calc(var(--ds-tab-gap) + 1px)');
    expect(list.style.getPropertyValue('--chrome-spill-start')).toBe('1px');
    expect(list.style.getPropertyValue('--tab-border-color')).toBe('transparent');
    expect(cascaded(scroller, 'margin-bottom')).toBe('calc(-1 * var(--chrome-join))');
    expect(cascaded(row, 'padding-bottom')).toBe('var(--chrome-join)');
    expect(root.style.display).toBe('flex');
    expect(root.style.flexDirection).toBe('column');
    expect(root.style.height).toBe('100%');
  });

  it('renders the content right after the strip', () => {
    renderFrame({ children: <div>content</div> });

    expect(screen.getByRole('tablist').nextElementSibling).toBe(screen.getByText('content'));
  });

  it('hides the panel of an inactive tab without tearing down its effects', () => {
    const log: string[] = [];
    function Probe({ id }: { id: string }) {
      useEffect(() => {
        log.push(`mount ${id}`);
        return () => {
          log.push(`cleanup ${id}`);
        };
      }, [id]);
      return <div>detail {id}</div>;
    }
    const panels = TWO.map(id => (
      <Tabs.Panel key={id} value={id}>
        <Probe id={id} />
      </Tabs.Panel>
    ));
    const { rerender } = renderFrame({ activeTab: 'a', children: panels });

    rerender(frame({ activeTab: 'b', children: panels }));
    rerender(frame({ activeTab: 'a', children: panels }));

    expect(log).toEqual(['mount a', 'mount b']);
    expect(screen.getByText('detail b')).not.toBeVisible();
    expect(screen.getByText('detail a')).toBeVisible();
  });

  it('the + button adds a tab, once', async () => {
    renderFrame();

    await userEvent.click(addButton());

    expect(addTab).toHaveBeenCalledTimes(1);
    expect(closeTab).not.toHaveBeenCalled();
    expect(onChangeTab).not.toHaveBeenCalled();
  });

  it('the close button closes that tab, once, without selecting it', async () => {
    renderFrame();

    await userEvent.click(closeButtons()[1]!);

    expect(closeTab).toHaveBeenCalledTimes(1);
    expect(closeTab).toHaveBeenCalledWith('b');
    expect(onChangeTab).not.toHaveBeenCalled();
  });

  it('SP-22 F14: starting to drag an unselected tab selects it through onChangeTab', () => {
    renderFrame({ activeTab: 'a' });
    act(() => dnd.props.onDragStart({ active: { id: 'a' } }));
    act(() => dnd.props.onDragCancel({ active: { id: 'a' } }));
    expect(onChangeTab).not.toHaveBeenCalled();

    act(() => dnd.props.onDragStart({ active: { id: 'b' } }));

    expect(onChangeTab).toHaveBeenCalledTimes(1);
    expect(onChangeTab).toHaveBeenCalledWith('b');
  });

  it('clicking a tab selects it, once', async () => {
    renderFrame();

    await userEvent.click(tabs()[1]!);

    expect(onChangeTab).toHaveBeenCalledTimes(1);
    expect(onChangeTab).toHaveBeenCalledWith('b');
  });

  it('Ctrl+Shift+ArrowRight moves the tab past its neighbour', () => {
    renderFrame();

    fireEvent.keyDown(tabs()[0]!, { key: 'ArrowRight', ctrlKey: true, shiftKey: true });

    expect(moveTab).toHaveBeenCalledTimes(1);
    expect(moveTab).toHaveBeenCalledWith('a', 'b');
  });

  it.each([
    ['closable false, two tabs: no close button', TWO, false, 0],
    ['closable true, a single tab: it can be closed', ONE, true, 1],
  ] as const)('%s', (_name, tabIds, closable, count) => {
    renderFrame({ tabIds: tabIds as string[], closable });

    expect(closeButtons()).toHaveLength(count);
  });

  it('with no tab it still offers the + button', async () => {
    renderFrame({ tabIds: NONE });

    expect(tabs()).toHaveLength(0);
    await userEvent.click(addButton());
    expect(addTab).toHaveBeenCalledTimes(1);
  });

  it('does not render the tabs again when only the content or the active tab changes (tabs are memoised)', () => {
    const { rerender } = renderFrame({ activeTab: 'a', children: <div>one</div> });
    renderLabel.mockClear();

    rerender(frame({ activeTab: 'a', children: <div>two</div> }));
    rerender(frame({ activeTab: 'b', children: <div>two</div> }));

    expect(renderLabel).not.toHaveBeenCalled();
  });

  it('SP-22 UI-17: the selected last tab keeps its right foot, also after the last tab is closed', () => {
    const cutRight = (el: Element) =>
      declared(
        styleRules(selector => selector.endsWith('::after') && el.matches(selector.replace('::after', ''))),
        '--chrome-cut-right'
      ).replace(/^0(px)?$/, '');
    const selected = () => screen.getByRole('tab', { selected: true });
    const { rerender } = renderFrame({ tabIds: THREE, activeTab: 'c' });
    expect(cutRight(selected())).toBe('');

    rerender(frame({ tabIds: THREE, activeTab: 'b' }));
    expect(cutRight(selected())).toBe('');

    rerender(frame({ tabIds: TWO, activeTab: 'b' }));
    expect(cutRight(selected())).toBe('');
  });

  // UI-13: viền trên của khung nội dung bị làm tròn xuống thấp hơn đáy chân tab (tuỳ cỡ giao diện và tỉ lệ màn hình).
  // Phần nối (::before) phủ nền thấp hơn hộp của nó 1px nên che được; hai chân (::after) cũng phải phủ tới đó.
  describe('UI-13: no line is left under the two feet of the selected tab', () => {
    const pseudo = (tab: Element, name: '::before' | '::after') =>
      styleRules(selector => selector.endsWith(name) && tab.matches(selector.slice(0, -name.length)));

    // jsdom không tính layout: cộng các số hạng của calc() chỉ có cộng trừ, thay 100%, khe nối, cỡ chân bằng số mẫu.
    const length = (value: string) =>
      (
        value
          .replace('100%', '100')
          .replace('var(--chrome-join)', '5')
          .replace('var(--chrome-foot)', '16')
          .match(/[+-]?\s*\d+/g) ?? []
      ).reduce((sum, term) => sum + Number(term.replaceAll(' ', '')), 0);

    const bottomOf = (rules: CSSStyleRule[]) => length(declared(rules, 'top')) + length(declared(rules, 'height'));

    it.each(['a', 'b', 'c'])('tab %s: the curve of each foot is painted as far down as the join', activeTab => {
      renderFrame({ tabIds: THREE, activeTab });
      const tab = screen.getByRole('tab', { selected: true });
      const join = pseudo(tab, '::before');
      const feet = pseudo(tab, '::after');

      // Bóng của phần nối: lệch 2px, co 1px, tức thò xuống 1px dưới đáy hộp.
      expect(declared(join, 'box-shadow')).toBe('0 2px 0 -1px var(--chrome-bg)');
      expect(bottomOf(feet)).toBeGreaterThanOrEqual(bottomOf(join) + 1);
      // Hàng thêm phải do chính hai gradient của chân tô (cao 100% hộp, không viền đáy): tô bằng viền, bóng hay lớp
      // nền riêng thì hai mép khử răng cưa gặp nhau giữa một pixel thiết bị và vẫn để lọt đường mờ.
      expect(declared(feet, 'background').match(/\/\s*var\(--chrome-foot\)\s+100%\s+no-repeat/g)).toHaveLength(2);
      expect(declared(feet, 'border-bottom-width') || declared(feet, 'border')).toMatch(/^0(px)?$/);
      // inset(<trên> <phải> <dưới> <trái>): cạnh dưới dương sẽ cắt mất hàng thêm.
      for (const rule of feet) {
        const clip = rule.style.getPropertyValue('clip-path');
        if (clip) expect(clip).toMatch(/^inset\(0(px)?\s+var\([^)]*\)\s+(0(px)?|-\d+px)\s+var\([^)]*\)\)$/);
      }
    });
  });

  it('is the only production file that builds the strip (SortableTabRow, chrome.strip, chrome.root) and shares STRIP_STYLE only with the drag preview', () => {
    const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/test/**'], {
      eager: true,
      query: '?raw',
      import: 'default',
    });
    const comments = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
    // File khai báo của từng tên không tính.
    const declaring: Record<string, string> = {
      SortableTabRow: '/src/components/tabs/SortableTabRow.tsx',
      STRIP_STYLE: '/src/components/tabs/tabConst.ts',
    };
    const users = Object.fromEntries(
      ['SortableTabRow', 'chrome.strip', 'chrome.root', 'STRIP_STYLE'].map(name => [
        name,
        Object.entries(sources)
          .filter(
            ([path, code]) =>
              path !== declaring[name] &&
              new RegExp(`\\b${name.replace('.', '\\.')}\\b`).test(code.replace(comments, ''))
          )
          .map(([path]) => path),
      ])
    );

    const only = ['/src/components/tabs/TabFrame.tsx'];
    expect(users).toEqual({
      SortableTabRow: only,
      'chrome.strip': only,
      'chrome.root': only,
      // Ảnh kéo lấy chung hai biến của dải, không dựng khung.
      STRIP_STYLE: ['/src/components/tabs/TabDragPreview.tsx', ...only],
    });
  });
});
