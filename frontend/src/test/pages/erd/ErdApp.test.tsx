import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Window } from '@wailsio/runtime';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import sortable from '@/components/tabs/SortableTab.module.css';
import ErdApp from '@/pages/erd/ErdApp';
import { useErdEvents } from '@/pages/erd/hooks/useErdEvents';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded, declared, styleRules } from '@/test/_helpers/styleRules';

vi.mock('@/common/theme/design.css', () => ({}));
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
vi.mock('@/pages/erd/hooks/useErdEvents', () => ({ useErdEvents: vi.fn() }));
vi.mock('@/components/layouts/AppToaster', () => ({ default: () => <div>toaster</div> }));
vi.mock('@/components/layouts/window/WindowControls', () => ({
  default: () => <button type="button">window controls</button>,
}));
const mounts = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/pages/erd/components/ErdWorkspace', async () => {
  const { useEffect } = await import('react');
  return {
    default: function Workspace({ tabId }: { tabId: string }) {
      useEffect(() => {
        mounts.count += 1;
      }, []);
      return <div>workspace {tabId}</div>;
    },
  };
});

const tabId = erdTabId();

/** Hai khối anh em (con của tổ tiên chung gần nhất) chứa `first` và `second`; phần tử lồng nhau thì không có. */
const blocks = (first: Element, second: Element) => {
  let common = first.parentElement as Element;
  while (!common.contains(second)) common = common.parentElement as Element;
  const childWith = (el: Element) => Array.from(common.children).find(child => child.contains(el));
  return [childWith(first), childWith(second)] as const;
};

/** `el` và mọi tổ tiên của nó. */
const lineage = (el: Element): HTMLElement[] =>
  el.parentElement ? [el as HTMLElement, ...lineage(el.parentElement)] : [el as HTMLElement];

const draggable = (el: Element) => (el as HTMLElement).style.getPropertyValue('--wails-draggable');

