import {
  ChooseSqlFiles,
  ChooseSqlSavePath,
  CloseDbTab,
  ReadSqlFile,
  SaveSqlFile,
  StatSqlFiles,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import type { SaveSqlTabStateInput, TabState } from '@wails/S3Browser/models/setting';
import { toast } from 'sonner';
import { createAppStore } from '@/common/stores/createStore';
import { callIPC, invalidateLoads } from '@/common/utils/ipcUtils';
import { createUUID } from '@/common/utils/stringUtils';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import i18n from '@/locales/i18n';
import SqlFileChoiceModal from '@/pages/sql/modals/fileChoice/SqlFileChoiceModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { isTableDirty } from '@/pages/sql/utils/dirtyTables';
import {
  defaultFileName,
  fileGroupOf,
  fileNameOf,
  isTabUnsaved,
  MAX_FILE_ENCODINGS,
  MAX_LISTED_FILES,
  MAX_SQL_TABS,
  normalizePath,
  OBJECTS_TAB_ID,
  resolveEncoding,
  type SqlTabFile,
} from '@/pages/sql/utils/sqlFile';

/** Bảng được hiển thị trong tab `TableStructure`. */
type TabTable = { schema: string; name: string };

/** Metadata của một tab SQL hoặc tab `TableStructure` khi có `table`. */
type SqlTab = {
  profileId: string | null;
  /** Database của tab (PostgreSQL); null là database đăng nhập, SQLite luôn null. */
  database: string | null;
  table?: TabTable;
  /** File query đang gắn với tab; không có là tab nháp. */
  file?: SqlTabFile;
};

interface SqlTabState {
  activeTab: string;
  tabList: Record<string, SqlTab>;
  queryByTab: Record<string, string>;
  /** Encoding đã chọn cho từng file (đường dẫn đã chuẩn hoá); cũ nhất ở đầu. */
  fileEncodings: Record<string, string>;
}

interface SqlTabAction {
  setActiveTab: (tabId: string | null) => void;
  /** Thêm tab SQL trống; đã đủ `MAX_SQL_TABS` thì chỉ báo toast vì backend từ chối lưu nhiều hơn. */
  addTab: () => void;
  setQuery: (tabId: string, query: string) => void;
  /**
   * Đóng tab và yêu cầu backend đóng kết nối cơ sở dữ liệu; hỏi xác nhận trước nếu bảng còn thay đổi chưa commit
   * (`C000012`) hoặc tab SQL chưa lưu.
   */
  closeTab: (tabId: string) => void;
  // Di chuyển tab đến vị trí của `overId`. Không thay đổi tab đang hoạt động.
  moveTab: (activeId: string, overId: string) => void;
  /** Mở tab `TableStructure` của một bảng, hoặc chuyển sang tab đó nếu đã mở. */
  openTableTab: (profileId: string, database: string | null, schema: string, name: string) => void;
  /** Đóng các tab `TableStructure` của profile (hoặc chỉ của `database`); thêm tab SQL nếu không còn tab nào. */
  closeProfileTables: (profileId: string, database?: string) => void;
  /** Gán profile và database cho tab; backend đóng kết nối cũ của tab nếu profile hoặc database đổi. */
  setTabProfile: (tabId: string, profileId: string | null, database?: string | null) => void;
  /** Đổi database của tab SQL và đóng kết nối cũ của tab ở backend. */
  setTabDatabase: (tabId: string, database: string | null) => void;
  // Profile đã bị xóa: mọi tab đang dùng profile đó trở về trạng thái "không có profile".
  clearProfile: (profileId: string) => void;
  serializeTabs: () => SaveSqlTabStateInput;
  restoreTabs: (saved: TabState) => void;
  /** Mở hộp thoại chọn file `.sql` rồi mở từng file trong một tab. */
  openFilesDialog: () => Promise<void>;
  /** Mở các file `.sql` theo thứ tự; file đã mở thì chuyển sang tab đó. */
  openFiles: (paths: string[]) => Promise<void>;
  /** Lưu tab ra file (hoặc Save as); trả `true` khi đã lưu. */
  saveTab: (tabId: string, mode: 'save' | 'saveAs') => Promise<boolean>;
  /** Lưu nội dung đang thấy với encoding đã chọn (tab nháp thì mở Save as); trả `true` khi đã lưu. */
  saveWithEncoding: (tabId: string, encoding: string) => Promise<boolean>;
  /** Đọc lại file của tab với encoding đã chọn; trả nội dung mới, `null` khi không đọc lại. */
  reopenTab: (tabId: string, encoding: string) => Promise<string | null>;
  /** Báo bằng toast các file của tab không còn trên đĩa. */
  checkMissingFiles: () => Promise<void>;
  reset: () => void;
}

const SCOPE = 'sqlTab';

// Tab cố định "Đối tượng" không nằm trong tabList nên không đóng, kéo hay lưu được.
export { OBJECTS_TAB_ID };

/** Không đóng tab cuối cùng; tab không xác định thì không có gì để đóng. */
const canClose = (tabList: Record<string, SqlTab>, tabId: string) =>
  Object.keys(tabList).length > 1 && Object.hasOwn(tabList, tabId);

const newTab = (): SqlTab => ({ profileId: null, database: null });

/** Tab đang lưu hoặc đọc lại; chặn thao tác chồng nhau trên cùng một tab. Không phải state vì UI không cần. */
const busyTabs = new Set<string>();
/** Hộp thoại chọn file đang mở. */
let dialogOpen = false;

const initialState = (): SqlTabState => {
  const id = createUUID();
  return { activeTab: id, tabList: { [id]: newTab() }, queryByTab: { [id]: '' }, fileEncodings: {} };
};

/** Các tab SQL theo thứ tự hiển thị (thứ tự key của object), tab đang hoạt động và profile mỗi tab sử dụng. */
export const useSqlTabStore = createAppStore<SqlTabState & SqlTabAction>((set, get) => {
  /** Xóa tab, kích hoạt tab bên cạnh và đóng kết nối backend của tab đó. */
  const removeTab = (tabId: string) => {
    // Store có thể đã thay đổi trong lúc hộp thoại xác nhận đang mở.
    const { tabList, activeTab } = get();
    if (!canClose(tabList, tabId)) return;
    const keys = Object.keys(tabList);
    const index = keys.indexOf(tabId);
    const nextActiveTab = tabId === activeTab ? (keys[index + 1] ?? keys[index - 1]) : activeTab;
    set(
      state => {
        delete state.tabList[tabId];
        delete state.queryByTab[tabId];
        state.activeTab = nextActiveTab;
      },
      undefined,
      `${SCOPE}/closeTab`
    );
    void callIPC(CloseDbTab, [{ tabId }]);
  };

  /** Id tab đầu tiên đang gắn với `path` (so sánh đã chuẩn hoá). */
  const findFileTab = (path: string) => {
    const key = normalizePath(path);
    const { tabList } = get();
    return Object.keys(tabList).find(id => {
      const file = tabList[id].file;
      return file && normalizePath(file.path) === key;
    });
  };

  /** Nhớ encoding của file (đưa lên mới nhất); UTF-8 là mặc định nên xoá. Gọi trong `set` của immer. */
  const rememberEncoding = (state: SqlTabState, path: string, encoding: string) => {
    const key = normalizePath(path);
    delete state.fileEncodings[key];
    if (encoding === 'UTF-8') return;
    state.fileEncodings[key] = encoding;
    const keys = Object.keys(state.fileEncodings);
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_FILE_ENCODINGS))) delete state.fileEncodings[old];
  };

  const countSqlTabs = () => Object.values(get().tabList).filter(tab => !tab.table).length;

  const toastMalformed = (path: string, encoding: string) =>
    toast.warning(i18n.t('sqlTab:toast.malformed', { name: fileNameOf(path), encoding }));

  /** Hỏi Lưu / Không lưu / Huỷ khi đóng tab SQL chưa lưu. */
  const confirmClose = async (tabId: string) => {
    const tab = get().tabList[tabId];
    const name = tab.file ? fileNameOf(tab.file.path) : i18n.t('sqlTab:title.defaultTabName');
    const choice = await SqlFileChoiceModal.show({
      message: i18n.t('sqlTab:fileChoice.closeMessage', { name }),
      primaryLabel: i18n.t('sqlTab:fileChoice.save'),
      secondaryLabel: i18n.t('sqlTab:fileChoice.dontSave'),
    });
    if (choice === 'secondary') {
      removeTab(tabId);
    } else if (choice === 'primary') {
      if (await get().saveTab(tabId, get().tabList[tabId]?.file ? 'save' : 'saveAs')) removeTab(tabId);
    }
  };

  /** Ghi tab ra file; `override` ép encoding/BOM (Lưu với encoding, hoặc lưu lại UTF-8 sau lỗi không mã hoá được). */
  const runSave = async (
    tabId: string,
    mode: 'save' | 'saveAs',
    override?: { encoding: string; bom: boolean }
  ): Promise<boolean> => {
    const tab = get().tabList[tabId];
    if (!tab) return false;
    const content = get().queryByTab[tabId] ?? '';
    const encoding = override?.encoding ?? tab.file?.encoding ?? 'UTF-8';
    const bom = override?.bom ?? tab.file?.bom ?? false;
    const eol = tab.file?.eol ?? 'crlf';

    let path: string;
    let input: Parameters<typeof SaveSqlFile>[0];
    if (mode === 'save' && tab.file) {
      path = tab.file.path;
      input = { path, content, encoding, bom, eol, expectedStamp: tab.file.stamp, force: false };
    } else {
      const group = fileGroupOf(useDbProfileStore.getState().getDbProfileById(tab.profileId)?.provider);
      const chosen = await callIPC(ChooseSqlSavePath, [
        {
          fileName: tab.file ? fileNameOf(tab.file.path) : defaultFileName(group),
          group,
          filterLabel: i18n.t(`sqlTab:fileFilter.${group}`),
        },
      ]);
      if (!chosen) return false;
      path = chosen;
      input = { path, content, encoding, bom, eol, force: true };
    }

    let res = await callIPC(SaveSqlFile, [input]);
    if (!res) return false;

    if (res.status === 'conflict') {
      const modified = res.reason === 'modified';
      const choice = await SqlFileChoiceModal.show({
        message: i18n.t(modified ? 'sqlTab:fileChoice.modifiedMessage' : 'sqlTab:fileChoice.deletedMessage', {
          name: fileNameOf(path),
        }),
        primaryLabel: i18n.t(modified ? 'sqlTab:fileChoice.overwrite' : 'sqlTab:fileChoice.saveHere'),
        secondaryLabel: i18n.t('sqlTab:fileChoice.saveAs'),
        secondaryColor: 'green',
      });
      if (choice === 'secondary') return runSave(tabId, 'saveAs', override);
      if (choice === 'cancel') return false;
      res = await callIPC(SaveSqlFile, [{ ...input, force: true }]);
      if (!res) return false;
    }

    if (res.status === 'unmappable') {
      const ok = await ConfirmModal.show({
        type: 'warning',
        confirmCode: 'C000017',
        params: { char: res.char, line: res.line, encoding },
      });
      return ok ? runSave(tabId, 'saveAs', { encoding: 'UTF-8', bom: false }) : false;
    }
    if (res.status !== 'saved') return false;

    const stamp = res.stamp ?? '';
    set(
      state => {
        const target = state.tabList[tabId];
        // Gõ thêm trong lúc lưu thì tab vẫn còn thay đổi chưa lưu.
        if (target) target.file = { path, encoding, bom, eol, stamp, dirty: state.queryByTab[tabId] !== content };
        rememberEncoding(state, path, encoding);
      },
      undefined,
      `${SCOPE}/saveTab`
    );
    return true;
  };

  return {
    ...initialState(),

    setActiveTab: tabId => {
      if (!tabId) return;
      set({ activeTab: tabId }, undefined, `${SCOPE}/setActiveTab`);
    },

    addTab: () => {
      if (countSqlTabs() >= MAX_SQL_TABS) {
        toast.warning(i18n.t('sqlTab:toast.tabLimit', { max: MAX_SQL_TABS }));
        return;
      }
      const tabId = createUUID();
      set(
        state => ({
          tabList: { ...state.tabList, [tabId]: newTab() },
          queryByTab: { ...state.queryByTab, [tabId]: '' },
          activeTab: tabId,
        }),
        undefined,
        `${SCOPE}/addTab`
      );
    },

    setQuery: (tabId, query) => {
      const { tabList, queryByTab } = get();
      if (!tabList[tabId] || tabList[tabId].table || queryByTab[tabId] === query) return;
      set(
        state => {
          const tab = state.tabList[tabId];
          if (!tab || tab.table) return;
          state.queryByTab[tabId] = query;
          if (tab.file && !tab.file.dirty) tab.file.dirty = true;
        },
        undefined,
        `${SCOPE}/setQuery`
      );
    },

    closeTab: tabId => {
      if (!canClose(get().tabList, tabId)) return;
      if (!isTableDirty(tabId)) {
        // Tab không có gì cần lưu đóng đồng bộ; tab SQL chưa lưu thì hỏi.
        if (isTabUnsaved(get().tabList[tabId], get().queryByTab[tabId])) void confirmClose(tabId);
        else removeTab(tabId);
        return;
      }
      // Còn thay đổi hàng chưa commit thì hỏi trước.
      const name = get().tabList[tabId].table?.name;
      void ConfirmModal.show({ type: 'warning', confirmCode: 'C000012', params: { table: name } }).then(confirmed => {
        if (confirmed) removeTab(tabId);
      });
    },

    moveTab: (activeId, overId) => {
      const { tabList } = get();
      const keys = Object.keys(tabList);
      const from = keys.indexOf(activeId);
      const to = keys.indexOf(overId);
      if (from < 0 || to < 0 || from === to) return;

      keys.splice(to, 0, ...keys.splice(from, 1));
      // Tạo lại object vì thứ tự key chính là thứ tự tab.
      set({ tabList: Object.fromEntries(keys.map(k => [k, tabList[k]])) }, undefined, `${SCOPE}/moveTab`);
    },

    openTableTab: (profileId, database, schema, name) => {
      const { tabList } = get();
      const existing = Object.keys(tabList).find(key => {
        const tab = tabList[key];
        return (
          tab.profileId === profileId &&
          tab.database === database &&
          tab.table?.schema === schema &&
          tab.table.name === name
        );
      });
      if (existing) {
        set({ activeTab: existing }, undefined, `${SCOPE}/openTableTab`);
        return;
      }
      const tabId = createUUID();
      set(
        state => ({
          tabList: { ...state.tabList, [tabId]: { profileId, database, table: { schema, name } } },
          queryByTab: { ...state.queryByTab, [tabId]: '' },
          activeTab: tabId,
        }),
        undefined,
        `${SCOPE}/openTableTab`
      );
    },

    closeProfileTables: (profileId, database) => {
      const { tabList, activeTab } = get();
      const keys = Object.keys(tabList);
      const closed = new Set(
        keys.filter(
          key =>
            tabList[key].profileId === profileId &&
            tabList[key].table &&
            (database === undefined || tabList[key].database === database)
        )
      );
      if (closed.size === 0) return;

      const kept = keys.filter(key => !closed.has(key));
      const sqlTabId = kept.some(key => !tabList[key].table) ? null : createUUID();
      // Tab đang hoạt động chuyển sang tab còn lại gần nhất; tab SQL mới chỉ được kích hoạt nếu không còn tab nào.
      const index = keys.indexOf(activeTab);
      const nextActiveTab = closed.has(activeTab)
        ? (keys.slice(index + 1).find(key => !closed.has(key)) ??
          keys.slice(0, index).findLast(key => !closed.has(key)) ??
          (sqlTabId as string))
        : activeTab;
      set(
        state => {
          for (const key of closed) {
            delete state.tabList[key];
            delete state.queryByTab[key];
          }
          if (sqlTabId) {
            state.tabList[sqlTabId] = newTab();
            state.queryByTab[sqlTabId] = '';
          }
          state.activeTab = nextActiveTab;
        },
        undefined,
        `${SCOPE}/closeProfileTables`
      );
      for (const tabId of closed) void callIPC(CloseDbTab, [{ tabId }]);
    },

    setTabProfile: (tabId, profileId, database = null) => {
      const previous = get().tabList[tabId];
      set(
        state => {
          const tab = state.tabList[tabId];
          if (!tab) return;
          tab.profileId = profileId;
          tab.database = database;
        },
        undefined,
        `${SCOPE}/setTabProfile`
      );
      // Kết nối backend thuộc profile hoặc database cũ; xóa nó để tab mở kết nối mới.
      if (previous?.profileId && (previous.profileId !== profileId || previous.database !== database)) {
        void callIPC(CloseDbTab, [{ tabId }]);
      }
    },

    setTabDatabase: (tabId, database) => {
      const previous = get().tabList[tabId];
      if (!previous || previous.database === database) return;
      set(
        state => {
          state.tabList[tabId].database = database;
        },
        undefined,
        `${SCOPE}/setTabDatabase`
      );
      if (previous.profileId) void callIPC(CloseDbTab, [{ tabId }]);
    },

    clearProfile: profileId => {
      set(
        state => {
          for (const tab of Object.values(state.tabList)) {
            if (tab.profileId === profileId) {
              tab.profileId = null;
              tab.database = null;
            }
          }
        },
        undefined,
        `${SCOPE}/clearProfile`
      );
    },

    openFilesDialog: async () => {
      if (dialogOpen) return;
      dialogOpen = true;
      try {
        const paths = await callIPC(ChooseSqlFiles, [
          {
            allLabel: i18n.t('sqlTab:fileFilter.all'),
            sqlLabel: i18n.t('sqlTab:fileFilter.sql'),
            mongoLabel: i18n.t('sqlTab:fileFilter.mongodb'),
            redisLabel: i18n.t('sqlTab:fileFilter.redis'),
          },
        ]);
        if (paths?.length) await get().openFiles(paths);
      } finally {
        dialogOpen = false;
      }
    },

    openFiles: async paths => {
      let overLimit = 0;
      for (const path of paths) {
        const open = (id: string) => set({ activeTab: id }, undefined, `${SCOPE}/openFiles`);
        const existing = findFileTab(path);
        if (existing) {
          open(existing);
          continue;
        }
        if (countSqlTabs() >= MAX_SQL_TABS) {
          overLimit++;
          continue;
        }
        const res = await callIPC(ReadSqlFile, [{ path }]);
        if (!res) continue;

        // Trong lúc đọc, tab khác có thể đã mở cùng file hoặc làm đầy giới hạn.
        const duplicate = findFileTab(path);
        if (duplicate) {
          open(duplicate);
          continue;
        }
        if (countSqlTabs() >= MAX_SQL_TABS) {
          overLimit++;
          continue;
        }
        const id = createUUID();
        const file: SqlTabFile = {
          path,
          encoding: resolveEncoding(res, get().fileEncodings[normalizePath(path)]),
          bom: res.bom,
          eol: res.eol === 'lf' ? 'lf' : 'crlf',
          stamp: res.stamp,
          dirty: false,
        };
        set(
          state => {
            state.tabList[id] = { profileId: null, database: null, file };
            state.queryByTab[id] = res.content;
            state.activeTab = id;
          },
          undefined,
          `${SCOPE}/openFiles`
        );
        if (res.malformed) toastMalformed(path, res.encoding);
      }
      if (overLimit > 0) toast.warning(i18n.t('sqlTab:toast.tooManyTabs', { max: MAX_SQL_TABS, count: overLimit }));
    },

    saveTab: async (tabId, mode) => {
      const tab = get().tabList[tabId];
      if (!tab || tab.table || busyTabs.has(tabId)) return false;
      busyTabs.add(tabId);
      try {
        return await runSave(tabId, mode);
      } finally {
        busyTabs.delete(tabId);
      }
    },

    saveWithEncoding: async (tabId, encoding) => {
      const tab = get().tabList[tabId];
      if (!tab || tab.table || busyTabs.has(tabId)) return false;
      busyTabs.add(tabId);
      try {
        // UTF-16 cần BOM để lần mở sau dò được; encoding khác ghi không BOM.
        return await runSave(tabId, tab.file ? 'save' : 'saveAs', { encoding, bom: encoding.startsWith('UTF-16') });
      } finally {
        busyTabs.delete(tabId);
      }
    },

    reopenTab: async (tabId, encoding) => {
      const file = get().tabList[tabId]?.file;
      if (!file || busyTabs.has(tabId)) return null;
      const { path } = file;
      if (file.dirty) {
        const ok = await ConfirmModal.show({
          type: 'warning',
          confirmCode: 'C000016',
          params: { name: fileNameOf(path), encoding },
        });
        if (!ok) return null;
      }
      busyTabs.add(tabId);
      try {
        const res = await callIPC(ReadSqlFile, [{ path, encoding }]);
        // Tab có thể đã đóng hoặc đổi file trong lúc đọc.
        if (!res || get().tabList[tabId]?.file?.path !== path) return null;
        set(
          state => {
            state.queryByTab[tabId] = res.content;
            state.tabList[tabId].file = {
              path,
              encoding: res.encoding,
              bom: res.bom,
              eol: res.eol === 'lf' ? 'lf' : 'crlf',
              stamp: res.stamp,
              dirty: false,
            };
            rememberEncoding(state, path, res.encoding);
          },
          undefined,
          `${SCOPE}/reopenTab`
        );
        if (res.malformed) toastMalformed(path, res.encoding);
        return res.content;
      } finally {
        busyTabs.delete(tabId);
      }
    },

    checkMissingFiles: async () => {
      const paths = Object.values(get().tabList).flatMap(tab => (tab.file ? [tab.file.path] : []));
      if (paths.length === 0) return;
      const res = await callIPC(StatSqlFiles, [{ paths }], { showMessage: false });
      if (!res) return;
      const missing = res.files.filter(f => !f.exists).map(f => fileNameOf(f.path));
      if (missing.length === 0) return;
      const names = missing.slice(0, MAX_LISTED_FILES).join(', ') + (missing.length > MAX_LISTED_FILES ? ', …' : '');
      toast.warning(i18n.t('sqlTab:toast.filesMissing', { count: missing.length, names }));
    },

    serializeTabs: () => {
      const { tabList, activeTab, queryByTab, fileEncodings } = get();
      const sqlTabs = Object.entries(tabList).filter(([, tab]) => !tab.table);
      const activeSqlTab = sqlTabs.some(([id]) => id === activeTab) ? activeTab : (sqlTabs[0]?.[0] ?? '');
      return {
        tabs: sqlTabs.map(([id, tab]) => ({
          id,
          profileId: tab.profileId,
          ...(tab.database ? { database: tab.database } : {}),
          query: queryByTab[id] ?? '',
          ...(tab.file ? { file: { ...tab.file } } : {}),
        })),
        activeTab: activeSqlTab,
        ...(Object.keys(fileEncodings).length > 0 ? { fileEncodings: { ...fileEncodings } } : {}),
      };
    },

    restoreTabs: saved => {
      // Bỏ mục rỗng (tabs.json sửa tay); vẫn nạp khi không có tab nào để khôi phục.
      const fileEncodings = Object.fromEntries(
        Object.entries(saved.sqlFileEncodings ?? {}).filter(
          (entry): entry is [string, string] => !!entry[0] && !!entry[1]
        )
      );
      set({ fileEncodings }, undefined, `${SCOPE}/restoreTabs`);
      const tabs = (saved.sqlTabs ?? []).filter(tab => tab.id && !tab.table);
      if (tabs.length === 0 || new Set(tabs.map(tab => tab.id)).size !== tabs.length) return;

      const tabList: Record<string, SqlTab> = {};
      const queryByTab: Record<string, string> = {};
      tabs.forEach(tab => {
        tabList[tab.id] = {
          profileId: tab.profileId ?? null,
          database: tab.database || null,
          ...(tab.table ? { table: { ...tab.table } } : {}),
          ...(tab.file?.path
            ? {
                file: {
                  path: tab.file.path,
                  encoding: tab.file.encoding || 'UTF-8',
                  bom: !!tab.file.bom,
                  eol: tab.file.eol === 'lf' ? 'lf' : 'crlf',
                  stamp: tab.file.stamp ?? '',
                  dirty: !!tab.file.dirty,
                },
              }
            : {}),
        };
        queryByTab[tab.id] = tab.query ?? '';
      });
      const activeTab =
        saved.activeSqlTab && Object.hasOwn(tabList, saved.activeSqlTab) ? saved.activeSqlTab : tabs[0].id;
      set({ tabList, activeTab, queryByTab }, undefined, `${SCOPE}/restoreTabs`);
    },

    reset: () => {
      busyTabs.clear();
      dialogOpen = false;
      invalidateLoads(SCOPE);
      set(initialState(), undefined, `${SCOPE}/reset`);
    },
  };
}, 'SqlTab');
