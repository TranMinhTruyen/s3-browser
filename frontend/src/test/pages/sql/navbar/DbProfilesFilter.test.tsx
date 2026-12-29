import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HasErdRust } from '@wails/S3Browser/internal/handlers/dbhandler';
import { memo } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callIPC } from '@/common/utils/ipcUtils';
import DbProfiles from '@/pages/sql/navbar/DbProfiles';
import classes from '@/pages/sql/navbar/DbProfiles.module.css';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { buildDatabaseNodes } from '@/pages/sql/utils/dbObjectSource';
import { pgProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// jsdom không có layout nên render mọi hàng. Kích thước lấy từ `estimateSize(index)` như virtualizer thật.
const virtual = vi.hoisted(() => ({ sizes: [] as number[] }));
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: {
    count: number;
    getItemKey: (i: number) => string;
    estimateSize: (i: number) => number;
  }) => {
    const sizes = Array.from({ length: options.count }, (_, index) => options.estimateSize(index));
    virtual.sizes = sizes;
    let start = 0;
    const items = sizes.map((size, index) => {
      const item = { key: options.getItemKey(index), index, size, start };
      start += size;
      return item;
    });
    return { measure: () => {}, getVirtualItems: () => items, getTotalSize: () => start };
  },
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  CloseDatabase: vi.fn(),
  OpenDatabase: vi.fn(),
  ListDatabases: vi.fn(),
  ConnectDb: vi.fn(),
  DeleteDbProfileById: vi.fn(),
  DisconnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  GetSchemaTree: vi.fn(),
  GetAllDbProfile: vi.fn(),
  ExportDbProfile: vi.fn(),
  OpenErd: vi.fn(),
  HasErdRust: vi.fn(),
  OpenErdRust: vi.fn(),
}));
// Đếm số lần mỗi hàng cây được render (bọc DbTreeRow thật bằng memo, chỉ chạy khi props đổi).
const rowRenders = vi.hoisted(() => ({ byValue: new Map<string, number>() }));
vi.mock('@/pages/sql/navbar/DbTreeRow', async importActual => {
  const actual = await importActual<typeof import('@/pages/sql/navbar/DbTreeRow')>();
  const Real = actual.default;
  const Counted = memo(function Counted(props: React.ComponentProps<typeof Real>) {
    const value = props.flat.node.value;
    rowRenders.byValue.set(value, (rowRenders.byValue.get(value) ?? 0) + 1);
    return <Real {...props} />;
  });
  return { ...actual, default: Counted };
});
vi.mock('@/components/modals/lazyModals', () => ({ showExportProfileModal: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/modals/confirm/ConfirmModal', () => ({ default: { show: vi.fn() } }));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));

const callIPCMock = vi.mocked(callIPC);

const ID = 'pg';
const SEP = '\u001f';
const path = (...parts: string[]) => parts.join(SEP);
const tablesGroup = (database: string) => path(ID, database, 'public', 'tables');
const tableValue = (database: string, name: string) => path(tablesGroup(database), name);

/** 50 bảng: `orders`, `order_items` và 48 bảng `t_00`…`t_47`. */
const TABLES = ['orders', 'order_items', ...Array.from({ length: 48 }, (_, i) => `t_${String(i).padStart(2, '0')}`)];
const schema = (tables: string[]) => ({ name: 'public', tables, views: ['v_one'], indexes: [], triggers: [] });

/** Một profile PostgreSQL đã kết nối, mở sẵn database `app` (và `shop` nếu cần); các nhóm trong `open` đang mở rộng. */
function seed(open: string[] = [tablesGroup('app')], withShop = false) {
  const databases = withShop ? ['app', 'shop'] : ['app'];
  const dbs = {
    app: { status: 'ready' as const, schemas: [schema(TABLES)] },
    ...(withShop ? { shop: { status: 'ready' as const, schemas: [schema(['carts', 'orders_shop'])] } } : {}),
  };
  const expanded: Record<string, boolean> = {};
  for (const database of databases) {
    expanded[path(ID, database)] = true;
    expanded[path(ID, database, 'public')] = true;
  }
  for (const value of open) expanded[value] = true;
  useDbTreeStore.setState({
    opened: { [ID]: true },
    trees: {
      [ID]: {
        status: 'ready',
        provider: 'postgres',
        nodes: buildDatabaseNodes(ID, databases, dbs, 'postgres'),
        databases,
        dbs,
      },
    },
    expanded,
    selected: null,
  });
}

const tree = () => useDbTreeStore.getState();
/** Phần tử `.ds-row` của node cây có đúng chữ đó. */
const node = (text: string) => screen.getByText(text).closest<HTMLElement>('.ds-row')!;
/** Wrapper định vị của hàng ảo. */
const wrapper = (element: HTMLElement) => element.closest<HTMLElement>('[style*="translateY"]')!;
const list = () => document.querySelector<HTMLElement>(`.${classes.list}`)!;
const animated = () => [...list().querySelectorAll(`.${classes.rowIn}`)].map(e => e.textContent);
const chevron = (text: string) => node(text).querySelector('svg')!;
const box = () => screen.getByRole('textbox', { name: 'Filter by name' });
const queryBoxes = () => screen.queryAllByRole('textbox', { name: 'Filter by name' });
const clearButton = () => screen.queryByRole('button', { name: 'Clear filter' });
/** Chữ của mọi hàng theo thứ tự hiển thị; hàng lọc ghi là `<filter>`. */
const rowTexts = () =>
  [...list().querySelectorAll<HTMLElement>(':scope > [style*="translateY"]')].map(element =>
    element.querySelector('input') ? '<filter>' : element.textContent
  );
const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  rowRenders.byValue.clear();
  callIPCMock.mockReset();
  callIPCMock.mockImplementation((async (binding: unknown) => binding !== HasErdRust) as never);
  useDbProfileStore.getState().reset();
  useDbProfileStore.setState({
    dbProfiles: toProfileMap(pgProfile(ID, { name: 'Local PostgreSQL', isConnected: true })),
  });
  useDbTreeStore.getState().reset();
  useSqlTabStore.getState().reset();
});

afterEach(() => vi.useRealTimers());

describe('RG-F1-01 object tree with 50 tables and no filter text', () => {
  it('lists the 50 tables in order under the Tables group, then the other groups', () => {
    seed();
    renderWithProviders(<DbProfiles />);

    const texts = rowTexts().filter(text => text !== '<filter>');
    const start = texts.indexOf('Tables');
    expect(texts.slice(start + 1, start + 51)).toEqual(TABLES);
    expect(texts[start + 51]).toBe('Views');
  });

  it('closes and reopens the group, animating only the rows that come back', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    seed();
    renderWithProviders(<DbProfiles />);
    expect(animated()).toEqual([]);

    fireEvent.click(chevron('Tables'));
    expect(screen.queryByText('t_00')).not.toBeInTheDocument();
    expect(screen.queryByText('orders')).not.toBeInTheDocument();
    expect(animated()).toEqual([]);

    fireEvent.click(chevron('Tables'));
    expect(screen.getByText('t_47')).toBeInTheDocument();
    expect(animated()).toEqual(expect.arrayContaining(TABLES));
    expect(list()).toHaveAttribute('data-slide');

    await tick(300);
    expect(animated()).toEqual([]);
    expect(list()).not.toHaveAttribute('data-slide');
  });

  it('selects a table on click and opens its tab on double click', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();

    await user.click(node('t_03'));
    expect(tree().selected).toBe(tableValue('app', 't_03'));
    expect(node('t_03')).toHaveAttribute('data-selected');
    expect(Object.values(useSqlTabStore.getState().tabList).some(tab => tab.table)).toBe(false);

    await user.dblClick(node('t_03'));
    const opened = Object.values(useSqlTabStore.getState().tabList).filter(tab => tab.table);
    expect(opened).toEqual([expect.objectContaining({ profileId: ID, database: 'app', table: expect.anything() })]);
  });

  it('opens the context menu on a database or schema node, not on a table row', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();

    expect(fireEvent.contextMenu(node('t_03'))).toBe(false);
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();

    fireEvent.contextMenu(node('app'));
    expect((await screen.findAllByRole('menuitem')).map(i => i.textContent)).toEqual(['Close database']);
    await user.keyboard('{Escape}');

    fireEvent.contextMenu(node('public'));
    expect(await screen.findByRole('menuitem', { name: 'View ERD' })).toBeInTheDocument();
  });
});

