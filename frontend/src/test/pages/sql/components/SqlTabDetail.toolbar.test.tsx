import type { EditorView } from '@codemirror/view';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExecuteSql } from '@wails/S3Browser/internal/handlers/dbhandler';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingStore } from '@/common/stores/settingStore';
import { callIPC } from '@/common/utils/ipcUtils';
import SqlTabDetail from '@/pages/sql/components/SqlTabDetail';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { createView } from '@/test/_helpers/codemirror';
import { pgProfile, toProfileMap } from '@/test/_helpers/dbProfiles';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

type EditorProps = { viewRef: { current: EditorView | null }; onExecute: () => void };
const editor = vi.hoisted(() => ({ props: null as unknown, view: null as unknown }));

vi.mock('@/pages/sql/components/sqlEditor/SqlEditor', () => ({
  default: function EditorMock(props: EditorProps) {
    editor.props = props;
    useEffect(() => {
      props.viewRef.current = editor.view as EditorView;
    });
    return <div data-testid="editor" />;
  },
}));
vi.mock('@/pages/sql/modals/dbProfile/DbProfileModal', () => ({ default: { show: vi.fn() } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/common/utils/ipcUtils', () => ({ callIPC: vi.fn(), invalidateLoads: vi.fn() }));
vi.mock('@wails/S3Browser/internal/handlers/settinghandler', () => ({ SetSqlEditorFontSize: vi.fn() }));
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
vi.mock('@/pages/sql/components/sqlResult/SqlResultPanel', () => ({ default: () => <div /> }));

const FONT_SIZE = 'Editor font size (8–32 px)';
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tabId = () => useSqlTabStore.getState().activeTab;
const size = () => useSettingStore.getState().sqlEditorFontSize;
const fontSizeBox = () => screen.getByRole<HTMLInputElement>('combobox', { name: FONT_SIZE });

const render = (connected = false) => {
  useDbProfileStore.getState().setConnected('mock-pg-local', connected);
  useSqlTabStore.getState().setTabProfile(tabId(), 'mock-pg-local');
  return renderWithProviders(<SqlTabDetail tabId={tabId()} />);
};

/** Các nút phải đứng đúng thứ tự từ trái sang phải trên thanh công cụ. */
const expectOrder = (...elements: HTMLElement[]) => {
  for (let i = 1; i < elements.length; i++) {
    expect(elements[i - 1].compareDocumentPosition(elements[i])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  }
};

describe('SqlTabDetail toolbar (F3)', () => {
  beforeEach(() => {
    useDbProfileStore.getState().reset();
    useDbProfileStore.setState({ dbProfiles: toProfileMap(pgProfile('mock-pg-local', { name: 'Local PG' })) });
    useSqlTabStore.getState().reset();
    useDbTreeStore.getState().reset();
    useSqlHintStore.getState().reset();
    useSqlHintStore.setState({ ensureHints: vi.fn().mockResolvedValue(undefined) });
    useSettingStore.getState().reset();
    useSettingStore.setState({ sqlEditorFontSize: 0 });
    editor.view = createView('select 1', { anchor: 0 });
  });

  afterEach(async () => {
    await act(async () => {});
    (editor.view as EditorView).destroy();
  });

  it('places encoding right after Run SQL, then the font size box', () => {
    render(true);

    expectOrder(button('Run SQL'), button(/^Encoding: /), fontSizeBox());
  });

  it('places Cancel between Run SQL and encoding while a statement runs', async () => {
    vi.mocked(callIPC).mockImplementation(binding =>
      binding === ExecuteSql ? (new Promise(() => {}) as never) : (Promise.resolve(null) as never)
    );
    render(true);

    await act(async () => (editor.props as EditorProps).onExecute());

    expectOrder(button('Run SQL'), button('Cancel execution'), button(/^Encoding: /), fontSizeBox());
  });

  it('changes the editor font size from the box, also without a connection', async () => {
    const user = userEvent.setup();
    render(false);

    await user.clear(fontSizeBox());
    await user.type(fontSizeBox(), '20{Enter}');

    expect(size()).toBe(20);
  });

  it.each([8, 20, 32])('at %i px the box shows it and stays enabled', px => {
    useSettingStore.setState({ sqlEditorFontSize: px });
    render(true);

    expect(fontSizeBox()).toHaveValue(String(px));
    expect(fontSizeBox()).toBeEnabled();
  });
});
