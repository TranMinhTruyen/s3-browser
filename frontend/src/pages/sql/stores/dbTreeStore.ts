import type { TreeNodeData } from '@mantine/core';
import { CloseDatabase, OpenDatabase } from '@wails/S3Browser/internal/handlers/dbhandler';
import { createAppStore } from '@/common/stores/createStore';
import { callIPC, invalidateLoads } from '@/common/utils/ipcUtils';
import { type DbProfile, loginDatabase, type Provider, useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlHintStore } from '@/pages/sql/stores/sqlHintStore';
import {
  buildDatabaseNodes,
  buildTreeNodes,
  type DbSchema,
  databaseNodeValue,
  isNodeOf,
  listDatabases,
  loadSchemas,
} from '@/pages/sql/utils/dbObjectSource';

/** Một database của profile nhiều database đã mở: `loading` trong lúc mở và tải schema, `ready` khi đã có schema. */
type DbDatabase = { status: 'loading' | 'ready'; schemas: DbSchema[] };

/**
 * Cây đối tượng của một profile. `nodes` rỗng cho đến khi `ready`.
 * DB nhiều database: `databases` là mọi database trên server, `dbs` là các database đã mở (kèm schema).
 */
type DbTree = {
  status: 'loading' | 'ready' | 'error';
  provider: Provider;
  nodes: TreeNodeData[];
  databases: string[];
  dbs: Partial<Record<string, DbDatabase>>;
};

interface DbTreeState {
  /** Các profile đang mở Accordion. */
  opened: Partial<Record<string, true>>;
  trees: Partial<Record<string, DbTree>>;
  /** Các node đang mở rộng, được lập chỉ mục theo giá trị node. Node cấp cao nhất mặc định được mở rộng. */
  expanded: Record<string, boolean>;
  /** Node đang được tô sáng (mỗi lần chỉ có một node trong tất cả profile). */
  selected: string | null;
  /** Chuỗi lọc của từng nhóm Tables/Collections theo giá trị node nhóm; không lưu xuống đĩa. */
  filters: Record<string, string>;
}

interface DbTreeAction {
  /** Mở Accordion của profile đã kết nối và tải cây một lần; cây lỗi chỉ tải lại khi `retryOnError` (người dùng chủ động mở). */
  openProfile: (profileId: string, retryOnError?: boolean) => Promise<void>;
  /** Tải lại cây của profile đã kết nối (dừng lượt tải đang chạy); giữ các node đang mở rộng/chọn nếu chúng vẫn tồn tại. */
  refreshProfile: (profileId: string) => Promise<void>;
  closeProfile: (profileId: string) => void;
  toggleProfile: (profileId: string) => void;
  toggleNode: (value: string) => void;
  selectNode: (value: string) => void;
  /** Đặt chuỗi lọc của một nhóm; chuỗi rỗng thì bỏ mục. */
  setFilter: (group: string, text: string) => void;
  /**
   * Mở một database của profile nhiều database và tải schema của nó. Trả về true nếu database đã ở trạng thái sẵn sàng.
   * `closeOnError` false: đọc schema lỗi thì không đóng database ở backend, vì cửa sổ khác đang dùng.
   */
  openDatabase: (profileId: string, database: string, closeOnError?: boolean) => Promise<boolean>;
  /** Đóng database: backend đóng kết nối và con trỏ của nó, cây thu lại. Trả về false nếu backend từ chối. */
  closeDatabase: (profileId: string, database: string) => Promise<boolean>;
  /** Profile đã ngắt kết nối hoặc bị xóa: đóng Accordion, bỏ cây đối tượng và dừng lượt tải. */
  dropProfile: (profileId: string) => void;
  reset: () => void;
}

const SCOPE = 'dbTree';

/**
 * Các lượt tải đang chạy để thao tác xóa có thể dừng chúng. Khóa là id profile (liệt kê cây) hoặc giá trị node database
 * (mở và tải schema của database đó).
 */
const loads = new Map<string, AbortController>();

/** Dừng và bỏ mọi lượt tải của profile. */
const abortProfileLoads = (profileId: string) => {
  for (const [key, controller] of loads) {
    if (key === profileId || isNodeOf(profileId, key)) {
      controller.abort();
      loads.delete(key);
    }
  }
};

/** Xóa mọi mục của `record` có khóa nằm dưới node `ancestor`. */
const deleteDescendants = (record: Record<string, unknown>, ancestor: string) => {
  for (const value of Object.keys(record)) {
    if (isNodeOf(ancestor, value)) delete record[value];
  }
};

/** Dựng lại các node của cây nhiều database từ danh sách database và các database đã mở. */
const rebuild = (state: DbTreeState, profileId: string) => {
  const tree = state.trees[profileId];
  if (tree) tree.nodes = buildDatabaseNodes(profileId, tree.databases, tree.dbs, tree.provider);
};

