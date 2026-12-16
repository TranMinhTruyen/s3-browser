import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { TableInfoOutput } from '@wails/S3Browser/models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import TableStructureDetail from '@/pages/sql/components/tableStructure/TableStructureDetail';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { loadTableInfo } from '@/pages/sql/utils/dbObjectSource';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ loadTableInfo: vi.fn() }));
vi.mock('@/pages/sql/components/tableStructure/TableDataView', () => ({
  default: (props: { tabId: string; database: string | null; profileId: string; schema: string; table: string }) => (
    <div data-testid="data-view">{`${props.tabId}|${props.profileId}|${props.database ?? ''}|${props.schema}|${props.table}`}</div>
  ),
}));
// jsdom không có layout nên thay grid ảo bằng stub hiển thị dữ liệu được truyền vào.
vi.mock('@/components/display/dataGrid/DataGrid', () => ({
  default: (props: {
    columns: string[];
    rows: (string | null)[][];
    nullText: string;
    copyLabels: { copy: string; copyWithHeaders: string };
  }) => (
    <div
      data-testid="grid"
      data-null={props.nullText}
      data-copy={props.copyLabels.copy}
      data-copy-headers={props.copyLabels.copyWithHeaders}
    >
      <span>{props.columns.join('|')}</span>
      {props.rows.map(r => (
        <span key={r.join('|')}>{r.map(c => c ?? '<null>').join('|')}</span>
      ))}
    </div>
  ),
}));

const loadMock = vi.mocked(loadTableInfo);

const info = {
  columns: [{ cid: 0, name: 'id', type: 'INTEGER', notNull: true, defaultValue: null, pk: 1 }],
  indexes: [{ name: 'ix_users', unique: true, origin: 'c', partial: false, columns: ['email'] }],
  constraints: [{ kind: 'CHECK', name: 'ck', columns: ['id'], expression: 'id > 0' }],
  foreignKeys: [
    { id: 0, columns: ['org'], refTable: 'orgs', refColumns: ['id'], onUpdate: 'NO ACTION', onDelete: 'CASCADE' },
  ],
  ddl: 'CREATE TABLE users (id INTEGER);',
} as TableInfoOutput;

const tabId = () => useSqlTabStore.getState().activeTab;

const openTable = (profileId = 's1', database: string | null = null) => {
  useSqlTabStore.getState().openTableTab(profileId, database, 'main', 'users');
  return tabId();
};

const renderDetail = (id = openTable()) => renderWithProviders(<TableStructureDetail tabId={id} />);

const selectTab = (name: string) => userEvent.click(screen.getByRole('tab', { name }));
/** Panel của một tab con (mọi panel đều được mount nên tìm từng panel theo tab tương ứng). */
const panelOf = (name: string) =>
  document.getElementById(screen.getByRole('tab', { name }).getAttribute('aria-controls')!)!;
const gridOf = (name: string) => panelOf(name).querySelector('[data-testid=grid]');
const loaderOf = (name: string) => panelOf(name).querySelector('.mantine-Loader-root');
const DDL = 'CREATE TABLE users (id INTEGER);';
const LOAD_ERROR = 'Could not load the table structure';

beforeEach(() => {
  vi.clearAllMocks();
  useDbProfileStore.getState().reset();
  useSqlTabStore.getState().reset();
  useDbProfileStore.setState({
    dbProfiles: toProfileMap(sqliteProfile('s1', { isConnected: true }), pgProfile('pg1', { isConnected: true })),
  });
  loadMock.mockResolvedValue(info);
});

