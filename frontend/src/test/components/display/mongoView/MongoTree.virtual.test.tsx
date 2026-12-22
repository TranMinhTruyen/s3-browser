import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MongoTree from '@/components/display/mongoView/MongoTree';
import { useMongoDocs } from '@/components/display/mongoView/useMongoDocs';
import { makeGridEdit } from '@/test/_helpers/dataGrid';
import { expansionOf } from '@/test/_helpers/mongoExpansion';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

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
