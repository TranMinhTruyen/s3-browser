import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ObjectsView from '@/pages/sql/components/objects/ObjectsView';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { buildTreeNodes } from '@/pages/sql/utils/dbObjectSource';
import { sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// `callIPC` thật: chỉ giả binding, trả đúng JSON mà Go gửi (`omitempty` bỏ `body` bằng 0 và `result` false).
const ipc = vi.hoisted(() => ({ ListTableStats: vi.fn(), CountTableRows: vi.fn(), CloseDbTab: vi.fn() }));

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', async importOriginal => ({
  ...(await importOriginal<object>()),
  ...ipc,
}));
vi.mock('@tanstack/react-virtual', async () => ({
  useVirtualizer: (await import('@/test/_helpers/virtualizerMock')).useAllItemsVirtualizer,
}));

const schema = { name: 'main', tables: ['nothing'], views: [], indexes: [], triggers: [] };

beforeEach(() => {
  ipc.ListTableStats.mockReset();
  ipc.CountTableRows.mockReset();
  ipc.CloseDbTab.mockReset().mockResolvedValue({ result: true });
  useDbProfileStore.getState().reset();
  useDbProfileStore.setState({ dbProfiles: toProfileMap(sqliteProfile('lite', { isConnected: true })) });
  useDbTreeStore.getState().reset();
  useDbTreeStore.setState({
    trees: {
      lite: {
        status: 'ready',
        provider: 'sqlite',
        nodes: buildTreeNodes('lite', null, [schema], false, 'sqlite'),
        databases: [],
        dbs: {},
      },
    },
    selected: ['lite', '', 'main'].join('\u001f'),
  });
});

const render = async (estimate: number | null) => {
  const table = { schema: 'main', name: 'nothing', rows: estimate, bytes: null, comment: null };
  ipc.ListTableStats.mockResolvedValue({ result: true, body: { tables: [table] } });
  await act(async () => {
    renderWithProviders(<ObjectsView active />);
  });
};

const countButton = () => screen.getByRole('button', { name: 'Count the exact number of rows' });
const rowsCell = () => countButton().closest('[role="gridcell"]');

describe('ObjectsView: exact count of a table (V3-1)', () => {
  it.each([
    ['no estimate', null],
    ['a stale estimate', 7],
  ])('shows 0 for an empty table with %s when the successful answer has no body', async (_name, estimate) => {
    ipc.CountTableRows.mockResolvedValue({ result: true });
    await render(estimate);

    await userEvent.click(countButton());

    expect(rowsCell()).toHaveTextContent(/^0$/);
  });

  it.each([
    ['a failed answer without result and body', () => Promise.resolve({})],
    ['a rejected call', () => Promise.reject(new Error('boom'))],
  ])('keeps the previous value, not 0, after %s', async (_name, answer) => {
    ipc.CountTableRows.mockImplementation(answer);
    await render(null);

    await userEvent.click(countButton());

    expect(ipc.CountTableRows).toHaveBeenCalledOnce();
    expect(rowsCell()).toHaveTextContent(/^—$/);
  });

  it('keeps the previous value, not 0, when a cancelled count answers late', async () => {
    let answer: (output: object) => void = () => {};
    ipc.CountTableRows.mockReturnValue(
      new Promise(resolve => {
        answer = resolve;
      })
    );
    await render(null);

    await userEvent.click(countButton());
    await userEvent.click(screen.getByRole('button', { name: 'Counting. Click to cancel' }));
    await act(async () => answer({ result: true }));

    expect(rowsCell()).toHaveTextContent(/^—$/);
  });
});
