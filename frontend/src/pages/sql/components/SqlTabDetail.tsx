import type { SQLNamespace } from '@codemirror/lang-sql';
import type { EditorView } from '@codemirror/view';
import { Divider, Paper, Splitter } from '@mantine/core';
import { type KeyboardEvent, memo, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useShallow } from 'zustand/react/shallow';
import FindReplacePanel from '@/pages/sql/components/FindReplacePanel';
import SqlTabActionBar from '@/pages/sql/components/SqlTabActionBar';
import classes from '@/pages/sql/components/SqlTabDetail.module.css';
import SqlEditor, { type SqlDialect } from '@/pages/sql/components/sqlEditor/SqlEditor';
import SqlResultPanel from '@/pages/sql/components/sqlResult/SqlResultPanel';
import { useSqlRunner } from '@/pages/sql/hooks/useSqlRunner';
import {
  isMultiDatabase,
  loginDatabase,
  type Provider,
  selectProfileNames,
  useDbProfileStore,
} from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { databaseLabel, databaseOfNode } from '@/pages/sql/utils/dbObjectSource';
import { DEFAULT_FIND_OPTIONS, escapeRegExp, type FindOptions } from '@/pages/sql/utils/findReplace';
import { formatEditorSql } from '@/pages/sql/utils/sqlFormat';

/** `null`: không phải SQL (MongoDB, Redis) nên không tô màu/gợi ý theo phương ngữ SQL. */
const PROVIDER_DIALECT: Record<Provider, SqlDialect> = {
  sqlite: 'sqlite',
  postgres: 'postgresql',
  mysql: 'mysql',
  mariadb: 'mariadb',
  sqlserver: 'mssql',
  mongodb: null,
  redis: null,
};

/** Không gian gợi ý tự động của các bảng và view trong cây đối tượng (không gồm cột); undefined cho đến khi tải xong cây. */
const toNamespace = (names: string[] | undefined): SQLNamespace | undefined =>
  names && Object.fromEntries(names.map(name => [name, []]));

type SqlTabDetailProps = {
  tabId: string;
};

