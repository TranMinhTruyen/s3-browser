import { GetAllDbProfile, ListDatabases, OpenDatabase } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { DbProfileOutput, ErdRequest } from '@wails/S3Browser/models';
import type { Viewport } from '@xyflow/react';
import { createAppStore } from '@/common/stores/createStore';
import { callIPC } from '@/common/utils/ipcUtils';
import { createUUID } from '@/common/utils/stringUtils';
import { buildErdGraph, type ErdFk, type ErdTable } from '@/pages/erd/utils/erdGraph';
import { type ErdPositions, getRootPx, layoutErd } from '@/pages/erd/utils/erdLayout';
import { loadSchemaMetadata, loadSchemas } from '@/pages/sql/utils/dbObjectSource';

export type ErdSelection = { kind: 'table' | 'fk'; id: string };

export type ErdTab = {
  request: ErdRequest;
  /** Đích đang chọn ở thanh công cụ, sơ đồ cũ giữ nguyên tới khi mở được; `database` rỗng = chờ người dùng chọn. */
  pick: ErdRequest | null;
  /** Các schema của database (PostgreSQL, SQL Server); null khi chưa nạp. */
  schemas: string[] | null;
  /** `new`: tab trống chưa chọn database. */
  status: 'new' | 'loading' | 'ready' | 'error' | 'layoutError';
  /** False khi kết nối của hồ sơ/database đã đóng: sơ đồ vẫn xem được, thao tác cần database bị khoá. */
  connected: boolean;
  tables: ErdTable[];
  fks: ErdFk[];
  positions: ErdPositions;
  /** Cỡ phông gốc (px) lúc xếp vị trí; khác cỡ hiện tại thì phải xếp lại. */
  rootPx: number;
  /** Null: chưa có, canvas tự fit khi vẽ lần đầu. */
  viewport: Viewport | null;
  selected: ErdSelection | null;
};

interface ErdState {
  tabs: Record<string, ErdTab>;
  order: string[];
  activeTab: string;
  /** Các hồ sơ đang kết nối có hỗ trợ ERD. */
  profiles: DbProfileOutput[];
  /** Database trên server, theo id hồ sơ. */
  databases: Partial<Record<string, string[]>>;
}

interface ErdAction {
  /** Mở tab cho yêu cầu: đã có thì chuyển tới (và coi là đang kết nối), chưa có thì tạo và nạp. */
  openErd: (request: ErdRequest) => void;
  /** Thêm tab trống để chọn database. */
  addTab: () => void;
  /**
   * Đổi tab sang sơ đồ khác: mở database nếu chưa mở, `schema` rỗng = schema mặc định. Sơ đồ đã có ở tab khác thì
   * chuyển tới tab đó. Không mở được thì tab giữ sơ đồ cũ.
   */
  pickTarget: (id: string, target: ErdRequest) => Promise<void>;
  /** Nạp các hồ sơ đang kết nối; tab của hồ sơ không còn kết nối bị đánh dấu mất kết nối. */
  loadProfiles: () => Promise<void>;
  loadDatabases: (profileId: string) => Promise<void>;
  /** Nạp các schema cho ô chọn schema của tab; `showMessage = false` khi lượt khác đã báo lỗi kết nối. */
  loadSchemaNames: (id: string, showMessage?: boolean) => Promise<void>;
  /** Nạp lại metadata; `keepPositions` giữ vị trí và khung nhìn nếu mọi bảng đã có vị trí và cỡ giao diện chưa đổi. */
  load: (id: string, options: { keepPositions: boolean }) => Promise<void>;
  /** Xếp lại vị trí (không nạp lại dữ liệu), ví dụ khi đổi cỡ giao diện. */
  relayout: (id: string) => Promise<void>;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  moveTab: (activeId: string, overId: string) => void;
  /** `database` rỗng = mọi tab của hồ sơ; ngược lại chỉ tab của đúng database đó. */
  setConnected: (profileId: string, database: string, connected: boolean) => void;
  select: (id: string, selected: ErdSelection | null) => void;
  saveView: (id: string, positions: ErdPositions, viewport: Viewport) => void;
}