describe('ErdApp', () => {
  beforeEach(() => {
    mounts.count = 0;
    vi.mocked(useErdEvents).mockClear();
    vi.mocked(Window.ToggleMaximise).mockClear();
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
  });

  it('listens to the main window events once', () => {
    renderWithProviders(<ErdApp />);

    expect(useErdEvents).toHaveBeenCalledTimes(1);
  });

  it('tells how to open a diagram and keeps the window open when no tab is open', () => {
    renderWithProviders(<ErdApp />);

    expect(
      screen.getByText(
        'No diagram is open. Press + to choose a database, or right-click a schema in the main window and choose View ERD.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add tab' })).toBeInTheDocument();
    expect(screen.queryByText(/^workspace/)).not.toBeInTheDocument();
    expect(screen.getByText('window controls')).toBeInTheDocument();
    expect(screen.getByText('toaster')).toBeInTheDocument();
  });

  it('shows the workspace of the active tab and its tab', () => {
    seedErdTab();
    renderWithProviders(<ErdApp />);

    expect(screen.getByText(`workspace ${tabId}`)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'ERD public' })).toBeInTheDocument();
    expect(screen.queryByText(/No diagram is open/)).not.toBeInTheDocument();
  });

  describe('UI-12: own title bar like the main window', () => {
    it('has one title bar with the logo, the app name, ERD and the window controls', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      const header = screen.getByRole('banner');
      expect(screen.getAllByRole('banner')).toHaveLength(1);
      expect(header).toHaveClass('ds-nav');
      expect(header.querySelector('img[src="/favicon.ico"]')).not.toBeNull();
      // "ERD" phân biệt với cửa sổ chính; dấu ngăn giữa hai chữ (nếu có) không cố định.
      expect(header).toHaveTextContent(/S3Browser\s*\W{0,3}\s*ERD/);
      expect(header).toContainElement(screen.getByRole('button', { name: 'window controls' }));
    });

    it('names the ERD window in the title bar when no tab is open', () => {
      renderWithProviders(<ErdApp />);

      expect(screen.getByRole('banner')).toHaveTextContent(/S3Browser\s*\W{0,3}\s*ERD/);
    });

    it('drags the window by the title bar but not by the window controls', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      const header = screen.getByRole('banner');
      expect(draggable(header)).toBe('drag');
      const nearest = lineage(screen.getByRole('button', { name: 'window controls' })).find(draggable);
      expect(nearest && draggable(nearest)).toBe('no-drag');
    });

    it('toggles maximise when the app name is double-clicked', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      fireEvent.doubleClick(within(screen.getByRole('banner')).getByText(/S3Browser/));

      expect(Window.ToggleMaximise).toHaveBeenCalledTimes(1);
    });

    it('keeps the tab strip and the add button out of the title bar', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      const header = within(screen.getByRole('banner'));
      expect(header.queryByRole('tablist')).not.toBeInTheDocument();
      expect(header.queryByRole('tab')).not.toBeInTheDocument();
      expect(header.queryByRole('button', { name: 'Add tab' })).not.toBeInTheDocument();
      expect(header.queryByRole('button', { name: 'Close tab' })).not.toBeInTheDocument();
      expect(screen.getByRole('tablist').closest('.ds-nav')).toBeNull();
    });

    it('keeps the add button out of the title bar when no tab is open', () => {
      renderWithProviders(<ErdApp />);

      const add = screen.getByRole('button', { name: 'Add tab' });
      expect(screen.getByRole('banner')).not.toContainElement(add);
      const [header, row] = blocks(screen.getByRole('banner'), add);
      expect(header?.nextElementSibling).toBe(row);
    });

    it('puts the tab row right under the title bar and right above the diagram', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);
      const list = screen.getByRole('tablist');

      const [header, row] = blocks(screen.getByRole('banner'), list);
      expect(header).toBeDefined();
      expect(header?.nextElementSibling).toBe(row);
      const [strip, content] = blocks(list, screen.getByText(`workspace ${tabId}`));
      expect(strip).toBeDefined();
      expect(strip?.nextElementSibling).toBe(content);
    });

    it('does not move or maximise the window from the tab row', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);
      const list = screen.getByRole('tablist');

      fireEvent.doubleClick(list);

      expect(Window.ToggleMaximise).not.toHaveBeenCalled();
      expect(lineage(list).map(draggable)).not.toContain('drag');
    });

    it('adds, selects and closes diagrams from the tab row', async () => {
      seedErdTab();
      const second = erdRequest({ schema: 'sales' });
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [erdTabId(second)]: { ...s.tabs[tabId], request: second } },
        order: [...s.order, erdTabId(second)],
      }));
      renderWithProviders(<ErdApp />);

      await userEvent.click(screen.getByRole('tab', { name: 'ERD sales' }));
      expect(screen.getByText(`workspace ${erdTabId(second)}`)).toBeInTheDocument();

      await userEvent.click(screen.getAllByRole('button', { name: 'Close tab' })[1] as HTMLElement);
      expect(screen.queryByRole('tab', { name: 'ERD sales' })).not.toBeInTheDocument();
      expect(screen.getByText(`workspace ${tabId}`)).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));
      expect(screen.getByRole('tab', { name: 'New diagram' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getAllByRole('tab')).toHaveLength(2);
    });
  });

  describe('UI-12: tab look below the title bar', () => {
    /** Hai tab (`public` đang chọn) và một tab chưa chọn kiểu S3/SQL để đối chiếu. */
    const renderTabs = () => {
      seedErdTab();
      const second = erdRequest({ schema: 'sales' });
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [erdTabId(second)]: { ...s.tabs[tabId], request: second } },
        order: [...s.order, erdTabId(second)],
      }));
      renderWithProviders(
        <>
          <ErdApp />
          <div className={sortable.wrapper}>
            <button type="button" className={`${chrome.tab} ${sortable.tab}`}>
              s3 tab
            </button>
          </div>
        </>
      );
      return {
        selected: screen.getByRole('tab', { name: 'ERD public' }),
        other: screen.getByRole('tab', { name: 'ERD sales' }),
        s3: screen.getByRole('button', { name: 's3 tab' }),
      };
    };

    it.each(['background-color', 'color', 'border-radius'])(
      'gives a tab that is not selected the same %s as an S3/SQL tab',
      property => {
        const { other, s3 } = renderTabs();

        expect(cascaded(s3, property)).not.toBe('');
        expect(cascaded(other, property)).toBe(cascaded(s3, property));
      }
    );

    it('outlines a tab that is not selected like an S3/SQL tab', () => {
      const { other, s3 } = renderTabs();

      expect(cascaded(s3, 'border-color', 'border')).toContain('var(--ds-hairline)');
      expect(cascaded(other, 'border-color', 'border')).toContain('var(--ds-hairline)');
    });

    it('paints the selected tab on the page background like the toolbar below, with accent text', () => {
      const { selected } = renderTabs();

      expect(cascaded(selected, 'background-color', 'background')).toBe('var(--chrome-bg)');
      expect(cascaded(selected, 'color')).toBe('var(--ds-accent)');
      expect(cascaded(selected, '--chrome-bg')).toBe('var(--mantine-color-body)');
      expect(cascaded(selected, '--chrome-line')).toBe('var(--ds-hairline)');
    });

    it.each(['--chrome-bg', '--chrome-line', 'color'])(
      'SP-22 F11: gives the selected ERD tab the same %s as a selected S3/SQL tab',
      property => {
        const { selected } = renderTabs();
        renderWithProviders(
          <div className={sortable.wrapper}>
            <button type="button" data-active className={`${chrome.tab} ${sortable.tab}`}>
              s3 selected tab
            </button>
          </div>
        );
        const s3 = screen.getByRole('button', { name: 's3 selected tab' });

        expect(cascaded(s3, property)).not.toBe('');
        expect(cascaded(selected, property)).toBe(cascaded(s3, property));
      }
    );

    it('RG-F11-01: the first tab still has no left foot, the others keep theirs', () => {
      const { selected, other } = renderTabs();
      const cutLeft = (el: Element) =>
        declared(
          styleRules(selector => selector.endsWith('::after') && el.matches(selector.replace('::after', ''))),
          '--chrome-cut-left'
        );

      expect(cutLeft(selected)).toBe('calc(var(--chrome-foot) + 1px)');
      act(() => useErdStore.setState({ activeTab: erdTabId(erdRequest({ schema: 'sales' })) }));
      expect(cutLeft(other)).toBe('');
    });

    it('SP-22 UI-17: the last tab keeps its right foot when selected, also after adding and closing tabs', async () => {
      const { selected, other } = renderTabs();
      const cutRight = (el: Element) =>
        declared(
          styleRules(selector => selector.endsWith('::after') && el.matches(selector.replace('::after', ''))),
          '--chrome-cut-right'
        ).replace(/^0(px)?$/, '');

      expect(cutRight(selected)).toBe('');
      await userEvent.click(other);
      expect(cutRight(other)).toBe('');

      await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));
      const added = screen.getByRole('tab', { name: 'New diagram' });
      expect(cutRight(added)).toBe('');
      await userEvent.click(other);
      expect(cutRight(other)).toBe('');

      await userEvent.click(screen.getAllByRole('button', { name: 'Close tab' })[2] as HTMLElement);
      expect(cutRight(other)).toBe('');
    });

    it('joins the selected tab to the content across the same gap as S3/SQL', () => {
      const { selected } = renderTabs();

      const join = lineage(selected)
        .map(el => el.style.getPropertyValue('--chrome-join') || cascaded(el, '--chrome-join'))
        .find(Boolean);
      expect(join).toBe('calc(var(--ds-tab-gap) + 1px)');
    });
  });

  it('is the app root of the ERD window: it only shows the diagram parts, no update toast', () => {
    seedErdTab();
    renderWithProviders(<ErdApp />);

    expect(screen.getByRole('banner')).toContainElement(screen.getByText('window controls'));
    expect(screen.queryByText(/update/i)).not.toBeInTheDocument();
  });

  it('mounts a fresh workspace for every tab (key = active tab) and shows the empty text after the last close', () => {
    seedErdTab();
    renderWithProviders(<ErdApp />);
    expect(mounts.count).toBe(1);

    const second = erdRequest({ schema: 'sales' });
    act(() => {
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [erdTabId(second)]: { ...s.tabs[tabId], request: second } },
        order: [...s.order, erdTabId(second)],
        activeTab: erdTabId(second),
      }));
    });
    expect(screen.getByText(`workspace ${erdTabId(second)}`)).toBeInTheDocument();
    expect(mounts.count).toBe(2);

    act(() => useErdStore.setState({ tabs: {}, order: [], activeTab: '' }));
    expect(screen.getByText(/No diagram is open/)).toBeInTheDocument();
  });

  describe('double click on the header', () => {
    it('toggles maximise on an empty spot of the header', () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      fireEvent.doubleClick(screen.getByRole('banner'));

      expect(Window.ToggleMaximise).toHaveBeenCalledTimes(1);
    });

    it('does not toggle it from a tab or a button', async () => {
      seedErdTab();
      renderWithProviders(<ErdApp />);

      fireEvent.doubleClick(screen.getByRole('tab', { name: 'ERD public' }));
      fireEvent.doubleClick(screen.getByRole('button', { name: 'window controls' }));
      await userEvent.dblClick(screen.getByRole('button', { name: 'Close tab' }));

      expect(Window.ToggleMaximise).not.toHaveBeenCalled();
    });
  });

  it('works under StrictMode', () => {
    seedErdTab();
    renderWithProviders(
      <StrictMode>
        <ErdApp />
      </StrictMode>
    );

    expect(screen.getByText(`workspace ${tabId}`)).toBeInTheDocument();
  });
});
