import { act, fireEvent, screen } from '@testing-library/react';
import { Profiler } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import DbProfileItem, { CARD_HEIGHT } from '@/pages/sql/navbar/DbProfileItem';
import treeClasses from '@/pages/sql/navbar/DbTreeRow.module.css';
import { type DbProfile, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { hoverCutText } from '@/test/_helpers/cutText';
import { pgProfile } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { declared, styleRules } from '@/test/_helpers/styleRules';

const scheme = vi.hoisted(() => ({ value: 'light' as 'light' | 'dark' }));
vi.mock('@mantine/core', async importActual => {
  const actual = await importActual<typeof import('@mantine/core')>();
  return { ...actual, useComputedColorScheme: () => scheme.value };
});

const onConnect = vi.fn();
const onToggleTree = vi.fn();

const pg: DbProfile = pgProfile('p1', {
  name: 'My PG',
  config: { host: 'db.local', port: 5433, database: 'app', username: 'u', sslMode: 'prefer' },
});

function renderItem(profile: Partial<DbProfile> = {}) {
  useDbProfileStore.setState({ dbProfiles: { p1: { ...pg, ...profile } } });
  return renderWithProviders(<DbProfileItem profileKey="p1" onConnect={onConnect} onToggleTree={onToggleTree} />);
}

const card = () => screen.getByText('My PG').closest<HTMLElement>('.mantine-Card-root')!;
const section = () => card().querySelectorAll<HTMLElement>('.mantine-Card-section')[1];
const status = () => card().querySelectorAll<HTMLElement>('.mantine-Card-section')[0];

describe('DbProfileItem', () => {
  beforeEach(() => {
    scheme.value = 'light';
    useDbProfileStore.setState({ dbProfiles: {}, busy: {} });
    onConnect.mockClear();
    useDbTreeStore.getState().reset();
    onToggleTree.mockClear();
  });

  it('exports the fixed card height', () => {
    expect(CARD_HEIGHT).toBe(68);
  });

  it('shows the name, host:port/database and the DB type badge for PostgreSQL', () => {
    renderItem();
    expect(screen.getByText('My PG')).toBeInTheDocument();
    expect(screen.getByText('db.local:5433/app')).toBeInTheDocument();
    expect(screen.getByText('PostgreSQL')).toBeInTheDocument();
  });

  it.each([
    ['an empty', ''],
    ['a missing', undefined],
  ])('shows the postgres login database for %s database of a PostgreSQL profile', (_n, database) => {
    renderItem({ config: { host: 'db.local', port: 5433, database, username: 'u', sslMode: 'prefer' } });
    expect(screen.getByText('db.local:5433/postgres')).toBeInTheDocument();
  });

  it('shows the file path and the SQLite badge for SQLite', () => {
    renderItem({ provider: 'sqlite', config: { filePath: 'C:/data/a.db', readOnly: false } });
    expect(screen.getByText('C:/data/a.db')).toBeInTheDocument();
    expect(screen.getByText('SQLite')).toBeInTheDocument();
  });

  it('carries the profile key for the shared context menu', () => {
    renderItem();
    expect(card()).toHaveAttribute('data-profile-key', 'p1');
  });

  it('renders nothing when the profile does not exist', () => {
    const { container } = renderWithProviders(
      <DbProfileItem profileKey="gone" onConnect={onConnect} onToggleTree={onToggleTree} />
    );
    expect(container.querySelector('.mantine-Card-root')).not.toBeInTheDocument();
  });

  it('connects on double click with the profile key', () => {
    renderItem();
    fireEvent.doubleClick(card());
    expect(onConnect).toHaveBeenCalledWith('p1');
  });

  describe('busy', () => {
    const loader = () => status().querySelector('.mantine-Loader-root');

    it('shows a loader instead of the status icon and blocks double click while busy', () => {
      useDbProfileStore.setState({ busy: { p1: true } });
      renderItem();
      expect(loader()).not.toBeNull();
      expect(status().querySelector('svg')).toBeNull();
      fireEvent.doubleClick(card());
      expect(onConnect).not.toHaveBeenCalled();
    });

    it('shows the icon and no loader when not busy', () => {
      renderItem();
      expect(loader()).toBeNull();
      expect(status().querySelector('svg')).not.toBeNull();
    });

    it('follows the store: loader appears then goes away, and double click works again', () => {
      renderItem();
      act(() => useDbProfileStore.setState({ busy: { p1: true } }));
      expect(loader()).not.toBeNull();
      act(() => useDbProfileStore.setState({ busy: {} }));
      expect(loader()).toBeNull();
      fireEvent.doubleClick(card());
      expect(onConnect).toHaveBeenCalledWith('p1');
    });

    it('ignores the busy flag of another profile', () => {
      useDbProfileStore.setState({ busy: { p2: true } });
      renderItem();
      expect(loader()).toBeNull();
    });
  });

  describe('re-render (D31e)', () => {
    const renderCounted = () => {
      const onRender = vi.fn();
      useDbProfileStore.setState({ dbProfiles: { p1: pg, p2: { ...pg, id: 'p2', name: 'Other' } } });
      renderWithProviders(
        <Profiler id="item" onRender={onRender}>
          <DbProfileItem profileKey="p1" onConnect={onConnect} onToggleTree={onToggleTree} />
        </Profiler>
      );
      onRender.mockClear();
      return onRender;
    };

    it('does not re-render when another profile changes', () => {
      const onRender = renderCounted();
      act(() => {
        useDbProfileStore.setState(s => ({
          dbProfiles: { ...s.dbProfiles, p2: { ...s.dbProfiles.p2, name: 'Renamed', isConnected: true } },
        }));
      });
      expect(onRender).not.toHaveBeenCalled();
      expect(screen.getByText('My PG')).toBeInTheDocument();
    });

    it('re-renders when its own profile changes', () => {
      const onRender = renderCounted();
      act(() => {
        useDbProfileStore.setState(s => ({
          dbProfiles: { ...s.dbProfiles, p1: { ...s.dbProfiles.p1, name: 'Renamed PG' } },
        }));
      });
      expect(onRender).toHaveBeenCalled();
      expect(screen.getByText('Renamed PG')).toBeInTheDocument();
    });
  });

  describe('status', () => {
    it('is red (disconnected) when not connected', () => {
      renderItem({ isConnected: false });
      expect(status().style.color).toBe('var(--mantine-color-red-light-color)');
      expect(status().style.backgroundColor).toBe('var(--mantine-color-red-light)');
    });

    it('is green (connected) when connected', () => {
      renderItem({ isConnected: true });
      expect(status().style.color).toBe('var(--mantine-color-green-light-color)');
      expect(status().style.backgroundColor).toBe('var(--mantine-color-green-light)');
    });

    it('swaps the icon with the connection state', () => {
      const { unmount } = renderItem({ isConnected: false });
      const disconnectedIcon = status().querySelector('svg')?.getAttribute('class');
      unmount();
      renderItem({ isConnected: true });
      expect(status().querySelector('svg')?.getAttribute('class')).not.toBe(disconnectedIcon);
    });
  });

  // SP-22 F4 bước 1 (UI-1): vạch màu không còn là phần tử, để ô trạng thái là con đầu của Card (hết khe trắng).
  describe('profile card without a stripe element (F4)', () => {
    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('has the status cell as the first child of a %s card and keeps --profile-color', (_n, isConnected) => {
      renderItem({ isConnected, color: '#ff0000' });

      expect(card().firstElementChild).toBe(status());
      expect(card().children).toHaveLength(2);
      expect(card().style.getPropertyValue('--profile-color')).toBe('#ff0000');
    });

    it('draws the left stripe with the ::before of the card', () => {
      renderItem({ color: '#ff0000' });
      const before = styleRules(s =>
        Array.from(card().classList).some(name => s === `.${name}::before` || s === `.${name}:before`)
      );

      expect(declared(before, 'content')).toBe('""');
      expect(declared(before, 'position')).toBe('absolute');
      expect(declared(before, 'width')).toBe('0.25rem');
      expect(declared(before, 'background-color')).toBe('var(--profile-color)');
    });
  });

  // RG-F4-01: thao tác trên thẻ giữ như cũ.
  describe('card interaction (RG-F4-01)', () => {
    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('does not connect on a single click on a %s card', (_n, isConnected) => {
      renderItem({ isConnected });

      fireEvent.click(status());
      fireEvent.click(screen.getByText('My PG'));

      expect(onConnect).not.toHaveBeenCalled();
    });

    it.each([
      ['connected', true],
      ['disconnected', false],
    ])('connects once on a double click on the status cell of a %s card', (_n, isConnected) => {
      renderItem({ isConnected });

      fireEvent.doubleClick(status());

      expect(onConnect.mock.calls).toEqual([['p1']]);
    });

    it('lets the shared context menu find the profile from the status cell and the name', () => {
      const seen: (string | undefined)[] = [];
      const listener = (e: Event) =>
        seen.push((e.target as HTMLElement).closest<HTMLElement>('[data-profile-key]')?.dataset.profileKey);
      document.addEventListener('contextmenu', listener);
      renderItem();

      fireEvent.contextMenu(status());
      fireEvent.contextMenu(screen.getByText('My PG'));
      document.removeEventListener('contextmenu', listener);

      expect(seen).toEqual(['p1', 'p1']);
    });
  });

  describe('object tree toggle', () => {
    it('has no chevron while the profile is not connected', () => {
      renderItem({ isConnected: false });
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('shows a "Show objects" chevron for a connected profile whose tree is closed', () => {
      renderItem({ isConnected: true });
      expect(screen.getByRole('button', { name: 'Show objects' })).toBeInTheDocument();
    });

    it('shows a "Hide objects" chevron while the tree is open, and follows the store', () => {
      renderItem({ isConnected: true });
      act(() => useDbTreeStore.setState({ opened: { p1: true } }));
      expect(screen.getByRole('button', { name: 'Hide objects' })).toBeInTheDocument();

      act(() => useDbTreeStore.setState({ opened: {} }));
      expect(screen.getByRole('button', { name: 'Show objects' })).toBeInTheDocument();
    });

    it('rotates the chevron only while the tree is open', () => {
      renderItem({ isConnected: true });
      const icon = () => screen.getByRole('button').querySelector('svg.lucide-chevron-right')!;
      expect(icon()).toHaveClass(treeClasses.chevronIcon);
      expect(icon()).not.toHaveClass(treeClasses.chevronOpen);

      act(() => useDbTreeStore.setState({ opened: { p1: true } }));
      expect(icon()).toHaveClass(treeClasses.chevronIcon, treeClasses.chevronOpen);

      act(() => useDbTreeStore.setState({ opened: {} }));
      expect(icon()).not.toHaveClass(treeClasses.chevronOpen);
    });

    it('asks the parent to toggle the tree of this profile, and does not connect', () => {
      renderItem({ isConnected: true });
      fireEvent.click(screen.getByRole('button', { name: 'Show objects' }));
      expect(onToggleTree).toHaveBeenCalledWith('p1');
      expect(onConnect).not.toHaveBeenCalled();
    });
  });

  describe('cut text (SP-22 layout F2)', () => {
    const longName = 'a-very-long-database-profile-name-that-does-not-fit-in-the-navbar';
    const longPath = 'C:/a/very/long/folder/path/that/does/not/fit/database.db';

    it.each([
      ['name', longName],
      ['location', longPath],
    ])('shows the whole %s in a tooltip when it is cut', async (_field, text) => {
      renderItem({ name: longName, provider: 'sqlite', config: { filePath: longPath, readOnly: false } });
      const tooltip = await hoverCutText(screen.getByText(text));

      expect(tooltip).toHaveTextContent(text);
    });

    it.each([
      ['PostgreSQL', {}],
      ['SQLite', { provider: 'sqlite', config: { filePath: 'C:/data/a.db', readOnly: false } }],
    ] as [string, Partial<DbProfile>][])(
      'gives the %s type badge its whole label as a native tooltip',
      (label, profile) => {
        renderItem(profile);

        expect(screen.getByTitle(label)).toHaveTextContent(label);
      }
    );
  });

  describe('colors', () => {
    it.each([
      ['the profile color', '#ff0000', '#ff0000'],
      ['the default color when empty', '', DEFAULT_PROFILE_COLOR],
      ['the default color when missing', undefined, DEFAULT_PROFILE_COLOR],
    ])('exposes %s as --profile-color for the left stripe', (_n, color, expected) => {
      renderItem({ color });
      expect(card().style.getPropertyValue('--profile-color')).toBe(expected);
    });

    it.each(['light', 'dark'] as const)('keeps the card neutral and the text on theme tokens in %s mode', mode => {
      scheme.value = mode;
      renderItem({ color: '#ff0000' });
      expect(card().style.backgroundColor).not.toContain('#ff0000');
      expect(card().style.backgroundColor).not.toContain('rgb(255, 0, 0)');
      expect(section().style.backgroundColor).not.toContain('#ff0000');
      expect(card().style.color).not.toBe('var(--mantine-color-black)');
      expect(card().style.color).not.toBe('var(--mantine-color-white)');
    });
  });

  it('SP-22 F8 (guard): the tree arrow keeps no background', () => {
    renderItem({ isConnected: true });

    expect(screen.getByRole('button', { name: /(Show|Hide) objects/ })).toHaveClass('ds-quiet');
  });
});
