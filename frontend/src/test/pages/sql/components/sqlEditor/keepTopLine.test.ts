import { SearchQuery } from '@codemirror/search';
import { Compartment } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingStore } from '@/common/stores/settingStore';
import { keepTopLine, restoreTopLine } from '@/pages/sql/components/sqlEditor/keepTopLine';
import { replaceCurrent, selectNext } from '@/pages/sql/utils/findReplace';
import { createView, polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';
import { fakeScrollLayout, scrollTopOfRow, setPaneHidden, topRows } from '@/test/_helpers/codemirrorScroll';

polyfillCodeMirrorLayout();

const DOC = Array.from({ length: 400 }, (_, i) => `row ${i + 1}`).join('\n');

const remeasure = new Compartment();
const views: EditorView[] = [];

const frames = () => vi.advanceTimersByTimeAsync(1500);

const setCssSize = (px: number) => {
  useSettingStore.setState({ sqlEditorFontSize: px });
  document.documentElement.style.setProperty('--sql-editor-font-size', `${px}px`);
};

/** Đổi cỡ chữ như `SqlEditor`: store, rồi biến CSS, rồi dispatch đo lại kèm đích cuộn. */
const resize = async (view: EditorView, px: number) => {
  setCssSize(px);
  const theme = remeasure.get(view.state) === null ? EditorView.theme({}) : [];
  view.dispatch({ effects: [remeasure.reconfigure(theme), ...restoreTopLine(view)] });
  await frames();
};

const open = async (extensions = [keepTopLine, remeasure.of([])]) => {
  setCssSize(32);
  const view = createView(DOC, undefined, extensions);
  views.push(view);
  view.scrollDOM.style.overflowY = 'auto';
  await frames();
  return { view, pane: view.dom.parentElement as HTMLElement };
};

const scrollToRow = async (view: EditorView, row: number) => {
  view.scrollDOM.scrollTop = scrollTopOfRow(view, row, 5);
  await frames();
  expect(topRows(view)).toContain(row);
};

const hide = async (pane: HTMLElement) => {
  setPaneHidden(pane, true);
  await frames();
};

const show = async (pane: HTMLElement) => {
  setPaneHidden(pane, false);
  await frames();
};

const isOnScreen = (view: EditorView, row: number) =>
  Array.from(view.contentDOM.querySelectorAll('.cm-line')).some(line => {
    const box = line.getBoundingClientRect();
    return line.textContent === `row ${row}` && box.top >= 0 && box.bottom <= 560;
  });

const query = new SearchQuery({ search: 'row 300' });

/** Các đích cuộn không phải của extension: tìm, thay, và yêu cầu cuộn của nơi khác. */
const jumps: [string, (view: EditorView) => void][] = [
  ['find next', view => selectNext(view, query)],
  [
    'replace and go to the next match',
    view => {
      const from = view.state.doc.line(100).from;
      view.dispatch({ selection: { anchor: from, head: from + 'row 100'.length } });
      replaceCurrent(view, new SearchQuery({ search: 'row (100|300)', regexp: true }), 'row $1');
    },
  ],
  [
    'a scroll request from elsewhere',
    view => view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(300).from) }),
  ],
];

describe('keepTopLine', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'],
    });
    useSettingStore.getState().reset();
    fakeScrollLayout();
    // jsdom chưa triển khai; cuộn mặc định của CodeMirror đi tiếp lên tới cửa sổ.
    vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
  });

  afterEach(async () => {
    for (const view of views.splice(0)) {
      view.destroy();
      view.dom.parentElement?.remove();
    }
    await vi.runOnlyPendingTimersAsync();
    document.documentElement.style.removeProperty('--sql-editor-font-size');
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('puts the previous top line back on top after the text gets smaller', async () => {
    const { view } = await open();
    await scrollToRow(view, 194);

    await resize(view, 14);

    expect(topRows(view)).toContain(194);
  });

  it('asks for no scroll at the start of the document', async () => {
    const { view } = await open();
    await scrollToRow(view, 194);
    view.scrollDOM.scrollTop = 0;
    await frames();

    expect(restoreTopLine(view)).toEqual([]);
  });

  it('asks for no scroll on an editor without the extension', async () => {
    const { view } = await open([remeasure.of([])]);
    await scrollToRow(view, 194);

    expect(restoreTopLine(view)).toEqual([]);
  });

  it.each(jumps)('lets %s scroll to its own target after a size change', async (_name, jump) => {
    const { view } = await open();
    await scrollToRow(view, 194);
    await resize(view, 14);

    jump(view);
    await frames();

    expect(isOnScreen(view, 300)).toBe(true);
  });

  it.each(jumps)('lets %s win over the pending restore of a hidden editor', async (_name, jump) => {
    const { view, pane } = await open();
    await scrollToRow(view, 194);
    await hide(pane);
    await resize(view, 14);

    jump(view);
    await frames();
    await show(pane);

    expect(isOnScreen(view, 300)).toBe(true);

    // Dòng trên cùng mới được nhớ lại cho lần đổi cỡ sau.
    const [top] = topRows(view);
    await resize(view, 24);
    expect(topRows(view)).toContain(top);
  });

  it('stops reading the editor once it is destroyed', async () => {
    const { view } = await open();
    await scrollToRow(view, 194);
    const read = vi.spyOn(view, 'lineBlockAtHeight');
    useSettingStore.setState({ sqlEditorFontSize: 20 });
    expect(read).toHaveBeenCalled();

    view.destroy();
    read.mockClear();
    useSettingStore.setState({ sqlEditorFontSize: 14 });
    view.scrollDOM.dispatchEvent(new Event('scroll'));

    expect(read).not.toHaveBeenCalled();
  });

  it('leaves scrolling to CodeMirror when the plugin failed to start', async () => {
    const failure = new Error('subscribe failed');
    vi.spyOn(useSettingStore, 'subscribe').mockImplementation(() => {
      throw failure;
    });
    const sink = vi.fn();
    const { view } = await open([keepTopLine, EditorView.exceptionSink.of(sink), remeasure.of([])]);

    selectNext(view, query);
    await frames();

    expect(sink).toHaveBeenCalledWith(failure);
    expect(isOnScreen(view, 300)).toBe(true);
    expect(restoreTopLine(view)).toEqual([]);
  });
});
