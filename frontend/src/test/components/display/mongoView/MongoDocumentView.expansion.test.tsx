import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import MongoDocumentView from '@/components/display/mongoView/MongoDocumentView';
import { COPY, makeGridEdit } from '@/test/_helpers/dataGrid';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

// Grid và Tree thật; jsdom không có layout nên virtualizer giả hiển thị mọi mục.
vi.mock('@tanstack/react-virtual', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/react-virtual')>('@tanstack/react-virtual');
  const { useAllItemsVirtualizer } = await import('@/test/_helpers/virtualizerMock');
  return { defaultRangeExtractor: actual.defaultRangeExtractor, useVirtualizer: useAllItemsVirtualizer };
});
vi.mock('@/components/display/jsonList/JsonDocumentList', () => ({
  default: () => <div data-testid="json-stub" />,
}));

const raw = (o: unknown) => JSON.stringify(o);
const D0 = { name: 'Ann', meta: { city: 'X', sub: { deep: 'y' } }, tags: ['a', 'b'] };
const D1 = { name: 'Bob', meta: { city: 'Y' } };
const D2 = { name: 'Cid', meta: { city: 'Z' } };
const ROWS = [[raw(D0)], [raw(D1)]];
const MORE = [...ROWS, [raw(D2)]];

const view = (rows: string[][] = ROWS, edit?: GridEdit) => (
  <MongoDocumentView
    rows={rows}
    nullText="NULL"
    copyLabels={COPY}
    edit={edit}
    onSetDocs={edit ? () => {} : undefined}
  />
);

const expandButton = () => screen.getByRole('button', { name: 'Expand all' });
const collapseButton = () => screen.getByRole('button', { name: 'Collapse all' });
const expandAll = () => userEvent.click(expandButton());
const collapseAll = () => userEvent.click(collapseButton());
const mode = (name: 'Grid' | 'Tree' | 'JSON') => userEvent.click(screen.getByText(name));

const headers = () => [...document.querySelectorAll('[data-hcol]')].map(h => h.getAttribute('data-path'));
const node = (doc: number, path: string) =>
  document.querySelector<HTMLElement>(`[role="treeitem"][data-doc="${doc}"][data-path="${path}"]`);
const paths = (doc: number) =>
  [...document.querySelectorAll(`[role="treeitem"][data-doc="${doc}"]`)].map(el => el.getAttribute('data-path'));
const toggleNode = (doc: number, path: string) =>
  fireEvent.click(node(doc, path)?.querySelector('[data-toggle]') as HTMLElement, { detail: 1 });
const valueText = (doc: number, path: string) => node(doc, path)?.querySelector('[data-value]')?.textContent;

const TOP = ['name', 'meta', 'tags'];
const D0_ALL = ['', 'name', 'meta', 'meta.city', 'meta.sub', 'meta.sub.deep', 'tags', 'tags.0', 'tags.1'];
const D0_OPEN_META_CLOSED = ['', 'name', 'meta', 'tags', 'tags.0', 'tags.1'];

