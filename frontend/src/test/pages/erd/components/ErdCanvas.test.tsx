import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as AppEvents from '@wails/events';
import { Events, Window } from '@wailsio/runtime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import ErdCanvas from '@/pages/erd/components/ErdCanvas';
import classes from '@/pages/erd/components/ErdCanvas.module.css';
import { FkPickerProvider } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdNodeSize, erdRowCenter } from '@/pages/erd/utils/erdLayout';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { erdRequest, erdTabId, FK_USER, ORDERS, seedErdTab, USERS } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { flow } from '@/test/_helpers/xyflowMock';

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);
vi.mock('@xyflow/react/dist/base.css', () => ({}));
vi.mock('@wailsio/runtime', async () => {
  const { wailsRuntimeMock } = await import('@/test/_helpers/wailsRuntimeMock');
  return wailsRuntimeMock({
    Events: { On: vi.fn(() => () => {}), Emit: vi.fn() },
    Window: { Get: vi.fn() },
  });
});

const main = { UnMinimise: vi.fn(), Focus: vi.fn() };
const relayout = vi.fn();
const select = vi.fn();
const saveView = vi.fn();
const tabId = erdTabId();
type Picker = { active?: boolean; source?: { tableId: string; column: string } | null };

const renderCanvas = (picker: Picker = {}) =>
  renderWithProviders(
    <FkPickerProvider value={{ active: false, source: null, onToggle: vi.fn(), onPickColumn: vi.fn(), ...picker }}>
      <ErdCanvas tabId={tabId} />
    </FkPickerProvider>
  );
const props = () => flow.props as Record<string, any>;
const diagramNode = (id: string) => props().nodes.find((n: { id: string }) => n.id === id);

