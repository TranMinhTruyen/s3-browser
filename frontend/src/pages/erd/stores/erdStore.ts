import type { ErdRequest } from '@wails/S3Browser/models';
import type { Viewport } from '@xyflow/react';
import { createAppStore } from '@/common/stores/createStore';
import { buildErdGraph, type ErdFk, type ErdTable } from '@/pages/erd/utils/erdGraph';
import { type ErdPositions, getRootPx, layoutErd } from '@/pages/erd/utils/erdLayout';
import { loadSchemaMetadata } from '@/pages/sql/utils/dbObjectSource';

export type ErdSelection = { kind: 'table' | 'fk'; id: string };

export type ErdTab = {
  request: ErdRequest;
  status: 'loading' | 'ready' | 'error' | 'layoutError';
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
}

interface ErdAction {
  /** Mở tab cho yêu cầu: đã có thì chuyển tới (và coi là đang kết nối), chưa có thì tạo và nạp. */
  openErd: (request: ErdRequest) => void;
  /** Nạp lại metadata; `keepPositions` giữ vị trí và khung nhìn nếu mọi bảng đã có vị trí và cỡ giao diện chưa đổi. */
  load: (id: string, options: { keepPositions: boolean }) => Promise<void>;
  /** Xếp lại vị trí (không nạp lại dữ liệu), ví dụ khi đổi cỡ giao diện. */
  relayout: (id: string) => Promise<void>;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  /** `database` rỗng = mọi tab của hồ sơ; ngược lại chỉ tab của đúng database đó. */
  setConnected: (profileId: string, database: string, connected: boolean) => void;
  select: (id: string, selected: ErdSelection | null) => void;
  saveView: (id: string, positions: ErdPositions, viewport: Viewport) => void;
}

const SCOPE = 'Erd';

/** Id tab: JSON của `[profileId, database, schema]`. */
const erdTabId = (r: Pick<ErdRequest, 'profileId' | 'database' | 'schema'>): string =>
  JSON.stringify([r.profileId, r.database, r.schema]);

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

    openErd: request => {
      const id = erdTabId(request);
      const existing = get().tabs[id];
      set(
        state => {
          state.activeTab = id;
          if (state.tabs[id]) {
            state.tabs[id].connected = true;
            return;
          }
          state.order.push(id);
          state.tabs[id] = {
            request: { ...request },
            status: 'loading',
            connected: true,
            tables: [],
            fks: [],
            positions: {},
            rootPx: getRootPx(),
            viewport: null,
            selected: null,
          };
        },
        undefined,
        `${SCOPE}/openErd`
      );
      if (!existing || existing.status === 'error') void get().load(id, { keepPositions: false });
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
