import { CompletionContext, type CompletionSource } from '@codemirror/autocomplete';
import { redo, undo } from '@codemirror/commands';
import type { SQLNamespace } from '@codemirror/lang-sql';
import { language, syntaxTree } from '@codemirror/language';
import { Compartment } from '@codemirror/state';
import { type EditorView, runScopeHandlers } from '@codemirror/view';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { type ComponentProps, createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type UiSizeKey } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import SqlEditor, { type SqlDialect } from '@/pages/sql/components/sqlEditor/SqlEditor';
import { polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';
import { parsedState } from '@/test/_helpers/parsedState';

polyfillCodeMirrorLayout();

type Handlers = { onFormat?: () => void; onFind?: () => void; onExecute?: () => void; onDocChange?: () => void };

const mount = (dialect: SqlDialect = null, handlers: Handlers = {}) => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  const utils = render(<SqlEditor viewRef={viewRef} dialect={dialect} {...handlers} />);
  const rerender = (next: SqlDialect, nextHandlers: Handlers = handlers) =>
    utils.rerender(<SqlEditor viewRef={viewRef} dialect={next} {...nextHandlers} />);
  return { ...utils, viewRef, rerender };
};

const press = (view: EditorView, init: KeyboardEventInit) => {
  const event = createEvent.keyDown(view.contentDOM, {
    bubbles: true,
    cancelable: true,
    keyCode: init.key?.toUpperCase().charCodeAt(0),
    ...init,
  });
  fireEvent(view.contentDOM, event);
  return event;
};