describe('TableStructureDetail', () => {
  it('shows the six sub tabs and starts on Data', async () => {
    renderDetail();
    await screen.findByTestId('data-view');

    expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Data',
      'Column',
      'Index',
      'Constraint',
      'FK',
      'Source',
    ]);
    expect(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
  });

  it('gives the Data view the tab, profile, database and table', async () => {
    const id = openTable();
    renderDetail(id);
    expect(await screen.findByTestId('data-view')).toHaveTextContent(`${id}|s1||main|users`);
  });

  it('gives the Data view the database of the tab', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    expect(await screen.findByTestId('data-view')).toHaveTextContent(`${id}|pg1|sales|main|users`);
  });

  it('does not load the structure on mount and renders nothing in the structure panels', async () => {
    renderDetail();
    await screen.findByTestId('data-view');

    expect(loadMock).not.toHaveBeenCalled();
    for (const name of ['Column', 'Index', 'Constraint', 'FK', 'Source']) {
      expect(panelOf(name)).toBeEmptyDOMElement();
    }
  });

  it('loads the structure on the first non-Data tab, without a database for SQLite', async () => {
    renderDetail();
    await selectTab('Column');

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));
    expect(loadMock).toHaveBeenCalledWith(
      { profileId: 's1', database: null, schema: 'main', table: 'users' },
      expect.any(AbortSignal)
    );
  });

  it('loads the structure from the database of the tab for a PostgreSQL profile', async () => {
    renderDetail(openTable('pg1', 'sales'));
    await selectTab('Index');

    await waitFor(() =>
      expect(loadMock).toHaveBeenCalledWith(
        { profileId: 'pg1', database: 'sales', schema: 'main', table: 'users' },
        expect.any(AbortSignal)
      )
    );
  });

  it('does not load again when a second structure tab is selected', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    await selectTab('Index');
    await waitFor(() => expect(gridOf('Index')).toBeInTheDocument());

    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('does not load again when going back to Data and then to another structure tab', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    await selectTab('Data');
    await selectTab('Source');

    await waitFor(() => expect(screen.getByText(DDL)).toBeInTheDocument());
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('loads again when the database changes while a structure tab is shown', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    await selectTab('Column');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));
    const firstSignal = loadMock.mock.calls[0][1];

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    expect(firstSignal.aborted).toBe(true);
    expect(loadMock).toHaveBeenLastCalledWith(
      { profileId: 'pg1', database: 'app', schema: 'main', table: 'users' },
      expect.any(AbortSignal)
    );
  });

  it('loads again when the table changes while a structure tab is shown', async () => {
    const { rerender } = renderDetail(openTable());
    await selectTab('Index');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    useSqlTabStore.getState().openTableTab('s1', null, 'main', 'orders');
    rerender(<TableStructureDetail tabId={tabId()} />);

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    expect(loadMock).toHaveBeenLastCalledWith(
      { profileId: 's1', database: null, schema: 'main', table: 'orders' },
      expect.any(AbortSignal)
    );
  });

  it('shows the spinner instead of the old structure right after the database changes', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());
    loadMock.mockReturnValue(new Promise(() => {}));

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));

    await waitFor(() => expect(loaderOf('Column')).toBeInTheDocument());
    expect(gridOf('Column')).not.toBeInTheDocument();
  });

  it('does not load when the database changes on Data and no structure tab was opened', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    await screen.findByTestId('data-view');

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));

    await waitFor(() => expect(screen.getByTestId('data-view')).toHaveTextContent('|pg1|app|'));
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('does not load when the database changes on Data after a structure tab was visited, only on the next tab', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    await selectTab('Column');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));
    await selectTab('Data');

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));

    await waitFor(() => expect(screen.getByTestId('data-view')).toHaveTextContent('|pg1|app|'));
    expect(loadMock).toHaveBeenCalledTimes(1);
    // Panel đã mở của bảng trước bị coi là chưa mở.
    expect(panelOf('Column')).toBeEmptyDOMElement();

    await selectTab('Index');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    expect(loadMock).toHaveBeenLastCalledWith(
      { profileId: 'pg1', database: 'app', schema: 'main', table: 'users' },
      expect.any(AbortSignal)
    );
  });

  it('renders only the opened panels and keeps them mounted after switching away', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    expect(panelOf('Index')).toBeEmptyDOMElement();
    expect(panelOf('Source')).toBeEmptyDOMElement();
    expect(screen.queryByText(DDL)).not.toBeInTheDocument();

    await selectTab('Source');
    await selectTab('Data');

    expect(gridOf('Column')).toBeInTheDocument();
    expect(screen.getByText(DDL)).toBeInTheDocument();
    expect(panelOf('Index')).toBeEmptyDOMElement();
  });

  it('keeps Data mounted from the start and across tab switches', async () => {
    renderDetail();
    expect(await screen.findByTestId('data-view')).toBeInTheDocument();

    await selectTab('Constraint');
    await selectTab('Data');

    expect(screen.getAllByTestId('data-view')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Data' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows a spinner in the opened tab while the structure loads', async () => {
    loadMock.mockReturnValue(new Promise(() => {}));
    renderDetail();
    await selectTab('Column');

    expect(loaderOf('Column')).toBeInTheDocument();
    expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument();
  });

  it('fills the Column grid with the translated headers and rows', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    expect(panelOf('Column')).toHaveTextContent('Name|Type|Nullable|Default|Primary key');
    expect(panelOf('Column')).toHaveTextContent('id|INTEGER|No|<null>|Yes');
    expect(gridOf('Column')).toHaveAttribute('data-null', 'NULL');
  });

  it('gives the structure grids the translated Copy labels of the context menu', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    expect(gridOf('Column')).toHaveAttribute('data-copy', 'Copy');
    expect(gridOf('Column')).toHaveAttribute('data-copy-headers', 'Copy with column names');
  });

  it.each([
    ['Index', 'Name|Unique|Origin|Partial|Columns', 'ix_users|Yes|c|No|email'],
    ['Constraint', 'Kind|Name|Columns|Expression', 'CHECK|ck|id|id > 0'],
    ['FK', 'Columns|Referenced table|Referenced columns|On update|On delete', 'org|orgs|id|NO ACTION|CASCADE'],
  ])('fills the %s grid', async (tab, headers, row) => {
    renderDetail();
    await selectTab(tab);
    await waitFor(() => expect(gridOf(tab)).toBeInTheDocument());

    expect(panelOf(tab)).toHaveTextContent(headers);
    expect(panelOf(tab)).toHaveTextContent(row);
  });

  it('shows the DDL in the Source tab', async () => {
    renderDetail();
    await selectTab('Source');
    await waitFor(() => expect(screen.getByText(DDL)).toBeInTheDocument());
  });

  it('shows the placeholder in Source when the structure has no DDL', async () => {
    loadMock.mockResolvedValue({ ...info, ddl: undefined } as unknown as TableInfoOutput);
    renderDetail();
    await selectTab('Source');
    await waitFor(() => expect(screen.getByText('No source available')).toBeInTheDocument());
  });

  it('shows the load error in the opened panels when GetTableInfo returns null, Data unaffected', async () => {
    loadMock.mockResolvedValue(null);
    renderDetail();
    await selectTab('Column');
    await selectTab('Source');

    await waitFor(() => expect(panelOf('Column')).toHaveTextContent(LOAD_ERROR));
    expect(panelOf('Source')).toHaveTextContent(LOAD_ERROR);
    expect(panelOf('Index')).toBeEmptyDOMElement();
    expect(screen.getByTestId('data-view')).toBeInTheDocument();
  });

  it('keeps the panels mounted when switching sub tabs, and does not load again', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    await selectTab('Index');
    await selectTab('Data');

    expect(screen.getByTestId('data-view')).toBeInTheDocument();
    expect(gridOf('Column')).toBeInTheDocument();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('aborts the call on unmount', async () => {
    loadMock.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));
    const signal = loadMock.mock.calls[0][1];
    expect(signal.aborted).toBe(false);

    unmount();

    expect(signal.aborted).toBe(true);
  });

  it('does not load again when the database changes away and back while on Data', async () => {
    const id = openTable('pg1', 'sales');
    renderDetail(id);
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());
    await selectTab('Data');

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));
    await waitFor(() => expect(screen.getByTestId('data-view')).toHaveTextContent('|pg1|app|'));
    act(() => useSqlTabStore.getState().setTabDatabase(id, 'sales'));
    await waitFor(() => expect(screen.getByTestId('data-view')).toHaveTextContent('|pg1|sales|'));

    expect(loadMock).toHaveBeenCalledTimes(1);
    expect(gridOf('Column')).toBeInTheDocument();
  });

  it('does nothing when the selected tab is clicked again', async () => {
    renderDetail();
    await selectTab('Column');
    await waitFor(() => expect(gridOf('Column')).toBeInTheDocument());

    await selectTab('Column');

    expect(screen.getByRole('tab', { name: 'Column' })).toHaveAttribute('aria-selected', 'true');
    expect(gridOf('Column')).toBeInTheDocument();
    expect(loadMock).toHaveBeenCalledTimes(1);
  });

  it('ignores a stale structure that resolves after the database changed', async () => {
    const id = openTable('pg1', 'sales');
    let resolveFirst!: (v: TableInfoOutput) => void;
    loadMock.mockReturnValueOnce(new Promise(r => (resolveFirst = r)));
    loadMock.mockResolvedValueOnce({ ...info, ddl: 'NEW DDL' } as TableInfoOutput);
    renderDetail(id);
    await selectTab('Source');
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    act(() => useSqlTabStore.getState().setTabDatabase(id, 'app'));
    await waitFor(() => expect(screen.getByText('NEW DDL')).toBeInTheDocument());
    await act(async () => resolveFirst(info));

    expect(screen.getByText('NEW DDL')).toBeInTheDocument();
    expect(screen.queryByText(DDL)).not.toBeInTheDocument();
  });

  it('renders nothing and does not load for a tab without a table, an unknown tab or a missing profile', () => {
    const sqlTab = tabId();
    const empty = () => screen.queryAllByRole('tab');

    const first = renderDetail(sqlTab);
    expect(empty()).toHaveLength(0);
    first.unmount();

    const second = renderDetail('nope');
    expect(empty()).toHaveLength(0);
    second.unmount();

    useSqlTabStore.getState().openTableTab('gone', null, 'main', 'users');
    renderDetail(tabId());
    expect(empty()).toHaveLength(0);
    expect(loadMock).not.toHaveBeenCalled();
  });

  describe('MongoDB collection', () => {
    beforeEach(() => {
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(pgProfile('mg1', { provider: 'mongodb', isConnected: true })),
      });
    });

    it('has only the Data tab and panel, and never loads the table structure', () => {
      renderDetail(openTable('mg1', 'app'));
      expect(screen.getAllByRole('tab').map(t => t.textContent)).toEqual(['Data']);
      expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
      expect(screen.getByTestId('data-view')).toHaveTextContent('mg1|app|main|users');
      expect(screen.queryByRole('tab', { name: 'Source' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('grid')).not.toBeInTheDocument();
      expect(loadMock).not.toHaveBeenCalled();
    });
  });

  it('keeps the six tabs of a SQL table', () => {
    renderDetail(openTable('pg1'));
    expect(screen.getAllByRole('tab')).toHaveLength(6);
  });
});
