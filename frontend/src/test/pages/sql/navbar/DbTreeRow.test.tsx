import type { FlattenedTreeNodeData } from '@mantine/core';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DbTreeRow, { DbTreeStatusRow, NODE_HEIGHT } from '@/pages/sql/navbar/DbTreeRow';
import treeClasses from '@/pages/sql/navbar/DbTreeRow.module.css';
import type { NodeKind, NodeMeta } from '@/pages/sql/utils/dbObjectSource';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const onToggle = vi.fn();
const onSelect = vi.fn();
const onOpenTable = vi.fn();
const onOpenDatabase = vi.fn();

const flat = (meta: NodeMeta, extra: Partial<FlattenedTreeNodeData> = {}): FlattenedTreeNodeData =>
  ({
    node: { value: `p1:${meta.name}`, label: meta.name, nodeProps: meta },
    level: 1,
    hasChildren: false,
    expanded: false,
    ...extra,
  }) as FlattenedTreeNodeData;

const renderRow = (data: FlattenedTreeNodeData, selected = false) =>
  renderWithProviders(
    <DbTreeRow
      profileKey="p1"
      flat={data}
      selected={selected}
      onToggle={onToggle}
      onSelect={onSelect}
      onOpenTable={onOpenTable}
      onOpenDatabase={onOpenDatabase}
    />
  );

const rowOf = (name: string) => screen.getByText(name).closest<HTMLElement>('div')!;
const table = (extra: Partial<FlattenedTreeNodeData> = {}) =>
  flat({ kind: 'table', database: null, schema: 'main', name: 'users' }, extra);

beforeEach(() => vi.clearAllMocks());

