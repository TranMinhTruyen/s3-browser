import type { FlattenedTreeNodeData } from '@mantine/core';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DbTreeRow from '@/pages/sql/navbar/DbTreeRow';
import type { NodeMeta } from '@/pages/sql/utils/dbObjectSource';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

const flat = (meta: NodeMeta): FlattenedTreeNodeData =>
  ({
    node: { value: `p1:${meta.name}`, label: meta.name, nodeProps: meta },
    level: 1,
    hasChildren: false,
    expanded: false,
  }) as unknown as FlattenedTreeNodeData;

const renderRow = (meta: NodeMeta, text = meta.name) => {
  renderWithProviders(
    <DbTreeRow
      profileKey="p1"
      flat={flat(meta)}
      selected={false}
      onToggle={vi.fn()}
      onSelect={vi.fn()}
      onOpenTable={vi.fn()}
      onOpenDatabase={vi.fn()}
    />
  );
  return screen.getByText(text).closest<HTMLElement>('div')!;
};

describe('DbTreeRow: data attributes the View ERD menu reads', () => {
  it('a schema node carries the profile key, the schema and its database', () => {
    const row = renderRow({ kind: 'schema', database: 'app', schema: 'public', name: 'public' });

    expect(row).toHaveAttribute('data-profile-key', 'p1');
    expect(row).toHaveAttribute('data-schema', 'public');
    expect(row).toHaveAttribute('data-schema-database', 'app');
    expect(row).not.toHaveAttribute('data-database');
  });

  it('a schema node without a database (SQLite) has an empty data-schema-database', () => {
    const row = renderRow({ kind: 'schema', database: null, schema: 'main', name: 'main' });

    expect(row).toHaveAttribute('data-profile-key', 'p1');
    expect(row).toHaveAttribute('data-schema', 'main');
    expect(row).toHaveAttribute('data-schema-database', '');
  });

  it.each([
    ['table', { kind: 'table', database: 'app', schema: 'public', name: 'orders' }],
    ['group', { kind: 'group', database: 'app', schema: 'public', name: 'tables', group: 'tables' }],
    ['view', { kind: 'view', database: 'app', schema: 'public', name: 'v_orders' }],
  ] as const)('a %s node carries none of them', (kind, meta) => {
    const row = renderRow(meta as NodeMeta, kind === 'group' ? 'Tables' : meta.name);

    expect(row).not.toHaveAttribute('data-profile-key');
    expect(row).not.toHaveAttribute('data-schema');
    expect(row).not.toHaveAttribute('data-schema-database');
    expect(row).not.toHaveAttribute('data-database');
  });

  it('a database node keeps data-database and gets no schema attribute', () => {
    const row = renderRow({ kind: 'database', database: 'app', schema: '', name: 'app', state: 'ready' });

    expect(row).toHaveAttribute('data-profile-key', 'p1');
    expect(row).toHaveAttribute('data-database', 'app');
    expect(row).not.toHaveAttribute('data-schema');
    expect(row).not.toHaveAttribute('data-schema-database');
  });
});
