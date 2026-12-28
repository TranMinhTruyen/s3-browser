import type { EditorView } from '@codemirror/view';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import type { SqlTabFile } from '@/pages/sql/utils/sqlFile';
import { createView } from '@/test/_helpers/codemirror';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type EditorProps = {
  viewRef: { current: EditorView | null };
  onDocChange: (doc: string) => void;
};

const editor = vi.hoisted(() => ({ props: null as unknown, view: null as unknown, mount: true }));

vi.mock('@/pages/sql/components/sqlEditor/SqlEditor', () => ({
  default: function EditorMock(props: EditorProps) {
    editor.props = props;
    useEffect(() => {
      props.viewRef.current = editor.mount ? (editor.view as EditorView) : null;
    });
    return <div data-testid="editor" />;
  },
}));
const resultRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/pages/sql/components/sqlResult/SqlResultPanel', () => ({
  default: () => {
    resultRenders.count++;
    return <div data-testid="result" />;
  },
}));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  ConnectDb: vi.fn(),
  CloseDbTab: vi.fn(),
  CancelDbRequest: vi.fn(),
  ExecuteSql: vi.fn(),
  FetchRows: vi.fn(),
  GetAllDbProfile: vi.fn(),
  OpenDatabase: vi.fn(),
  GetSchemaMetadata: vi.fn(),
  GetSchemaTree: vi.fn(),
  ListDatabases: vi.fn(),
  CloseDatabase: vi.fn(),
}));

const props = () => editor.props as EditorProps;
const view = () => editor.view as EditorView;
const tabId = () => useSqlTabStore.getState().activeTab;

const fileOf = (over: Partial<SqlTabFile> = {}): SqlTabFile => ({
  path: 'C:\\q\\a.sql',
  encoding: 'Shift_JIS',
  bom: false,
  eol: 'crlf',
  stamp: '1:1',
  dirty: false,
  ...over,
});

const original = {
  openFilesDialog: useSqlTabStore.getState().openFilesDialog,
  saveTab: useSqlTabStore.getState().saveTab,
  reopenTab: useSqlTabStore.getState().reopenTab,
  saveWithEncoding: useSqlTabStore.getState().saveWithEncoding,
};

const actions = {
  openFilesDialog: vi.fn(async () => {}),
  saveTab: vi.fn(async () => true),
  reopenTab: vi.fn(async (): Promise<string | null> => null),
  saveWithEncoding: vi.fn(async (_tabId: string, _encoding: string) => true),
};

const attachFile = (over: Partial<SqlTabFile> = {}) =>
  useSqlTabStore.setState(s => {
    s.tabList[tabId()].file = fileOf(over);
  });

/** Gõ phím trong vùng của tab; trả `true` nếu sự kiện không bị `preventDefault`. */
const press = (init: KeyboardEventInit) =>
  fireEvent.keyDown(screen.getByRole('button', { name: 'Save (Ctrl+S)' }), init);

const views: EditorView[] = [];

