import { type CompletionSource, completionStatus, startCompletion } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { act, createEvent, fireEvent, render } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SqlEditor from '@/pages/sql/components/sqlEditor/SqlEditor';
import { polyfillCodeMirrorLayout } from '@/test/_helpers/codemirror';

polyfillCodeMirrorLayout();

const source: CompletionSource = context => ({
  from: context.matchBefore(/\w*/)?.from ?? context.pos,
  options: [{ label: 'PING' }],
});

const mount = (doc: string) => {
  const viewRef = createRef<EditorView | null>() as { current: EditorView | null };
  render(<SqlEditor viewRef={viewRef} dialect={null} mode="redis" completionSource={source} initialDoc={doc} />);
  const view = viewRef.current as EditorView;
  view.dispatch({ selection: { anchor: doc.length } });
  return view;
};

const press = (view: EditorView, key: 'Tab' | 'Enter', keyCode: number) => {
  const event = createEvent.keyDown(view.contentDOM, { key, keyCode, bubbles: true, cancelable: true });
  fireEvent(view.contentDOM, event);
  return event;
};

describe('SqlEditor: Tab and Enter (RG-F3-01)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Tab accepts the highlighted suggestion', async () => {
    const view = mount('PI');
    act(() => {
      startCompletion(view);
    });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(completionStatus(view.state)).toBe('active');

    await act(async () => {
      press(view, 'Tab', 9);
    });

    expect(view.state.doc.toString()).toBe('PING');
  });

  it('Tab is left to the browser when there is no suggestion list', () => {
    const view = mount('PI');

    const event = press(view, 'Tab', 9);

    expect(event.defaultPrevented).toBe(false);
    expect(view.state.doc.toString()).toBe('PI');
  });

  it('Enter adds a new line when there is no suggestion list', () => {
    const view = mount('PI');

    press(view, 'Enter', 13);

    expect(view.state.doc.toString()).toBe('PI\n');
  });
});
