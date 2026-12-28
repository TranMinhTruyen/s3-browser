import type { EditorView } from '@codemirror/view';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UiSizeKey } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';
import SqlEditor from '@/pages/sql/components/sqlEditor/SqlEditor';
import { polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';
import {
  fakeScrollLayout,
  maxScrollTop,
  scrollTopOfRow,
  setPaneHidden,
  topRows,
} from '@/test/_helpers/codemirrorScroll';

polyfillCodeMirrorLayout();

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));

const DOC = Array.from({ length: 400 }, (_, i) => `row ${i + 1}`).join('\n');

/** Cho animation frame, sự kiện cuộn và các timer đo đạc (kể cả 1000ms gắn listener cuộn) chạy hết. */
const frames = () => act(() => vi.advanceTimersByTimeAsync(1500));

const run = async (change: () => void) => {
  act(change);
  await frames();
};

const setSize = (px: number) =>
  run(() => {
    const state = useSettingStore.getState();
    if (px) state.setSqlEditorFontSize(px);
    else state.changeSqlEditorFontSize(0);
  });

/** Như xem thử cỡ giao diện trong Setting: store đặt cỡ chữ gốc lên `<html>` đồng bộ. */
const setUiSize = (size: UiSizeKey) => run(() => useSettingStore.getState().setDraft({ size }));

const mount = async () => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  const { container } = render(
    <div>
      <SqlEditor viewRef={viewRef} dialect={null} initialDoc={DOC} />
    </div>
  );
  const view = viewRef.current as EditorView;
  // CSS của CodeMirror không có hiệu lực đầy đủ trong jsdom: khai báo khung cuộn như trình duyệt tính ra.
  view.scrollDOM.style.overflowY = 'auto';
  await frames();
  return { view, pane: container.firstElementChild as HTMLElement };
};

/** Cuộn tới dòng `row`, khuất `hidden` px đầu dòng, và chốt điều kiện đầu vào. */
const scrollToRow = async (view: EditorView, row: number, hidden = 5) => {
  await run(() => {
    view.scrollDOM.scrollTop = scrollTopOfRow(view, row, hidden);
  });
  expect(topRows(view)).toContain(row);
};

const openAt = async (size: number, row: number, hidden?: number) => {
  useSettingStore.setState({ sqlEditorFontSize: size });
  const mounted = await mount();
  await scrollToRow(mounted.view, row, hidden);
  return mounted;
};

const hide = (pane: HTMLElement) => run(() => setPaneHidden(pane, true));
const show = (pane: HTMLElement) => run(() => setPaneHidden(pane, false));

/**
 * Dòng ở mép trên tại từng khung được vẽ sau `change`: chụp ngay sau các callback của một animation frame và microtask
 * của chúng; sự kiện `scroll` trình duyệt phát thì tới frame sau mới chạy.
 */
const paintedRows = async (view: EditorView, change: () => void) => {
  const painted: number[][] = [];
  act(change);
  for (let frame = 0; frame < 10; frame++) {
    await act(async () => {
      vi.advanceTimersToNextFrame();
    });
    painted.push(topRows(view));
  }
  return painted;
};

