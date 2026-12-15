import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Window } from '@wailsio/runtime';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdApp from '@/pages/erd/ErdApp';
import { useErdEvents } from '@/pages/erd/hooks/useErdEvents';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/theme/design.css', () => ({}));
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

  it('shows the workspace of the active tab with the tab strip in the header', () => {
    seedErdTab();
    renderWithProviders(<ErdApp />);

    expect(screen.getByText(`workspace ${tabId}`)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'ERD public' })).toBeInTheDocument();
    expect(screen.queryByText(/No diagram is open/)).not.toBeInTheDocument();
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
