import { undo } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingStore } from '@/common/stores/settingStore';
import SqlEditor from '@/pages/sql/components/sqlEditor/SqlEditor';
import { polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';

polyfillCodeMirrorLayout();

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));

const size = () => useSettingStore.getState().sqlEditorFontSize;
const setSize = (sqlEditorFontSize: number) => act(() => useSettingStore.setState({ sqlEditorFontSize }));
const cssVar = () => document.documentElement.style.getPropertyValue('--sql-editor-font-size');

const mount = () => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  const utils = render(<SqlEditor viewRef={viewRef} dialect={null} />);
  return { ...utils, viewRef, view: viewRef.current as EditorView };
};

const press = (view: EditorView, key: string, keyCode: number, shiftKey = false) => {
  const event = createEvent.keyDown(view.contentDOM, {
    key,
    keyCode,
    shiftKey,
    ctrlKey: true,
    bubbles: true,
    cancelable: true,
  });
  act(() => {
    fireEvent(view.contentDOM, event);
  });
  return event;
};

const wheel = (target: Element, deltaY: number, ctrlKey = true) => {
  const event = createEvent.wheel(target, { deltaY, ctrlKey, bubbles: true, cancelable: true });
  act(() => {
    fireEvent(target, event);
  });
  return event;
};

describe('SqlEditor: font size (F3)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    useSettingStore.getState().reset();
    useSettingStore.setState({ sqlEditorFontSize: 0 });
    document.documentElement.style.removeProperty('--sql-editor-font-size');
  });

  afterEach(async () => {
    await act(() => vi.runOnlyPendingTimersAsync());
    vi.useRealTimers();
  });

  it('applies the saved size on mount, follows changes and removes it for the default', () => {
    setSize(20);
    mount();
    expect(cssVar()).toBe('20px');

    setSize(11);
    expect(cssVar()).toBe('11px');

    setSize(0);
    expect(cssVar()).toBe('');
  });

  it('re-measures on a size change without recreating the view or losing undo', () => {
    const { viewRef, view } = mount();
    act(() => view.dispatch({ changes: { from: 0, insert: 'select 1' }, userEvent: 'input.type' }));
    const measure = vi.spyOn(view, 'requestMeasure');

    setSize(22);

    expect(cssVar()).toBe('22px');
    expect(measure).toHaveBeenCalled();
    expect(viewRef.current).toBe(view);
    act(() => {
      undo(view);
    });
    expect(view.state.doc.toString()).toBe('');
  });

  it.each([
    ['Ctrl+=', '=', 187, false, 15],
    ['Ctrl++', '+', 187, true, 15],
    ['Ctrl+-', '-', 189, false, 13],
  ] as const)('%s changes the size and keeps the key from the browser', (_n, key, keyCode, shift, expected) => {
    const { view } = mount();

    const event = press(view, key, keyCode, shift);

    expect(size()).toBe(expected);
    expect(event.defaultPrevented).toBe(true);
    expect(view.state.doc.toString()).toBe('');
  });

  it('Ctrl+0 goes back to the default size', () => {
    setSize(25);
    const { view } = mount();

    const event = press(view, '0', 48);

    expect(size()).toBe(0);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Ctrl+wheel changes one step per 50 of accumulated movement, up is bigger', () => {
    const { view } = mount();

    expect(wheel(view.scrollDOM, -30).defaultPrevented).toBe(true);
    expect(size()).toBe(0);
    wheel(view.scrollDOM, -30);
    expect(size()).toBe(15);
    wheel(view.scrollDOM, -40);
    expect(size()).toBe(16);
    wheel(view.scrollDOM, 100);
    expect(size()).toBe(14);
  });

  it('counts every 50 of one large wheel movement', () => {
    const { view } = mount();

    wheel(view.scrollDOM, -100);

    expect(size()).toBe(16);
  });

  it('leaves the wheel without Ctrl to scrolling and stops listening after unmount', () => {
    const { view, container, unmount } = mount();
    const host = container.firstElementChild as HTMLElement;

    expect(wheel(view.scrollDOM, -200, false).defaultPrevented).toBe(false);
    expect(size()).toBe(0);
    expect(wheel(host, -50).defaultPrevented).toBe(true);
    expect(size()).toBe(15);

    unmount();

    expect(wheel(host, -50).defaultPrevented).toBe(false);
    expect(size()).toBe(15);
  });
});
