import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import SqlTabLabel from '@/pages/sql/components/SqlTabLabel';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import type { SqlTabFile } from '@/pages/sql/utils/sqlFile';
import { pgProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const PATH = 'C:\\work\\queries\\a.sql';
const tabId = () => useSqlTabStore.getState().activeTab;
const swatch = (container: HTMLElement) => container.querySelector<HTMLElement>('.mantine-ColorSwatch-root');

const fileOf = (over: Partial<SqlTabFile> = {}): SqlTabFile => ({
  path: PATH,
  encoding: 'UTF-8',
  bom: false,
  eol: 'crlf',
  stamp: '1:1',
  dirty: false,
  ...over,
});

const setTab = (patch: { file?: SqlTabFile; query?: string; profileId?: string | null }) => {
  const id = tabId();
  act(() => {
    useSqlTabStore.setState(s => {
      if (patch.file) s.tabList[id].file = patch.file;
      if (patch.profileId !== undefined) s.tabList[id].profileId = patch.profileId;
      if (patch.query !== undefined) s.queryByTab[id] = patch.query;
    });
  });
};

describe('SqlTabLabel file tabs', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({ dbProfiles: toProfileMap(pgProfile('mock-pg-local', { name: 'Local PostgreSQL' })) });
    useSqlTabStore.getState().reset();
  });

  it('shows the file name instead of the default name, and the full path as tooltip on hover', async () => {
    setTab({ file: fileOf() });
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    expect(screen.getByText('a.sql')).toBeInTheDocument();
    expect(screen.queryByText('New query')).not.toBeInTheDocument();

    await userEvent.hover(screen.getByText('a.sql'));

    expect(await screen.findByText(PATH)).toBeInTheDocument();
  });

  it('a file tab with a profile shows the file name and the status dot, not the profile name', () => {
    setTab({ file: fileOf(), profileId: 'mock-pg-local' });
    const { container } = renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    expect(screen.getByText('a.sql')).toBeInTheDocument();
    expect(screen.queryByText('Local PostgreSQL')).not.toBeInTheDocument();
    expect(swatch(container)).toBeInTheDocument();
  });

  it('shows the unsaved dot for a dirty file and no dot for a clean one', () => {
    setTab({ file: fileOf({ dirty: true }) });
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeInTheDocument();

    setTab({ file: fileOf({ dirty: false }) });

    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });

  it('a clean file tab with text has no dot (the file state decides, not the text)', () => {
    setTab({ file: fileOf(), query: 'SELECT 1' });
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('a draft shows the dot only while it has a non-blank character', () => {
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);
    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).not.toBeInTheDocument();

    act(() => useSqlTabStore.getState().setQuery(tabId(), 'SELECT 1'));
    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeInTheDocument();
    expect(screen.getByText('New query')).toBeInTheDocument();

    act(() => useSqlTabStore.getState().setQuery(tabId(), '   '));
    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });

  it('a table tab never shows the dot', () => {
    useSqlTabStore.getState().openTableTab('mock-pg-local', null, 'public', 'users');
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    expect(screen.getByText('users')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });

  it('typing into a file tab turns the dot on, saving turns it off', () => {
    setTab({ file: fileOf() });
    renderWithProviders(<SqlTabLabel tabId={tabId()} />);

    act(() => useSqlTabStore.getState().setQuery(tabId(), 'changed'));
    expect(screen.getByRole('img', { name: 'Unsaved changes' })).toBeInTheDocument();

    setTab({ file: fileOf({ dirty: false }) });
    expect(screen.queryByRole('img', { name: 'Unsaved changes' })).not.toBeInTheDocument();
  });
});
