import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MongoDocumentView from '@/components/display/mongoView/MongoDocumentView';
import controlClasses from '@/components/inputs/segmentedControl.module.css';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { COPY, makeGridEdit } from '@/test/_helpers/dataGrid';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('sonner', () => ({ toast: { warning: vi.fn() } }));

const segment = vi.hoisted(() => ({ onChange: vi.fn() }));
// Giữ SegmentedControl thật, chỉ đếm lời gọi onChange của nơi dùng.
vi.mock('@/components/inputs/SegmentedControl', async importOriginal => {
  const { default: Actual } = await importOriginal<typeof import('@/components/inputs/SegmentedControl')>();
  return {
    default: (props: React.ComponentProps<typeof Actual>) => (
      <Actual
        {...props}
        onChange={value => {
          segment.onChange(value);
          props.onChange?.(value);
        }}
      />
    ),
  };
});

// Các chế độ con được thay bằng stub ghi lại props; chúng có test riêng.
const view = vi.hoisted(() => ({
  grid: undefined as undefined | Record<string, any>,
  tree: undefined as undefined | Record<string, any>,
  json: undefined as undefined | Record<string, any>,
}));

vi.mock('@/components/display/mongoView/MongoGrid', () => ({
  default: (props: Record<string, any>) => {
    view.grid = props;
    return (
      <div data-testid="grid-stub" data-mongo-view="grid">
        {props.docs.count}|{[...(props.expanded.ids ?? props.expanded)].join(',')}
        <button type="button" onClick={() => props.onToggleColumn('["meta"]')}>
          toggle-column
        </button>
      </div>
    );
  },
}));
vi.mock('@/components/display/mongoView/MongoTree', () => ({
  default: (props: Record<string, any>) => {
    view.tree = props;
    return (
      <div data-testid="tree-stub" data-mongo-view="tree">
        {[...(props.expanded.ids ?? props.expanded)].join(',')}
        <button type="button" onClick={() => props.onToggleNode('L0|[]')}>
          toggle-node
        </button>
      </div>
    );
  },
}));
vi.mock('@/components/display/jsonList/JsonDocumentList', () => ({
  default: (props: Record<string, any>) => {
    view.json = props;
    return <div data-testid="json-stub">{props.rows.length}</div>;
  },
}));

const warning = vi.mocked(toast.warning);
const ROWS = [['{"a":1}'], ['{"a":2}']];
const base = { rows: ROWS, nullText: 'NULL', copyLabels: COPY };
const mode = (name: string) => userEvent.click(screen.getByText(name));

