import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdWorkspace from '@/pages/erd/components/ErdWorkspace';
import { useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const splitter = vi.hoisted(() => ({
  toggleCollapse: vi.fn(),
  onCollapseChange: undefined as ((pane: number, value: boolean) => void) | undefined,
  hasRef: true,
}));

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);
vi.mock('@mantine/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@mantine/core')>();
  const Splitter = ({ children, splitterRef, onCollapseChange }: Record<string, any>) => {
    splitterRef.current = splitter.hasRef ? { toggleCollapse: splitter.toggleCollapse } : null;
    splitter.onCollapseChange = onCollapseChange;
    return <div data-testid="splitter">{children}</div>;
  };
  Splitter.Pane = ({ children, defaultSize }: { children: ReactNode; defaultSize: string }) => (
    <div data-testid="pane" data-size={defaultSize}>
      {children}
    </div>
  );
  return { ...actual, Splitter };
});
vi.mock('@/pages/erd/components/ErdToolbar', () => ({
  default: (props: Record<string, any>) => (
    <div
      data-testid="toolbar"
      data-can-create={String(props.canCreateFk)}
      data-objects={String(props.objectsOpen)}
      data-properties={String(props.propertiesOpen)}
    >
      <button type="button" onClick={props.onToggleObjects}>
        toggle objects
      </button>
      <button type="button" onClick={props.onToggleProperties}>
        toggle properties
      </button>
    </div>
  ),
}));
vi.mock('@/pages/erd/components/ErdObjectList', () => ({
  default: ({ tabId }: { tabId: string }) => <div>objects {tabId}</div>,
}));
vi.mock('@/pages/erd/components/ErdPropertyPanel', () => ({
  default: ({ tabId }: { tabId: string }) => <div>properties {tabId}</div>,
}));
vi.mock('@/pages/erd/components/ErdCanvas', () => ({
  default: function Canvas({ tabId }: { tabId: string }) {
    const { onToggle, active } = useFkPickerContext();
    return (
      <button type="button" onClick={onToggle}>
        canvas {tabId} {String(active)}
      </button>
    );
  },
}));

const tabId = erdTabId();
const toolbar = () => screen.getByTestId('toolbar');

describe('ErdWorkspace', () => {
  beforeEach(() => {
    splitter.toggleCollapse.mockReset();
    splitter.hasRef = true;
    seedErdTab();
  });

  it('lays out the toolbar and three panes of 18%, 60% and 22%, each given the tab', () => {
    renderWithProviders(<ErdWorkspace tabId={tabId} />);

    expect(screen.getAllByTestId('pane').map(p => p.dataset.size)).toEqual(['18%', '60%', '22%']);
    expect(screen.getByText(`objects ${tabId}`)).toBeInTheDocument();
    expect(screen.getByText(`properties ${tabId}`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `canvas ${tabId} false` })).toBeInTheDocument();
  });

  it('an empty tab shows the toolbar and a hint instead of the panes', () => {
    const blank = erdRequest({ profileId: '', profileName: '', provider: '', database: '', schema: '' });
    const id = seedErdTab({ status: 'new', connected: false, tables: [], fks: [] }, blank);
    renderWithProviders(<ErdWorkspace tabId={id} />);

    expect(toolbar()).toBeInTheDocument();
    expect(screen.getByText('Choose a profile and a database above to view its diagram.')).toBeInTheDocument();
    expect(screen.queryByTestId('splitter')).not.toBeInTheDocument();
    expect(screen.queryByText(/^objects/)).not.toBeInTheDocument();
  });

  it.each([
    ['a connected, ready diagram', {}, 'postgres', 'true'],
    ['a closed connection', { connected: false }, 'postgres', 'false'],
    ['a diagram that is still loading', { status: 'loading' as const }, 'postgres', 'false'],
    ['a diagram in error', { status: 'error' as const }, 'postgres', 'false'],
    ['SQLite', {}, 'sqlite', 'false'],
    ['MySQL', {}, 'mysql', 'true'],
  ])('allows creating foreign keys only for a connected, ready, non SQLite tab: %s', (_, patch, provider, expected) => {
    seedErdTab(patch, erdRequest({ provider }));
    renderWithProviders(<ErdWorkspace tabId={erdTabId(erdRequest({ provider }))} />);

    expect(toolbar()).toHaveAttribute('data-can-create', expected);
  });

  it('shares one picker between the toolbar and the canvas through the context', async () => {
    renderWithProviders(<ErdWorkspace tabId={tabId} />);

    await userEvent.click(screen.getByRole('button', { name: `canvas ${tabId} false` }));

    expect(screen.getByRole('button', { name: `canvas ${tabId} true` })).toBeInTheDocument();
  });

  it('leaves the picker mode when the tab stops allowing foreign keys', async () => {
    renderWithProviders(<ErdWorkspace tabId={tabId} />);
    await userEvent.click(screen.getByRole('button', { name: `canvas ${tabId} false` }));

    act(() => seedErdTab({ connected: false }));

    expect(screen.getByRole('button', { name: `canvas ${tabId} false` })).toBeInTheDocument();
  });

  describe('panels', () => {
    it('both start open', () => {
      renderWithProviders(<ErdWorkspace tabId={tabId} />);

      expect(toolbar()).toHaveAttribute('data-objects', 'true');
      expect(toolbar()).toHaveAttribute('data-properties', 'true');
    });

    it('collapse the left pane (0) and the right pane (2) from the toolbar buttons', async () => {
      renderWithProviders(<ErdWorkspace tabId={tabId} />);

      await userEvent.click(screen.getByRole('button', { name: 'toggle objects' }));
      await userEvent.click(screen.getByRole('button', { name: 'toggle properties' }));

      expect(splitter.toggleCollapse).toHaveBeenNthCalledWith(1, 0);
      expect(splitter.toggleCollapse).toHaveBeenNthCalledWith(2, 2);
    });

    it('do nothing when the splitter is not ready', async () => {
      splitter.hasRef = false;
      renderWithProviders(<ErdWorkspace tabId={tabId} />);

      await userEvent.click(screen.getByRole('button', { name: 'toggle objects' }));
      await userEvent.click(screen.getByRole('button', { name: 'toggle properties' }));

      expect(splitter.toggleCollapse).not.toHaveBeenCalled();
    });

    it('follow the collapsed state the splitter reports, pane by pane', () => {
      renderWithProviders(<ErdWorkspace tabId={tabId} />);

      act(() => splitter.onCollapseChange?.(0, true));
      expect(toolbar()).toHaveAttribute('data-objects', 'false');
      expect(toolbar()).toHaveAttribute('data-properties', 'true');

      act(() => splitter.onCollapseChange?.(2, true));
      expect(toolbar()).toHaveAttribute('data-properties', 'false');

      act(() => splitter.onCollapseChange?.(0, false));
      expect(toolbar()).toHaveAttribute('data-objects', 'true');
      expect(toolbar()).toHaveAttribute('data-properties', 'false');
    });
  });
});
