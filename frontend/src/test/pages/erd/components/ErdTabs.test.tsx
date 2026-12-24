import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { domAnimation, LazyMotion } from 'motion/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import ErdTabs from '@/pages/erd/components/ErdTabs';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { fillOf } from '@/test/_helpers/buttonFill';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded } from '@/test/_helpers/styleRules';

const closeTab = vi.fn();
const setActiveTab = vi.fn();
const addTab = vi.fn();
const other = erdRequest({ schema: 'sales', database: '', profileName: '' });
const initialState = useErdStore.getState();

/** Hai tab: `public` (đang chọn) và `sales` (không database, không tên hồ sơ). */
const seedTwo = () => {
  seedErdTab();
  const otherId = erdTabId(other);
  useErdStore.setState(s => ({
    tabs: { ...s.tabs, [otherId]: { ...s.tabs[erdTabId()], request: other } },
    order: [erdTabId(), otherId],
    closeTab,
    setActiveTab,
  }));
  return otherId;
};
const tabs = () => screen.getAllByRole('tab');
const closeButtons = () => screen.getAllByRole('button', { name: 'Close tab' });

describe('ErdTabs', () => {
  beforeEach(() => {
    closeTab.mockReset();
    setActiveTab.mockReset();
    addTab.mockReset();
    useErdStore.setState({ addTab } as never);
  });

  it('shows one tab per diagram, labelled with the schema, and the active one selected', () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    expect(tabs().map(t => t.textContent)).toEqual(['ERD public', 'ERD sales']);
    expect(tabs()[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs()[1]).toHaveAttribute('aria-selected', 'false');
  });

  it('shows no tab when none is open', () => {
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
    renderWithProviders(<ErdTabs />);

    expect(screen.queryAllByRole('tab')).toHaveLength(0);
  });

  it('activates a tab when it is clicked', async () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    await userEvent.click(tabs()[1]);

    expect(setActiveTab).toHaveBeenCalledWith(erdTabId(other));
  });

  it('closes a tab from its close button without activating it', async () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    await userEvent.click(closeButtons()[1]);

    expect(closeTab).toHaveBeenCalledWith(erdTabId(other));
    expect(setActiveTab).not.toHaveBeenCalled();
  });

  it('closes the tab that is active too', async () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    await userEvent.click(closeButtons()[0]);

    expect(closeTab).toHaveBeenCalledWith(erdTabId());
  });

  it('tells the schema, profile and database in the tooltip, leaving out the empty ones', async () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    fireEvent.mouseEnter(screen.getByText('ERD public'));
    expect(await screen.findByText('ERD public · Local PG · app')).toBeInTheDocument();
    fireEvent.mouseLeave(screen.getByText('ERD public'));

    fireEvent.mouseEnter(screen.getByText('ERD sales'));
    expect(await screen.findByText('ERD sales', { selector: '[role="tooltip"]' })).toBeInTheDocument();
  });

  it('adds a tab when a new request is opened', () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    act(() => {
      const third = erdRequest({ schema: 'hr' });
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [erdTabId(third)]: { ...s.tabs[erdTabId()], request: third } },
        order: [...s.order, erdTabId(third)],
      }));
    });

    expect(tabs().map(t => t.textContent)).toEqual(['ERD public', 'ERD sales', 'ERD hr']);
  });

  describe('add tab', () => {
    it('the + button adds an empty tab', async () => {
      seedTwo();
      useErdStore.setState({ addTab } as never);
      renderWithProviders(<ErdTabs />);

      await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));

      expect(addTab).toHaveBeenCalledTimes(1);
    });

    it('is there when no tab is open', () => {
      useErdStore.setState({ tabs: {}, order: [], activeTab: '', addTab } as never);
      renderWithProviders(<ErdTabs />);

      expect(screen.getByRole('button', { name: 'Add tab' })).toBeInTheDocument();
    });

    it('titles an empty tab "New diagram" instead of an empty schema', () => {
      seedErdTab({ status: 'new' }, erdRequest({ schema: '', database: '', profileName: '' }));
      renderWithProviders(<ErdTabs />);

      expect(tabs().map(t => t.textContent)).toEqual(['New diagram']);
    });

    it('scrolls the active tab into view when it changes', () => {
      const scrollIntoView = vi.mocked(window.HTMLElement.prototype.scrollIntoView);
      scrollIntoView.mockClear();
      seedTwo();
      renderWithProviders(<ErdTabs />);
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });

      scrollIntoView.mockClear();
      act(() => useErdStore.setState({ activeTab: erdTabId(other) }));

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('does not scroll when there is no active tab', () => {
      const scrollIntoView = vi.mocked(window.HTMLElement.prototype.scrollIntoView);
      scrollIntoView.mockClear();
      useErdStore.setState({ tabs: {}, order: [], activeTab: '', addTab } as never);
      renderWithProviders(<ErdTabs />);

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });

  it('SP-22 F8: the add tab button is filled blue', () => {
    seedTwo();
    renderWithProviders(<ErdTabs />);

    expect(fillOf(screen.getByRole('button', { name: 'Add tab' }))).toBe('blue');
  });

  describe('SP-22 F11: labels while a tab changes id or closes', () => {
    const texts = () => tabs().map(t => t.textContent);
    // Animation thật như trong app: tab bị bỏ còn lại trong DOM cho tới khi thu xong.
    const renderAnimated = () =>
      renderWithProviders(
        <LazyMotion features={domAnimation}>
          <ErdTabs />
        </LazyMotion>
      );

    beforeEach(() => {
      // Trả lại action thật mà các test phía trên đã thay.
      useErdStore.setState(initialState, true);
      useErdStore.setState({ load: vi.fn(async () => {}) });
    });

    it('keeps text on every tab after a schema is picked in an empty tab, also while the old one collapses', async () => {
      useErdStore.getState().addTab();
      const emptyId = useErdStore.getState().activeTab;
      renderAnimated();
      expect(texts()).toEqual(['New diagram']);

      // SQLite chỉ có schema `main` nên chọn xong không cần gọi backend.
      await act(() =>
        useErdStore.getState().pickTarget(emptyId, {
          profileId: 'p1',
          profileName: 'Local',
          provider: 'sqlite',
          database: 'app.db',
          schema: '',
        })
      );

      expect(tabs()[0]).toHaveAttribute('data-exiting');
      expect(texts()).toEqual(['New diagram', 'ERD main']);
      await waitFor(() => expect(texts()).toEqual(['ERD main']));
    });

    it('keeps the label of a closed tab until the tab is gone', async () => {
      seedErdTab();
      const otherId = erdTabId(other);
      useErdStore.setState(s => ({
        tabs: { ...s.tabs, [otherId]: { ...s.tabs[erdTabId()]!, request: other } },
        order: [erdTabId(), otherId],
      }));
      renderAnimated();

      fireEvent.click(closeButtons()[1] as HTMLElement);

      expect(tabs()[1]).toHaveAttribute('data-exiting');
      expect(texts()).toEqual(['ERD public', 'ERD sales']);
      await waitFor(() => expect(texts()).toEqual(['ERD public']));
    });

    it('shows the new label when the request changes, and keeps that one while the tab closes', async () => {
      seedErdTab();
      renderAnimated();

      act(() =>
        useErdStore.setState(s => ({
          tabs: { [erdTabId()]: { ...s.tabs[erdTabId()]!, request: erdRequest({ schema: 'audit' }) } },
        }))
      );
      expect(texts()).toEqual(['ERD audit']);

      act(() => useErdStore.getState().closeTab(erdTabId()));

      expect(tabs()[0]).toHaveAttribute('data-exiting');
      expect(texts()).toEqual(['ERD audit']);
      await waitFor(() => expect(screen.queryByRole('tab')).not.toBeInTheDocument());
    });

    it('draws an empty tab without an error for an id that never had a diagram', () => {
      const error = vi.spyOn(console, 'error');
      seedErdTab();
      useErdStore.setState({ order: [erdTabId(), 'ghost'] });

      renderAnimated();

      expect(texts()).toEqual(['ERD public', '']);
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
    });
  });

  describe('UI-11: shared tab shape', () => {
    it('gives every tab the shared shape class', () => {
      seedTwo();
      renderWithProviders(<ErdTabs />);

      for (const tab of tabs()) expect(tab).toHaveClass(chrome.tab);
    });

    it('lets the scroller and the tab row reach down to the content below', () => {
      seedTwo();
      renderWithProviders(<ErdTabs />);
      const [first] = tabs() as [HTMLElement];
      const list = screen.getByRole('tablist');
      const scroller = list.firstElementChild as HTMLElement;
      const row = first.closest(`.${chrome.row}`) as HTMLElement;

      expect(list).toHaveClass(chrome.strip);
      expect(scroller).toContainElement(row);
      expect(scroller).not.toContainElement(screen.getByRole('button', { name: 'Add tab' }));
      expect(cascaded(scroller, 'margin-bottom')).toBe('calc(-1 * var(--chrome-join))');
      expect(cascaded(row, 'padding-bottom')).toBe('var(--chrome-join)');
    });
  });
});
