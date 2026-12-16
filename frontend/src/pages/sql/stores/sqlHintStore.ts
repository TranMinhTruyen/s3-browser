import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import { createAppStore } from '@/common/stores/createStore';
import { invalidateLoads } from '@/common/utils/ipcUtils';
import type { Provider } from '@/pages/sql/stores/dbProfileStore';
import { loadSchemaMetadata } from '@/pages/sql/utils/dbObjectSource';
import { hintKey } from '@/pages/sql/utils/hintMetadata';

/** `meta` null cho đến khi `ready`; `error` được giữ để không nạp lại liên tục (chỉ nạp lại sau khi bị xoá entry). */
type HintEntry = { status: 'loading' | 'ready' | 'error'; meta: SchemaMetadataOutput | null };

interface SqlHintState {
  /** Metadata gợi ý của editor, theo `hintKey` (profile + database). */
  hints: Partial<Record<string, HintEntry>>;
}

interface SqlHintAction {
  /** Nạp metadata của profile + database một lần; đã có entry (kể cả lỗi) thì bỏ qua. Lỗi không hiện toast. */
  ensureHints: (profileId: string, provider: Provider, database: string | null) => Promise<void>;
  /** Xoá entry của profile (hoặc chỉ của `database`) và dừng lượt nạp đang chạy để editor nạp lại. */
  invalidateHints: (profileId: string, database?: string | null) => void;
  reset: () => void;
}

const SCOPE = 'sqlHint';

/** Các lượt nạp đang chạy, theo `hintKey`. */
const loads = new Map<string, AbortController>();

/** Metadata schema cho gợi ý trong editor, tách khỏi cây đối tượng để nạp một lần cho mỗi profile + database. */
export const useSqlHintStore = createAppStore<SqlHintState & SqlHintAction>(
  (set, get) => ({
    hints: {},

    ensureHints: async (profileId, provider, database) => {
      const key = hintKey(profileId, provider, database);
      if (get().hints[key]) return;

      const controller = new AbortController();
      loads.set(key, controller);
      set(
        state => {
          state.hints[key] = { status: 'loading', meta: null };
        },
        undefined,
        `${SCOPE}/ensureHints`
      );

      // Redis: danh sách lệnh không phụ thuộc database.
      const meta = await loadSchemaMetadata(
        profileId,
        provider === 'redis' ? null : database,
        null,
        controller.signal,
        false
      );
      if (controller.signal.aborted) return;

      loads.delete(key);
      // Đóng băng để immer không duyệt sâu tới 50.000 cột.
      const entry: HintEntry = meta ? { status: 'ready', meta: Object.freeze(meta) } : { status: 'error', meta: null };
      set(
        state => {
          state.hints[key] = entry;
        },
        undefined,
        `${SCOPE}/ensureHints`
      );
    },

    invalidateHints: (profileId, database) => {
      const prefix = `${profileId}|`;
      const only = database == null ? null : `${prefix}${database}`;
      for (const [key, controller] of loads) {
        if (only === null ? key.startsWith(prefix) : key === only) {
          controller.abort();
          loads.delete(key);
        }
      }
      set(
        state => {
          for (const key of Object.keys(state.hints)) {
            if (only === null ? key.startsWith(prefix) : key === only) delete state.hints[key];
          }
        },
        undefined,
        `${SCOPE}/invalidateHints`
      );
    },

    reset: () => {
      invalidateLoads(SCOPE);
      for (const controller of loads.values()) controller.abort();
      loads.clear();
      set({ hints: {} }, undefined, `${SCOPE}/reset`);
    },
  }),
  'SqlHint'
);