const SCOPE = 'Erd';

/** Id tab: JSON của `[profileId, database, schema]`. */
const erdTabId = (r: Pick<ErdRequest, 'profileId' | 'database' | 'schema'>): string =>
  JSON.stringify([r.profileId, r.database, r.schema]);

/** Schema mặc định của provider có ô chọn schema. */
const DEFAULT_SCHEMA: Partial<Record<string, string>> = { postgres: 'public', sqlserver: 'dbo' };

/** Provider có nhiều schema trong một database. */
export const hasSchemas = (provider: string) => provider in DEFAULT_SCHEMA;

const NO_ERD = ['mongodb', 'redis'];

const BLANK_REQUEST: ErdRequest = { profileId: '', profileName: '', provider: '', database: '', schema: '' };

const createTab = (request: ErdRequest, status: ErdTab['status'], schemas: string[] | null = null): ErdTab => ({
  request: { ...request },
  pick: null,
  schemas,
  status,
  connected: status !== 'new',
  tables: [],
  fks: [],
  positions: {},
  rootPx: getRootPx(),
  viewport: null,
  selected: null,
});

/** Khoá trong `controllers` của lượt chọn database, tách khỏi lượt nạp sơ đồ cũ của cùng tab. */
const pickKey = (id: string) => `pick:${id}`;

/** Tên các schema của database đã mở; null nếu lỗi hoặc bị huỷ. */
const fetchSchemaNames = async (
  { profileId, database }: ErdRequest,
  signal: AbortSignal,
  showMessage: boolean
): Promise<string[] | null> =>
  (await loadSchemas(profileId, database, signal, undefined, showMessage))?.map(s => s.name) ?? null;

// Mỗi tab một lượt nạp tại một thời điểm; lượt mới (hoặc đóng tab) huỷ lượt cũ.
const controllers = new Map<string, AbortController>();

const startLoad = (id: string): AbortSignal => {
  controllers.get(id)?.abort();
  const controller = new AbortController();
  controllers.set(id, controller);
  return controller.signal;
};

const dropLoad = (id: string) => {
  controllers.get(id)?.abort();
  controllers.delete(id);
};

/** Ghi lại một lần đo thời gian (`performance.measure`), thay cho console. */
const measure = (name: string, start: number) => performance.measure(name, { start, end: performance.now() });

