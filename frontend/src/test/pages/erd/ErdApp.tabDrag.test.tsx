import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdApp from '@/pages/erd/ErdApp';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// Con trỏ không kéo được trong happy-dom: giữ dnd-kit thật, chỉ chặn `DndContext` và `DragOverlay` để phát sự kiện kéo.
const dnd = vi.hoisted(() => ({ props: {} as Record<string, any>, overlayProps: {} as Record<string, any> }));
const mounts = vi.hoisted(() => ({ count: 0 }));

vi.mock('@dnd-kit/core', async importOriginal => ({
  ...(await importOriginal<typeof import('@dnd-kit/core')>()),
  DndContext: ({ children, ...props }: any) => {
    dnd.props = props;
    return <>{children}</>;
  },
  DragOverlay: ({ children, ...props }: any) => {
    dnd.overlayProps = props;
    return <div data-testid="overlay">{children}</div>;
  },
}));
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
vi.mock('@/common/theme/design.css', () => ({}));
vi.mock('@/pages/erd/hooks/useErdEvents', () => ({ useErdEvents: vi.fn() }));
vi.mock('@/components/layouts/AppToaster', () => ({ default: () => null }));
vi.mock('@/components/layouts/window/WindowControls', () => ({ default: () => null }));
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

const SCHEMAS = ['public', 'sales', 'hr'];
const [PUBLIC, SALES, HR] = SCHEMAS.map(schema => erdTabId(erdRequest({ schema }))) as [string, string, string];
const HINT = 'Drag to reorder (Ctrl+Shift+←/→)';

/** `count` tab đầu của `public`, `sales`, `hr`; mỗi tab có khung nhìn riêng để thấy nội dung không bị lẫn. */
const seed = (activeTab = PUBLIC, count = 3) => {
  seedErdTab();
  const base = useErdStore.getState().tabs[PUBLIC]!;
  const schemas = SCHEMAS.slice(0, count);
  const order = schemas.map(schema => erdTabId(erdRequest({ schema })));
  useErdStore.setState({
    tabs: Object.fromEntries(
      schemas.map((schema, i) => [
        order[i],
        { ...base, request: erdRequest({ schema }), viewport: { x: i, y: i, zoom: 1 } },
      ])
    ),
    order,
    activeTab,
  });
};

const tabs = () => screen.getAllByRole('tab');
const tab = (schema: string) => screen.getByRole('tab', { name: `ERD ${schema}` });
const labels = () => tabs().map(el => el.textContent);
const order = () => useErdStore.getState().order;
const activeTab = () => useErdStore.getState().activeTab;

const start = (id: string) => {
  expect(dnd.props.onDragStart, 'the ERD tab row has no drag and drop').toBeTypeOf('function');
  act(() => dnd.props.onDragStart({ active: { id } }));
};
const end = (id: string, over: string | null) =>
  act(() => dnd.props.onDragEnd({ active: { id }, over: over === null ? null : { id: over } }));
const drag = (from: string, over: string | null) => {
  start(from);
  end(from, over);
};

