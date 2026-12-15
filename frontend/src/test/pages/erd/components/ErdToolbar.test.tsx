import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdToolbar from '@/pages/erd/components/ErdToolbar';
import { FkPickerProvider } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const load = vi.fn();
const onToggleFk = vi.fn();
const onToggleObjects = vi.fn();
const onToggleProperties = vi.fn();

const renderToolbar = (
  props: { canCreateFk?: boolean; objectsOpen?: boolean; propertiesOpen?: boolean; active?: boolean } = {},
  tabId = erdTabId()
) =>
  renderWithProviders(
    <FkPickerProvider
      value={{ active: props.active ?? false, source: null, onToggle: onToggleFk, onPickColumn: vi.fn() }}
    >
      <ErdToolbar
        tabId={tabId}
        canCreateFk={props.canCreateFk ?? true}
        objectsOpen={props.objectsOpen ?? true}
        propertiesOpen={props.propertiesOpen ?? true}
        onToggleObjects={onToggleObjects}
        onToggleProperties={onToggleProperties}
      />
    </FkPickerProvider>
  );
const fkButton = () => screen.getByRole('button', { name: 'New Foreign Key' });

describe('ErdToolbar', () => {
  beforeEach(() => {
    load.mockReset();
    onToggleFk.mockReset();
    onToggleObjects.mockReset();
    onToggleProperties.mockReset();
    seedErdTab();
    useErdStore.setState({ load } as never);
  });

  it('shows the schema and the profile name with the database', () => {
    renderToolbar();

    expect(screen.getByText('public')).toBeInTheDocument();
    expect(screen.getByText('Local PG · app')).toBeInTheDocument();
  });

  it('shows only the profile name for a provider without database', () => {
    const sqlite = erdRequest({ database: '', provider: 'sqlite' });
    seedErdTab({}, sqlite);
    useErdStore.setState({ load } as never);
    renderToolbar({}, erdTabId(sqlite));

    expect(screen.getByText('Local PG')).toBeInTheDocument();
  });

  describe('Refresh', () => {
    it('reloads the tab and keeps the positions', async () => {
      renderToolbar();

      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

      expect(load).toHaveBeenCalledWith(erdTabId(), { keepPositions: true });
    });

    it.each([
      ['loading', { status: 'loading' as const }],
      ['disconnected', { connected: false }],
    ])('is disabled when the tab is %s', (_, patch) => {
      seedErdTab(patch);
      useErdStore.setState({ load } as never);
      renderToolbar();

      expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    });

    it.each(['error', 'layoutError'] as const)('is usable in the %s state so the user can retry', status => {
      seedErdTab({ status });
      useErdStore.setState({ load } as never);
      renderToolbar();

      expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
    });
  });

  describe('panel toggles', () => {
    it('call their handlers and reflect the open state in aria-pressed', async () => {
      renderToolbar({ objectsOpen: true, propertiesOpen: false });

      const objects = screen.getByRole('button', { name: 'Object list' });
      const properties = screen.getByRole('button', { name: 'Properties' });
      expect(objects).toHaveAttribute('aria-pressed', 'true');
      expect(properties).toHaveAttribute('aria-pressed', 'false');

      await userEvent.click(objects);
      await userEvent.click(properties);

      expect(onToggleObjects).toHaveBeenCalledTimes(1);
      expect(onToggleProperties).toHaveBeenCalledTimes(1);
    });
  });

  describe('New Foreign Key', () => {
    it('toggles the picker when enabled', async () => {
      renderToolbar();

      expect(fkButton()).toBeEnabled();
      expect(fkButton()).toHaveAttribute('aria-pressed', 'false');
      await userEvent.click(fkButton());

      expect(onToggleFk).toHaveBeenCalledTimes(1);
    });

    it('shows the pressed state while the picker is active', () => {
      renderToolbar({ active: true });

      expect(fkButton()).toHaveAttribute('aria-pressed', 'true');
    });

    it('is disabled when the tab cannot create foreign keys', () => {
      renderToolbar({ canCreateFk: false });

      expect(fkButton()).toBeDisabled();
    });

    it('explains why on SQLite, through a tooltip on the wrapper', async () => {
      seedErdTab({}, erdRequest({ provider: 'sqlite' }));
      useErdStore.setState({ load } as never);
      renderToolbar({ canCreateFk: false });

      fireEvent.mouseEnter(fkButton().parentElement as HTMLElement);

      expect(await screen.findByText('SQLite cannot add a foreign key to an existing table.')).toBeInTheDocument();
    });

    it('has no tooltip on other providers', async () => {
      renderToolbar({ canCreateFk: false });

      fireEvent.mouseEnter(fkButton().parentElement as HTMLElement);
      await act(async () => {});

      expect(screen.queryByText('SQLite cannot add a foreign key to an existing table.')).not.toBeInTheDocument();
    });
  });
});