export const useErdStore = createAppStore<ErdState & ErdAction>((set, get) => {
  /** Sửa tab nếu còn tồn tại (tab có thể đã đóng khi lượt nạp trả về). */
  const patch = (id: string, action: string, update: (tab: ErdTab) => void) =>
    set(
      state => {
        const tab = state.tabs[id];
        if (tab) update(tab);
      },
      undefined,
      `${SCOPE}/${action}`
    );

  return {
    tabs: {},
    order: [],
    activeTab: '',
    profiles: [],
    databases: {},

    openErd: request => {
      const id = erdTabId(request);
      const existing = get().tabs[id];
      // Yêu cầu mở này mới hơn lượt chọn dở của tab.
      dropLoad(pickKey(id));
      set(
        state => {
          state.activeTab = id;
          if (state.tabs[id]) {
            state.tabs[id].connected = true;
            state.tabs[id].pick = null;
            return;
          }
          state.order.push(id);
          state.tabs[id] = createTab(request, 'loading');
        },
        undefined,
        `${SCOPE}/openErd`
      );
      if (!existing || existing.status === 'error') void get().load(id, { keepPositions: false });
    },

    addTab: () => {
      const id = createUUID();
      set(
        state => {
          state.order.push(id);
          state.tabs[id] = createTab(BLANK_REQUEST, 'new');
          state.activeTab = id;
        },
        undefined,
        `${SCOPE}/addTab`
      );
    },

    pickTarget: async (id, target) => {
      const tab = get().tabs[id];
      if (!tab) return;
      // Cùng database thì dùng lại danh sách schema đã nạp, không đọc lại cả cây đối tượng.
      const isSameDatabase = tab.request.profileId === target.profileId && tab.request.database === target.database;
      const knownSchemas = isSameDatabase ? tab.schemas : null;
      const signal = startLoad(pickKey(id));
      patch(id, 'pick', t => {
        t.pick = target;
      });
      const { profileId, database, provider } = target;
      const isSqlite = provider === 'sqlite';
      if (!isSqlite && !database) return;

      let { schema } = target;
      let schemas: string[] | null = null;
      const opened = isSqlite || (await callIPC(OpenDatabase, [{ profileId, database }], { signal }));
      if (signal.aborted) return;
      if (opened && hasSchemas(provider)) {
        schemas = knownSchemas ?? (await fetchSchemaNames(target, signal, true));
        if (signal.aborted) return;
        const fallback = DEFAULT_SCHEMA[provider] as string;
        if (schemas) schema ||= schemas.includes(fallback) ? fallback : (schemas[0] ?? fallback);
      } else if (opened) {
        // SQLite chỉ có schema `main`; MySQL/MariaDB không có tầng schema nên database chính là schema.
        schema = isSqlite ? 'main' : database;
      }
      if (!schema || (hasSchemas(provider) && !schemas)) {
        patch(id, 'pickFailed', t => {
          // Tab trống giữ hồ sơ đã chọn để chọn database khác.
          t.pick = t.status === 'new' ? { ...target, database: '', schema: '' } : null;
        });
        return;
      }

      const request = { ...target, schema };
      const nextId = erdTabId(request);
      const isActive = get().activeTab === id;
      if (nextId === id || get().tabs[nextId]) {
        // Sơ đồ đã mở: tab trống không còn việc nên đóng lại.
        if (get().tabs[id]?.status === 'new') get().closeTab(id);
        patch(id, 'pickDone', t => {
          t.pick = null;
        });
        if (isActive) get().openErd(request);
        return;
      }
      dropLoad(id);
      dropLoad(pickKey(id));
      set(
        state => {
          state.order[state.order.indexOf(id)] = nextId;
          delete state.tabs[id];
          state.tabs[nextId] = createTab(request, 'loading', schemas);
          if (isActive) state.activeTab = nextId;
        },
        undefined,
        `${SCOPE}/pickDone`
      );
      await get().load(nextId, { keepPositions: false });
    },

    loadProfiles: async () => {
      const output = await callIPC(GetAllDbProfile, [], { scope: `${SCOPE}/profiles` });
      if (!output) return;
      const connected = new Set(output.connectedIds);
      const profiles = (output.dbProfiles ?? []).filter(p => connected.has(p.id) && !NO_ERD.includes(p.provider));
      set(
        state => {
          state.profiles = profiles;
          // Event ngắt kết nối có thể bị lỡ lúc cửa sổ đang khởi động hoặc đến sai thứ tự.
          for (const tab of Object.values(state.tabs)) {
            if (!connected.has(tab.request.profileId)) tab.connected = false;
          }
        },
        undefined,
        `${SCOPE}/loadProfiles`
      );
    },

    loadDatabases: async profileId => {
      const tab = get().tabs[get().activeTab];
      const output = await callIPC(ListDatabases, [{ profileId }], {
        scope: `${SCOPE}/databases/${profileId}`,
        // Sơ đồ đang nạp hoặc database vừa chọn đang mở thì lượt đó đã báo lỗi kết nối.
        showMessage: tab?.status !== 'loading' && !tab?.pick?.database,
      });
      if (!output) return;
      set(
        state => {
          state.databases[profileId] = output.databases ?? [];
        },
        undefined,
        `${SCOPE}/loadDatabases`
      );
    },

    loadSchemaNames: async (id, showMessage = true) => {
      const tab = get().tabs[id];
      if (!tab?.connected || !hasSchemas(tab.request.provider)) return;
      // Sơ đồ đang nạp thì lượt đó đã báo lỗi kết nối.
      const schemas = await fetchSchemaNames(
        tab.request,
        new AbortController().signal,
        showMessage && tab.status !== 'loading'
      );
      if (!schemas) return;
      patch(id, 'loadSchemaNames', t => {
        t.schemas = schemas;
      });
    },

    load: async (id, { keepPositions }) => {
      const tab = get().tabs[id];
      if (!tab) return;
      const signal = startLoad(id);
      patch(id, 'load', t => {
        t.status = 'loading';
      });
      const { profileId, database, schema } = tab.request;

      const fetchStart = performance.now();
      const meta = await loadSchemaMetadata(profileId, database || null, schema, signal, true);
      if (signal.aborted) return;
      measure('erd:fetch', fetchStart);
      if (!meta) {
        patch(id, 'loadError', t => {
          t.status = 'error';
        });
        return;
      }

      const { tables, fks } = buildErdGraph(meta, schema);
      const rootPx = getRootPx();
      const current = get().tabs[id];
      let positions = current?.positions ?? {};
      const keepLayout = keepPositions && current?.rootPx === rootPx && tables.every(t => positions[t.id]);
      if (!keepLayout) {
        const layoutStart = performance.now();
        try {
          positions = await layoutErd(tables, fks, rootPx);
        } catch {
          if (!signal.aborted) {
            patch(id, 'layoutError', t => {
              t.status = 'layoutError';
              t.tables = tables;
              t.fks = fks;
            });
          }
          return;
        }
        if (signal.aborted) return;
        measure('erd:layout', layoutStart);
      }

      patch(id, 'loaded', t => {
        t.status = 'ready';
        t.tables = tables;
        t.fks = fks;
        t.positions = positions;
        t.rootPx = rootPx;
        t.viewport = keepLayout ? t.viewport : null;
        if (t.selected && !(t.selected.kind === 'table' ? tables : fks).some(x => x.id === t.selected?.id)) {
          t.selected = null;
        }
      });
    },

    relayout: async id => {
      const tab = get().tabs[id];
      if (!tab) return;
      const signal = startLoad(id);
      patch(id, 'relayout', t => {
        t.status = 'loading';
      });
      const rootPx = getRootPx();
      const layoutStart = performance.now();
      try {
        const positions = await layoutErd(tab.tables, tab.fks, rootPx);
        if (signal.aborted) return;
        measure('erd:layout', layoutStart);
        patch(id, 'relayoutDone', t => {
          t.status = 'ready';
          t.positions = positions;
          t.rootPx = rootPx;
          t.viewport = null;
        });
      } catch {
        if (!signal.aborted) {
          patch(id, 'layoutError', t => {
            t.status = 'layoutError';
          });
        }
      }
    },

    closeTab: id => {
      dropLoad(id);
      dropLoad(pickKey(id));
      set(
        state => {
          const index = state.order.indexOf(id);
          if (index < 0) return;
          state.order.splice(index, 1);
          delete state.tabs[id];
          if (state.activeTab === id) state.activeTab = state.order[index] ?? state.order[index - 1] ?? '';
        },
        undefined,
        `${SCOPE}/closeTab`
      );
    },

    setActiveTab: id => {
      set({ activeTab: id }, undefined, `${SCOPE}/setActiveTab`);
    },

    moveTab: (activeId, overId) => {
      set(
        state => {
          const from = state.order.indexOf(activeId);
          const to = state.order.indexOf(overId);
          if (from < 0 || to < 0 || from === to) return;
          state.order.splice(to, 0, ...state.order.splice(from, 1));
        },
        undefined,
        `${SCOPE}/moveTab`
      );
    },

    setConnected: (profileId, database, connected) => {
      set(
        state => {
          for (const tab of Object.values(state.tabs)) {
            if (tab.request.profileId === profileId && (database === '' || tab.request.database === database)) {
              tab.connected = connected;
            }
          }
        },
        undefined,
        `${SCOPE}/setConnected`
      );
    },

    select: (id, selected) =>
      patch(id, 'select', t => {
        t.selected = selected;
      }),

    saveView: (id, positions, viewport) =>
      patch(id, 'saveView', t => {
        t.positions = positions;
        t.viewport = viewport;
      }),
  };
}, SCOPE);
