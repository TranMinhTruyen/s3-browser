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

const DOC = 'select\n  *\n\nfrom\n  events';
const LINES = DOC.split('\n').length;

/** Chiều cao dòng mà trình duyệt sẽ bố trí theo biến CSS hiện tại (mặc định 14px, line-height 1.4). */
const cssLineHeight = () =>
  (parseFloat(document.documentElement.style.getPropertyValue('--sql-editor-font-size')) || 14) * 1.4;

const rect = (top: number, width: number, height: number) =>
  ({ x: 0, y: top, top, left: 0, right: width, bottom: top + height, width, height, toJSON: () => ({}) }) as DOMRect;

/**
 * jsdom không có layout: giả đúng điều kiện gây lỗi. Tài liệu ngắn hơn khung nên `.cm-content` luôn cao 600px,
 * chỉ từng `.cm-line` cao theo cỡ chữ.
 */
function fakeLayout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('cm-content')) return rect(0, 800, 600);
    if (this.classList.contains('cm-line')) {
      const index = Array.from(this.parentElement?.children ?? []).indexOf(this);
      return rect(index * cssLineHeight(), 800, cssLineHeight());
    }
    return rect(0, 0, 0);
  });
  vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
    const length = this.endOffset - this.startOffset;
    return [rect(0, length * 7, cssLineHeight() * 0.8)] as unknown as DOMRectList;
  });
}

/** Cho các animation frame đo đạc của CodeMirror chạy hết. */
const frames = () => act(() => vi.advanceTimersByTimeAsync(200));

/** Chiều cao các số dòng đang hiện (bỏ phần tử ẩn dùng để giữ bề rộng gutter). */
const gutterHeights = (view: EditorView) =>
  Array.from(view.dom.querySelectorAll<HTMLElement>('.cm-lineNumbers .cm-gutterElement'))
    .filter(element => element.style.visibility !== 'hidden')
    .map(element => Math.round(parseFloat(element.style.height) * 10) / 10);

const every = (height: number) => Array<number>(LINES).fill(height);

const setSize = async (sqlEditorFontSize: number) => {
  act(() => useSettingStore.setState({ sqlEditorFontSize }));
  await frames();
};

const mount = async () => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  render(<SqlEditor viewRef={viewRef} dialect={null} initialDoc={DOC} />);
  await frames();
  return { viewRef, view: viewRef.current as EditorView };
};

describe('SqlEditor: line numbers follow a font size change while visible (V4-1)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'],
    });
    useSettingStore.getState().reset();
    useSettingStore.setState({ sqlEditorFontSize: 0 });
    document.documentElement.style.removeProperty('--sql-editor-font-size');
    fakeLayout();
  });

  afterEach(async () => {
    await act(() => vi.runOnlyPendingTimersAsync());
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  // Đối chứng cho layout giả: cỡ có sẵn lúc mở thì gutter khớp (verifier: không lỗi).
  it.each([
    [0, 19.6],
    [32, 44.8],
  ])('matches the lines when opened with size %i', async (size, height) => {
    useSettingStore.setState({ sqlEditorFontSize: size });

    const { view } = await mount();

    expect(gutterHeights(view)).toEqual(every(height));
  });

  it.each([
    ['bigger, default to 32', 0, 32, 44.8],
    ['bigger, default to 15', 0, 15, 21],
    ['smaller, 32 to 14', 32, 14, 19.6],
    ['smaller, 32 to 8', 32, 8, 11.2],
    ['back to the default from 32', 32, 0, 19.6],
  ])('%s: every line number takes the new line height', async (_name, from, to, height) => {
    useSettingStore.setState({ sqlEditorFontSize: from });
    const { view } = await mount();

    await setSize(to);

    expect(gutterHeights(view)).toEqual(every(height));
  });

  it('follows several size changes in a row', async () => {
    const { view } = await mount();

    await setSize(32);
    expect(gutterHeights(view)).toEqual(every(44.8));
    await setSize(8);
    expect(gutterHeights(view)).toEqual(every(11.2));
    await setSize(20);
    expect(gutterHeights(view)).toEqual(every(28));
  });

  it('follows Ctrl+wheel', async () => {
    const { view } = await mount();

    act(() => {
      fireEvent(view.scrollDOM, createEvent.wheel(view.scrollDOM, { deltaY: -100, ctrlKey: true }));
    });
    await frames();

    expect(gutterHeights(view)).toEqual(every(22.4));
  });

  it('follows Ctrl+=', async () => {
    const { view } = await mount();

    act(() => {
      fireEvent.keyDown(view.contentDOM, { key: '=', keyCode: 187, ctrlKey: true });
    });
    await frames();

    expect(gutterHeights(view)).toEqual(every(21));
  });

  it('keeps the view, text, selection and undo history while re-measuring', async () => {
    const { viewRef, view } = await mount();
    act(() =>
      view.dispatch({
        changes: { from: DOC.length, insert: ' x' },
        selection: { anchor: 2, head: 5 },
        userEvent: 'input',
      })
    );
    await frames();

    await setSize(32);

    expect(gutterHeights(view)).toEqual(every(44.8));
    expect(viewRef.current).toBe(view);
    expect(view.dom.isConnected).toBe(true);
    expect(view.state.doc.toString()).toBe(`${DOC} x`);
    expect(view.state.selection.main).toMatchObject({ anchor: 2, head: 5 });
    act(() => {
      undo(view);
    });
    expect(view.state.doc.toString()).toBe(DOC);
  });
});