describe('MongoDocumentView F3: Expand all and Collapse all', () => {
  beforeEach(() => vi.clearAllMocks());

  it('has two icon buttons just left of the mode switch in Grid and Tree, none in JSON', async () => {
    renderWithProviders(view());
    const check = () => {
      const [open, close] = [expandButton(), collapseButton()];
      const modeSwitch = document.querySelector('[data-mongo-switch]') as HTMLElement;
      for (const button of [open, close]) {
        expect(button).toHaveClass('mantine-ActionIcon-root');
        expect(button).toHaveTextContent(/^$/);
      }
      expect(open.compareDocumentPosition(close)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(close.compareDocumentPosition(modeSwitch)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    };
    check();
    await mode('Tree');
    check();
    await mode('JSON');
    expect(screen.queryByRole('button', { name: 'Expand all' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Collapse all' })).not.toBeInTheDocument();
    await mode('Grid');
    check();
  });

  it('Grid: opens every nested Document column but no Array column, then closes them all', async () => {
    renderWithProviders(view());
    expect(headers()).toEqual(TOP);
    await expandAll();
    expect(headers()).toEqual(['name', 'meta', 'meta.city', 'meta.sub', 'meta.sub.deep', 'tags']);
    await collapseAll();
    expect(headers()).toEqual(TOP);
  });

  it('Grid: a column closed after Expand all stays closed when the next page arrives', async () => {
    const rendered = renderWithProviders(view());
    await expandAll();
    const meta = [...document.querySelectorAll<HTMLElement>('[data-hcol]')].find(
      h => h.getAttribute('data-path') === 'meta'
    ) as HTMLElement;
    fireEvent.click(meta.querySelector('button') as HTMLElement);
    expect(headers()).toEqual(TOP);
    rendered.rerender(view([...ROWS, [raw({ extra: { inside: 1 } })]]));
    expect(headers()).toEqual([...TOP, 'extra', 'extra.inside']);
  });

  it('Tree: opens every node, keeps a closed one closed and opens the next page', async () => {
    const rendered = renderWithProviders(view());
    await mode('Tree');
    await expandAll();
    expect(paths(0)).toEqual(D0_ALL);
    expect(paths(1)).toEqual(['', 'name', 'meta', 'meta.city']);

    toggleNode(0, 'meta');
    expect(paths(0)).toEqual(D0_OPEN_META_CLOSED);
    expect(node(1, 'meta.city')).not.toBeNull();

    rendered.rerender(view(MORE));
    expect(paths(2)).toEqual(['', 'name', 'meta', 'meta.city']);
    expect(paths(0)).toEqual(D0_OPEN_META_CLOSED);

    toggleNode(0, 'meta');
    expect(paths(0)).toEqual(D0_ALL);
  });

  it('Tree: Collapse all closes every node, also the documents loaded afterwards', async () => {
    const rendered = renderWithProviders(view());
    await mode('Tree');
    await expandAll();
    toggleNode(0, 'meta');
    await collapseAll();
    expect(paths(0)).toEqual(['']);
    expect(paths(1)).toEqual(['']);
    rendered.rerender(view(MORE));
    expect(paths(2)).toEqual(['']);
    // Ngoại lệ cũ không còn: mở lại thì `meta` đóng như mặc định.
    toggleNode(0, '');
    expect(node(0, 'meta')).toHaveAttribute('aria-expanded', 'false');
  });

  it('acts on the shown mode only and keeps each mode when switching', async () => {
    renderWithProviders(view());
    await expandAll();
    const opened = headers();
    expect(opened).toContain('meta.city');
    await mode('Tree');
    expect(paths(0)).toEqual(['']);
    await expandAll();
    toggleNode(0, 'meta');
    await mode('JSON');
    await mode('Tree');
    expect(paths(0)).toEqual(D0_OPEN_META_CLOSED);
    await collapseAll();
    await mode('Grid');
    expect(headers()).toEqual(opened);
  });

  it('Tree: keeps the selected document and the edits, and reports no change', async () => {
    const edit = makeGridEdit({ edited: new Map([[1, new Map([[0, raw({ ...D1, name: 'Bea' })]])]]) });
    renderWithProviders(view(ROWS, edit));
    await mode('Tree');
    fireEvent.click(node(0, '') as HTMLElement, { detail: 1 });
    vi.mocked(edit.onSelectionChange).mockClear();
    for (const press of [expandAll, collapseAll, expandAll]) {
      await press();
      expect(node(0, '')).toHaveAttribute('aria-selected', 'true');
    }
    expect(valueText(1, 'name')).toBe('Bea');
    expect(edit.onSelectionChange).not.toHaveBeenCalled();
    expect(edit.onSetCell).not.toHaveBeenCalled();
    expect(edit.onSetCells).not.toHaveBeenCalled();
    expect(edit.onToggleDeleteRows).not.toHaveBeenCalled();
  });

  it('Tree: shows fresh nodes after an edit, an added field, a rollback, a commit and an inserted row', async () => {
    const rendered = renderWithProviders(view(ROWS, makeGridEdit()));
    await mode('Tree');
    await expandAll();
    expect(valueText(0, 'meta.city')).toBe('X');

    const changed = { ...D0, meta: { ...D0.meta, city: 'edited', added: 'field' } };
    rendered.rerender(view(ROWS, makeGridEdit({ edited: new Map([[0, new Map([[0, raw(changed)]])]]) })));
    expect(valueText(0, 'meta.city')).toBe('edited');
    expect(valueText(0, 'meta.added')).toBe('field');

    rendered.rerender(view(ROWS, makeGridEdit()));
    expect(valueText(0, 'meta.city')).toBe('X');
    expect(node(0, 'meta.added')).toBeNull();

    const committed = [[raw({ ...D0, meta: { city: 'saved' } })], ROWS[1]];
    rendered.rerender(view(committed, makeGridEdit()));
    expect(valueText(0, 'meta.city')).toBe('saved');
    expect(node(0, 'meta.sub')).toBeNull();

    // Hàng mới đứng đầu: các document cũ dịch xuống một hàng.
    rendered.rerender(view(committed, makeGridEdit({ newRows: [[raw({ name: 'new' })]] })));
    expect(valueText(0, 'name')).toBe('new');
    expect(valueText(1, 'name')).toBe('Ann');
    expect(valueText(2, 'name')).toBe('Bob');
    expect(valueText(2, 'meta.city')).toBe('Y');
  });

  it('RG-F3-02: a read-only result toggles one column or node and changes mode as before', async () => {
    renderWithProviders(view());
    fireEvent.click(document.querySelector('[data-hcol][data-path="meta"] button') as HTMLElement);
    expect(headers()).toEqual(['name', 'meta', 'meta.city', 'meta.sub', 'tags']);
    await mode('Tree');
    toggleNode(1, '');
    expect(paths(1)).toEqual(['', 'name', 'meta']);
    await mode('JSON');
    expect(screen.getByTestId('json-stub')).toBeInTheDocument();
    await mode('Grid');
    expect(headers()).toEqual(['name', 'meta', 'meta.city', 'meta.sub', 'tags']);
  });
});