describe('SqlEditor: the top line stays on top when the text size changes (V5)', () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'],
    });
    useSettingStore.getState().reset();
    const root = document.documentElement;
    root.style.removeProperty('--sql-editor-font-size');
    root.style.fontSize = '';
    delete root.dataset.uiSize;
    fakeScrollLayout();
  });

  afterEach(async () => {
    await act(() => vi.runOnlyPendingTimersAsync());
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('editor font size, editor visible', () => {
    it.each([
      // [tên, cỡ cũ, cỡ mới, dòng, px đã khuất của dòng]
      ['smaller 32 to 14, old position beyond the new end', 32, 14, 194, 5],
      ['smaller 32 to 14, top line mostly scrolled away', 32, 14, 194, 35],
      ['smaller 32 to 8', 32, 8, 250, 5],
      ['back to the default from 32', 32, 0, 194, 5],
      ['smaller 15 to 14 near the end', 15, 14, 361, 5],
      ['smaller 32 to 14, top line partly scrolled, no clamp involved', 32, 14, 97, 30],
      ['smaller 32 to 14, no clamp involved', 32, 14, 97, 5],
      ['bigger 14 to 32', 14, 32, 194, 5],
      ['bigger 14 to 32, top line mostly scrolled away', 14, 32, 194, 15],
    ])('%s', async (_name, from, to, row, hidden) => {
      const { view } = await openAt(from, row, hidden);

      await setSize(to);

      expect(topRows(view)).toContain(row);
    });

    it('keeps the line through a shrink and back', async () => {
      const { view } = await openAt(32, 194);

      await setSize(14);
      expect(topRows(view)).toContain(194);
      await setSize(32);
      expect(topRows(view)).toContain(194);
    });

    it('keeps the line while Ctrl+wheel steps down one size at a time', async () => {
      const { view } = await openAt(32, 250);

      for (let i = 0; i < 18; i++) {
        await run(() => {
          fireEvent(view.scrollDOM, createEvent.wheel(view.scrollDOM, { deltaY: 50, ctrlKey: true }));
        });
      }

      expect(useSettingStore.getState().sqlEditorFontSize).toBe(14);
      expect(topRows(view)).toContain(250);
    });

    it('keeps the line on Ctrl+0', async () => {
      const { view } = await openAt(32, 194);

      await run(() => {
        fireEvent.keyDown(view.contentDOM, { key: '0', keyCode: 48, ctrlKey: true });
      });

      expect(useSettingStore.getState().sqlEditorFontSize).toBe(0);
      expect(topRows(view)).toContain(194);
    });

    it('stays at the very top', async () => {
      const { view } = await openAt(32, 194);
      await run(() => {
        view.scrollDOM.scrollTop = 0;
      });

      await setSize(14);

      expect(view.scrollDOM.scrollTop).toBe(0);
    });

    it.each([
      ['at the very end', 17368],
      ['on a line the smaller text cannot bring to the top', 16984],
    ])('stops at the new end when %s', async (_name, top) => {
      useSettingStore.setState({ sqlEditorFontSize: 32 });
      const { view } = await mount();
      await run(() => {
        view.scrollDOM.scrollTop = top;
      });

      await setSize(14);

      expect(view.scrollDOM.scrollTop).toBeCloseTo(maxScrollTop(view), -1);
    });
  });

  // Bước nhảy vượt lề dựng sẵn của CodeMirror: DOM quanh vị trí mới phải có ngay trong khung đầu, không thì trắng.
  describe('no blank or wrong frame on a jump of more than 1000px, editor visible', () => {
    const expectEveryFrameOnRow = async (view: EditorView, row: number, change: () => void) => {
      const before = view.scrollDOM.scrollTop;

      const painted = await paintedRows(view, change);

      expect(Math.abs(view.scrollDOM.scrollTop - before)).toBeGreaterThan(1000);
      painted.forEach((rows, frame) => expect(rows, `frame ${frame}`).toContain(row));
    };

    it.each([
      ['smaller 32 to 14, old position beyond the new end', 32, 14, 194],
      ['smaller 32 to 14, no clamp involved', 32, 14, 97],
      ['smaller 32 to 8', 32, 8, 250],
      ['bigger 14 to 32', 14, 32, 194],
    ])('editor font size %s', async (_name, from, to, row) => {
      const { view } = await openAt(from, row);

      await expectEveryFrameOnRow(view, row, () => useSettingStore.getState().setSqlEditorFontSize(to));
    });

    it('interface size large to small with the default editor font size', async () => {
      useSettingStore.getState().setDraft({ size: 'large' });
      const { view } = await openAt(0, 300);

      await expectEveryFrameOnRow(view, 300, () => useSettingStore.getState().setDraft({ size: 'small' }));
    });
  });

  describe('editor font size changed while the editor is hidden', () => {
    it.each([
      ['bigger 14 to 32', 14, 32, 186],
      ['smaller 32 to 14', 32, 14, 194],
      ['smaller 15 to 14', 15, 14, 337],
      ['bigger, default to 32', 0, 32, 186],
      ['not changed (control)', 14, 14, 194],
    ])('%s: shows the same line again', async (_name, from, to, row) => {
      const { view, pane } = await openAt(from, row);

      await hide(pane);
      await setSize(to);
      await show(pane);

      expect(topRows(view)).toContain(row);
    });

    it('keeps the line after several changes while hidden', async () => {
      const { view, pane } = await openAt(14, 186);

      await hide(pane);
      await setSize(32);
      await setSize(8);
      await setSize(24);
      await show(pane);

      expect(topRows(view)).toContain(186);
    });

    it('keeps the line of both the shown and the hidden editor', async () => {
      const shown = await openAt(32, 194);
      const other = await mount();
      await scrollToRow(other.view, 250);
      await hide(other.pane);

      await setSize(14);
      expect(topRows(shown.view)).toContain(194);
      await show(other.pane);

      expect(topRows(other.view)).toContain(250);
    });
  });

  describe('interface size changed with the default editor font size', () => {
    const openWithUiSize = async (size: UiSizeKey, row: number) => {
      useSettingStore.getState().setDraft({ size });
      return openAt(0, row);
    };

    it.each<[UiSizeKey, UiSizeKey, number]>([
      ['large', 'medium', 340],
      ['medium', 'small', 335],
      ['large', 'small', 300],
      ['medium', 'large', 194],
      ['small', 'large', 194],
    ])('%s to %s keeps line %i on top', async (from, to, row) => {
      const { view } = await openWithUiSize(from, row);

      await setUiSize(to);

      expect(topRows(view)).toContain(row);
    });

    it('keeps the line when the size changes while the editor is hidden', async () => {
      const { view, pane } = await openWithUiSize('medium', 194);

      await hide(pane);
      await setUiSize('large');
      await show(pane);

      expect(topRows(view)).toContain(194);
    });

    // Cỡ chữ riêng thì chiều cao dòng không đổi: dòng đang cuộn dở không được kéo sát mép.
    it.each<[UiSizeKey, number]>([
      ['small', 5],
      ['small', 35],
      ['large', 35],
    ])('does not move when the editor has its own font size (to %s, %ipx scrolled away)', async (size, hidden) => {
      const { view } = await openAt(32, 194, hidden);
      const before = view.scrollDOM.scrollTop;

      await setUiSize(size);

      expect(view.scrollDOM.scrollTop).toBe(before);
    });

    it('does not move a hidden editor that has its own font size', async () => {
      const { view, pane } = await openAt(32, 194, 35);
      const before = view.scrollDOM.scrollTop;

      await hide(pane);
      await setUiSize('small');
      await show(pane);

      expect(view.scrollDOM.scrollTop).toBe(before);
    });

    // Kịch bản của verifier: tài liệu vừa gõ xong (con trỏ ở cuối), cuộn khoảng 90%, đổi Small -> Medium khi đang ẩn.
    it.each([
      [312, 12],
      [331, 12],
    ])(
      'restores line %i after a hidden Small to Medium change without restarting the measure loop',
      async (row, px) => {
        useSettingStore.getState().setDraft({ size: 'small' });
        const { view, pane } = await openAt(0, row, px);
        await run(() => view.dispatch({ selection: { anchor: view.state.doc.length } }));
        expect(topRows(view)).toContain(row);
        const warn = vi.spyOn(console, 'warn');

        await hide(pane);
        await setUiSize('medium');
        await show(pane);

        expect(warn).not.toHaveBeenCalled();
        expect(topRows(view)).toContain(row);
      }
    );
  });
});