describe('DbTreeRow', () => {
  it('exports the node height', () => {
    expect(NODE_HEIGHT).toBe(28);
  });

  it.each<[NodeKind, string]>([
    ['database', 'lucide-database'],
    ['schema', 'lucide-layers'],
    ['group', 'lucide-folder'],
    ['table', 'lucide-table-2'],
    ['view', 'lucide-eye'],
    ['index', 'lucide-list-tree'],
    ['trigger', 'lucide-zap'],
  ])('shows its own icon for a %s', (kind, icon) => {
    const name = kind === 'group' ? 'tables' : 'obj';
    const { container } = renderRow(
      flat({ kind, database: null, schema: 'main', name, group: kind === 'group' ? 'tables' : undefined })
    );
    expect(container.querySelector(`svg.${icon}`)).toBeInTheDocument();
    expect(screen.getByText(kind === 'group' ? 'Tables' : 'obj')).toBeInTheDocument();
  });

  it('translates the name of a group', () => {
    renderRow(flat({ kind: 'group', database: null, schema: 'main', name: 'tables', group: 'tables' }));
    expect(screen.getByText('Tables')).toBeInTheDocument();
    expect(screen.queryByText('tables')).not.toBeInTheDocument();
  });

  it('indents by level', () => {
    const { rerender } = renderRow(table({ level: 1 }));
    expect(rowOf('users').style.paddingLeft).toBe('0.5rem');

    rerender(
      <DbTreeRow
        profileKey="p1"
        flat={table({ level: 3 })}
        selected={false}
        onToggle={onToggle}
        onSelect={onSelect}
        onOpenTable={onOpenTable}
        onOpenDatabase={onOpenDatabase}
      />
    );
    expect(rowOf('users').style.paddingLeft).toBe('2.5rem');
  });

  it('marks the selected row only', () => {
    const { unmount } = renderRow(table(), true);
    expect(rowOf('users')).toHaveAttribute('data-selected', 'true');
    unmount();
    renderRow(table(), false);
    expect(rowOf('users')).not.toHaveAttribute('data-selected');
  });

  it('selects the node on click', () => {
    renderRow(table());
    fireEvent.click(rowOf('users'));
    expect(onSelect).toHaveBeenCalledWith('p1:users');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each([
    ['expanded', true],
    ['collapsed', false],
  ])('shows a chevron for a %s node with children, and the chevron toggles without selecting', (_n, expanded) => {
    const { container } = renderRow(table({ hasChildren: true, expanded }));
    const chevron = container.querySelector('svg.lucide-chevron-right')!;
    expect(chevron).toBeInTheDocument();
    expect(chevron).toHaveClass(treeClasses.chevronIcon);
    if (expanded) expect(chevron).toHaveClass(treeClasses.chevronOpen);
    else expect(chevron).not.toHaveClass(treeClasses.chevronOpen);

    fireEvent.click(chevron);

    expect(onToggle).toHaveBeenCalledWith('p1:users');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows no chevron and ignores a click on its place for a leaf', () => {
    const { container } = renderRow(table());
    expect(container.querySelector('svg.lucide-chevron-right')).not.toBeInTheDocument();

    fireEvent.click(container.querySelector('span')!);

    expect(onToggle).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledTimes(1); // the click still reaches the row
  });

  it('opens the table tab on double click of a table', () => {
    renderRow(table());
    fireEvent.doubleClick(rowOf('users'));
    expect(onOpenTable).toHaveBeenCalledWith('p1', null, 'main', 'users');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each<NodeKind>(['view', 'index', 'trigger'])('does nothing on double click of a %s', kind => {
    renderRow(flat({ kind, database: null, schema: 'main', name: 'obj' }));
    fireEvent.doubleClick(rowOf('obj'));
    expect(onOpenTable).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each<[NodeKind]>([['database'], ['schema'], ['group']])('folds or unfolds a %s on double click', kind => {
    const name = kind === 'group' ? 'tables' : 'obj';
    renderRow(
      flat({ kind, database: null, schema: 'main', name, group: 'tables', state: 'ready' }, { hasChildren: true })
    );
    fireEvent.doubleClick(rowOf(kind === 'group' ? 'Tables' : 'obj'));
    expect(onToggle).toHaveBeenCalledWith(`p1:${name}`);
    expect(onOpenTable).not.toHaveBeenCalled();
  });

  it('does nothing on double click of an empty group', () => {
    renderRow(flat({ kind: 'group', database: null, schema: 'main', name: 'views', group: 'views' }));
    fireEvent.doubleClick(rowOf('Views'));
    expect(onToggle).not.toHaveBeenCalled();
  });
});

const dbNode = (state: NodeMeta['state'], extra: Partial<FlattenedTreeNodeData> = {}) =>
  flat({ kind: 'database', database: 'sales', schema: '', name: 'sales', state }, extra);

describe('DbTreeRow database node', () => {
  it('shows a closed database with the dimmed icon, without a chevron', () => {
    const { container } = renderRow(dbNode('closed'));
    const icon = container.querySelector('svg.lucide-database') as SVGElement;
    expect(icon).toHaveAttribute('stroke', 'var(--ds-muted)');
    expect(icon).toHaveAttribute('opacity', '0.5');
    expect(container.querySelector('.mantine-Loader-root')).not.toBeInTheDocument();
    expect(container.querySelector('svg.lucide-chevron-right')).not.toBeInTheDocument();
  });

  it('shows an open database with the muted icon at full opacity', () => {
    const { container } = renderRow(dbNode('ready', { hasChildren: true, expanded: true }));
    const icon = container.querySelector('svg.lucide-database');
    expect(icon).toHaveAttribute('stroke', 'var(--ds-muted)');
    expect(icon).not.toHaveAttribute('opacity');
    expect(container.querySelector('svg.lucide-chevron-right')).toHaveClass(treeClasses.chevronOpen);
  });

  it('shows a loader instead of the chevron, with the dimmed icon, while the database is opening', () => {
    const { container } = renderRow(dbNode('loading'));
    expect(container.querySelector('.mantine-Loader-root')).toBeInTheDocument();
    const icon = container.querySelector('svg.lucide-database');
    expect(icon).toHaveAttribute('stroke', 'var(--ds-muted)');
    expect(icon).toHaveAttribute('opacity', '0.5');
  });

  it('marks the row with the profile key and the database for the context menu', () => {
    renderRow(dbNode('closed'));
    expect(rowOf('sales')).toHaveAttribute('data-profile-key', 'p1');
    expect(rowOf('sales')).toHaveAttribute('data-database', 'sales');
  });

  it('does not mark other rows', () => {
    renderRow(table());
    expect(rowOf('users')).not.toHaveAttribute('data-profile-key');
    expect(rowOf('users')).not.toHaveAttribute('data-database');
  });

  it('opens a closed database on double click, without toggling', () => {
    renderRow(dbNode('closed'));
    fireEvent.doubleClick(rowOf('sales'));
    expect(onOpenDatabase).toHaveBeenCalledWith('p1', 'sales');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('does nothing on double click while the database is opening', () => {
    renderRow(dbNode('loading'));
    fireEvent.doubleClick(rowOf('sales'));
    expect(onOpenDatabase).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('toggles an open database on double click', () => {
    renderRow(dbNode('ready', { hasChildren: true }));
    fireEvent.doubleClick(rowOf('sales'));
    expect(onToggle).toHaveBeenCalledWith('p1:sales');
    expect(onOpenDatabase).not.toHaveBeenCalled();
  });

  it('does nothing on double click of an open database without schemas', () => {
    renderRow(dbNode('ready'));
    fireEvent.doubleClick(rowOf('sales'));
    expect(onToggle).not.toHaveBeenCalled();
    expect(onOpenDatabase).not.toHaveBeenCalled();
  });

  it('selects the database on click', () => {
    renderRow(dbNode('closed'));
    fireEvent.click(rowOf('sales'));
    expect(onSelect).toHaveBeenCalledWith('p1:sales');
  });
});

describe('DbTreeRow Redis leaf database', () => {
  const redisDb = () =>
    flat({ kind: 'database', database: '3', schema: '', name: '3', state: 'ready', leaf: true, label: 'db3' });

  it('shows the label dbN instead of the raw name', () => {
    renderRow(redisDb());
    expect(screen.getByText('db3')).toBeInTheDocument();
    expect(screen.queryByText('3')).not.toBeInTheDocument();
  });

  it('has no chevron, and is not marked for the open/close database menu', () => {
    const { container } = renderRow(redisDb());
    expect(container.querySelector('svg.lucide-chevron-right')).not.toBeInTheDocument();
    expect(rowOf('db3')).not.toHaveAttribute('data-profile-key');
    expect(rowOf('db3')).not.toHaveAttribute('data-database');
  });

  it('selects on click but neither opens nor toggles on double click', () => {
    renderRow(redisDb());
    fireEvent.click(rowOf('db3'));
    fireEvent.doubleClick(rowOf('db3'));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onOpenDatabase).not.toHaveBeenCalled();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('shows the name when a node has no label', () => {
    renderRow(dbNode('closed'));
    expect(screen.getByText('sales')).toBeInTheDocument();
  });
});

describe('DbTreeStatusRow', () => {
  it.each([
    ['loading', 'Loading objects…', true],
    ['error', 'Could not load the objects', false],
    ['empty', 'No objects', false],
  ] as const)('shows the %s line', (status, text, spinner) => {
    const { container } = renderWithProviders(<DbTreeStatusRow status={status} />);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(!!container.querySelector('.mantine-Loader-root')).toBe(spinner);
  });
});