describe('ErdApp: reorder tabs like the S3/SQL tabs', () => {
  beforeEach(() => {
    dnd.props = {};
    dnd.overlayProps = {};
    mounts.count = 0;
    useErdStore.setState({ tabs: {}, order: [], activeTab: '' });
  });

  describe('drag and drop', () => {
    it.each([
      ['the first tab onto the last', PUBLIC, HR, ['sales', 'hr', 'public']],
      ['the last tab onto the first', HR, PUBLIC, ['hr', 'public', 'sales']],
      ['a tab onto its neighbour', PUBLIC, SALES, ['sales', 'public', 'hr']],
    ])('moves %s', (_name, from, over, expected) => {
      seed();
      renderWithProviders(<ErdApp />);

      drag(from, over);

      expect(labels()).toEqual(expected.map(schema => `ERD ${schema}`));
      expect(order()).toEqual(expected.map(schema => erdTabId(erdRequest({ schema }))));
    });

    it.each([['the selected tab itself is moved', SALES, HR]])(
      'keeps the selected tab, its content and every tab data when %s',
      (_name, from, over) => {
        seed(SALES);
        renderWithProviders(<ErdApp />);
        const before = useErdStore.getState().tabs;

        drag(from, over);

        expect(order()).not.toEqual([PUBLIC, SALES, HR]);
        expect(activeTab()).toBe(SALES);
        expect(tab('sales')).toHaveAttribute('aria-selected', 'true');
        expect(screen.getByText(`workspace ${SALES}`)).toBeInTheDocument();
        expect(mounts.count).toBe(1);
        expect(useErdStore.getState().tabs).toEqual(before);
      }
    );

    // SP-22 F14: tab đang kéo trở thành tab đang chọn.
    it('selects the dragged tab when another tab than the selected one is moved', () => {
      seed(SALES);
      renderWithProviders(<ErdApp />);
      const before = useErdStore.getState().tabs;

      drag(PUBLIC, HR);

      expect(order()).toEqual([SALES, HR, PUBLIC]);
      expect(activeTab()).toBe(PUBLIC);
      expect(tab('public')).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByText(`workspace ${PUBLIC}`)).toBeInTheDocument();
      expect(mounts.count).toBe(2);
      expect(useErdStore.getState().tabs).toEqual(before);
    });

    it('still shows the diagram that belongs to each tab after the move', async () => {
      seed();
      renderWithProviders(<ErdApp />);

      drag(PUBLIC, HR);

      for (const [schema, id] of [
        ['sales', SALES],
        ['hr', HR],
        ['public', PUBLIC],
      ] as const) {
        await userEvent.click(tab(schema));
        expect(screen.getByText(`workspace ${id}`)).toBeInTheDocument();
      }
    });

    it('uses the new order for tabs added and closed afterwards', async () => {
      seed();
      renderWithProviders(<ErdApp />);
      drag(PUBLIC, HR);

      await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));
      expect(labels()).toEqual(['ERD sales', 'ERD hr', 'ERD public', 'New diagram']);

      await userEvent.click(tab('hr'));
      await userEvent.click(screen.getAllByRole('button', { name: 'Close tab' })[1] as HTMLElement);
      expect(labels()).toEqual(['ERD sales', 'ERD public', 'New diagram']);
      expect(activeTab()).toBe(PUBLIC);
    });

    it.each([
      ['dropped outside any tab', PUBLIC, null],
      ['dropped on itself', PUBLIC, PUBLIC],
      ['for a tab that is no longer there', 'gone', HR],
      ['onto a tab that is no longer there', PUBLIC, 'gone'],
    ])('changes nothing when a tab is %s', (_name, from, over) => {
      seed();
      renderWithProviders(<ErdApp />);

      start(PUBLIC);
      end(from, over);

      expect(order()).toEqual([PUBLIC, SALES, HR]);
      expect(labels()).toEqual(['ERD public', 'ERD sales', 'ERD hr']);
    });

    // Chọn database xong (`pickTarget` chạy bất đồng bộ) thì tab đổi id, có thể đúng lúc đang kéo nó.
    it('keeps working when the dragged tab gets another id during the drag', () => {
      seed();
      renderWithProviders(<ErdApp />);
      start(SALES);

      const next = erdTabId(erdRequest({ schema: 'audit' }));
      act(() =>
        useErdStore.setState(s => {
          const { [SALES]: moved, ...rest } = s.tabs;
          return {
            tabs: { ...rest, [next]: { ...moved!, request: erdRequest({ schema: 'audit' }) } },
            order: [PUBLIC, next, HR],
          };
        })
      );
      end(SALES, HR);

      expect(order()).toEqual([PUBLIC, next, HR]);
      expect(labels()).toEqual(['ERD public', 'ERD audit', 'ERD hr']);
    });

    it('shows a picture of the dragged tab until it is dropped or the drag is cancelled', () => {
      seed();
      renderWithProviders(<ErdApp />);

      start(SALES);
      expect(screen.getByTestId('overlay')).toHaveTextContent('ERD sales');
      end(SALES, HR);
      expect(screen.getByTestId('overlay')).toBeEmptyDOMElement();

      start(HR);
      expect(screen.getByTestId('overlay')).toHaveTextContent('ERD hr');
      act(() => dnd.props.onDragCancel());
      expect(screen.getByTestId('overlay')).toBeEmptyDOMElement();
      expect(order()).toEqual([PUBLIC, HR, SALES]);
    });

    it('keeps the drag on the tab row and slides the picture into place on drop', () => {
      seed();
      renderWithProviders(<ErdApp />);

      expect(dnd.props.modifiers).toHaveLength(2);
      expect(dnd.props.modifiers?.[0]).toBe(restrictToHorizontalAxis);
      expect(dnd.overlayProps.modifiers).toBeUndefined();
      expect(dnd.overlayProps.dropAnimation).toEqual({ duration: 150, easing: 'ease-out' });
    });

    it('starts dragging only after the pointer moved 5px, so a click still selects the tab', async () => {
      seed();
      renderWithProviders(<ErdApp />);

      expect(dnd.props.sensors?.map((s: any) => s.options)).toEqual([{ activationConstraint: { distance: 5 } }]);

      await userEvent.click(tab('hr'));
      expect(activeTab()).toBe(HR);
      expect(order()).toEqual([PUBLIC, SALES, HR]);
    });

    it('takes the place of another tab at half of it, and gives it back only after moving 10px further', () => {
      seed();
      renderWithProviders(<ErdApp />);
      start(PUBLIC);
      const rect = (left: number) => ({ left, right: left + 100, width: 100 });
      const detect = (left: number) =>
        dnd.props.collisionDetection({
          active: { id: PUBLIC },
          collisionRect: rect(left),
          droppableRects: new Map([
            [PUBLIC, rect(0)],
            [SALES, rect(100)],
          ]),
          droppableContainers: [{ id: PUBLIC }, { id: SALES }],
        });

      expect(detect(49)).toEqual([{ id: PUBLIC }]);
      expect(detect(50)).toEqual([{ id: SALES }]);
      expect(detect(41)).toEqual([{ id: SALES }]);
      expect(detect(40)).toEqual([{ id: PUBLIC }]);
    });

    it('does not scroll the tab row under the pointer while dragging', () => {
      const scrollIntoView = vi.mocked(window.HTMLElement.prototype.scrollIntoView);
      seed();
      renderWithProviders(<ErdApp />);

      start(PUBLIC);
      scrollIntoView.mockClear();
      act(() => useErdStore.getState().addTab());
      expect(scrollIntoView).not.toHaveBeenCalled();

      end(PUBLIC, null);
      act(() => useErdStore.getState().addTab());
      expect(scrollIntoView).toHaveBeenCalled();
    });
  });

  describe('keyboard (Ctrl+Shift+Left/Right)', () => {
    const press = async (schema: string, key: 'ArrowLeft' | 'ArrowRight') => {
      await userEvent.click(tab(schema));
      await userEvent.keyboard(`{Control>}{Shift>}{${key}}{/Shift}{/Control}`);
    };

    it('swaps the tab with its neighbour, keeps it selected and focused', async () => {
      seed();
      renderWithProviders(<ErdApp />);

      await press('sales', 'ArrowLeft');
      expect(labels()).toEqual(['ERD sales', 'ERD public', 'ERD hr']);
      expect(activeTab()).toBe(SALES);
      expect(tab('sales')).toHaveFocus();

      await press('sales', 'ArrowRight');
      expect(labels()).toEqual(['ERD public', 'ERD sales', 'ERD hr']);
      expect(activeTab()).toBe(SALES);
      expect(tab('sales')).toHaveFocus();
    });

    it('stops at both ends', async () => {
      seed();
      renderWithProviders(<ErdApp />);

      await press('public', 'ArrowLeft');
      expect(labels()).toEqual(['ERD public', 'ERD sales', 'ERD hr']);
      expect(activeTab()).toBe(PUBLIC);

      await press('hr', 'ArrowRight');
      expect(labels()).toEqual(['ERD public', 'ERD sales', 'ERD hr']);
      expect(activeTab()).toBe(HR);

      await press('hr', 'ArrowLeft');
      expect(labels()).toEqual(['ERD public', 'ERD hr', 'ERD sales']);
    });
  });

  it('offers reordering only when there are two tabs or more', async () => {
    seed(PUBLIC, 1);
    renderWithProviders(<ErdApp />);
    expect(tab('public')).not.toHaveAttribute('title', HINT);
    expect(tab('public')).not.toHaveStyle({ cursor: 'grab' });

    await userEvent.click(screen.getByRole('button', { name: 'Add tab' }));

    for (const el of tabs()) {
      expect(el).toHaveAttribute('title', HINT);
      expect(el).toHaveStyle({ cursor: 'grab' });
    }
    expect(dnd.props.accessibility?.screenReaderInstructions.draggable).toBe(HINT);
  });

  it('still closes the last diagram from its close button', async () => {
    seed(PUBLIC, 1);
    renderWithProviders(<ErdApp />);

    await userEvent.click(screen.getByRole('button', { name: 'Close tab' }));

    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.getByText(/No diagram is open/)).toBeInTheDocument();
  });
});
