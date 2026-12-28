import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdPickers from '@/pages/erd/components/ErdPickers';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { erdRequest, erdTabId, seedErdTab } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const pickTarget = vi.fn();
const loadDatabases = vi.fn();
const loadSchemaNames = vi.fn();

const profile = (id: string, name: string, provider: string, database?: string) => ({
  id,
  name,
  provider,
  config: database === undefined ? {} : { database },
});
const PG = profile('p1', 'Local PG', 'postgres', 'app');
const MY = profile('p2', 'Local MySQL', 'mysql', 'shop');
const LITE = profile('p3', 'Local SQLite', 'sqlite');
const NO_DB = profile('p4', 'Remote PG', 'postgres');

const seed = (store: object = {}, tab: Parameters<typeof seedErdTab>[0] = {}, request = erdRequest()) => {
  const id = seedErdTab({ schemas: ['public', 'sales'], ...tab }, request);
  useErdStore.setState({
    profiles: [PG, MY, LITE, NO_DB] as never,
    databases: { p1: ['app', 'sales_db'] },
    pickTarget,
    loadDatabases,
    loadSchemaNames,
    ...store,
  });
  return id;
};
const renderPickers = (id = erdTabId()) => renderWithProviders(<ErdPickers tabId={id} />);
const buttons = () => screen.getAllByRole('button');
const choose = async (button: HTMLElement, name: string) => {
  await userEvent.click(button);
  await userEvent.click(await screen.findByRole('option', { name, hidden: true }));
};
// Dropdown đã đóng vẫn còn trong DOM (ẩn bằng display), nên chỉ lấy option của dropdown đang mở.
const openOptions = () =>
  screen
    .queryAllByRole('option', { hidden: true })
    .filter(o => o.closest<HTMLElement>('.mantine-Combobox-dropdown')?.style.display !== 'none');
const optionNames = () => openOptions().map(o => o.textContent);

