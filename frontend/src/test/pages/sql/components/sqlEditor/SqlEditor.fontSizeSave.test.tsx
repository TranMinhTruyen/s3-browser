import type { EditorView } from '@codemirror/view';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { SetSqlEditorFontSize } from '@wails/S3Browser/internal/handlers/settinghandler';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlEditor from '@/pages/sql/components/sqlEditor/SqlEditor';
import { polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';

polyfillCodeMirrorLayout();

vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));

const callIPCMock = vi.mocked(callIPC);
const size = () => useSettingStore.getState().sqlEditorFontSize;
const saved = () => callIPCMock.mock.calls.filter(call => call[0] === SetSqlEditorFontSize).map(call => call[1]);

const mount = () => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  render(<SqlEditor viewRef={viewRef} dialect={null} />);
  return viewRef.current as EditorView;
};

const dispatch = (target: Element, event: Event) =>
  act(() => {
    fireEvent(target, event);
  });

const press = (view: EditorView, key: string, keyCode: number) =>
  dispatch(
    view.contentDOM,
    createEvent.keyDown(view.contentDOM, { key, keyCode, ctrlKey: true, bubbles: true, cancelable: true })
  );

const wheel = (view: EditorView, deltaY: number) =>
  dispatch(
    view.scrollDOM,
    createEvent.wheel(view.scrollDOM, { deltaY, ctrlKey: true, bubbles: true, cancelable: true })
  );

describe('SqlEditor: font size is saved once (RG-F5-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    useSettingStore.getState().reset();
    useSettingStore.setState({ sqlEditorFontSize: 14 });
    callIPCMock.mockReset().mockResolvedValue(true);
  });

  afterEach(async () => {
    await act(() => vi.runOnlyPendingTimersAsync());
    vi.useRealTimers();
  });

  it.each([
    ['Ctrl+=', (view: EditorView) => press(view, '=', 187), 15],
    ['Ctrl+-', (view: EditorView) => press(view, '-', 189), 13],
    ['Ctrl+0', (view: EditorView) => press(view, '0', 48), 0],
    ['Ctrl+wheel up', (view: EditorView) => wheel(view, -50), 15],
    ['Ctrl+wheel down', (view: EditorView) => wheel(view, 50), 13],
  ] as const)('%s from 14 px: one IPC after 300 ms', async (_name, change, expected) => {
    change(mount());
    expect(size()).toBe(expected);

    await vi.advanceTimersByTimeAsync(299);
    expect(saved()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);

    expect(saved()).toEqual([[expected]]);
  });
});
