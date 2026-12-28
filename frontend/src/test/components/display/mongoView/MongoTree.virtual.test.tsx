import { act, fireEvent, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MongoTree from '@/components/display/mongoView/MongoTree';
import { useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { makeGridEdit } from '@/test/_helpers/dataGrid';
import { expansionOf } from '@/test/_helpers/mongoExpansion';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

/** Số lần `Tooltip` của Mantine được render (tooltip đóng không để lại gì trong DOM). */
const mounted = vi.hoisted(() => ({ tooltips: 0 }));

vi.mock('@mantine/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@mantine/core')>();
  const Tooltip = Object.assign(
    (props: Parameters<typeof actual.Tooltip>[0]) => {
      mounted.tooltips += 1;
      return createElement(actual.Tooltip, props);
    },
    { ...actual.Tooltip }
  );
  return { ...actual, Tooltip };
});

// Dùng virtualizer thật: chỉ giả kích thước khung nhìn và vị trí cuộn mà jsdom không có.
const SIZES = ['clientHeight', 'clientWidth'] as const;
const saved = SIZES.map(name => Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));

const ROWS = Array.from({ length: 60 }, (_, i) => [JSON.stringify({ n: `doc ${i}` })]);
const LABELS = {
  documentSummary: (n: number) => `Doc ${n}`,
  arraySummary: (n: number) => `Arr ${n}`,
  tree: 'Documents',
  addField: 'Add field',
  deleteField: 'Delete field',
  fieldName: 'Field name',
  fieldValue: 'Value',
  fieldType: 'Type',
  cancel: 'Cancel',
};
const EXPANDED = expansionOf(['L0|[]']);

function Harness({ edit }: { edit: ReturnType<typeof makeGridEdit> }) {
  const docs = useMongoDocs({ rows: ROWS, edit, onSetDocs: () => {} });
  return (
    <MongoTree
      docs={docs}
      nullText="NULL"
      labels={LABELS}
      expanded={EXPANDED as never}
      onToggleNode={() => {}}
      edit={edit}
      onEditError={() => {}}
    />
  );
}

const nameNode = () => document.querySelector<HTMLElement>('[role="treeitem"][data-doc="0"][data-path="n"]');
const rootNode = () => document.querySelector<HTMLElement>('[role="treeitem"][data-doc="0"][data-path=""]');
const editor = () => document.querySelector<HTMLInputElement>('[data-value] input');

const scrollTo = (top: number) => {
  const tree = screen.getByRole('tree');
  Object.defineProperty(tree, 'scrollTop', { configurable: true, writable: true, value: top });
  act(() => {
    fireEvent.scroll(tree);
    vi.advanceTimersByTime(500);
  });
};

describe('MongoTree with a real virtualizer (Q10)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    for (const name of SIZES)
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => 300 });
  });

  afterEach(() => {
    vi.useRealTimers();
    SIZES.forEach((name, i) => {
      const descriptor = saved[i];
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    });
  });

  it.each(['Escape', 'Enter'])(
    'keeps the node being edited off screen and removes it from the DOM once the editor closes with %s',
    key => {
      renderWithProviders(<Harness edit={makeGridEdit()} />);
      fireEvent.doubleClick(nameNode()?.querySelector('[data-value]') as HTMLElement);
      fireEvent.change(editor() as HTMLInputElement, { target: { value: 'typed' } });

      scrollTo(1500);
      expect(rootNode()).toBeNull();
      expect(editor()).toHaveValue('typed');

      act(() => void fireEvent.keyDown(editor() as HTMLInputElement, { key }));
      expect(editor()).toBeNull();
      expect(nameNode()).toBeNull();
    }
  );
});

describe('MongoTree row buttons with a real virtualizer and 10 000 open documents', () => {
  const MANY = Array.from({ length: 10_000 }, (_, i) => [
    JSON.stringify({ _id: { $oid: i.toString(16).padStart(24, '0') }, n: `doc ${i}` }),
  ]);
  const ALL = expansionOf([], true);

  function Big({ edit, onSetDocs }: { edit: ReturnType<typeof makeGridEdit>; onSetDocs: () => void }) {
    const docs = useMongoDocs({ rows: MANY, edit, onSetDocs });
    return (
      <MongoTree
        docs={docs}
        nullText="NULL"
        labels={LABELS}
        expanded={ALL as never}
        onToggleNode={() => {}}
        edit={edit}
        onEditError={() => {}}
      />
    );
  }

  beforeEach(() => {
    mounted.tooltips = 0;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    for (const name of SIZES)
      Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => 300 });
  });

  afterEach(() => {
    vi.useRealTimers();
    SIZES.forEach((name, i) => {
      const descriptor = saved[i];
      if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
    });
  });

  const inTree = (selector: string) => [...screen.getByRole('tree').querySelectorAll<HTMLElement>(selector)];
  const shownDocs = () => inTree('[role="treeitem"]').map(row => Number(row.dataset.doc));
  const counts = () => ({
    actionIcons: inTree('.mantine-ActionIcon-root').length,
    tooltips: document.querySelectorAll('[role="tooltip"]').length,
    mountedTooltips: mounted.tooltips,
  });
  const NONE = { actionIcons: 0, tooltips: 0, mountedTooltips: 0 };

  it('PERF-F10-02: rendering and scrolling mounts no ActionIcon and no Tooltip until a button is hovered', () => {
    renderWithProviders(<Big edit={makeGridEdit()} onSetDocs={() => {}} />);
    expect(inTree('[data-remove-field]').length).toBeGreaterThan(0);
    expect(inTree('[data-add-field]').length).toBeGreaterThan(0);
    expect(counts()).toEqual(NONE);

    for (const top of [4000, 8000, 640_000]) {
      scrollTo(top);
      expect(inTree('[data-remove-field]').length).toBeGreaterThan(0);
      expect(counts()).toEqual(NONE);
    }
    expect(Math.min(...shownDocs())).toBeGreaterThan(1000);

    // Phép đếm có nhìn thấy tooltip của hàng khi nó thật sự được mount.
    fireEvent.mouseEnter(inTree('[data-remove-field]')[0]);
    act(() => void vi.advanceTimersByTime(300));
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    expect(mounted.tooltips).toBeGreaterThan(0);
  });

  it('RG-F10-01: after scrolling, the delete button of a newly mounted row acts on its own document', () => {
    const edit = makeGridEdit();
    const onSetDocs = vi.fn();
    renderWithProviders(<Big edit={edit} onSetDocs={onSetDocs} />);

    scrollTo(640_000);
    const row = inTree('[role="treeitem"][data-path="n"]')[5];
    const doc = Number(row.dataset.doc);
    fireEvent.click(row.querySelector('[data-remove-field]') as HTMLElement);

    expect(doc).toBeGreaterThan(1000);
    expect([...(onSetDocs.mock.calls[0][0] as Map<number, string>)]).toEqual([
      [doc, JSON.stringify({ _id: { $oid: doc.toString(16).padStart(24, '0') } })],
    ]);
    expect(edit.onSelectionChange).not.toHaveBeenCalled();
  });
});