/** Cây đối tượng của các profile database đã kết nối (state Accordion, node đã tải, node mở rộng và node được chọn). */
export const useDbTreeStore = createAppStore<DbTreeState & DbTreeAction>((set, get) => {
  /** Tải schema của một database đã mở; lỗi thì đóng database lại ở backend (`closeOnError`). Trả về true nếu tải được. */
  const loadDbSchemas = async (profileId: string, database: string, closeOnError = true): Promise<boolean> => {
    const key = databaseNodeValue(profileId, database);
    loads.get(key)?.abort();
    const controller = new AbortController();
    loads.set(key, controller);
    const schemas = await loadSchemas(profileId, database, controller.signal, `${SCOPE}/load/${key}`);
    if (controller.signal.aborted) return false;

    loads.delete(key);
    if (!schemas) {
      if (closeOnError) void callIPC(CloseDatabase, [{ profileId, database }], { showMessage: false });
      set(
        state => {
          delete state.trees[profileId]?.dbs[database];
          rebuild(state, profileId);
        },
        undefined,
        `${SCOPE}/databaseLoaded`
      );
      useSqlHintStore.getState().invalidateHints(profileId, database);
      return false;
    }
    set(
      state => {
        const tree = state.trees[profileId];
        if (!tree) return;
        tree.dbs[database] = { status: 'ready', schemas };
        // Database tạo sau khi cây đã nạp, mở từ cửa sổ ERD. Cây đang nạp thì loadTree tự gộp tên này.
        if (tree.status === 'ready' && !tree.databases.includes(database)) {
          tree.databases = [...tree.databases, database].sort();
        }
        state.expanded[key] ??= true;
        rebuild(state, profileId);
      },
      undefined,
      `${SCOPE}/databaseLoaded`
    );
    return true;
  };

  /** Tải cây của profile đã kết nối vào `trees`; lượt tải mới hơn hoặc thao tác xóa sẽ hủy lượt tải này. */
  const loadTree = async (profile: DbProfile) => {
    const profileId = profile.id;
    const controller = new AbortController();
    loads.set(profileId, controller);
    const scope = `${SCOPE}/load/${profileId}`;

    if (profile.provider === 'sqlite') {
      const schemas = await loadSchemas(profileId, null, controller.signal, scope);
      if (controller.signal.aborted) return;

      loads.delete(profileId);
      const nodes = schemas ? buildTreeNodes(profileId, null, schemas) : [];
      set(
        state => {
          // Làm mới sẽ giữ trạng thái mở rộng của các node vẫn còn tồn tại.
          for (const node of nodes) state.expanded[node.value] ??= true;
          state.trees[profileId] = {
            status: schemas ? 'ready' : 'error',
            provider: profile.provider,
            nodes,
            databases: [],
            dbs: {},
          };
        },
        undefined,
        `${SCOPE}/loaded`
      );
      return;
    }

    const names = await listDatabases(profileId, controller.signal, scope);
    if (controller.signal.aborted) return;

    loads.delete(profileId);
    if (profile.provider === 'redis') {
      // Redis: db đánh số là node lá, không có schema để mở nên không tự mở database đăng nhập.
      set(
        state => {
          const tree = state.trees[profileId];
          if (!tree) return;
          tree.status = names ? 'ready' : 'error';
          tree.databases = names ?? [];
          rebuild(state, profileId);
        },
        undefined,
        `${SCOPE}/loaded`
      );
      return;
    }
    // Database đăng nhập chỉ tự mở ở lần tải đầu; làm mới không mở lại database người dùng đã đóng.
    const first = get().trees[profileId]?.databases.length === 0;
    const loginDb = loginDatabase(profile);
    set(
      state => {
        const tree = state.trees[profileId];
        if (!tree) return;
        if (names) {
          tree.status = 'ready';
          tree.databases = [...new Set([...names, ...Object.keys(tree.dbs), loginDb])].sort();
          rebuild(state, profileId);
        } else {
          tree.status = 'error';
          tree.nodes = [];
        }
      },
      undefined,
      `${SCOPE}/loaded`
    );
    if (!names) return;

    const ready = Object.entries(get().trees[profileId]?.dbs ?? {})
      .filter(([, db]) => db?.status === 'ready')
      .map(([database]) => database);
    if (first) void get().openDatabase(profileId, loginDb);
    await Promise.all(ready.map(database => loadDbSchemas(profileId, database)));
  };

  /** Cây đang tải, giữ danh sách database và các database đã mở của lần trước. */
  const loadingTree = (profileId: string, provider: Provider): DbTree => {
    const previous = get().trees[profileId];
    return {
      status: 'loading',
      provider,
      nodes: [],
      databases: previous?.databases ?? [],
      dbs: previous?.dbs ?? {},
    };
  };

  return {
    opened: {},
    trees: {},
    expanded: {},
    selected: null,
    filters: {},

    openProfile: async (profileId, retryOnError) => {
      const profile = useDbProfileStore.getState().getDbProfileById(profileId);
      if (!profile?.isConnected) return;

      const current = get().trees[profileId];
      const needsLoad = !current || (retryOnError === true && current.status === 'error');
      const loading = needsLoad ? loadingTree(profileId, profile.provider) : null;
      set(
        state => {
          state.opened[profileId] = true;
          if (loading) state.trees[profileId] = loading;
        },
        undefined,
        `${SCOPE}/openProfile`
      );
      if (!needsLoad) return;

      await loadTree(profile);
    },

    refreshProfile: async profileId => {
      const profile = useDbProfileStore.getState().getDbProfileById(profileId);
      if (!profile?.isConnected) return;
      loads.get(profileId)?.abort();
      const loading = loadingTree(profileId, profile.provider);
      set(
        state => {
          state.trees[profileId] = loading;
        },
        undefined,
        `${SCOPE}/refreshProfile`
      );
      useSqlHintStore.getState().invalidateHints(profileId);
      await loadTree(profile);
    },

    closeProfile: profileId => {
      set(
        state => {
          delete state.opened[profileId];
        },
        undefined,
        `${SCOPE}/closeProfile`
      );
    },

    toggleProfile: profileId => {
      if (get().opened[profileId]) get().closeProfile(profileId);
      else void get().openProfile(profileId, true);
    },

    toggleNode: value => {
      set(
        state => {
          state.expanded[value] = !state.expanded[value];
        },
        undefined,
        `${SCOPE}/toggleNode`
      );
    },

    selectNode: value => {
      set({ selected: value }, undefined, `${SCOPE}/selectNode`);
    },

    setFilter: (group, text) => {
      set(
        state => {
          if (text) state.filters[group] = text;
          else delete state.filters[group];
        },
        undefined,
        `${SCOPE}/setFilter`
      );
    },

    openDatabase: async (profileId, database, closeOnError) => {
      const profile = useDbProfileStore.getState().getDbProfileById(profileId);
      const tree = get().trees[profileId];
      if (tree?.provider === 'redis') return true;
      if (!profile?.isConnected || !tree || tree.dbs[database]) return tree?.dbs[database]?.status === 'ready';

      const key = databaseNodeValue(profileId, database);
      const controller = new AbortController();
      loads.set(key, controller);
      set(
        state => {
          const current = state.trees[profileId];
          if (!current) return;
          current.dbs[database] = { status: 'loading', schemas: [] };
          rebuild(state, profileId);
        },
        undefined,
        `${SCOPE}/openDatabase`
      );

      const opened = await callIPC(OpenDatabase, [{ profileId, database }], {
        signal: controller.signal,
        scope: `${SCOPE}/load/${key}`,
      });
      if (controller.signal.aborted) return false;

      loads.delete(key);
      if (!opened) {
        set(
          state => {
            delete state.trees[profileId]?.dbs[database];
            rebuild(state, profileId);
          },
          undefined,
          `${SCOPE}/openDatabase`
        );
        return false;
      }
      return loadDbSchemas(profileId, database, closeOnError);
    },

    closeDatabase: async (profileId, database) => {
      const key = databaseNodeValue(profileId, database);
      loads.get(key)?.abort();
      loads.delete(key);
      if (!(await callIPC(CloseDatabase, [{ profileId, database }]))) {
        // Lượt mở vừa bị abort nên DB còn `loading` sẽ kẹt mãi: bỏ entry để DB về trạng thái chưa mở.
        set(
          state => {
            const tree = state.trees[profileId];
            if (tree?.dbs[database]?.status !== 'loading') return;
            delete tree.dbs[database];
            rebuild(state, profileId);
          },
          undefined,
          `${SCOPE}/closeDatabase`
        );
        return false;
      }

      set(
        state => {
          delete state.trees[profileId]?.dbs[database];
          delete state.expanded[key];
          deleteDescendants(state.expanded, key);
          deleteDescendants(state.filters, key);
          if (state.selected === key || (state.selected && isNodeOf(key, state.selected))) state.selected = null;
          rebuild(state, profileId);
        },
        undefined,
        `${SCOPE}/closeDatabase`
      );
      useSqlHintStore.getState().invalidateHints(profileId, database);
      return true;
    },

    dropProfile: profileId => {
      abortProfileLoads(profileId);
      set(
        state => {
          delete state.opened[profileId];
          delete state.trees[profileId];
          deleteDescendants(state.expanded, profileId);
          deleteDescendants(state.filters, profileId);
          if (state.selected && isNodeOf(profileId, state.selected)) state.selected = null;
        },
        undefined,
        `${SCOPE}/dropProfile`
      );
      useSqlHintStore.getState().invalidateHints(profileId);
    },

    reset: () => {
      invalidateLoads(SCOPE);
      for (const controller of loads.values()) controller.abort();
      loads.clear();
      set({ opened: {}, trees: {}, expanded: {}, selected: null, filters: {} }, undefined, `${SCOPE}/reset`);
      useSqlHintStore.getState().reset();
    },
  };
}, 'DbTree');
