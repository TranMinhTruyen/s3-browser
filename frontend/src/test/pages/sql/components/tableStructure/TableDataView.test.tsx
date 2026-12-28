import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CancelDbRequest } from '@wails/S3Browser/internal/handlers/dbhandler';
import { useImperativeHandle } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { showDateTimePickerModal } from '@/components/modals/lazyModals';
import TableDataView from '@/pages/sql/components/tableStructure/TableDataView';
import { useTableRows } from '@/pages/sql/hooks/useTableRows';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { isTableDirty } from '@/pages/sql/utils/dirtyTables';
import { commitTableChanges } from '@/pages/sql/utils/tableCommit';
import { fillOf, fillsByName } from '@/test/_helpers/buttonFill';
import { pgProfile, sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', async importOriginal => ({
  ...(await importOriginal<typeof import('@wails/S3Browser/internal/handlers/dbhandler')>()),
  CancelDbRequest: vi.fn(),
}));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/components/modals/lazyModals', () => ({ showDateTimePickerModal: vi.fn() }));
vi.mock('@/pages/sql/hooks/useTableRows', () => ({ useTableRows: vi.fn() }));
// Giữ toCommitInput thật để assert input gửi backend; chỉ giả lập lời gọi IPC.
vi.mock('@/pages/sql/utils/tableCommit', async importOriginal => ({
  ...(await importOriginal<typeof import('@/pages/sql/utils/tableCommit')>()),
  commitTableChanges: vi.fn(),
}));
// Prop edit gần nhất view truyền cho grid để test có thể mô phỏng thao tác của grid.
const grid = vi.hoisted(() => ({ edit: undefined as unknown as GridEdit, fit: vi.fn() }));
// jsdom không có layout nên thay grid ảo bằng stub hiển thị dữ liệu được truyền vào.
vi.mock('@/components/display/dataGrid/DataGrid', () => ({
  default: function MockDataGrid(props: {
    columns: string[];
    rows: (string | null)[][];
    nullText: string;
    hasMore: boolean;
    loading: boolean;
    onEndReached: () => void;
    edit: GridEdit;
    copyLabels: { copy: string; copyWithHeaders: string };
    ref?: React.Ref<{ fitColumns: () => void }>;
  }) {
    grid.edit = props.edit;
    useImperativeHandle(props.ref, () => ({ fitColumns: grid.fit }));
    return (
      <div
        data-testid="grid"
        data-columns={props.columns.join(',')}
        data-rows={props.rows.length}
        data-null={props.nullText}
        data-copy={props.copyLabels.copy}
        data-copy-headers={props.copyLabels.copyWithHeaders}
        data-has-more={String(props.hasMore)}
        data-loading={String(props.loading)}
      >
        <button type="button" onClick={props.onEndReached}>
          end
        </button>
      </div>
    );
  },
}));

const mongoView = vi.hoisted(() => ({ props: undefined as undefined | Record<string, any> }));
vi.mock('@/components/display/mongoView/MongoDocumentView', () => ({
  default: (props: Record<string, any>) => {
    mongoView.props = props;
    return (
      <button type="button" data-testid="mongo-view" onClick={props.onEndReached}>
        {props.rows.length}
      </button>
    );
  },
}));

const useRowsMock = vi.mocked(useTableRows);
const loadMore = vi.fn();
const setFetchAllRows = vi.fn();
const refresh = vi.fn();
const confirmShow = vi.mocked(ConfirmModal.show);
const commitMock = vi.mocked(commitTableChanges);

const state = (extra: Partial<ReturnType<typeof useTableRows>> = {}) =>
  useRowsMock.mockReturnValue({
    columns: ['id', 'name'],
    columnTypes: ['INTEGER', 'TEXT'],
    rows: [['1', 'a']],
    hasMore: true,
    loading: false,
    loadingMore: false,
    fetchAll: false,
    loadMore,
    setFetchAllRows,
    refresh,
    resetKey: 'k1',
    ...extra,
  });

const renderView = (database: string | null = null) =>
  renderWithProviders(<TableDataView tabId="t1" profileId="p1" database={database} schema="main" table="users" />);

beforeEach(() => {
  vi.clearAllMocks();
  state();
  useDbProfileStore.getState().reset();
});