/** Nội dung của một tab SQL: thanh công cụ phía trên vùng editor. */
function SqlTabDetail({ tabId }: SqlTabDetailProps) {
  const { t } = useTranslation('sqlNavbar');

  const selectedProfileId = useSqlTabStore(s => s.tabList[tabId]?.profileId ?? null);
  const tabDatabase = useSqlTabStore(s => s.tabList[tabId]?.database ?? null);
  const setTabProfile = useSqlTabStore(s => s.setTabProfile);
  const setTabDatabase = useSqlTabStore(s => s.setTabDatabase);
  const setQuery = useSqlTabStore(s => s.setQuery);
  const fileEncoding = useSqlTabStore(s => s.tabList[tabId]?.file?.encoding ?? null);
  const fileBom = useSqlTabStore(s => !!s.tabList[tabId]?.file?.bom);
  const openFilesDialog = useSqlTabStore(s => s.openFilesDialog);
  const saveTab = useSqlTabStore(s => s.saveTab);
  const reopenTab = useSqlTabStore(s => s.reopenTab);
  const saveWithEncoding = useSqlTabStore(s => s.saveWithEncoding);
  // Chỉ ánh xạ id -> tên để profile đổi nhưng tên không đổi sẽ không khiến mọi tab render lại.
  const profileNames = useDbProfileStore(useShallow(selectProfileNames));
  const isConnected = useDbProfileStore(s => !!(selectedProfileId && s.dbProfiles[selectedProfileId]?.isConnected));
  const busy = useDbProfileStore(s => !!(selectedProfileId && s.busy[selectedProfileId]));
  const connectDbProfile = useDbProfileStore(s => s.connectDbProfile);
  const provider = useDbProfileStore(
    s => (selectedProfileId ? s.dbProfiles[selectedProfileId]?.provider : null) ?? null
  );
  const dialect = provider ? PROVIDER_DIALECT[provider] : null;
  // DB nhiều database: database đăng nhập của profile; tab chưa chọn database thì dùng database này. SQLite không có database.
  const loginDb = useDbProfileStore(s => {
    const profile = selectedProfileId ? s.dbProfiles[selectedProfileId] : undefined;
    return profile && isMultiDatabase(profile.provider) ? loginDatabase(profile) : null;
  });
  const effectiveDb = loginDb === null ? null : (tabDatabase ?? loginDb);
  const databases = useDbTreeStore(s => (selectedProfileId ? s.trees[selectedProfileId]?.databases : undefined));
  // Gợi ý SQL lấy bảng và view từ cây đối tượng của database của tab; undefined cho đến khi tải xong.
  const tableNames = useDbTreeStore(s => {
    const tree = selectedProfileId ? s.trees[selectedProfileId] : undefined;
    return effectiveDb === null ? tree?.tableNames : tree?.dbs[effectiveDb]?.tableNames;
  });
  const schema = useMemo(() => toNamespace(tableNames), [tableNames]);
  const databaseOptions = useMemo(
    () =>
      effectiveDb === null || !provider
        ? null
        : (databases?.length ? databases : [effectiveDb]).map(value => ({
            name: databaseLabel(provider, value),
            value,
          })),
    [effectiveDb, databases, provider]
  );
  const editorRef = useRef<EditorView | null>(null);
  const [initialDoc] = useState(() => useSqlTabStore.getState().queryByTab[tabId] ?? '');
  // State tìm kiếm được lưu ở đây (không nằm trong panel) để giữ lại khi đóng panel hoặc chuyển tab.
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findOptions, setFindOptions] = useState<FindOptions>(DEFAULT_FIND_OPTIONS);
  // Panel đang mở đặt hàm làm mới bộ đếm tại đây; editor gọi hàm sau mỗi lần văn bản thay đổi.
  const docChangeRef = useRef<(() => void) | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const {
    runId,
    statements,
    cancelled,
    running,
    loadingMore,
    fetchAll,
    run,
    cancel,
    detach,
    loadMore,
    setFetchAllRows,
  } = useSqlRunner(tabId);

  const optionsData = useMemo(
    () => Object.entries(profileNames).map(([key, name]) => ({ name, value: key })),
    [profileNames]
  );

  const onChangeSelectProfile = useCallback(
    (value: string | null) => {
      // Database mặc định của tab là database của node đang chọn trên cây, nếu node thuộc profile vừa chọn.
      const selectedNode = useDbTreeStore.getState().selected;
      const database = value && selectedNode ? databaseOfNode(value, selectedNode) : null;
      if (value !== selectedProfileId || database !== tabDatabase) detach();
      setTabProfile(tabId, value, database);
    },
    [tabId, selectedProfileId, tabDatabase, setTabProfile, detach]
  );

  // Chọn database khác: tab chạy trên database đó và cây mở database đó (nếu profile đã kết nối).
  const onChangeSelectDatabase = useCallback(
    (value: string | null) => {
      if (!value || value === effectiveDb) return;
      detach();
      setTabDatabase(tabId, value);
      if (isConnected && selectedProfileId) void useDbTreeStore.getState().openDatabase(selectedProfileId, value);
    },
    [tabId, effectiveDb, isConnected, selectedProfileId, detach, setTabDatabase]
  );

  const onClickConnect = useCallback(async () => {
    if (!selectedProfileId || isConnected) return;
    if (await connectDbProfile(selectedProfileId)) {
      toast.success(t('toast.connected', { name: profileNames[selectedProfileId] }));
    }
  }, [selectedProfileId, isConnected, connectDbProfile, profileNames, t]);

  const onClickExecute = useCallback(
    () => run(selectedProfileId, effectiveDb, editorRef.current?.state.doc.toString() ?? ''),
    [run, selectedProfileId, effectiveDb]
  );

  // Ctrl+E: chạy phần đang chọn, hoặc toàn bộ văn bản nếu không có vùng chọn.
  const onExecuteShortcut = useCallback(() => {
    const view = editorRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    void run(selectedProfileId, effectiveDb, from === to ? view.state.doc.toString() : view.state.sliceDoc(from, to));
  }, [run, selectedProfileId, effectiveDb]);

  // Ctrl+Q: định dạng phần đang chọn hoặc toàn bộ văn bản. Không làm gì nếu văn bản rỗng.
  const onFormatShortcut = useCallback(async () => {
    const view = editorRef.current;
    // Formatter SQL làm hỏng lệnh JSON của MongoDB và lệnh Redis.
    if (!view || provider === 'mongodb' || provider === 'redis') return;
    const result = await formatEditorSql(view, dialect);
    if (!result) return;
    if (result.ok)
      toast.success(t(result.scope === 'all' ? 'toast.formatAll' : 'toast.formatSelection', { ns: 'sqlTab' }));
    else toast.error(t('toast.formatError', { ns: 'sqlTab', message: result.message }));
  }, [dialect, provider, t]);

  // Ctrl+F: nếu đang chọn một dòng thì dùng dòng đó làm từ khóa (escape khi bật regex); nhấn lại chỉ focus ô Find.
  const onFindShortcut = useCallback(() => {
    const view = editorRef.current;
    if (view) {
      const { from, to } = view.state.selection.main;
      const selected = view.state.sliceDoc(from, to);
      if (selected && !selected.includes('\n')) setFindText(findOptions.regexp ? escapeRegExp(selected) : selected);
    }
    setFindOpen(true);
    setFocusKey(key => key + 1);
  }, [findOptions.regexp]);

  const onCloseFind = useCallback(() => setFindOpen(false), []);

  const onDocChange = useCallback(
    (doc: string) => {
      setQuery(tabId, doc);
      docChangeRef.current?.();
    },
    [setQuery, tabId]
  );

  const onClickSave = useCallback(() => saveTab(tabId, 'save'), [saveTab, tabId]);
  const onClickSaveAs = useCallback(() => saveTab(tabId, 'saveAs'), [saveTab, tabId]);
  const onSaveWithEncoding = useCallback(
    (encoding: string) => void saveWithEncoding(tabId, encoding),
    [saveWithEncoding, tabId]
  );

  // Store đã đặt query bằng nội dung mới nên onDocChange thấy giá trị bằng nhau và bỏ qua; file không bị đánh dấu chưa lưu.
  const onSelectEncoding = useCallback(
    async (encoding: string) => {
      const content = await reopenTab(tabId, encoding);
      const view = editorRef.current;
      if (content === null || !view) return;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } });
    },
    [reopenTab, tabId]
  );

  // Ctrl+O mở file, Ctrl+S lưu, Ctrl+Shift+S lưu thành; các phím khác để nguyên cho editor.
  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (!e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.code === 'KeyO' && !e.shiftKey) {
        e.preventDefault();
        void openFilesDialog();
      } else if (e.code === 'KeyS') {
        e.preventDefault();
        void saveTab(tabId, e.shiftKey ? 'saveAs' : 'save');
      }
    },
    [openFilesDialog, saveTab, tabId]
  );

  return (
    <Paper
      withBorder
      h="100%"
      display="flex"
      style={{ flexDirection: 'column', overflow: 'hidden' }}
      onKeyDown={onKeyDown}
    >
      <SqlTabActionBar
        isConnected={isConnected}
        busy={busy}
        selectedProfileId={selectedProfileId}
        profileOptions={optionsData}
        onChangeSelectProfile={onChangeSelectProfile}
        databaseOptions={databaseOptions}
        selectedDatabase={effectiveDb}
        onChangeSelectDatabase={onChangeSelectDatabase}
        onClickConnect={onClickConnect}
        onClickExecute={onClickExecute}
        running={running}
        onClickCancel={cancel}
        fileEncoding={fileEncoding}
        fileBom={fileBom}
        onClickOpen={openFilesDialog}
        onClickSave={onClickSave}
        onClickSaveAs={onClickSaveAs}
        onSelectEncoding={onSelectEncoding}
        onSaveWithEncoding={onSaveWithEncoding}
      />

      <Divider />

      <Splitter orientation="vertical" classNames={{ handle: classes.handle }} style={{ flex: 1, minHeight: 0 }}>
        <Splitter.Pane defaultSize="60%" min="20%">
          <div style={{ height: '100%', position: 'relative' }}>
            <SqlEditor
              viewRef={editorRef}
              initialDoc={initialDoc}
              dialect={dialect}
              schema={schema}
              onFormat={onFormatShortcut}
              onFind={onFindShortcut}
              onExecute={onExecuteShortcut}
              onDocChange={onDocChange}
            />
            {findOpen && (
              <FindReplacePanel
                viewRef={editorRef}
                find={findText}
                replace={replaceText}
                options={findOptions}
                docChangeRef={docChangeRef}
                focusKey={focusKey}
                onChangeFind={setFindText}
                onChangeReplace={setReplaceText}
                onChangeOptions={setFindOptions}
                onClose={onCloseFind}
              />
            )}
          </div>
        </Splitter.Pane>
        <Splitter.Pane defaultSize="40%" min="10%">
          <SqlResultPanel
            key={runId}
            provider={provider}
            statements={statements}
            cancelled={cancelled}
            running={running}
            loadingMore={loadingMore}
            fetchAll={fetchAll}
            onLoadMore={loadMore}
            onChangeFetchAll={setFetchAllRows}
          />
        </Splitter.Pane>
      </Splitter>
    </Paper>
  );
}
export default memo(SqlTabDetail);