describe('SqlEditor', () => {
  it('creates one editor view in the container and exposes it through viewRef', () => {
    const { viewRef, container } = mount();
    expect(viewRef.current).not.toBeNull();
    expect(container.querySelector('.cm-editor')).toBeInTheDocument();
    expect(container.querySelector('.cm-lineNumbers')).toBeInTheDocument();
    expect(viewRef.current?.state.facet(language)?.name).toBe('sql');
  });

  it('destroys the view and clears viewRef on unmount', () => {
    const { viewRef, unmount, container } = mount();
    const view = viewRef.current as EditorView;
    const destroy = vi.spyOn(view, 'destroy');
    unmount();
    expect(destroy).toHaveBeenCalled();
    expect(viewRef.current).toBeNull();
    expect(container.querySelector('.cm-editor')).not.toBeInTheDocument();
  });

  it('keeps the same view when only the dialect changes and keeps the document', () => {
    const { viewRef, rerender } = mount(null);
    const view = viewRef.current as EditorView;
    view.dispatch({ changes: { from: 0, insert: 'select 1' } });

    for (const dialect of ['postgresql', 'sqlite', null] as const) {
      rerender(dialect);
      expect(viewRef.current).toBe(view);
      expect(view.state.doc.toString()).toBe('select 1');
      expect(view.state.facet(language)?.name).toBe('sql');
    }
  });

  it('uses the new dialect for syntax-specific language data', () => {
    const { viewRef, rerender } = mount('postgresql');
    const view = viewRef.current as EditorView;
    expect(view.state.facet(language)).toBeTruthy();
    rerender('sqlite');
    expect(viewRef.current).toBe(view);
  });

  it.each([
    ['mssql', 'select [a] from t', true],
    ['mssql', 'select `a` from t', false],
    ['mysql', 'select `a` from t', true],
    ['mysql', 'select [a] from t', false],
    ['mariadb', 'select `a` from t', true],
    ['mariadb', 'select [a] from t', false],
    [null, 'select [a] from t', false],
  ] as const)('configures the %s dialect: %s quoted identifier = %s', (dialect, source, quoted) => {
    const { viewRef } = mount(dialect);
    const view = viewRef.current as EditorView;
    view.dispatch({ changes: { from: 0, insert: source } });

    const names: string[] = [];
    syntaxTree(parsedState(view.state)).iterate({ enter: node => void names.push(node.name) });
    expect(names.includes('QuotedIdentifier')).toBe(quoted);
  });

  describe('language reconfigure (D31d)', () => {
    const mountWithSchema = (dialect: SqlDialect, schema: SQLNamespace) => {
      const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
      const utils = render(<SqlEditor viewRef={viewRef} dialect={dialect} schema={schema} />);
      const rerender = (nextDialect: SqlDialect, nextSchema: SQLNamespace) =>
        utils.rerender(<SqlEditor viewRef={viewRef} dialect={nextDialect} schema={nextSchema} />);
      return { viewRef, rerender };
    };
    const reconfigureSpy = () => vi.spyOn(Compartment.prototype, 'reconfigure');

    afterEach(() => vi.restoreAllMocks());

    it('does not reconfigure on mount', () => {
      const reconfigure = reconfigureSpy();
      mountWithSchema('sqlite', { t: ['a'] });
      expect(reconfigure).not.toHaveBeenCalled();
    });

    it('does not reconfigure or dispatch when re-rendered with the same dialect and schema', () => {
      const schema = { t: ['a'] };
      const { viewRef, rerender } = mountWithSchema('sqlite', schema);
      const reconfigure = reconfigureSpy();
      const dispatch = vi.spyOn(viewRef.current as EditorView, 'dispatch');
      rerender('sqlite', schema);
      expect(reconfigure).not.toHaveBeenCalled();
      expect(dispatch).not.toHaveBeenCalled();
    });

    it('reconfigures exactly once when the schema changes', () => {
      const { viewRef, rerender } = mountWithSchema('sqlite', { t: ['a'] });
      const reconfigure = reconfigureSpy();
      const dispatch = vi.spyOn(viewRef.current as EditorView, 'dispatch');
      const next = { t: ['a', 'b'] };
      rerender('sqlite', next);
      expect(reconfigure).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenCalledTimes(1);
      rerender('sqlite', next);
      expect(reconfigure).toHaveBeenCalledTimes(1);
    });

    it('reconfigures exactly once when the dialect changes', () => {
      const schema = { t: ['a'] };
      const { rerender } = mountWithSchema('sqlite', schema);
      const reconfigure = reconfigureSpy();
      rerender('postgresql', schema);
      expect(reconfigure).toHaveBeenCalledTimes(1);
    });
  });

  // Chạy trực tiếp keymap (không qua listener DOM) để vẫn kiểm tra các phím tắt khi test DOM bên dưới thất bại.
  describe('keymap bindings', () => {
    it.each([
      ['Ctrl-E', 'e', 'onExecute'],
      ['Ctrl-F', 'f', 'onFind'],
      ['Ctrl-Q', 'q', 'onFormat'],
    ] as const)('%s calls only %s', (_n, key, name) => {
      const handlers = { onFormat: vi.fn(), onFind: vi.fn(), onExecute: vi.fn() };
      const { viewRef } = mount(null, handlers);
      const event = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true });

      expect(runScopeHandlers(viewRef.current as EditorView, event, 'editor')).toBe(true);

      for (const [handlerName, handler] of Object.entries(handlers)) {
        expect(handler).toHaveBeenCalledTimes(handlerName === name ? 1 : 0);
      }
    });

    it('uses the latest handler after a re-render and tolerates a missing one', () => {
      const first = vi.fn();
      const second = vi.fn();
      const { viewRef, rerender } = mount(null, { onExecute: first });
      const event = () => new KeyboardEvent('keydown', { key: 'e', ctrlKey: true, cancelable: true });

      rerender(null, { onExecute: second });
      runScopeHandlers(viewRef.current as EditorView, event(), 'editor');
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);

      rerender(null, {});
      expect(runScopeHandlers(viewRef.current as EditorView, event(), 'editor')).toBe(true);
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  // Gửi keydown thật vào DOM của editor. Handler capture của React (onKeyDownCapture) gọi preventDefault trước,
  // CodeMirror bỏ qua event đã bị preventDefault nên hiện các test này thất bại (đã ghi nhận là lỗi).
  describe('shortcuts through the DOM', () => {
    it.each([
      ['Ctrl-E runs onExecute', 'e', 'onExecute'],
      ['Ctrl-F runs onFind', 'f', 'onFind'],
      ['Ctrl-Q runs onFormat', 'q', 'onFormat'],
    ] as const)('%s only', (_n, key, name) => {
      const handlers = { onFormat: vi.fn(), onFind: vi.fn(), onExecute: vi.fn() };
      const { viewRef } = mount(null, handlers);

      const event = press(viewRef.current as EditorView, { key, ctrlKey: true });

      for (const [handlerName, handler] of Object.entries(handlers)) {
        expect(handler).toHaveBeenCalledTimes(handlerName === name ? 1 : 0);
      }
      expect(event.defaultPrevented).toBe(true);
    });

    it('does nothing for the same key without Ctrl', () => {
      const handlers = { onFormat: vi.fn(), onFind: vi.fn(), onExecute: vi.fn() };
      const { viewRef } = mount(null, handlers);

      press(viewRef.current as EditorView, { key: 'e' });

      expect(handlers.onExecute).not.toHaveBeenCalled();
    });

    it('calls the latest handler after a re-render without rebuilding the view', () => {
      const first = vi.fn();
      const second = vi.fn();
      const { viewRef, rerender } = mount(null, { onExecute: first });
      const view = viewRef.current as EditorView;

      rerender(null, { onExecute: second });
      press(view, { key: 'e', ctrlKey: true });

      expect(viewRef.current).toBe(view);
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('is safe when a shortcut has no handler', () => {
      const { viewRef } = mount();
      expect(() => press(viewRef.current as EditorView, { key: 'q', ctrlKey: true })).not.toThrow();
    });
  });

  describe('keydown default prevention (keys the WebView would handle itself)', () => {
    it.each([
      ['Ctrl+E', { key: 'e', ctrlKey: true }],
      ['Ctrl+F', { key: 'f', ctrlKey: true }],
      ['Ctrl+Q', { key: 'q', ctrlKey: true }],
    ])('prevents the default of %s with no handler', (_n, init) => {
      const { viewRef } = mount();
      expect(press(viewRef.current as EditorView, init).defaultPrevented).toBe(true);
    });

    it.each([
      ['Ctrl+S', { key: 's', ctrlKey: true }],
      ['plain F', { key: 'f' }],
    ])('leaves %s alone', (_n, init) => {
      const { viewRef } = mount();
      expect(press(viewRef.current as EditorView, init).defaultPrevented).toBe(false);
    });
  });

  describe('undo and redo', () => {
    const typeAndUndo = () => {
      const { viewRef } = mount();
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'select 1' }, userEvent: 'input.type' });
      const key = (init: KeyboardEventInit) =>
        new KeyboardEvent('keydown', {
          cancelable: true,
          ctrlKey: true,
          keyCode: init.key?.toUpperCase().charCodeAt(0),
          ...init,
        });
      expect(runScopeHandlers(view, key({ key: 'z' }), 'editor')).toBe(true);
      expect(view.state.doc.toString()).toBe('');
      return { view, key };
    };

    it('Ctrl+Shift+Z redoes the undone text', () => {
      const { view, key } = typeAndUndo();
      expect(runScopeHandlers(view, key({ key: 'Z', shiftKey: true }), 'editor')).toBe(true);

      expect(view.state.doc.toString()).toBe('select 1');
    });

    it('Ctrl+Shift+Z through the DOM redoes once and is default-prevented', () => {
      const { view } = typeAndUndo();
      const event = press(view, { key: 'Z', ctrlKey: true, shiftKey: true });

      expect(view.state.doc.toString()).toBe('select 1');
      expect(event.defaultPrevented).toBe(true);
    });

    it('Ctrl+Y still redoes', () => {
      const { view, key } = typeAndUndo();

      expect(runScopeHandlers(view, key({ key: 'y' }), 'editor')).toBe(true);

      expect(view.state.doc.toString()).toBe('select 1');
    });

    it('Ctrl+Shift+Z with nothing to redo leaves the document unchanged', () => {
      const { viewRef } = mount();
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'abc' }, userEvent: 'input.type' });
      const event = new KeyboardEvent('keydown', {
        key: 'Z',
        keyCode: 90,
        ctrlKey: true,
        shiftKey: true,
        cancelable: true,
      });

      runScopeHandlers(view, event, 'editor');

      expect(view.state.doc.toString()).toBe('abc');
    });
  });

  describe('onDocChange', () => {
    it.each([
      ['typing', { changes: { from: 0, insert: 'a' }, userEvent: 'input.type' }],
      ['a programmatic change', { changes: { from: 0, insert: 'select' } }],
      ['a paste', { changes: { from: 0, insert: 'x y' }, userEvent: 'input.paste' }],
    ])('is called once for %s', (_n, spec) => {
      const onDocChange = vi.fn();
      const { viewRef } = mount(null, { onDocChange });
      (viewRef.current as EditorView).dispatch(spec);
      expect(onDocChange).toHaveBeenCalledTimes(1);
    });

    it('is called for undo and redo, and for a delete', () => {
      const onDocChange = vi.fn();
      const { viewRef } = mount(null, { onDocChange });
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'abc' }, userEvent: 'input.type' });
      onDocChange.mockClear();

      undo(view);
      redo(view);
      view.dispatch({ changes: { from: 0, to: 1 }, userEvent: 'delete.backward' });

      expect(onDocChange).toHaveBeenCalledTimes(3);
    });

    it('is not called when only the selection changes', () => {
      const onDocChange = vi.fn();
      const { viewRef } = mount(null, { onDocChange });
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'abc' } });
      onDocChange.mockClear();

      view.dispatch({ selection: { anchor: 1, head: 2 } });

      expect(onDocChange).not.toHaveBeenCalled();
    });

    it('calls the latest handler after a re-render and tolerates a missing one', () => {
      const first = vi.fn();
      const second = vi.fn();
      const { viewRef, rerender } = mount(null, { onDocChange: first });
      const view = viewRef.current as EditorView;

      rerender(null, { onDocChange: second });
      view.dispatch({ changes: { from: 0, insert: 'a' } });
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);

      rerender(null, {});
      expect(() => view.dispatch({ changes: { from: 0, insert: 'b' } })).not.toThrow();
      expect(second).toHaveBeenCalledTimes(1);
    });
  });

  describe('file drop (Wails opens the file as a new tab)', () => {
    const drop = (view: EditorView, dataTransfer?: object) => {
      const event = createEvent.drop(view.contentDOM, { bubbles: true, cancelable: true });
      if (dataTransfer) Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
      fireEvent(view.contentDOM, event);
      return event;
    };

    it('ignores a dropped file in the document but lets the event reach document listeners', () => {
      const onDocChange = vi.fn();
      const { viewRef } = mount(null, { onDocChange });
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'select 1' } });
      onDocChange.mockClear();
      const onDocument = vi.fn();
      document.addEventListener('drop', onDocument);

      const file = new File(['drop table t;'], 'test.sql', { type: 'text/plain' });
      const event = drop(view, { types: ['Files'], files: [file], getData: () => '' });
      document.removeEventListener('drop', onDocument);

      expect(view.state.doc.toString()).toBe('select 1');
      expect(onDocChange).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);
      expect(onDocument).toHaveBeenCalledTimes(1);
    });

    it('does not claim a drop without Files, so the built-in CodeMirror handler still runs', () => {
      const { viewRef } = mount();
      const view = viewRef.current as EditorView;
      const readAsText = vi.spyOn(FileReader.prototype, 'readAsText').mockImplementation(() => {});
      const file = new File(['x'], 'a.txt', { type: 'text/plain' });

      drop(view, { types: ['text/plain'], files: [file], getData: () => 'x' });

      expect(readAsText).toHaveBeenCalledTimes(1);
      readAsText.mockRestore();
    });

    it('does not fail when the drop has no dataTransfer', () => {
      const { viewRef } = mount();
      const view = viewRef.current as EditorView;
      expect(() => drop(view)).not.toThrow();
    });
  });

  describe('interface size', () => {
    const setSize = (size: UiSizeKey) => act(() => useSettingStore.setState(s => ({ draft: { ...s.draft, size } })));

    beforeEach(() => {
      useSettingStore.setState({ draft: { ...DEFAULT_SETTINGS } });
    });

    it('does not measure again on a re-render with the same size', () => {
      const { viewRef, rerender } = mount();
      const requestMeasure = vi.spyOn(viewRef.current as EditorView, 'requestMeasure');

      rerender(null);

      expect(requestMeasure).not.toHaveBeenCalled();
    });

    it('measures once for every size change and keeps the document', () => {
      const { viewRef } = mount();
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'select 1' } });
      const requestMeasure = vi.spyOn(view, 'requestMeasure');

      setSize('large');
      expect(requestMeasure).toHaveBeenCalledTimes(1);

      setSize('small');
      expect(requestMeasure).toHaveBeenCalledTimes(2);
      expect(viewRef.current).toBe(view);
      expect(view.state.doc.toString()).toBe('select 1');
    });

    it('does not measure when another setting changes', () => {
      const { viewRef } = mount();
      const requestMeasure = vi.spyOn(viewRef.current as EditorView, 'requestMeasure');

      act(() => useSettingStore.setState(s => ({ draft: { ...s.draft, theme: 'dark' } })));

      expect(requestMeasure).not.toHaveBeenCalled();
    });

    it('tolerates a size change while no view exists', () => {
      const { viewRef, unmount } = mount();
      unmount();
      expect(viewRef.current).toBeNull();
      expect(() => setSize('large')).not.toThrow();
    });
  });
  describe('modes and completion sources', () => {
    type Props = Partial<ComponentProps<typeof SqlEditor>>;
    const mountMode = (props: Props) => {
      const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
      const utils = render(<SqlEditor viewRef={viewRef} dialect={null} {...props} />);
      const rerender = (next: Props) => utils.rerender(<SqlEditor viewRef={viewRef} dialect={null} {...next} />);
      return { viewRef, rerender };
    };
    /** Gợi ý của mọi nguồn autocomplete mà ngôn ngữ hiện tại cung cấp tại cuối tài liệu. */
    const completions = async (view: EditorView, doc: string, explicit = true) => {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: doc } });
      const pos = doc.length;
      const sources = view.state.languageDataAt<CompletionSource>('autocomplete', pos);
      const results = await Promise.all(
        sources.map(source => source(new CompletionContext(view.state, pos, explicit)))
      );
      return results.flatMap(result => result?.options ?? []);
    };
    const pgSchema: SQLNamespace = {
      public: {
        self: { label: 'public', type: 'namespace' },
        children: {
          orders: {
            self: { label: 'orders', type: 'class' },
            children: [{ label: 'total', type: 'property', detail: 'numeric' }],
          },
          'Order Items': {
            self: { label: 'Order Items', type: 'class', apply: '"Order Items"' },
            children: [],
          },
        },
      },
    };

    it('defaults to the sql mode', () => {
      const { viewRef } = mountMode({});
      expect(viewRef.current?.state.facet(language)?.name).toBe('sql');
    });

    it('suggests the columns of a table through its alias, with the type as detail', async () => {
      const { viewRef } = mountMode({ dialect: 'postgresql', schema: pgSchema, defaultSchema: 'public' });
      const options = await completions(viewRef.current as EditorView, 'select * from orders o where o.');
      expect(options).toEqual(expect.arrayContaining([expect.objectContaining({ label: 'total', detail: 'numeric' })]));
    });

    it('suggests tables of the default schema without a prefix and inserts a quoted name', async () => {
      const { viewRef } = mountMode({ dialect: 'postgresql', schema: pgSchema, defaultSchema: 'public' });
      const options = await completions(viewRef.current as EditorView, 'select * from Ord');
      const item = options.find(o => o.label === 'Order Items');
      expect(item?.apply).toBe('"Order Items"');
      expect(options.map(o => o.label)).toContain('orders');
    });

    it('suggests the tables of a schema after `public.`', async () => {
      const { viewRef } = mountMode({ dialect: 'postgresql', schema: pgSchema, defaultSchema: 'public' });
      const options = await completions(viewRef.current as EditorView, 'select * from public.');
      expect(options.map(o => o.label)).toEqual(expect.arrayContaining(['orders', 'Order Items']));
    });

    it('reconfigures once, without a new view, when only the default schema changes', () => {
      const { viewRef, rerender } = mountMode({ dialect: 'postgresql', schema: pgSchema, defaultSchema: 'public' });
      const view = viewRef.current as EditorView;
      const reconfigure = vi.spyOn(Compartment.prototype, 'reconfigure');
      rerender({ dialect: 'postgresql', schema: pgSchema, defaultSchema: 'main' });
      expect(reconfigure).toHaveBeenCalledTimes(1);
      expect(viewRef.current).toBe(view);
      reconfigure.mockRestore();
    });

    it('reconfigures once when only the completion source changes', () => {
      const first: CompletionSource = () => null;
      const { viewRef, rerender } = mountMode({ mode: 'redis', completionSource: first });
      const reconfigure = vi.spyOn(Compartment.prototype, 'reconfigure');
      rerender({ mode: 'redis', completionSource: () => null });
      expect(reconfigure).toHaveBeenCalledTimes(1);
      rerender({ mode: 'redis', completionSource: first });
      expect(reconfigure).toHaveBeenCalledTimes(2);
      expect(viewRef.current).not.toBeNull();
      reconfigure.mockRestore();
    });

    it('switches between modes on the same view and keeps the document', () => {
      const { viewRef, rerender } = mountMode({ mode: 'sql' });
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'db.users.find()' } });

      rerender({ mode: 'mongodb', completionSource: () => null });
      expect(viewRef.current).toBe(view);
      expect(view.state.facet(language)?.name).toBe('javascript');

      rerender({ mode: 'redis', completionSource: () => null });
      expect(view.state.facet(language)).toBeNull();

      rerender({ mode: 'sql' });
      expect(view.state.facet(language)?.name).toBe('sql');
      expect(viewRef.current).toBe(view);
      expect(view.state.doc.toString()).toBe('db.users.find()');
    });

    it('mongodb mode uses only the given source: no keyword, function or class from JavaScript', async () => {
      const source: CompletionSource = context => ({
        from: context.pos,
        options: [
          { label: 'users', type: 'class' },
          { label: 'find', type: 'method' },
        ],
      });
      const { viewRef } = mountMode({ mode: 'mongodb', completionSource: source });
      const view = viewRef.current as EditorView;
      expect(view.state.languageDataAt('autocomplete', 0)).toEqual([source]);
      const options = await completions(view, 'db.');
      expect(options.map(o => o.label)).toEqual(['users', 'find']);
      expect(options.map(o => o.label)).not.toContain('function');
    });

    it('mongodb mode parses JavaScript and gives no SQL language', () => {
      const { viewRef } = mountMode({ mode: 'mongodb', completionSource: () => null });
      const view = viewRef.current as EditorView;
      view.dispatch({ changes: { from: 0, insert: 'db.users.find({ a: 1 })' } });
      const names: string[] = [];
      syntaxTree(parsedState(view.state)).iterate({ enter: node => void names.push(node.name) });
      expect(names).toContain('CallExpression');
    });

    it('redis mode has no language but offers the given source for every position', async () => {
      const source: CompletionSource = context => ({ from: context.pos, options: [{ label: 'HSET' }] });
      const { viewRef } = mountMode({ mode: 'redis', completionSource: source });
      const view = viewRef.current as EditorView;
      expect(view.state.facet(language)).toBeNull();
      expect((await completions(view, 'HS')).map(o => o.label)).toEqual(['HSET']);
    });
  });
});