describe('TableDataView', () => {
  it('loads the rows of the table of its tab', () => {
    renderView();
    expect(useRowsMock).toHaveBeenCalledWith('t1', 'p1', null, 'main', 'users');
  });

  it('passes the database of the tab to the rows hook', () => {
    renderView('sales');
    expect(useRowsMock).toHaveBeenCalledWith('t1', 'p1', 'sales', 'main', 'users');
  });

  it('shows a spinner and no grid while the first page loads', () => {
    state({ loading: true, columns: [], rows: [] });
    const { container } = renderView();
    expect(container.querySelector('.mantine-Loader-root')).toBeInTheDocument();
    expect(screen.queryByTestId('grid')).not.toBeInTheDocument();
  });

  it('gives the grid the columns, rows and the translated NULL text', () => {
    renderView();
    expect(screen.getByTestId('grid')).toHaveAttribute('data-columns', 'id,name');
    expect(screen.getByTestId('grid')).toHaveAttribute('data-rows', '1');
    expect(screen.getByTestId('grid')).toHaveAttribute('data-null', 'NULL');
    expect(screen.getByTestId('grid')).toHaveAttribute('data-has-more', 'true');
  });

  it('gives the grid the translated Copy labels of its context menu', () => {
    renderView();
    expect(screen.getByTestId('grid')).toHaveAttribute('data-copy', 'Copy');
    expect(screen.getByTestId('grid')).toHaveAttribute('data-copy-headers', 'Copy with column names');
  });

  it('loads the next page when the grid reaches its end', () => {
    renderView();
    fireEvent.click(screen.getByRole('button', { name: 'end' }));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('shows the loading-more line only while a page loads', () => {
    const { unmount } = renderView();
    expect(screen.queryByText('Loading more rows…')).not.toBeInTheDocument();
    expect(screen.getByTestId('grid')).toHaveAttribute('data-loading', 'false');
    unmount();

    state({ loadingMore: true });
    renderView();
    expect(screen.getByText('Loading more rows…')).toBeInTheDocument();
    expect(screen.getByTestId('grid')).toHaveAttribute('data-loading', 'true');
  });

  it('shows an empty grid when the table has no row', () => {
    state({ rows: [], hasMore: false });
    renderView();
    expect(screen.getByTestId('grid')).toHaveAttribute('data-rows', '0');
    expect(screen.getByTestId('grid')).toHaveAttribute('data-has-more', 'false');
  });

  describe('editing', () => {
    const button = (name: string) => screen.getByRole('button', { name });
    const select = (rows: number[]) => act(() => grid.edit.onSelectionChange(rows));

    it('gives the grid the pending edits and the translated labels', () => {
      renderView();
      expect(grid.edit.newRows).toEqual([]);
      expect(grid.edit.deleted.size).toBe(0);
      expect(grid.edit.edited.size).toBe(0);
      expect(grid.edit.labels).toEqual({
        setNull: 'Set NULL',
        deleteRows: 'Delete row',
        restoreRows: 'Restore row',
        rowNew: 'New row',
        rowEdited: 'Edited row',
        rowDeleted: 'Row to delete',
      });
    });

    it('has no toolbar while the first page loads', () => {
      state({ loading: true, columns: [], rows: [] });
      renderView();
      expect(screen.queryByRole('button', { name: 'Add row' })).not.toBeInTheDocument();
    });

    it('starts clean: nothing changed, Rollback and Delete disabled, tab not dirty', () => {
      renderView();
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      expect(button('Rollback')).toBeDisabled();
      expect(button('Delete row')).toBeDisabled();
      expect(isTableDirty('t1')).toBe(false);
    });

    it('Add row adds an empty row, counts it, enables Rollback and marks the tab dirty', () => {
      renderView();
      fireEvent.click(button('Add row'));
      expect(grid.edit.newRows).toEqual([[null, null]]);
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      expect(button('Rollback')).toBeEnabled();
      expect(isTableDirty('t1')).toBe(true);
    });

    it('counts edited and deleted rows from the grid', () => {
      renderView();
      act(() => grid.edit.onSetCell(0, 1, 'zzz'));
      expect(grid.edit.edited.get(0)?.get(1)).toBe('zzz');
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      act(() => grid.edit.onToggleDeleteRows([0]));
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      expect(grid.edit.deleted.has(0)).toBe(true);
    });

    it('Delete row deletes the selected rows; the button then offers Restore row for them', () => {
      renderView();
      select([0]);
      expect(button('Delete row')).toBeEnabled();
      fireEvent.click(button('Delete row'));
      expect(grid.edit.deleted.has(0)).toBe(true);
      expect(button('Restore row')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Delete row' })).not.toBeInTheDocument();

      fireEvent.click(button('Restore row'));
      expect(grid.edit.deleted.size).toBe(0);
      expect(button('Delete row')).toBeInTheDocument();
    });

    it('deleting a new row removes it; a selection of new and deleted rows does not offer Restore', () => {
      renderView();
      fireEvent.click(button('Add row'));
      select([0]);
      expect(button('Delete row')).toBeEnabled();
      fireEvent.click(button('Delete row'));
      expect(grid.edit.newRows).toEqual([]);
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();

      fireEvent.click(button('Add row'));
      act(() => grid.edit.onToggleDeleteRows([1]));
      select([0, 1]);
      expect(button('Delete row')).toBeInTheDocument();
    });

    it('Commit is disabled while nothing changed and enabled once something is pending', () => {
      renderView();
      expect(button('Commit')).toBeDisabled();
      fireEvent.click(button('Add row'));
      expect(button('Commit')).toBeEnabled();
      fireEvent.click(button('Rollback'));
      expect(button('Commit')).toBeDisabled();
    });

    it('Commit is disabled while another page loads', () => {
      state({ loadingMore: true });
      renderView();
      fireEvent.click(button('Add row'));
      expect(button('Commit')).toBeDisabled();
    });

    it('Fit columns is enabled with columns and loaded rows, and fits the grid when clicked', () => {
      renderView();
      expect(button('Fit columns to data')).toBeEnabled();
      fireEvent.click(button('Fit columns to data'));
      expect(grid.fit).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no loaded row', { rows: [] }],
      ['no column', { columns: [] }],
    ])('Fit columns is disabled with %s', (_name, extra) => {
      state(extra);
      renderView();
      expect(button('Fit columns to data')).toBeDisabled();
      fireEvent.click(button('Fit columns to data'));
      expect(grid.fit).not.toHaveBeenCalled();
    });

    it('Rollback drops every change and clears the dirty mark', () => {
      renderView();
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSetCell(1, 0, '9'));
      fireEvent.click(button('Rollback'));
      expect(grid.edit.newRows).toEqual([]);
      expect(grid.edit.edited.size).toBe(0);
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      expect(button('Rollback')).toBeDisabled();
      expect(isTableDirty('t1')).toBe(false);
    });

    it('drops the changes when the table (resetKey) changes', () => {
      const { rerender } = renderView();
      fireEvent.click(button('Add row'));
      state({ resetKey: 'k2' });
      rerender(<TableDataView tabId="t1" profileId="p1" database={null} schema="main" table="orders" />);
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      expect(isTableDirty('t1')).toBe(false);
    });

    it('clears the dirty mark when the view unmounts with changes', () => {
      const { unmount } = renderView();
      fireEvent.click(button('Add row'));
      expect(isTableDirty('t1')).toBe(true);
      unmount();
      expect(isTableDirty('t1')).toBe(false);
    });
  });

  describe('commit', () => {
    const button = (name: string) => screen.getByRole('button', { name });
    const setProfile = (profile: ReturnType<typeof sqliteProfile>) =>
      useDbProfileStore.setState({ dbProfiles: toProfileMap(profile) });
    const mongo = () => setProfile(pgProfile('p1', { provider: 'mongodb' } as Record<string, unknown>));
    const deferred = () => {
      let resolve!: (v: { ok: boolean; applied: number }) => void;
      const promise = new Promise<{ ok: boolean; applied: number }>(r => {
        resolve = r;
      });
      return { promise, resolve };
    };

    it('sends the pending changes with the tab, profile and table, then drops them, clears the selection and reloads', async () => {
      commitMock.mockResolvedValue({ ok: true, applied: 3 });
      state({
        rows: [
          ['1', 'a'],
          ['2', 'b'],
        ],
      });
      renderView('sales');
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSetCell(2, 1, 'zzz'));
      act(() => grid.edit.onSelectionChange([0]));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      expect(confirmShow).not.toHaveBeenCalled();
      expect(commitMock).toHaveBeenCalledWith(
        {
          tabId: 't1',
          profileId: 'p1',
          database: 'sales',
          schema: 'main',
          table: 'users',
          columns: ['id', 'name'],
          updates: [{ original: ['2', 'b'], changes: { name: 'zzz' } }],
          inserts: [[null, null]],
          deletes: [],
        },
        expect.objectContaining({ requestId: expect.any(String), cancelled: false })
      );
      await waitFor(() => expect(screen.getByText('Changed rows: 0')).toBeInTheDocument());
      expect(button('Delete row')).toBeDisabled();
      expect(button('Commit')).toBeDisabled();
      expect(isTableDirty('t1')).toBe(false);
    });

    it('omits the database from the input when the tab has none', async () => {
      commitMock.mockResolvedValue({ ok: true, applied: 1 });
      renderView();
      fireEvent.click(button('Add row'));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(commitMock).toHaveBeenCalledTimes(1));
      expect(commitMock.mock.calls[0][0]).not.toHaveProperty('database');
    });

    it('asks C000018 with the total and the delete count when rows are deleted, and commits on yes', async () => {
      confirmShow.mockResolvedValue(true);
      commitMock.mockResolvedValue({ ok: true, applied: 3 });
      state({
        rows: [
          ['1', 'a'],
          ['2', 'b'],
        ],
      });
      renderView();
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSetCell(2, 1, 'zzz'));
      act(() => grid.edit.onToggleDeleteRows([1]));
      fireEvent.click(button('Commit'));
      await waitFor(() =>
        expect(confirmShow).toHaveBeenCalledWith({
          type: 'warning',
          confirmCode: 'C000018',
          params: { total: 3, count: 1 },
        })
      );
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      expect(commitMock.mock.calls[0][0].deletes).toEqual([{ original: ['1', 'a'] }]);
    });

    it('declining the delete confirmation calls no IPC and keeps every change', async () => {
      confirmShow.mockResolvedValue(false);
      renderView();
      act(() => grid.edit.onToggleDeleteRows([0]));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(confirmShow).toHaveBeenCalledTimes(1));
      await act(async () => {});
      expect(commitMock).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      expect(button('Commit')).toBeEnabled();
    });

    it.each([
      ['SQL error, nothing written', 'sqlite', 0],
      ['SQL error even if the backend counted applied', 'sqlite', 2],
      ['MongoDB error before anything was written', 'mongodb', 0],
    ])('keeps the changes and does not reload on %s', async (_name, provider, applied) => {
      if (provider === 'mongodb') mongo();
      commitMock.mockResolvedValue({ ok: false, applied });
      renderView();
      fireEvent.click(button('Add row'));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(commitMock).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(button('Commit')).toBeEnabled());
      expect(refresh).not.toHaveBeenCalled();
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      expect(isTableDirty('t1')).toBe(true);
    });

    it('MongoDB that wrote some documents before failing still drops the changes and reloads', async () => {
      mongo();
      commitMock.mockResolvedValue({ ok: false, applied: 2 });
      renderView();
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSelectionChange([0]));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByText('Changed rows: 0')).toBeInTheDocument());
      expect(button('Commit')).toBeDisabled();
      expect(button('Delete row')).toBeDisabled();
    });

    it('MongoDB commits its documents as the single document column', async () => {
      mongo();
      commitMock.mockResolvedValue({ ok: true, applied: 1 });
      state({ columns: ['document'], rows: [['{"a":1}']] });
      renderView();
      const onSetDocs = mongoView.props?.onSetDocs as (v: ReadonlyMap<number, string | null>) => void;
      act(() => onSetDocs(new Map([[0, '{"a":2}']])));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      expect(commitMock.mock.calls[0][0]).toMatchObject({
        columns: ['document'],
        updates: [{ original: ['{"a":1}'], changes: { document: '{"a":2}' } }],
      });
    });

    it('locks the toolbar and the grid while committing and unlocks them when done', async () => {
      const call = deferred();
      commitMock.mockReturnValue(call.promise);
      renderView();
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSelectionChange([0]));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(button('Commit')).toBeDisabled());
      expect(button('Commit')).toHaveAttribute('data-loading', 'true');
      for (const name of ['Refresh', 'Add row', 'Delete row', 'Rollback']) expect(button(name)).toBeDisabled();
      expect(screen.getByRole('checkbox', { name: 'Fetch all data' })).toBeDisabled();
      expect(screen.getByTestId('grid').parentElement).toHaveAttribute('inert');

      await act(async () => call.resolve({ ok: false, applied: 0 }));
      await waitFor(() => expect(button('Commit')).toBeEnabled());
      for (const name of ['Refresh', 'Add row', 'Rollback']) expect(button(name)).toBeEnabled();
      expect(screen.getByRole('checkbox', { name: 'Fetch all data' })).toBeEnabled();
      expect(screen.getByTestId('grid').parentElement).not.toHaveAttribute('inert');
    });

    it('the MongoDB view keeps its edit state and onSetDocs while committing', async () => {
      mongo();
      const call = deferred();
      commitMock.mockReturnValue(call.promise);
      renderView();
      fireEvent.click(button('Add row'));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(button('Commit')).toBeDisabled());
      expect(mongoView.props?.edit.newRows).toHaveLength(1);
      expect(typeof mongoView.props?.onSetDocs).toBe('function');
      expect(screen.getByTestId('mongo-view').parentElement).toHaveAttribute('inert');
      await act(async () => call.resolve({ ok: true, applied: 1 }));
    });

    it('F18 step 2: cancels the running commit when the view unmounts and then touches no state or reload', async () => {
      vi.mocked(CancelDbRequest).mockResolvedValue({ result: true, messageList: [], body: true } as never);
      const call = deferred();
      commitMock.mockReturnValue(call.promise);
      const { unmount } = renderView();
      fireEvent.click(button('Add row'));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(commitMock).toHaveBeenCalledTimes(1));
      const request = commitMock.mock.calls[0][1];
      expect(request.cancelled).toBe(false);
      unmount();
      expect(request.cancelled).toBe(true);
      expect(CancelDbRequest).toHaveBeenCalledExactlyOnceWith({ requestId: request.requestId });
      await act(async () => call.resolve({ ok: true, applied: 1 }));
      expect(refresh).not.toHaveBeenCalled();
    });

    it('unmounting without a commit aborts nothing', () => {
      const { unmount } = renderView();
      expect(() => unmount()).not.toThrow();
    });

    it('is disabled with the read-only tooltip when the profile is read-only', async () => {
      setProfile(sqliteProfile('p1', { config: { filePath: 'C:/p1.db', readOnly: true } }));
      renderView();
      fireEvent.click(button('Add row'));
      expect(button('Commit')).toBeDisabled();
      await userEvent.hover(button('Commit').parentElement as HTMLElement);
      expect(await screen.findByText('The profile is read-only.')).toBeInTheDocument();
      expect(commitMock).not.toHaveBeenCalled();
    });

    it('is enabled without a tooltip when the profile is writable', async () => {
      setProfile(sqliteProfile('p1'));
      renderView();
      fireEvent.click(button('Add row'));
      expect(button('Commit')).toBeEnabled();
      await userEvent.hover(button('Commit').parentElement as HTMLElement);
      expect(screen.queryByText('The profile is read-only.')).not.toBeInTheDocument();
    });
  });
  describe('fetch all rows', () => {
    const box = () => screen.getByRole('checkbox', { name: 'Fetch all data' });
    const loader = (c: HTMLElement) => c.querySelector('.mantine-Loader-root');

    it('is an enabled, unticked checkbox while there are more rows', () => {
      const { container } = renderView();
      expect(box()).toBeEnabled();
      expect(box()).not.toBeChecked();
      expect(loader(container)).not.toBeInTheDocument();
    });

    it('ticking asks the hook to fetch all; unticking asks it to stop', () => {
      const { unmount } = renderView();
      fireEvent.click(box());
      expect(setFetchAllRows).toHaveBeenLastCalledWith(true);
      unmount();

      state({ fetchAll: true, loadingMore: true });
      renderView();
      expect(box()).toBeChecked();
      fireEvent.click(box());
      expect(setFetchAllRows).toHaveBeenLastCalledWith(false);
    });

    it('shows a loader only while fetching all', () => {
      state({ fetchAll: true, loadingMore: true });
      const { container, unmount } = renderView();
      expect(loader(container)).toBeInTheDocument();
      expect(box()).toBeEnabled();
      unmount();

      state({ fetchAll: true, loadingMore: false, hasMore: false });
      const second = renderView();
      expect(loader(second.container)).not.toBeInTheDocument();
    });

    it('is disabled while a normal page loads (not ticked)', () => {
      state({ loadingMore: true });
      const { container } = renderView();
      expect(box()).toBeDisabled();
      expect(loader(container)).not.toBeInTheDocument();
    });

    it('is disabled when there is no more data and it is not ticked', () => {
      state({ hasMore: false });
      renderView();
      expect(box()).toBeDisabled();
    });

    it('stays enabled when ticked even after everything was read', () => {
      state({ fetchAll: true, hasMore: false });
      renderView();
      expect(box()).toBeEnabled();
      expect(box()).toBeChecked();
    });

    it('shows a pointer cursor on the label when enabled and not-allowed when disabled', () => {
      const { unmount } = renderView();
      expect(screen.getByText('Fetch all data')).toHaveStyle({ cursor: 'pointer' });
      unmount();
      state({ hasMore: false });
      renderView();
      expect(screen.getByText('Fetch all data')).toHaveStyle({ cursor: 'not-allowed' });
    });

    it('clicking the label ticks the checkbox', () => {
      renderView();
      fireEvent.click(screen.getByText('Fetch all data'));
      expect(setFetchAllRows).toHaveBeenLastCalledWith(true);
    });
  });

  describe('loaded rows', () => {
    it('shows the loaded row count formatted for the language', () => {
      state({ rows: Array.from({ length: 1234 }, () => ['1', 'a']) });
      renderView();
      expect(screen.getByText('Loaded rows: 1,234')).toBeInTheDocument();
    });
  });

  describe('refresh', () => {
    const clickRefresh = () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    it('reloads at once when nothing changed, without asking', async () => {
      renderView();
      clickRefresh();
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      expect(confirmShow).not.toHaveBeenCalled();
    });

    it('with pending changes asks first; declining changes nothing', async () => {
      confirmShow.mockResolvedValue(false);
      renderView();
      fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
      clickRefresh();
      await waitFor(() =>
        expect(confirmShow).toHaveBeenCalledWith({
          type: 'warning',
          confirmCode: 'C000014',
          params: { table: 'users' },
        })
      );
      await act(async () => {});
      expect(refresh).not.toHaveBeenCalled();
      expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
    });

    it('with pending changes and a yes, drops them, clears the selection and reloads', async () => {
      confirmShow.mockResolvedValue(true);
      renderView();
      fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
      act(() => grid.edit.onSelectionChange([0]));
      expect(screen.getByRole('button', { name: 'Delete row' })).toBeEnabled();
      clickRefresh();
      await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Delete row' })).toBeDisabled();
    });
  });

  describe('date/time picker (R11)', () => {
    const pickerMock = vi.mocked(showDateTimePickerModal);
    const setProvider = (provider: 'sqlite' | 'postgres' | 'mongodb') =>
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(
          provider === 'sqlite' ? sqliteProfile('p1') : pgProfile('p1', { provider } as Record<string, unknown>)
        ),
      });
    // Cột 0 INTEGER, cột 1 DATETIME.
    const dateState = (types = ['INTEGER', 'DATETIME']) =>
      state({ columnTypes: types, rows: [['1', '2024-01-02 03:04:05']] });

    it('exposes a translated picker whose canPick depends on the column type only (not on the cell value)', () => {
      setProvider('sqlite');
      dateState();
      state({
        columnTypes: ['INTEGER', 'DATETIME'],
        rows: [
          ['1', 'not-a-date'],
          ['2', null],
        ],
      });
      renderView();
      const { picker } = grid.edit;
      expect(picker?.label).toBe('Choose date or time');
      expect(picker?.canPick(0, 0)).toBe(false);
      expect(picker?.canPick(0, 1)).toBe(true);
      expect(picker?.canPick(1, 1)).toBe(true);
      expect(picker?.canPick(0, 5)).toBe(false);
    });

    it.each([
      ['sqlite', 'TEXT'],
      ['sqlite', 'TIME'],
      ['postgres', 'text'],
    ] as const)('has no pickable column for %s %s', (provider, type) => {
      setProvider(provider);
      dateState(['INTEGER', type]);
      renderView();
      expect(grid.edit.picker?.canPick(0, 1)).toBe(false);
    });

    it('has no pickable column when the profile is unknown or MongoDB', () => {
      dateState(['date', 'datetime']);
      renderView();
      expect(grid.edit.picker?.canPick(0, 1)).toBe(false);
      cleanup();
      setProvider('mongodb');
      renderView();
      expect(grid.edit.picker?.canPick(0, 1)).toBe(false);
    });

    it('onPick opens the dialog with the column target and the text, then writes the chosen value as a pending edit', async () => {
      setProvider('postgres');
      state({ columnTypes: ['int4', 'timestamptz'], rows: [['1', '2024-01-02 03:04:05+00']] });
      pickerMock.mockResolvedValue('2024-01-09 03:04:05+00');
      renderView();

      act(() => grid.edit.picker?.onPick(0, 1, '2024-01-02 03:04:05+00'));

      expect(pickerMock).toHaveBeenCalledExactlyOnceWith({
        target: { kind: 'datetime', sep: ' ', tail: '+00', utc: true },
        text: '2024-01-02 03:04:05+00',
      });
      await waitFor(() => expect(screen.getByText('Changed rows: 1')).toBeInTheDocument());
      expect(grid.edit.edited.get(0)?.get(1)).toBe('2024-01-09 03:04:05+00');
    });

    it.each([
      ['cancelled', null],
      ['chunk failed to load', undefined],
    ])('onPick changes nothing when the dialog is %s', async (_n, value) => {
      setProvider('sqlite');
      dateState();
      pickerMock.mockResolvedValue(value as never);
      renderView();

      act(() => grid.edit.picker?.onPick(0, 1, 'x'));
      await waitFor(() => expect(pickerMock).toHaveBeenCalled());
      await act(async () => {});

      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
    });

    it('onPick does nothing for a column without a target', () => {
      setProvider('sqlite');
      dateState();
      renderView();
      grid.edit.picker?.onPick(0, 0, '1');
      expect(pickerMock).not.toHaveBeenCalled();
    });

    it('Commit sends the value chosen in the dialog (RG-F23-07)', async () => {
      setProvider('sqlite');
      dateState();
      pickerMock.mockResolvedValue('2024-01-09 03:04:05');
      commitMock.mockResolvedValue({ ok: true, applied: 1 });
      renderView();

      act(() => grid.edit.picker?.onPick(0, 1, '2024-01-02 03:04:05'));
      await waitFor(() => expect(screen.getByText('Changed rows: 1')).toBeInTheDocument());
      fireEvent.click(screen.getByRole('button', { name: 'Commit' }));

      await waitFor(() => expect(commitMock).toHaveBeenCalledTimes(1));
      expect(commitMock.mock.calls[0][0]).toMatchObject({
        columns: ['id', 'name'],
        updates: [{ original: ['1', '2024-01-02 03:04:05'], changes: { name: '2024-01-09 03:04:05' } }],
      });
    });

    it('keeps the picker stable between renders with the same columns', () => {
      setProvider('sqlite');
      dateState();
      const { rerender } = renderView();
      const first = grid.edit.picker;
      rerender(<TableDataView tabId="t1" profileId="p1" database={null} schema="main" table="users" />);
      expect(grid.edit.picker).toBe(first);
    });
  });

  describe('profile provider', () => {
    const useProfile = (provider: 'sqlite' | 'mongodb' | 'postgres') =>
      useDbProfileStore.setState({
        dbProfiles: toProfileMap(
          provider === 'sqlite' ? sqliteProfile('p1') : pgProfile('p1', { provider } as Record<string, unknown>)
        ),
      });

    it.each(['sqlite', 'postgres'] as const)('keeps the grid and every edit control for %s', provider => {
      useProfile(provider);
      renderView();
      expect(screen.getByTestId('grid')).toBeInTheDocument();
      expect(screen.queryByTestId('mongo-view')).not.toBeInTheDocument();
      for (const name of ['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback', 'Fit columns to data']) {
        expect(screen.getByRole('button', { name })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: 'Commit' })).toBeDisabled();
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
    });

    it('keeps the grid when the profile is not loaded', () => {
      renderView();
      expect(screen.getByTestId('grid')).toBeInTheDocument();
    });

    it('shows the Mongo document view with the edit controls, only Fit columns is hidden', () => {
      useProfile('mongodb');
      renderView();
      expect(screen.getByTestId('mongo-view')).toHaveTextContent('1');
      expect(screen.queryByTestId('grid')).not.toBeInTheDocument();
      for (const name of ['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback']) {
        expect(screen.getByRole('button', { name })).toBeInTheDocument();
      }
      expect(screen.getByRole('button', { name: 'Commit' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Fit columns to data' })).not.toBeInTheDocument();
      expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      expect(screen.getByText('Loaded rows: 1')).toBeInTheDocument();
      expect(screen.getByRole('checkbox')).toBeInTheDocument();
    });

    describe('MongoDB edits share the pending-change state of SQL tables', () => {
      const MONGO_ROWS = [['{"a":1}']];
      const edit = () => mongoView.props?.edit as GridEdit;

      it('counts a document edit, marks the tab dirty and drops the edit on Rollback', () => {
        useProfile('mongodb');
        state({ columns: ['doc'], rows: MONGO_ROWS });
        const { unmount } = renderView();
        expect(isTableDirty('t1')).toBe(false);
        expect(screen.getByRole('button', { name: 'Rollback' })).toBeDisabled();
        act(() => edit().onSetCell(0, 0, '{"a":2}'));
        expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
        expect(edit().edited.get(0)?.get(0)).toBe('{"a":2}');
        expect(isTableDirty('t1')).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Rollback' }));
        expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
        expect(isTableDirty('t1')).toBe(false);
        act(() => edit().onSetCell(0, 0, '{"a":3}'));
        expect(isTableDirty('t1')).toBe(true);
        unmount();
        expect(isTableDirty('t1')).toBe(false);
      });

      it('onSetDocs writes the documents of several rows into column 0 in one update', () => {
        useProfile('mongodb');
        state({ columns: ['doc'], rows: [['{"a":1}'], ['{"a":2}'], ['{"a":3}']] });
        renderView();
        const onSetDocs = mongoView.props?.onSetDocs as (values: ReadonlyMap<number, string | null>) => void;
        act(() =>
          onSetDocs(
            new Map<number, string | null>([
              [0, '{"a":10}'],
              [2, null],
            ])
          )
        );
        expect(edit().edited.get(0)?.get(0)).toBe('{"a":10}');
        expect(edit().edited.get(2)?.get(0)).toBeNull();
        expect(edit().edited.has(1)).toBe(false);
        expect(screen.getByText('Changed rows: 2')).toBeInTheDocument();
        expect(isTableDirty('t1')).toBe(true);

        // Về lại document gốc xoá thay đổi của hàng đó.
        act(() => onSetDocs(new Map([[0, '{"a":1}']])));
        expect(edit().edited.has(0)).toBe(false);
        expect(screen.getByText('Changed rows: 1')).toBeInTheDocument();
      });

      it('keeps the same onSetDocs while the rows do not change', () => {
        useProfile('mongodb');
        state({ columns: ['doc'], rows: MONGO_ROWS });
        const { rerender } = renderView();
        const first = mongoView.props?.onSetDocs;
        rerender(<TableDataView tabId="t1" profileId="p1" database={null} schema="main" table="users" />);
        expect(mongoView.props?.onSetDocs).toBe(first);
      });

      it('Add row adds a new document, Delete row deletes the selected one, Commit is then enabled', () => {
        useProfile('mongodb');
        state({ columns: ['doc'], rows: MONGO_ROWS });
        renderView();
        fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
        expect(edit().newRows).toHaveLength(1);
        act(() => edit().onSelectionChange([1]));
        fireEvent.click(screen.getByRole('button', { name: 'Delete row' }));
        expect(edit().deleted.has(0)).toBe(true);
        expect(screen.getByText('Changed rows: 2')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Commit' })).toBeEnabled();
      });

      it('Refresh with a pending edit asks C000014 and, on yes, drops it and reloads', async () => {
        confirmShow.mockResolvedValue(true);
        useProfile('mongodb');
        state({ columns: ['doc'], rows: MONGO_ROWS });
        renderView();
        act(() => edit().onSetCell(0, 0, '{"a":2}'));
        fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
        await waitFor(() =>
          expect(confirmShow).toHaveBeenCalledWith({
            type: 'warning',
            confirmCode: 'C000014',
            params: { table: 'users' },
          })
        );
        await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
        expect(screen.getByText('Changed rows: 0')).toBeInTheDocument();
      });
    });

    it('gives the MongoDB view the NULL text, Copy labels, edit and paging state, and loads the next page at its end', () => {
      useProfile('mongodb');
      state({ loadingMore: true });
      renderView();
      expect(mongoView.props).toMatchObject({
        nullText: 'NULL',
        copyLabels: { copy: 'Copy', copyWithHeaders: 'Copy with column names' },
        hasMore: true,
        loading: true,
      });
      expect(mongoView.props?.edit).toMatchObject({ newRows: [], labels: { rowNew: 'New row' } });
      fireEvent.click(screen.getByTestId('mongo-view'));
      expect(loadMore).toHaveBeenCalledTimes(1);
    });
  });

  describe('F1: icon toolbar', () => {
    const button = (name: string) => screen.getByRole('button', { name });
    const select = (rows: number[]) => act(() => grid.edit.onSelectionChange(rows));
    const setProfile = (profile: ReturnType<typeof sqliteProfile>) =>
      useDbProfileStore.setState({ dbProfiles: toProfileMap(profile) });
    const writable = () => setProfile(sqliteProfile('p1'));
    const readOnly = () => setProfile(sqliteProfile('p1', { config: { filePath: 'C:/p1.db', readOnly: true } }));
    const hoverTooltip = async (name: string) => {
      // Nút bị khoá không phát sự kiện chuột nên rê vào lớp bọc của nó.
      await userEvent.hover(button(name).parentElement as HTMLElement);
      return screen.findByRole('tooltip');
    };
    const NAMES = ['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback', 'Fit columns to data'];

    it('draws the six buttons as icons only, in the same order', () => {
      writable();
      renderView();
      const found = NAMES.map(button);
      for (const el of found) {
        expect(el).toHaveClass('mantine-ActionIcon-root');
        expect(el).toHaveTextContent(/^$/);
        expect(el.querySelector('svg')).toBeInTheDocument();
      }
      for (let i = 1; i < found.length; i++) {
        expect(found[i - 1].compareDocumentPosition(found[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      }
      expect(document.querySelector('.mantine-Button-root')).not.toBeInTheDocument();
    });

    it.each(NAMES)('shows "%s" in the tooltip of its button, enabled or not', async name => {
      writable();
      renderView();
      expect(await hoverTooltip(name)).toHaveTextContent(name);
    });

    it('SP-22 F8: colours every data toolbar button by its action', () => {
      writable();
      renderView();

      expect(fillsByName('Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback', 'Fit columns to data')).toEqual({
        Refresh: 'blue',
        'Add row': 'blue',
        'Delete row': 'red',
        Commit: 'green',
        Rollback: 'gray',
        'Fit columns to data': 'gray',
      });
    });

    it('SP-22 F8: Restore row is filled gray once the selected row is marked', () => {
      writable();
      renderView();
      select([0]);

      fireEvent.click(screen.getByRole('button', { name: 'Delete row' }));

      expect(fillOf(screen.getByRole('button', { name: 'Restore row' }))).toBe('gray');
    });

    it('turns Delete row into a Restore row icon once the selected row is marked', async () => {
      writable();
      renderView();
      select([0]);
      expect(button('Delete row')).toHaveClass('mantine-ActionIcon-root');
      expect(button('Delete row').getAttribute('style')).toContain('red');
      fireEvent.click(button('Delete row'));
      expect(button('Restore row')).toHaveClass('mantine-ActionIcon-root');
      expect(button('Restore row').getAttribute('style')).toContain('gray');
      expect(await hoverTooltip('Restore row')).toHaveTextContent('Restore row');
    });

    it('explains a locked Commit in its tooltip while keeping its name', async () => {
      readOnly();
      renderView();
      fireEvent.click(button('Add row'));
      expect(button('Commit')).toBeDisabled();
      expect(button('Commit')).toHaveClass('mantine-ActionIcon-root');
      expect(await hoverTooltip('Commit')).toHaveTextContent('The profile is read-only.');
    });
  });

  describe('RG-F1-01: disabled states and calls of the toolbar', () => {
    const button = (name: string) => screen.getByRole('button', { name });
    const setProfile = (profile: ReturnType<typeof sqliteProfile>) =>
      useDbProfileStore.setState({ dbProfiles: toProfileMap(profile) });
    const disabled = () =>
      ['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback', 'Fit columns to data'].filter(name =>
        // Nút xoá đổi tên thành Restore row khi hàng đang chọn đã đánh dấu xoá.
        screen
          .getByRole('button', { name: name === 'Delete row' ? /^(Delete|Restore) row$/ : name })
          .hasAttribute('disabled')
      );

    it('clean, selected, dirty: the same buttons lock and each click acts once', async () => {
      setProfile(sqliteProfile('p1'));
      renderView();
      expect(disabled()).toEqual(['Delete row', 'Commit', 'Rollback']);
      // Refresh là handler bất đồng bộ: nút tự khoá cho tới khi xong.
      await act(async () => void fireEvent.click(button('Refresh')));
      expect(refresh).toHaveBeenCalledTimes(1);
      fireEvent.click(button('Fit columns to data'));
      expect(grid.fit).toHaveBeenCalledTimes(1);

      act(() => grid.edit.onSelectionChange([0]));
      expect(disabled()).toEqual(['Commit', 'Rollback']);
      fireEvent.click(button('Delete row'));
      expect([...grid.edit.deleted]).toEqual([0]);
      expect(disabled()).toEqual([]);
      fireEvent.click(button('Restore row'));
      expect(grid.edit.deleted.size).toBe(0);

      fireEvent.click(button('Add row'));
      expect(grid.edit.newRows).toHaveLength(1);
      fireEvent.click(button('Rollback'));
      expect(grid.edit.newRows).toHaveLength(0);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it('read-only keeps only Commit locked for a dirty table', () => {
      setProfile(sqliteProfile('p1', { config: { filePath: 'C:/p1.db', readOnly: true } }));
      renderView();
      act(() => grid.edit.onSelectionChange([0]));
      fireEvent.click(button('Add row'));
      expect(disabled()).not.toContain('Rollback');
      expect(disabled()).toContain('Commit');
      fireEvent.click(button('Commit'));
      expect(commitMock).not.toHaveBeenCalled();
    });

    it('committing locks everything but Fit columns and sends one commit for repeated clicks', async () => {
      setProfile(sqliteProfile('p1'));
      let resolve!: (v: { ok: boolean; applied: number }) => void;
      commitMock.mockReturnValue(
        new Promise(r => {
          resolve = r;
        })
      );
      renderView();
      fireEvent.click(button('Add row'));
      act(() => grid.edit.onSelectionChange([0]));
      fireEvent.click(button('Commit'));
      await waitFor(() => expect(button('Commit')).toBeDisabled());
      fireEvent.click(button('Commit'));
      expect(disabled()).toEqual(['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback']);
      expect(commitMock).toHaveBeenCalledTimes(1);
      await act(async () => resolve({ ok: false, applied: 0 }));
    });

    it('MongoDB has no Fit columns and keeps the other five', () => {
      setProfile(pgProfile('p1', { provider: 'mongodb' } as Record<string, unknown>));
      renderView();
      expect(screen.queryByRole('button', { name: 'Fit columns to data' })).not.toBeInTheDocument();
      for (const name of ['Refresh', 'Add row', 'Delete row', 'Commit', 'Rollback']) {
        expect(button(name)).toBeInTheDocument();
      }
    });
  });
});
