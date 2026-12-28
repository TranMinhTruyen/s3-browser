import {
  ConnectDb,
  ConnectDbWithInput,
  CreateDbProfile,
  DeleteDbProfileById,
  DisconnectDb,
  GetAllDbProfile,
  UpdateDbProfileById,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import type { ConnectDbInput, DbProfileInput, DbProfileOutput } from '@wails/S3Browser/models';
import { createAppStore } from '@/common/stores/createStore';
import { callIPC, invalidateLoads } from '@/common/utils/ipcUtils';

export type Provider = 'sqlite' | 'postgres' | 'mysql' | 'mariadb' | 'sqlserver' | 'mongodb' | 'redis';
export type SslMode = 'disable' | 'allow' | 'prefer' | 'require' | 'verify-ca' | 'verify-full';

/** Key i18n (`dbType.*`, `form.dbType.*`) được đặt theo loại DB, không theo id của provider. */
export const PROVIDER_LABEL_KEY: Record<
  Provider,
  'sqlite' | 'postgresql' | 'mysql' | 'mariadb' | 'sqlserver' | 'mongodb' | 'redis'
> = {
  sqlite: 'sqlite',
  postgres: 'postgresql',
  mysql: 'mysql',
  mariadb: 'mariadb',
  sqlserver: 'sqlserver',
  mongodb: 'mongodb',
  redis: 'redis',
};

/** Database đăng nhập khi ô database để trống (khớp backend `defaultDatabases`). */
export const DEFAULT_DATABASE: Record<Provider, string> = {
  sqlite: '',
  postgres: 'postgres',
  mysql: 'information_schema',
  mariadb: 'information_schema',
  sqlserver: 'master',
  mongodb: 'admin',
  redis: '0',
};

/** Provider có nhiều database trên một server (mọi provider mạng). */
export const isMultiDatabase = (provider: Provider) => provider !== 'sqlite';

/** Profile kết nối database theo dữ liệu backend lưu (không bao giờ chứa mật khẩu). */
export type DbProfile = {
  id: string;
  name: string;
  color: string;
  provider: Provider;
  config: DbProfileOutput['config'];
  /** Mật khẩu đã được lưu ở backend. */
  hasSecret: boolean;
  isConnected: boolean;
};

interface DbProfileState {
  dbProfiles: Partial<Record<string, DbProfile>>;
  /** Các profile đang kết nối/ngắt kết nối: chặn gửi trùng và để UI hiện trạng thái bận. */
  busy: Partial<Record<string, true>>;
}

interface DbProfileAction {
  getDbProfileById: (key?: string | null) => DbProfile | null | undefined;
  /** Tải lại profile từ backend; giữ nguyên các cờ trạng thái kết nối. */
  loadDbProfiles: () => Promise<boolean>;
  /** Lưu profile ở backend rồi cập nhật store. Trả về false nếu backend từ chối. */
  saveDbProfile: (input: DbProfileInput, isUpdate: boolean) => Promise<boolean>;
  deleteDbProfile: (key: string) => void;
  /** Xóa profile ở backend trước. Trả về false nếu profile không bị xóa. */
  removeDbProfile: (key: string) => Promise<boolean>;
  setConnected: (key: string, connected: boolean) => void;
  /** Thêm profile vừa nhập từ file vào cuối danh sách, chưa kết nối. */
  addImported: (output: DbProfileOutput) => void;
  /** Kết nối profile ở backend. Trả về false nếu thất bại hoặc đang bận. */
  connectDbProfile: (key: string) => Promise<boolean>;
  /**
   * Kết nối bằng thông tin nhập trong modal Connect; Go tạo profile mới hoặc dùng profile `input.profile.id`.
   * Trả về false nếu thất bại, bị huỷ hoặc profile đang bận.
   */
  connectWithInput: (input: ConnectDbInput, signal?: AbortSignal) => Promise<boolean>;
  /** Ngắt kết nối profile ở backend. Trả về false nếu thất bại hoặc đang bận. */
  disconnectDbProfile: (key: string) => Promise<boolean>;
  reset: () => void;
}

const SCOPE = 'dbProfile';

/** Database đăng nhập của profile nhiều database: ô database để trống thì dùng mặc định của provider. */
export const loginDatabase = (profile: DbProfile) => profile.config.database || DEFAULT_DATABASE[profile.provider];

let lastProfiles: DbProfileState['dbProfiles'] | null = null;
let lastNames: Record<string, string> = {};

/** Ánh xạ id profile -> tên. Tính lại mỗi khi `dbProfiles` thay đổi và dùng chung cho mọi tab chọn profile đó. */
export const selectProfileNames = (s: DbProfileState): Record<string, string> => {
  if (s.dbProfiles !== lastProfiles) {
    lastProfiles = s.dbProfiles;
    lastNames = Object.fromEntries(Object.entries(s.dbProfiles).map(([key, value]) => [key, value?.name ?? '']));
  }
  return lastNames;
};

const fromOutput = (output: DbProfileOutput, isConnected: boolean): DbProfile => ({
  id: output.id,
  name: output.name,
  color: output.color,
  provider: output.provider as Provider,
  config: { ...output.config },
  hasSecret: output.hasSecret,
  isConnected,
});

/** Các profile database được lập chỉ mục theo id. */
export const useDbProfileStore = createAppStore<DbProfileState & DbProfileAction>((set, get) => {
  /** Chạy `task` nếu profile chưa có thao tác kết nối/ngắt kết nối nào đang thực hiện. */
  const runExclusive = async (key: string, task: () => Promise<boolean>): Promise<boolean> => {
    if (get().busy[key]) return false;
    set(
      state => {
        state.busy[key] = true;
      },
      undefined,
      `${SCOPE}/busyStart`
    );
    try {
      return await task();
    } finally {
      set(
        state => {
          delete state.busy[key];
        },
        undefined,
        `${SCOPE}/busyEnd`
      );
    }
  };

  return {
    dbProfiles: {},
    busy: {},

    getDbProfileById: key => (key ? get().dbProfiles[key] : null),

    loadDbProfiles: async () => {
      const output = await callIPC(GetAllDbProfile, [], { scope: `${SCOPE}/loadDbProfiles` });
      if (!output) return false;

      const current = get().dbProfiles;
      const next: DbProfileState['dbProfiles'] = {};
      for (const item of output.dbProfiles ?? []) {
        next[item.id] = fromOutput(item, current[item.id]?.isConnected ?? false);
      }
      set({ dbProfiles: next }, undefined, `${SCOPE}/loadDbProfiles`);
      return true;
    },

    saveDbProfile: async (input, isUpdate) => {
      const output = await callIPC(isUpdate ? UpdateDbProfileById : CreateDbProfile, [input]);
      if (!output) return false;
      set(
        state => {
          state.dbProfiles[output.id] = fromOutput(output, state.dbProfiles[output.id]?.isConnected ?? false);
        },
        undefined,
        `${SCOPE}/saveDbProfile`
      );
      return true;
    },

    deleteDbProfile: key => {
      set(
        state => {
          delete state.dbProfiles[key];
          delete state.busy[key];
        },
        undefined,
        `${SCOPE}/deleteDbProfile`
      );
    },

    removeDbProfile: async key => {
      const profile = get().dbProfiles[key];
      if (!profile) return false;
      const deleted = await callIPC(DeleteDbProfileById, [{ id: key, name: profile.name, config: {} }]);
      if (!deleted) return false;
      get().deleteDbProfile(key);
      return true;
    },

    setConnected: (key, connected) => {
      set(
        state => {
          const profile = state.dbProfiles[key];
          if (profile) profile.isConnected = connected;
        },
        undefined,
        `${SCOPE}/setConnected`
      );
    },

    addImported: output => {
      set(
        state => {
          state.dbProfiles[output.id] = fromOutput(output, false);
        },
        undefined,
        `${SCOPE}/addImported`
      );
    },

    connectDbProfile: key =>
      runExclusive(key, async () => {
        const profile = get().dbProfiles[key];
        if (!profile || profile.isConnected) return false;
        if (!(await callIPC(ConnectDb, [{ profileId: key }]))) {
          // Backend đã xoá cờ; đồng bộ để lần sau hỏi lại mật khẩu.
          if (profile.config.noPassword) {
            set(
              state => {
                const stored = state.dbProfiles[key];
                if (stored) stored.config.noPassword = false;
              },
              undefined,
              `${SCOPE}/clearNoPassword`
            );
          }
          return false;
        }
        get().setConnected(key, true);
        return true;
      }),

    connectWithInput: (input, signal) => {
      const task = async () => {
        const output = await callIPC(ConnectDbWithInput, [input], { signal });
        if (signal?.aborted) {
          // Huỷ tới sau bước tạo profile của Go thì profile đã nằm trong DB app.
          void get().loadDbProfiles();
          return false;
        }
        if (!output) return false;
        set(
          state => {
            state.dbProfiles[output.id] = fromOutput(output, true);
          },
          undefined,
          `${SCOPE}/connectWithInput`
        );
        return true;
      };
      return input.profile.id ? runExclusive(input.profile.id, task) : task();
    },

    disconnectDbProfile: key =>
      runExclusive(key, async () => {
        const profile = get().dbProfiles[key];
        if (!profile?.isConnected) return false;
        if (!(await callIPC(DisconnectDb, [{ profileId: key }]))) return false;
        get().setConnected(key, false);
        return true;
      }),

    reset: () => {
      invalidateLoads(SCOPE);
      set({ dbProfiles: {}, busy: {} }, undefined, `${SCOPE}/reset`);
    },
  };
}, 'DbProfile');
