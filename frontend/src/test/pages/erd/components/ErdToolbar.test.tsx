import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/common/theme/design.css';
import ErdToolbar from '@/pages/erd/components/ErdToolbar';
import { FkPickerProvider } from '@/pages/erd/hooks/useFkPicker';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { fillOf, fillsByName } from '@/test/_helpers/buttonFill';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded } from '@/test/_helpers/styleRules';

vi.mock('@/pages/erd/components/ErdPickers', () => ({
  default: ({ tabId }: { tabId: string }) => <div>pickers {tabId}</div>,
}));

const load = vi.fn();
const loadSchemaNames = vi.fn();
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
    loadSchemaNames.mockReset();
    onToggleFk.mockReset();
    onToggleObjects.mockReset();
    onToggleProperties.mockReset();
    seedErdTab();
    useErdStore.setState({ load, loadSchemaNames } as never);
  });

  it('shows the pickers of its tab', () => {
    renderToolbar();

    expect(screen.getByText(`pickers ${erdTabId()}`)).toBeInTheDocument();
  });

  describe('empty tab', () => {
    const blank = erdRequest({ profileId: '', profileName: '', provider: '', database: '', schema: '' });

    it('keeps only the pickers: no refresh, panel toggles or New Foreign Key', () => {
      const id = seedErdTab({ status: 'new', connected: false, tables: [], fks: [] }, blank);
      renderToolbar({}, id);

      expect(screen.getByText(`pickers ${id}`)).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('Refresh', () => {
    it('reloads the tab and keeps the positions', async () => {
      renderToolbar();

      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

      expect(load).toHaveBeenCalledWith(erdTabId(), { keepPositions: true });
    });

    it('reloads the schema list too, so a new schema shows up in the picker', async () => {
      renderToolbar();

      await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));

      expect(loadSchemaNames).toHaveBeenCalledWith(erdTabId());
    });

    it.each([
      ['loading', { status: 'loading' as const }],
      ['disconnected', { connected: false }],
    ])('is disabled when the tab is %s', (_, patch) => {
      seedErdTab(patch);
      useErdStore.setState({ load, loadSchemaNames } as never);
      renderToolbar();

      expect(screen.getByRole('button', { name: 'Refresh' })).toBeDisabled();
    });

    it.each(['error', 'layoutError'] as const)('is usable in the %s state so the user can retry', status => {
      seedErdTab({ status });
      useErdStore.setState({ load, loadSchemaNames } as never);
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
      useErdStore.setState({ load, loadSchemaNames } as never);
      renderToolbar({ canCreateFk: false });

      fireEvent.mouseEnter(fkButton().parentElement as HTMLElement);

      expect(await screen.findByText('SQLite cannot add a foreign key to an existing table.')).toBeInTheDocument();
      // Tooltip khác tên, nhưng accessible name vẫn là "New Foreign Key".
      expect(fkButton()).toBeDisabled();
    });

    it('shows the "New Foreign Key" tooltip on hover on other providers', async () => {
      renderToolbar();

      fireEvent.mouseEnter(fkButton().parentElement as HTMLElement);

      expect(await screen.findByRole('tooltip', { name: 'New Foreign Key' })).toBeInTheDocument();
      expect(screen.queryByText('SQLite cannot add a foreign key to an existing table.')).not.toBeInTheDocument();
    });

    it.each([
      [true, 'blue'],
      [false, 'gray'],
    ])('SP-22 F8: fills the button by the picking mode (active: %s -> %s)', (active, colour) => {
      renderToolbar({ active });

      expect(fillOf(fkButton())).toBe(colour);
      expect(fkButton()).toHaveAttribute('aria-pressed', String(active));
    });
  });

  describe('SP-22 F8: button colours', () => {
    it('fills Refresh blue', () => {
      renderToolbar();

      expect(fillOf(screen.getByRole('button', { name: 'Refresh' }))).toBe('blue');
    });

    it.each([
      [true, 'blue'],
      [false, 'gray'],
    ])('fills the panel toggles by their state (open: %s -> %s) and keeps aria-pressed', (open, colour) => {
      renderToolbar({ objectsOpen: open, propertiesOpen: open });

      expect(fillsByName('Object list', 'Properties')).toEqual({ 'Object list': colour, Properties: colour });
      for (const name of ['Object list', 'Properties']) {
        expect(screen.getByRole('button', { name })).toHaveAttribute('aria-pressed', String(open));
      }
    });

    it('colours the two panel toggles independently', () => {
      renderToolbar({ objectsOpen: true, propertiesOpen: false });

      expect(fillsByName('Object list', 'Properties')).toEqual({ 'Object list': 'blue', Properties: 'gray' });
    });
  });

  describe('SP-22 F11: the toolbar is one surface with the selected tab', () => {
    const bar = () => screen.getByText(/^pickers /).closest('.ds-bar') as HTMLElement;
    const background = (el: Element) => cascaded(el, 'background-color', 'background');

    it.each([
      ['a diagram', () => erdTabId()],
      ['an empty tab', () => seedErdTab({ status: 'new' }, erdRequest({ database: '', schema: '' }))],
    ])('uses the page background for %s and stays a bar', (_name, seed) => {
      renderToolbar({}, seed());

      expect(background(bar())).toBe('var(--mantine-color-body)');
      expect(cascaded(bar(), 'min-height')).toBe('3rem');
    });

    it('leaves the other bars of the app on the chrome colour', () => {
      renderToolbar();
      renderWithProviders(<div className="ds-bar">other bar</div>);

      expect(background(screen.getByText('other bar'))).toBe('var(--ds-chrome)');
    });
  });

  it.each(['Refresh', 'Object list', 'Properties'])('RG-F8-01: "%s" keeps its tooltip', async name => {
    renderToolbar();

    fireEvent.mouseEnter(screen.getByRole('button', { name }).parentElement as HTMLElement);

    expect(await screen.findByRole('tooltip', { name })).toBeInTheDocument();
  });

  it('RG-F8-01: one click calls refresh, the panel toggles and New Foreign Key once each', async () => {
    renderToolbar();

    for (const name of ['Refresh', 'Object list', 'Properties', 'New Foreign Key']) {
      await userEvent.click(screen.getByRole('button', { name }));
    }

    expect(load).toHaveBeenCalledTimes(1);
    expect(onToggleObjects).toHaveBeenCalledTimes(1);
    expect(onToggleProperties).toHaveBeenCalledTimes(1);
    expect(onToggleFk).toHaveBeenCalledTimes(1);
  });
});