describe('SqlTabDetail file actions', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useSqlTabStore.getState().reset();
    useDbTreeStore.getState().reset();
    Object.values(actions).forEach(a => {
      a.mockReset();
    });
    actions.openFilesDialog.mockResolvedValue(undefined);
    actions.saveTab.mockResolvedValue(true);
    actions.reopenTab.mockResolvedValue(null);
    actions.saveWithEncoding.mockResolvedValue(true);
    useSqlTabStore.setState({ ...actions } as never);
    editor.view = createView('select 1', { anchor: 0 });
    views.push(editor.view as EditorView);
    editor.mount = true;
  });

  afterEach(() => {
    useSqlTabStore.setState(original);
    for (const v of views.splice(0)) v.destroy();
  });

  describe('toolbar', () => {
    it('Open, Save and Save as call the store with this tab', async () => {
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      await userEvent.click(screen.getByRole('button', { name: 'Open SQL file (Ctrl+O)' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save (Ctrl+S)' }));
      await userEvent.click(screen.getByRole('button', { name: 'More save options' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Save as (Ctrl+Shift+S)', hidden: true }));

      expect(actions.openFilesDialog).toHaveBeenCalledTimes(1);
      expect(actions.saveTab).toHaveBeenNthCalledWith(1, tabId(), 'save');
      expect(actions.saveTab).toHaveBeenNthCalledWith(2, tabId(), 'saveAs');
    });

    it('a draft shows an enabled UTF-8 encoding button; a file tab shows its encoding and BOM', () => {
      const { unmount } = renderWithProviders(<SqlTabDetail tabId={tabId()} />);
      expect(screen.getByRole('button', { name: 'Encoding: UTF-8' })).toBeEnabled();
      unmount();

      attachFile({ encoding: 'UTF-16LE', bom: true });
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);
      expect(screen.getByRole('button', { name: 'Encoding: UTF-16LE with BOM' })).toBeEnabled();
    });
  });

  describe('rendering', () => {
    it('does not re-render when only the dirty flag or stamp of the file changes', async () => {
      attachFile();
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);
      await screen.findByRole('button', { name: 'Encoding: Shift_JIS' });
      const before = resultRenders.count;

      act(() =>
        useSqlTabStore.setState(s => {
          const file = s.tabList[tabId()].file;
          if (file) {
            file.dirty = true;
            file.stamp = '2:2';
          }
        })
      );
      expect(resultRenders.count).toBe(before);

      act(() =>
        useSqlTabStore.setState(s => {
          const file = s.tabList[tabId()].file;
          if (file) file.encoding = 'GBK';
        })
      );
      expect(screen.getByRole('button', { name: 'Encoding: GBK' })).toBeEnabled();
      expect(resultRenders.count).toBeGreaterThan(before);
    });
  });

  describe('shortcuts', () => {
    it('Ctrl+O opens the file dialog and prevents the default', () => {
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      const notPrevented = press({ key: 'o', code: 'KeyO', ctrlKey: true });

      expect(notPrevented).toBe(false);
      expect(actions.openFilesDialog).toHaveBeenCalledTimes(1);
      expect(actions.saveTab).not.toHaveBeenCalled();
    });

    it('Ctrl+S saves and Ctrl+Shift+S saves as, both preventing the default', () => {
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      expect(press({ key: 's', code: 'KeyS', ctrlKey: true })).toBe(false);
      expect(press({ key: 'S', code: 'KeyS', ctrlKey: true, shiftKey: true })).toBe(false);

      expect(actions.saveTab).toHaveBeenNthCalledWith(1, tabId(), 'save');
      expect(actions.saveTab).toHaveBeenNthCalledWith(2, tabId(), 'saveAs');
    });

    it.each([
      ['Ctrl+Alt+S', { key: 's', code: 'KeyS', ctrlKey: true, altKey: true }],
      ['Meta+Ctrl+S', { key: 's', code: 'KeyS', ctrlKey: true, metaKey: true }],
      ['S without Ctrl', { key: 's', code: 'KeyS' }],
      ['Ctrl+Shift+O', { key: 'O', code: 'KeyO', ctrlKey: true, shiftKey: true }],
      ['Ctrl+P', { key: 'p', code: 'KeyP', ctrlKey: true }],
    ])('%s does nothing and is not prevented', (_name, init) => {
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      const notPrevented = press(init);

      expect(notPrevented).toBe(true);
      expect(actions.openFilesDialog).not.toHaveBeenCalled();
      expect(actions.saveTab).not.toHaveBeenCalled();
    });
  });

  describe('reopen with encoding', () => {
    const chooseEncoding = async (name: string) => {
      await userEvent.click(screen.getByRole('button', { name: /^Encoding:/ }));
      const items = await screen.findAllByRole('menuitem', { name, hidden: true });
      await userEvent.click(items[0]);
    };

    it('replaces the editor text with the re-read content and keeps the tab clean', async () => {
      attachFile();
      actions.reopenTab.mockImplementation(async () => {
        useSqlTabStore.setState(s => {
          s.queryByTab[tabId()] = 'new content';
          const file = s.tabList[tabId()].file;
          if (file) file.dirty = false;
        });
        return 'new content';
      });
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      // Hành vi của editor thật: mỗi lần văn bản đổi, onDocChange báo về store.
      await chooseEncoding('GBK');
      await waitFor(() => expect(view().state.doc.toString()).toBe('new content'));
      props().onDocChange(view().state.doc.toString());

      expect(actions.reopenTab).toHaveBeenCalledWith(tabId(), 'GBK');
      expect(useSqlTabStore.getState().tabList[tabId()].file?.dirty).toBe(false);
    });

    it('leaves the editor untouched when nothing was re-read (null)', async () => {
      attachFile();
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      await chooseEncoding('Big5');

      await waitFor(() => expect(actions.reopenTab).toHaveBeenCalledWith(tabId(), 'Big5'));
      expect(view().state.doc.toString()).toBe('select 1');
    });

    it('does not throw when there is no editor view', async () => {
      attachFile();
      editor.mount = false;
      actions.reopenTab.mockResolvedValue('text');
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      await chooseEncoding('GBK');

      await waitFor(() => expect(actions.reopenTab).toHaveBeenCalledTimes(1));
      expect(view().state.doc.toString()).toBe('select 1');
    });
  });

  describe('save with encoding', () => {
    it('passes this tab id and the chosen encoding to the store', async () => {
      attachFile();
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      await userEvent.click(screen.getByRole('button', { name: /^Encoding:/ }));
      const items = await screen.findAllByRole('menuitem', { name: 'UTF-16BE', hidden: true });
      await userEvent.click(items[1]);

      expect(actions.saveWithEncoding).toHaveBeenCalledTimes(1);
      expect(actions.saveWithEncoding).toHaveBeenCalledWith(tabId(), 'UTF-16BE');
      expect(actions.reopenTab).not.toHaveBeenCalled();
    });

    it('works for a draft tab too', async () => {
      renderWithProviders(<SqlTabDetail tabId={tabId()} />);

      await userEvent.click(screen.getByRole('button', { name: 'Encoding: UTF-8' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'GBK', hidden: true }));

      expect(actions.saveWithEncoding).toHaveBeenCalledWith(tabId(), 'GBK');
    });
  });
});