describe('MongoDocumentView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    view.grid = undefined;
    view.tree = undefined;
    view.json = undefined;
  });

  it('shows the Grid first and the three modes in the switch at the bottom', () => {
    renderWithProviders(<MongoDocumentView {...base} />);
    expect(screen.getByTestId('grid-stub')).toBeInTheDocument();
    expect(screen.queryByTestId('tree-stub')).not.toBeInTheDocument();
    expect(screen.queryByTestId('json-stub')).not.toBeInTheDocument();
    const group = screen.getByRole('radiogroup', { name: 'View' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Grid' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Tree' })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: 'JSON' })).not.toBeChecked();
  });

  it('gives the Grid the documents, the translated labels and the paging props', () => {
    const onEndReached = vi.fn();
    const edit = makeGridEdit();
    renderWithProviders(<MongoDocumentView {...base} hasMore loading onEndReached={onEndReached} edit={edit} />);
    const g = view.grid as Record<string, any>;
    expect(g.docs.count).toBe(2);
    expect(g).toMatchObject({ nullText: 'NULL', copyLabels: COPY, hasMore: true, loading: true, edit });
    expect(g.onEndReached).toBe(onEndReached);
    expect(g.labels.documentSummary(3)).toBe('(Document) 3 Fields');
    expect(g.labels.arraySummary(1)).toBe('(Array) 1 Items');
    expect(g.labels).toMatchObject({ expand: 'Expand', collapse: 'Collapse', deleteField: 'Delete field' });
  });

  it('passes onSetDocs to the documents so one edit of several rows calls it once', () => {
    const onSetDocs = vi.fn();
    const edit = makeGridEdit();
    const rows = [['{"a":"x"}'], ['{"a":"y"}']];
    renderWithProviders(<MongoDocumentView {...base} rows={rows} edit={edit} onSetDocs={onSetDocs} />);
    const docs = (view.grid as Record<string, any>).docs;
    act(() => {
      docs.apply(
        [
          { row: 0, path: ['a'] },
          { row: 1, path: ['a'] },
        ],
        'z'
      );
    });
    expect(onSetDocs).toHaveBeenCalledTimes(1);
    expect(onSetDocs).toHaveBeenCalledWith(
      new Map([
        [0, '{"a":"z"}'],
        [1, '{"a":"z"}'],
      ])
    );
    expect(edit.onSetCell).not.toHaveBeenCalled();
  });

  it('does not fail on an edit when onSetDocs is not given', () => {
    const rows = [['{"a":"x"}']];
    renderWithProviders(<MongoDocumentView {...base} rows={rows} edit={makeGridEdit()} />);
    const docs = (view.grid as Record<string, any>).docs;
    expect(() => act(() => docs.apply([{ row: 0, path: ['a'] }], 'z'))).not.toThrow();
  });

  it('switches to the Tree with the Q41 labels and to JSON with the documents, edit and paging props', async () => {
    const onEndReached = vi.fn();
    const edit = makeGridEdit();
    renderWithProviders(<MongoDocumentView {...base} hasMore onEndReached={onEndReached} edit={edit} />);
    await mode('Tree');
    expect(screen.getByTestId('tree-stub')).toBeInTheDocument();
    expect(screen.queryByTestId('grid-stub')).not.toBeInTheDocument();
    const t = view.tree as Record<string, any>;
    expect(t).toMatchObject({ nullText: 'NULL', hasMore: true, edit });
    expect(t.onEndReached).toBe(onEndReached);
    expect(t.labels).toMatchObject({
      tree: 'Tree',
      addField: 'Add field',
      deleteField: 'Delete field',
      fieldName: 'Field name',
      fieldValue: 'Value',
      fieldType: 'Type',
      cancel: 'Cancel',
    });
    expect(t.labels.documentSummary(2)).toBe('(Document) 2 Fields');
    expect(t.labels.arraySummary(2)).toBe('(Array) 2 Items');

    await mode('JSON');
    expect(screen.getByTestId('json-stub')).toHaveTextContent('2');
    expect(document.querySelector('[data-mongo-view="json"]')).toBeInTheDocument();
    expect(view.json).toMatchObject({ rows: ROWS, nullText: 'NULL', hasMore: true, edit });
    expect(view.json?.onEndReached).toBe(onEndReached);
  });

  it('keeps the expanded columns and nodes when switching back and forth, one set per mode', async () => {
    renderWithProviders(<MongoDocumentView {...base} />);
    fireEvent.click(screen.getByText('toggle-column'));
    expect(screen.getByTestId('grid-stub')).toHaveTextContent('["meta"]');
    await mode('Tree');
    expect(screen.getByTestId('tree-stub')).not.toHaveTextContent('["meta"]');
    fireEvent.click(screen.getByText('toggle-node'));
    expect(screen.getByTestId('tree-stub')).toHaveTextContent('L0|[]');
    await mode('Grid');
    expect(screen.getByTestId('grid-stub')).toHaveTextContent('["meta"]');
    await mode('Tree');
    expect(screen.getByTestId('tree-stub')).toHaveTextContent('L0|[]');
    // Mở lần nữa thì đóng lại.
    fireEvent.click(screen.getByText('toggle-node'));
    expect(screen.getByTestId('tree-stub')).not.toHaveTextContent('L0|[]');
  });

  it('clears the row selection of the table when the mode changes, and works without edit', async () => {
    const edit = makeGridEdit();
    const { unmount } = renderWithProviders(<MongoDocumentView {...base} edit={edit} />);
    await mode('Tree');
    expect(edit.onSelectionChange).toHaveBeenCalledWith([]);
    unmount();
    renderWithProviders(<MongoDocumentView {...base} />);
    await mode('JSON');
    expect(screen.getByTestId('json-stub')).toBeInTheDocument();
  });

  describe('edit errors', () => {
    const report = (error: Record<string, unknown>) => {
      renderWithProviders(<MongoDocumentView {...base} edit={makeGridEdit()} />);
      (view.grid as Record<string, any>).onEditError(error);
    };

    it('warns about an invalid value with the value and type', () => {
      report({ kind: 'value', value: 'abc', type: 'Int32' });
      expect(warning).toHaveBeenCalledWith('"abc" is not a valid Int32 value.');
    });

    it('cuts a long invalid value at 50 characters', () => {
      report({ kind: 'value', value: 'v'.repeat(60), type: 'Int64' });
      expect(warning).toHaveBeenCalledWith(`"${'v'.repeat(50)}…" is not a valid Int64 value.`);
    });

    it('keeps a value of exactly 50 characters whole', () => {
      report({ kind: 'value', value: 'v'.repeat(50), type: 'Date' });
      expect(warning).toHaveBeenCalledWith(`"${'v'.repeat(50)}" is not a valid Date value.`);
    });

    it('warns about an empty or $ field name', () => {
      report({ kind: 'name' });
      expect(warning).toHaveBeenCalledWith('Field name must not be empty or start with "$".');
    });

    it('warns about an existing field, cutting a long name at 50 characters', () => {
      report({ kind: 'exists', name: 'n'.repeat(70) });
      expect(warning).toHaveBeenCalledWith(`Field "${'n'.repeat(50)}…" already exists.`);
    });

    it('gives the Tree the same error handler', async () => {
      renderWithProviders(<MongoDocumentView {...base} edit={makeGridEdit()} />);
      await mode('Tree');
      (view.tree as Record<string, any>).onEditError({ kind: 'exists', name: 'x' });
      expect(warning).toHaveBeenCalledWith('Field "x" already exists.');
    });
  });

  it('SP-22 F8: fills Expand all and Collapse all gray', async () => {
    renderWithProviders(<MongoDocumentView {...base} />);
    await mode('Tree');

    expect(fillsByName('Expand all', 'Collapse all')).toEqual({ 'Expand all': 'gray', 'Collapse all': 'gray' });
  });

  it('SP-22 F8: the view switch indicator is filled blue', () => {
    renderWithProviders(<MongoDocumentView {...base} />);

    const group = screen.getByRole('radiogroup', { name: 'View' });
    expect(group.style.getPropertyValue('--sc-color')).toBe('var(--mantine-color-blue-filled)');
  });

  it('RG-F8-03: one change of the view switch calls onChange once and keeps the text classes', async () => {
    segment.onChange.mockClear();
    renderWithProviders(<MongoDocumentView {...base} />);

    await mode('JSON');

    expect(segment.onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('radio', { name: 'JSON' })).toBeChecked();
    const group = screen.getByRole('radiogroup', { name: 'View' });
    for (const name of ['Grid', 'Tree', 'JSON']) {
      const inner = within(group).getByText(name);
      expect(inner).toHaveClass(controlClasses.innerLabel);
      expect(inner.closest('label')).toHaveClass(controlClasses.label);
    }
  });
});