describe('F1 steps 3 to 5: filter row in the tree', () => {
  it('shows one filter box between the expanded Tables group and its first table', () => {
    seed([tablesGroup('app'), path(ID, 'app', 'public', 'views')]);
    renderWithProviders(<DbProfiles />);

    expect(queryBoxes()).toHaveLength(1);
    expect(box()).toHaveAttribute('placeholder', 'Filter by name');
    expect(box()).toHaveValue('');
    expect(clearButton()).not.toBeInTheDocument();
    const texts = rowTexts();
    expect(texts.slice(texts.indexOf('Tables'), texts.indexOf('Tables') + 3)).toEqual(['Tables', '<filter>', 'orders']);
    // Hàng lọc cao bằng hàng node.
    expect(wrapper(box()).style.height).toBe(wrapper(node('orders')).style.height);
  });

  it('shows no filter box while the group is collapsed', () => {
    seed([]);
    renderWithProviders(<DbProfiles />);
    expect(queryBoxes()).toHaveLength(0);

    fireEvent.click(chevron('Tables'));

    expect(queryBoxes()).toHaveLength(1);
  });

  it('narrows the tables while typing, without animating any row or re-rendering the kept rows', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();
    const before = virtual.sizes.length;
    const kept = rowRenders.byValue.get(tableValue('app', 'orders'));

    await user.type(box(), 'ORD');

    expect(box()).toHaveValue('ORD');
    expect(box()).toHaveFocus();
    expect(tree().filters[tablesGroup('app')]).toBe('ORD');
    expect(screen.getByText('orders')).toBeInTheDocument();
    expect(screen.getByText('order_items')).toBeInTheDocument();
    expect(screen.queryByText('t_00')).not.toBeInTheDocument();
    expect(virtual.sizes).toHaveLength(before - 48);
    expect(animated()).toEqual([]);
    expect(list()).not.toHaveAttribute('data-slide');
    expect(rowRenders.byValue.get(tableValue('app', 'orders'))).toBe(kept);
  });

  it('shows "No matching names" and keeps the box when nothing matches', async () => {
    seed();
    renderWithProviders(<DbProfiles />);

    await userEvent.type(box(), 'zzz');

    expect(screen.getByText('No matching names')).toBeInTheDocument();
    expect(box()).toHaveValue('zzz');
    expect(screen.queryByText('orders')).not.toBeInTheDocument();
    expect(screen.getByText('Views')).toBeInTheDocument();
    expect(animated()).toEqual([]);
  });

  it('empties the box with the clear button and brings every table back without animation', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();
    await user.type(box(), 'items');

    await user.click(clearButton()!);

    expect(box()).toHaveValue('');
    expect(clearButton()).not.toBeInTheDocument();
    expect(screen.getByText('t_47')).toBeInTheDocument();
    expect(tree().filters).toEqual({});
    expect(animated()).toEqual([]);
  });

  it('empties the box with Escape', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();
    await user.type(box(), 'items');

    await user.keyboard('{Escape}');

    expect(box()).toHaveValue('');
    expect(screen.getByText('t_47')).toBeInTheDocument();
    expect(tree().filters).toEqual({});
  });

  it('animates only the newly opened rows after the list was filtered', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    const user = userEvent.setup();
    await user.type(box(), 'ord');

    fireEvent.click(chevron('Views'));

    expect(animated()).toEqual(['v_one']);
  });

  it('keeps the text when the group is collapsed and opened again', async () => {
    seed();
    renderWithProviders(<DbProfiles />);
    await userEvent.type(box(), 'items');

    fireEvent.click(chevron('Tables'));
    expect(queryBoxes()).toHaveLength(0);
    fireEvent.click(chevron('Tables'));

    expect(box()).toHaveValue('items');
    expect(screen.getByText('order_items')).toBeInTheDocument();
    expect(screen.queryByText('orders')).not.toBeInTheDocument();
  });

  it('keeps the text of two databases independent', async () => {
    seed([tablesGroup('app'), tablesGroup('shop')], true);
    renderWithProviders(<DbProfiles />);
    const [app, shop] = queryBoxes();

    await userEvent.type(app, 'items');

    expect(shop).toHaveValue('');
    expect(screen.getByText('carts')).toBeInTheDocument();
    expect(screen.getByText('orders_shop')).toBeInTheDocument();
    expect(screen.queryByText('t_00')).not.toBeInTheDocument();
  });

  it('does not let keys, clicks or a right click in the box reach the tree', async () => {
    seed();
    const onKeyDown = vi.fn();
    const onClick = vi.fn();
    const onDoubleClick = vi.fn();
    renderWithProviders(
      <div onKeyDown={onKeyDown} onClick={onClick} onDoubleClick={onDoubleClick}>
        <DbProfiles />
      </div>
    );
    const user = userEvent.setup();
    await user.click(node('t_03'));
    onClick.mockClear();

    await user.dblClick(box());
    await user.keyboard('a{ArrowLeft}{Enter}');
    const nativeMenuKept = fireEvent.contextMenu(box());

    expect(onClick).not.toHaveBeenCalled();
    expect(onDoubleClick).not.toHaveBeenCalled();
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(nativeMenuKept).toBe(true);
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    expect(tree().selected).toBe(tableValue('app', 't_03'));
    expect(tree().expanded[tablesGroup('app')]).toBe(true);
    expect(within(list()).getByRole('textbox', { name: 'Filter by name' })).toHaveValue('a');
  });
});