describe('ErdCanvas', () => {
  beforeEach(() => {
    flow.reset();
    vi.clearAllMocks();
    vi.mocked(Window.Get).mockReturnValue(main as never);
    localStorage.clear();
    useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    seedErdTab();
    useErdStore.setState({ relayout, select, saveView } as never);
  });

  describe('grid and attribution', () => {
    const gridIds = () => screen.getAllByTestId('background').map(el => el.dataset.id);

    it('draws the minor and major grid at zoom 1', () => {
      renderCanvas();

      expect(gridIds()).toEqual(['minor', 'major']);
      expect(screen.getAllByTestId('background').map(el => el.dataset.gap)).toEqual(['20', '100']);
    });

    it('keeps only the major grid below zoom 0.3', () => {
      flow.zoom = 0.29;
      renderCanvas();

      expect(gridIds()).toEqual(['major']);
    });

    it('keeps both grids at exactly zoom 0.3', () => {
      flow.zoom = 0.3;
      renderCanvas();

      expect(gridIds()).toEqual(['minor', 'major']);
    });

    it('hides the React Flow attribution', () => {
      renderCanvas();

      expect(props().proOptions.hideAttribution).toBe(true);
    });
  });

  describe('states', () => {
    it('shows a loader and the loading text while loading', () => {
      seedErdTab({ status: 'loading' });
      renderCanvas();

      expect(screen.getByText('Loading diagram…')).toBeInTheDocument();
      expect(screen.queryByTestId('flow')).not.toBeInTheDocument();
    });

    it.each([
      ['error', 'Cannot read the schema.'],
      ['layoutError', 'Cannot arrange the diagram.'],
    ] as const)('shows the %s text instead of the diagram', (status, text) => {
      seedErdTab({ status });
      renderCanvas();

      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByTestId('flow')).not.toBeInTheDocument();
    });

    it('shows the empty text for a schema without tables', () => {
      seedErdTab({ tables: [], fks: [] });
      renderCanvas();

      expect(screen.getByText('No tables in this schema.')).toBeInTheDocument();
      expect(screen.queryByTestId('flow')).not.toBeInTheDocument();
    });

    it('draws the diagram when ready, with background and minimap', () => {
      renderCanvas();

      expect(screen.getByTestId('flow')).toBeInTheDocument();
      expect(screen.getAllByTestId('background')).toHaveLength(2);
      expect(screen.getByTestId('minimap')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });
  });

  describe('notices', () => {
    it('shows the disconnected strip over the diagram, which stays usable', () => {
      seedErdTab({ connected: false });
      renderCanvas();

      expect(screen.getByRole('status')).toHaveTextContent(
        'The connection is closed. Open this database again in the main window to refresh or edit.'
      );
      expect(screen.getByTestId('flow')).toBeInTheDocument();
    });

    it('prefers the disconnected strip over the picker instructions', () => {
      seedErdTab({ connected: false });
      renderCanvas({ active: true });

      expect(screen.getByRole('status')).toHaveTextContent('The connection is closed');
    });

    it('asks for the source column, then the target column while picking', () => {
      const { unmount } = renderCanvas({ active: true });
      expect(screen.getByRole('status')).toHaveTextContent(
        'Click the column that will hold the foreign key. Esc to cancel.'
      );
      unmount();

      renderCanvas({ active: true, source: { tableId: ORDERS.id, column: 'user_id' } });
      expect(screen.getByRole('status')).toHaveTextContent('Click the column it references. Esc to cancel.');
    });

    it.each([
      ['no source yet', null],
      ['the source already chosen', { tableId: ORDERS.id, column: 'user_id' }],
    ])('asks to zoom in below 0.3 while picking, with %s', (_, source) => {
      flow.zoom = 0.29;
      renderCanvas({ active: true, source });

      expect(screen.getByRole('status')).toHaveTextContent('Zoom in to see the columns. Esc to cancel.');
    });

    it('keeps the normal picker instructions at zoom 0.3', () => {
      flow.zoom = 0.3;
      renderCanvas({ active: true });

      expect(screen.getByRole('status')).toHaveTextContent('Click the column that will hold the foreign key');
    });

    it('shows no notice below 0.3 when not picking', () => {
      flow.zoom = 0.2;
      renderCanvas();

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('still prefers the disconnected strip below 0.3 while picking', () => {
      flow.zoom = 0.2;
      seedErdTab({ connected: false });
      renderCanvas({ active: true });

      expect(screen.getByRole('status')).toHaveTextContent('The connection is closed');
    });

    it('shows the picker strip also when there is no diagram yet', () => {
      seedErdTab({ status: 'loading' });
      renderCanvas({ active: true });

      expect(screen.getByRole('status')).toHaveTextContent('Click the column that will hold the foreign key');
    });
  });

  describe('React Flow settings', () => {
    it('is read only for connections, keyboard deletion and focus, and renders only what is visible', () => {
      renderCanvas();

      expect(props()).toMatchObject({
        nodesConnectable: false,
        connectOnClick: false,
        edgesFocusable: false,
        nodesFocusable: false,
        elementsSelectable: false,
        deleteKeyCode: null,
        onlyRenderVisibleElements: true,
        zoomOnDoubleClick: false,
        minZoom: 0.1,
        forceColorMode: 'light',
        nodesDraggable: true,
      });
      expect(props().nodeTypes.table).toBeTypeOf('object');
    });

    it('follows the dark color scheme', () => {
      localStorage.setItem('mantine-color-scheme-value', 'dark');
      renderCanvas();

      expect(props().forceColorMode).toBe('dark');
    });

    it('turns dragging off while picking columns', () => {
      renderCanvas({ active: true });

      expect(props().nodesDraggable).toBe(false);
    });

    it('builds a node per table at its stored position with sizes, measured size and one target and one source handle', () => {
      renderCanvas();

      const orders = diagramNode(ORDERS.id);
      const { width, height } = erdNodeSize(ORDERS, 16);
      expect(props().nodes).toHaveLength(2);
      expect(orders).toMatchObject({
        type: 'table',
        position: { x: 300, y: 40 },
        width,
        height,
        data: { table: ORDERS },
      });
      expect(orders.measured).toEqual({ width, height });
      expect(orders.handles).toEqual([
        { type: 'target', position: 'left', x: 0, y: -0.5, width: 1, height: 1 },
        { type: 'source', position: 'right', x: width, y: -0.5, width: 1, height: 1 },
      ]);
    });

    it('uses the root size stored with the tab and falls back to the origin for a table without position', () => {
      seedErdTab({ rootPx: 18, positions: {} });
      renderCanvas();

      expect(diagramNode(USERS.id).position).toEqual({ x: 0, y: 0 });
      expect(diagramNode(USERS.id).width).toBe(16 * 18);
    });

    it('outlines the viewport frame on the minimap with the accent color', () => {
      renderCanvas();

      const minimap = screen.getByTestId('minimap');
      expect(minimap).toHaveAttribute('data-mask-stroke-color', 'var(--ds-accent)');
      expect(minimap).toHaveAttribute('data-mask-stroke-width', '2');
    });

    it('scales the minimap with the interface size', () => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size: 'large' } });
      renderCanvas();

      expect(screen.getByTestId('minimap')).toHaveAttribute('data-width', String(Math.round(176 * 1.125)));
      expect(screen.getByTestId('minimap')).toHaveAttribute('data-height', String(Math.round(120 * 1.125)));
    });
  });

  describe('edges', () => {
    it('passes the fk edge type and edges carrying row offsets', () => {
      renderCanvas();

      expect(props().edgeTypes).toHaveProperty('fk');
      expect(props().edges[0]).toMatchObject({
        type: 'fk',
        data: { fkId: FK_USER.id, sourceOffset: erdRowCenter(1, 16), targetOffset: erdRowCenter(0, 16) },
      });
      expect(props().edges[0]).not.toHaveProperty('sourceHandle');
    });

    it('shows the foreign key name only on the selected edge, and highlights it', () => {
      seedErdTab({ selected: { kind: 'fk', id: FK_USER.id } });
      renderCanvas();

      expect(props().edges).toHaveLength(1);
      expect(props().edges[0]).toMatchObject({ label: FK_USER.name, className: classes.edgeSelected, zIndex: 1 });
    });

    it.each([
      ['nothing is selected', null],
      ['a table is selected', { kind: 'table' as const, id: ORDERS.id }],
    ])('hides the label when %s', (_, selected) => {
      seedErdTab({ selected });
      renderCanvas();

      expect(props().edges[0].label).toBeUndefined();
      expect(props().edges[0].className).toBeUndefined();
    });
  });

  describe('first draw and view', () => {
    it('fits the view and measures erd:render when the tab has no saved viewport', () => {
      const measure = vi.spyOn(performance, 'measure').mockImplementation((() => undefined) as never);
      renderCanvas();

      expect(props().fitView).toBe(true);
      expect(props().defaultViewport).toBeUndefined();
      expect(props().fitViewOptions).toMatchObject({ includeHiddenNodes: true, maxZoom: 1 });
      expect(measure).toHaveBeenCalledWith('erd:render', expect.objectContaining({ start: expect.any(Number) }));
      measure.mockRestore();
    });

    it('restores the saved viewport without fitting or measuring', () => {
      const measure = vi.spyOn(performance, 'measure').mockImplementation((() => undefined) as never);
      seedErdTab({ viewport: { x: 5, y: 6, zoom: 2 } });
      renderCanvas();

      expect(props().fitView).toBe(false);
      expect(props().defaultViewport).toEqual({ x: 5, y: 6, zoom: 2 });
      expect(measure).not.toHaveBeenCalled();
      measure.mockRestore();
    });
  });

  describe('saving the view', () => {
    it('stores the dragged positions and the viewport when the diagram is removed', () => {
      flow.api.getNodes.mockReturnValue([
        { id: USERS.id, position: { x: 1, y: 2 } },
        { id: ORDERS.id, position: { x: 3, y: 4 } },
      ]);
      flow.api.getViewport.mockReturnValue({ x: 7, y: 8, zoom: 0.5 });
      const { unmount } = renderCanvas();

      unmount();

      expect(saveView).toHaveBeenCalledWith(
        tabId,
        { [USERS.id]: { x: 1, y: 2 }, [ORDERS.id]: { x: 3, y: 4 } },
        { x: 7, y: 8, zoom: 0.5 }
      );
    });

    it('stores nothing when React Flow never finished initialising', () => {
      flow.autoInit = false;
      const { unmount } = renderCanvas();

      unmount();

      expect(saveView).not.toHaveBeenCalled();
    });

    it('keeps the dragging in local state: node changes update the nodes but not the store', () => {
      renderCanvas();
      const changes = Object.assign([{ type: 'position' }], {
        applyTo: (nodes: { id: string; position: unknown }[]) =>
          nodes.map(n => (n.id === USERS.id ? { ...n, position: { x: 99, y: 98 } } : n)),
      });

      act(() => props().onNodesChange(changes));

      expect(diagramNode(USERS.id).position).toEqual({ x: 99, y: 98 });
      expect(saveView).not.toHaveBeenCalled();
      expect(useErdStore.getState().tabs[tabId].positions[USERS.id]).toEqual({ x: 10, y: 20 });
    });
  });

  describe('selection and double click', () => {
    it('selects the clicked table, the clicked foreign key edge, and clears on the background', () => {
      renderCanvas();

      props().onNodeClick({}, { id: USERS.id });
      props().onEdgeClick({}, { data: { fkId: FK_USER.id } });
      props().onPaneClick();

      expect(select).toHaveBeenNthCalledWith(1, tabId, { kind: 'table', id: USERS.id });
      expect(select).toHaveBeenNthCalledWith(2, tabId, { kind: 'fk', id: FK_USER.id });
      expect(select).toHaveBeenNthCalledWith(3, tabId, null);
    });

    it('opens the table in the main window and brings that window to the front when connected', () => {
      renderCanvas();

      props().onNodeDoubleClick({}, { id: ORDERS.id, data: { table: ORDERS } });

      expect(Events.Emit).toHaveBeenCalledWith(AppEvents.DbOpenTable, {
        profileId: 'p1',
        database: 'app',
        schema: 'public',
        table: 'orders',
      });
      expect(Window.Get).toHaveBeenCalledWith('main');
      expect(main.UnMinimise).toHaveBeenCalledTimes(1);
      expect(main.Focus).toHaveBeenCalledTimes(1);
    });

    it('does nothing on double click when the connection is closed', () => {
      seedErdTab({ connected: false });
      renderCanvas();

      props().onNodeDoubleClick({}, { id: ORDERS.id, data: { table: ORDERS } });

      expect(Events.Emit).not.toHaveBeenCalled();
      expect(Window.Get).not.toHaveBeenCalled();
    });

    it('does nothing on double click while picking foreign key columns', () => {
      renderCanvas({ active: true });

      props().onNodeDoubleClick({}, { id: ORDERS.id, data: { table: ORDERS } });

      expect(Events.Emit).not.toHaveBeenCalled();
    });

    it('reads the connection state at click time, not at render time', () => {
      renderCanvas();
      act(() => useErdStore.setState(s => ({ tabs: { ...s.tabs, [tabId]: { ...s.tabs[tabId], connected: false } } })));

      props().onNodeDoubleClick({}, { id: ORDERS.id, data: { table: ORDERS } });

      expect(Events.Emit).not.toHaveBeenCalled();
    });
  });

  describe('floating zoom buttons', () => {
    it('SP-22 F8: zoom out, zoom in and fit view are filled gray', () => {
      renderCanvas();

      expect(fillsByName('Zoom out', 'Zoom in', 'Fit view')).toEqual({
        'Zoom out': 'gray',
        'Zoom in': 'gray',
        'Fit view': 'gray',
      });
    });

    it('zoom out, zoom in and fit the view', async () => {
      renderCanvas();

      await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
      await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
      await userEvent.click(screen.getByRole('button', { name: 'Fit view' }));

      expect(flow.api.zoomOut).toHaveBeenCalledTimes(1);
      expect(flow.api.zoomIn).toHaveBeenCalledTimes(1);
      expect(flow.api.fitView).toHaveBeenCalledWith(expect.objectContaining({ includeHiddenNodes: true, maxZoom: 1 }));
    });
  });

  describe('foreign key picking line', () => {
    it('draws the temporary line only after the source column is chosen', () => {
      flow.api.getNode.mockReturnValue(undefined);
      const { unmount } = renderCanvas({ active: true });
      expect(screen.queryByTestId('viewport-portal')).not.toBeInTheDocument();
      unmount();

      renderCanvas({ active: true, source: { tableId: ORDERS.id, column: 'user_id' } });
      expect(screen.getByTestId('viewport-portal')).toBeInTheDocument();
    });

    it('draws no line when not picking', () => {
      renderCanvas({ active: false, source: { tableId: ORDERS.id, column: 'user_id' } });

      expect(screen.queryByTestId('viewport-portal')).not.toBeInTheDocument();
    });
  });

  describe('relayout on interface size change', () => {
    it('lays out again when the tab was arranged at another root size', () => {
      seedErdTab({ rootPx: 14 });
      renderCanvas();

      expect(relayout).toHaveBeenCalledWith(tabId);
    });

    it('does nothing when the sizes match', () => {
      renderCanvas();

      expect(relayout).not.toHaveBeenCalled();
    });

    it('does nothing while the tab is not ready, since the load will use the current size', () => {
      seedErdTab({ rootPx: 14, status: 'loading' });
      renderCanvas();

      expect(relayout).not.toHaveBeenCalled();
    });

    it('lays out when the interface size changes while the tab is shown', () => {
      renderCanvas();
      document.documentElement.style.fontSize = '18px';

      act(() => useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS, size: 'large' } }));

      expect(relayout).toHaveBeenCalledWith(tabId);
      document.documentElement.style.fontSize = '';
    });
  });

  it('sends an empty database to the main window for a provider without databases', () => {
    seedErdTab({}, erdRequest({ database: '', provider: 'sqlite' }));
    useErdStore.setState({ relayout, select, saveView } as never);
    renderFor(erdTabId(erdRequest({ database: '', provider: 'sqlite' })));

    props().onNodeDoubleClick({}, { id: ORDERS.id, data: { table: ORDERS } });

    expect(Events.Emit).toHaveBeenCalledWith(AppEvents.DbOpenTable, expect.objectContaining({ database: '' }));
  });
});

function renderFor(id: string) {
  return renderWithProviders(
    <FkPickerProvider value={{ active: false, source: null, onToggle: vi.fn(), onPickColumn: vi.fn() }}>
      <ErdCanvas tabId={id} />
    </FkPickerProvider>
  );
}