describe('ErdPickers', () => {
  beforeEach(() => {
    pickTarget.mockReset();
    loadDatabases.mockReset();
    loadSchemaNames.mockReset();
  });

  describe('which pickers show', () => {
    it('PostgreSQL: profile, database and schema with the current values', () => {
      renderPickers(seed());

      expect(buttons().map(b => b.textContent)).toEqual(['Local PG', 'app', 'public']);
    });

    it('SQL Server also has a schema picker', () => {
      const request = erdRequest({ provider: 'sqlserver', schema: 'dbo' });
      renderPickers(seed({}, {}, request));

      expect(buttons().map(b => b.textContent)).toEqual(['Local PG', 'app', 'dbo']);
    });

    it('MySQL: profile and database, no schema picker', () => {
      renderPickers(seed({}, {}, erdRequest({ provider: 'mysql', schema: 'app' })));

      expect(buttons()).toHaveLength(2);
    });

    it('SQLite: only the profile picker', () => {
      renderPickers(seed({}, {}, erdRequest({ provider: 'sqlite', database: '', schema: 'main' })));

      expect(buttons()).toHaveLength(1);
    });

    it('an empty tab shows the profile picker with its placeholder', () => {
      const blank = erdRequest({ profileId: '', profileName: '', provider: '', database: '', schema: '' });
      renderPickers(seed({}, { status: 'new', connected: false, schemas: null }, blank));

      expect(buttons().map(b => b.textContent)).toEqual(['Profile']);
    });

    it('has no clear button on any picker', () => {
      renderPickers(seed());

      expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    });
  });

  describe('loading the lists', () => {
    it('loads the databases of a connected multi-database profile, and the schemas when unknown', () => {
      renderPickers(seed({}, { schemas: null }));

      expect(loadDatabases).toHaveBeenCalledWith('p1');
      expect(loadSchemaNames).toHaveBeenCalledWith(erdTabId(), false);
    });

    it('asks the schema load to stay silent when loadDatabases also runs (only it reports the failure)', () => {
      renderPickers(seed({}, { schemas: null }));

      expect(loadDatabases).toHaveBeenCalledWith('p1');
      expect(loadSchemaNames).toHaveBeenCalledWith(erdTabId(), false);
    });

    it('lets the schema load report when the profile is not in the connected list (databases not loaded)', () => {
      renderPickers(seed({ profiles: [MY] }, { schemas: null }));

      expect(loadDatabases).not.toHaveBeenCalled();
      expect(loadSchemaNames).toHaveBeenCalledWith(erdTabId(), true);
    });

    it('does not load the schemas that are already there', () => {
      renderPickers(seed());

      expect(loadSchemaNames).not.toHaveBeenCalled();
    });

    it('does not load the schemas of a disconnected tab', () => {
      renderPickers(seed({}, { connected: false, schemas: null }));

      expect(loadSchemaNames).not.toHaveBeenCalled();
    });

    it('does not load databases for SQLite', () => {
      renderPickers(seed({}, {}, erdRequest({ provider: 'sqlite', database: '', schema: 'main' })));

      expect(loadDatabases).not.toHaveBeenCalled();
    });

    it('does not load databases of a profile that is no longer connected', () => {
      renderPickers(seed({ profiles: [MY] }));

      expect(loadDatabases).not.toHaveBeenCalled();
    });

    it('does not load databases for an empty tab', () => {
      const blank = erdRequest({ profileId: '', profileName: '', provider: '', database: '', schema: '' });
      renderPickers(seed({}, { status: 'new', connected: false }, blank));

      expect(loadDatabases).not.toHaveBeenCalled();
    });
  });

  describe('options', () => {
    it('lists the connected profiles', async () => {
      renderPickers(seed());

      await userEvent.click(buttons()[0]);

      expect(optionNames()).toEqual(['Local PG', 'Local MySQL', 'Local SQLite', 'Remote PG']);
    });

    it('still shows a profile that was disconnected, on top of the list', async () => {
      renderPickers(seed({ profiles: [MY] }));

      expect(buttons()[0]).toHaveTextContent('Local PG');
      await userEvent.click(buttons()[0]);

      expect(optionNames()).toEqual(['Local PG', 'Local MySQL']);
    });

    it('says only connected profiles are listed when there are none', async () => {
      const blank = erdRequest({ profileId: '', profileName: '', provider: '', database: '', schema: '' });
      renderPickers(seed({ profiles: [] }, { status: 'new', connected: false }, blank));

      await userEvent.click(buttons()[0]);

      expect(await screen.findByText('Only profiles connected in the main window are listed.')).toBeInTheDocument();
    });

    it('lists the databases of the server', async () => {
      renderPickers(seed());

      await userEvent.click(buttons()[1]);

      expect(optionNames()).toEqual(['app', 'sales_db']);
    });

    it('adds the current database while the list is not loaded', async () => {
      renderPickers(seed({ databases: {} }));

      await userEvent.click(buttons()[1]);

      expect(optionNames()).toEqual(['app']);
    });

    it('adds the current database when the server no longer lists it', async () => {
      renderPickers(seed({ databases: { p1: ['other'] } }));

      await userEvent.click(buttons()[1]);

      expect(optionNames()).toEqual(['app', 'other']);
    });

    it('lists the schemas of the database', async () => {
      renderPickers(seed());

      await userEvent.click(buttons()[2]);

      expect(optionNames()).toEqual(['public', 'sales']);
    });

    it('says when no schema was found', async () => {
      renderPickers(seed({}, { schemas: [] }, erdRequest({ schema: '' })));

      await userEvent.click(buttons()[2]);

      expect(await screen.findByText('No schemas found')).toBeInTheDocument();
    });

    it('keeps the current schema in the list even when the schemas are not loaded', async () => {
      renderPickers(seed({}, { schemas: null, connected: false }));

      await userEvent.click(buttons()[2]);

      expect(optionNames()).toEqual(['public']);
    });
  });

  describe('choosing', () => {
    it('a profile with a login database goes straight to that database, schema reset', async () => {
      renderPickers(seed());

      await choose(buttons()[0], 'Local MySQL');

      expect(pickTarget).toHaveBeenCalledWith(erdTabId(), {
        profileId: 'p2',
        profileName: 'Local MySQL',
        provider: 'mysql',
        database: 'shop',
        schema: '',
      });
    });

    it('a profile without a login database waits for the database', async () => {
      renderPickers(seed());

      await choose(buttons()[0], 'Remote PG');

      expect(pickTarget).toHaveBeenCalledWith(erdTabId(), expect.objectContaining({ profileId: 'p4', database: '' }));
    });

    it('a SQLite profile has no database', async () => {
      renderPickers(seed());

      await choose(buttons()[0], 'Local SQLite');

      expect(pickTarget).toHaveBeenCalledWith(
        erdTabId(),
        expect.objectContaining({ profileId: 'p3', provider: 'sqlite', database: '' })
      );
    });

    it('ignores a profile that is no longer connected', async () => {
      renderPickers(seed({ profiles: [MY] }));

      await choose(buttons()[0], 'Local PG');

      expect(pickTarget).not.toHaveBeenCalled();
    });

    it('choosing the current profile again does nothing (B6)', async () => {
      renderPickers(seed());

      await choose(buttons()[0], 'Local PG');

      expect(pickTarget).not.toHaveBeenCalled();
    });

    it('choosing the current database again keeps the schema, so the diagram stays (B6)', async () => {
      renderPickers(seed({}, {}, erdRequest({ schema: 'sales' })));

      await choose(buttons()[1], 'app');

      expect(pickTarget).toHaveBeenCalledWith(erdTabId(erdRequest({ schema: 'sales' })), {
        ...erdRequest({ schema: 'sales' }),
        schema: 'sales',
      });
    });

    it('a database keeps the profile and resets the schema', async () => {
      renderPickers(seed());

      await choose(buttons()[1], 'sales_db');

      expect(pickTarget).toHaveBeenCalledWith(erdTabId(), { ...erdRequest(), database: 'sales_db', schema: '' });
    });

    it('a schema keeps the profile and the database', async () => {
      renderPickers(seed());

      await choose(buttons()[2], 'sales');

      expect(pickTarget).toHaveBeenCalledWith(erdTabId(), { ...erdRequest(), schema: 'sales' });
    });
  });

  describe('while a target is being opened', () => {
    const picking = erdRequest({ database: 'sales_db', schema: '' });

    it('shows the new target, disables the schema picker and shows a loader', async () => {
      const { container } = renderPickers(seed({}, { pick: picking }));

      expect(buttons().map(b => b.textContent)).toEqual(['Local PG', 'sales_db', 'Schema']);
      expect(buttons()[2]).toBeDisabled();
      expect(container.querySelector('.mantine-Loader-root')).not.toBeNull();
    });

    it('offers no old schemas during the switch', async () => {
      renderPickers(seed({}, { pick: erdRequest({ schema: 'sales' }) }));

      expect(buttons()[2]).toHaveTextContent('sales');
      expect(buttons()[2]).toBeDisabled();
    });

    it('shows no loader while the pick still waits for a database', () => {
      const { container } = renderPickers(seed({}, { pick: erdRequest({ database: '', schema: '' }) }));

      expect(container.querySelector('.mantine-Loader-root')).toBeNull();
    });

    it('shows the loader for SQLite, which has no database to wait for', () => {
      const lite = erdRequest({ provider: 'sqlite', database: '', schema: 'main' });
      const { container } = renderPickers(seed({}, { pick: { ...lite, schema: '' } }, lite));

      expect(container.querySelector('.mantine-Loader-root')).not.toBeNull();
    });

    it('shows no loader when nothing is being opened', () => {
      const { container } = renderPickers(seed());

      expect(container.querySelector('.mantine-Loader-root')).toBeNull();
    });
  });
});
