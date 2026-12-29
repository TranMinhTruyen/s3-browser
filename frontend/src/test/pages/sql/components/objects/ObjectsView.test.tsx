import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import ObjectsView from '@/pages/sql/components/objects/ObjectsView';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { buildTreeNodes } from '@/pages/sql/utils/dbObjectSource';
import { hoverCutText } from '@/test/_helpers/cutText';
import { sqliteProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/common/utils/ipcUtils', async importOriginal => ({
  ...(await importOriginal<object>()),
  callIPC: vi.fn(),
}));
vi.mock('@tanstack/react-virtual', async () => ({
  useVirtualizer: (await import('@/test/_helpers/virtualizerMock')).useAllItemsVirtualizer,
}));

const callIPCMock = vi.mocked(callIPC);
const NODE = ['lite', '', 'main'].join('\u001f');
const schema = { name: 'main', tables: ['users'], views: [], indexes: [], triggers: [] };
const seed = (selected: string | null) =>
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
    selected,
  });

beforeEach(() => {
  callIPCMock.mockReset();
  useDbTreeStore.getState().reset();
  useDbProfileStore.getState().reset();
  useDbProfileStore.setState({ dbProfiles: toProfileMap(sqliteProfile('lite', { isConnected: true })) });
});

const render = async (active = true) => {
  await act(async () => {
    renderWithProviders(<ObjectsView active={active} />);
  });
};

describe('ObjectsView', () => {
  it('asks for a selection and calls nothing', async () => {
    seed(null);
    await render();

    expect(screen.getByText('Select a database or schema in the tree.')).toBeInTheDocument();
    expect(callIPCMock).not.toHaveBeenCalled();
  });

  it('names a SQLite scope after its profile and counts the listed tables', async () => {
    seed(NODE);
    callIPCMock.mockResolvedValue({ tables: [{ ...schema, schema: 'main', name: 'users', rows: 3 }] } as never);
    await render();

    expect(screen.getByText('lite-name')).toBeInTheDocument();
    expect(screen.getByText('Tables: 1 / 1')).toBeInTheDocument();
    expect(screen.getByText('users')).toBeInTheDocument();
  });

  it('shows the whole scope name in a tooltip when it is cut', async () => {
    seed(NODE);
    callIPCMock.mockResolvedValue({ tables: [] } as never);
    await render();

    expect(await hoverCutText(screen.getByText('lite-name'))).toHaveTextContent('lite-name');
  });

  it.each([
    [null, 'Could not load the tables.'],
    [{ tables: [] }, 'No tables'],
  ])('shows the state for the answer %j', async (answer, text) => {
    seed(NODE);
    callIPCMock.mockResolvedValue(answer as never);
    await render();

    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled();
  });

  it('does not load while hidden', async () => {
    seed(NODE);
    await render(false);

    expect(callIPCMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
  });
});
