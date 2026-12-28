import {
  GetSettings,
  SaveSettings,
  SetLaunchOnStartup,
  SetSqlEditorFontSize,
} from '@wails/S3Browser/internal/handlers/settinghandler';
import { SetUpdateOptions } from '@wails/S3Browser/internal/handlers/updatehandler';
import {
  type AppSettingValues,
  DEFAULT_SETTINGS,
  SQL_EDITOR_DEFAULT_PX,
  SQL_EDITOR_FONT_MAX,
  SQL_EDITOR_FONT_MIN,
} from '@/common/cnst/settingConst';
import { createAppStore } from '@/common/stores/createStore';
import { callIPC, invalidateLoads } from '@/common/utils/ipcUtils';
import { applySettings, isUpdateOptionsChanged, normalizeSettings } from '@/common/utils/settingUtils';

interface SettingState {
  /** Các giá trị được lưu trong settings.json. */
  saved: AppSettingValues;
  /** Các giá trị đang áp dụng trong phiên này (giá trị đã lưu cộng với thay đổi được áp dụng); mất khi đóng ứng dụng. */
  applied: AppSettingValues;
  /** Các giá trị đang chỉnh sửa trong modal; giao diện, phông chữ và ngôn ngữ được xem trước trực tiếp. */
  draft: AppSettingValues;
  autostartSupported: boolean;
  /** Cỡ chữ (px) của SQL editor, 0 là theo cỡ giao diện; lưu riêng, không thuộc bản nháp của modal Settings. */
  sqlEditorFontSize: number;
}

interface SettingAction {
  /** Tải và áp dụng settings.json; giữ giá trị mặc định nếu tải thất bại. */
  load: () => Promise<void>;
  /** Cập nhật và xem trước bản nháp; các tùy chọn cập nhật được chuyển ngay cho trình cập nhật (chưa lưu). */
  setDraft: (patch: Partial<AppSettingValues>) => void;
  /** Lưu bản nháp; trả về true nếu thành công. */
  save: () => Promise<boolean>;
  /** Chỉ giữ bản nháp trong phiên này (không lưu), nhưng ghi launchOnStartup ngay; trả về true nếu thành công. */
  apply: () => Promise<boolean>;
  /** Đưa bản nháp về mặc định (được xem trước nhưng chưa lưu). */
  resetDraft: () => void;
  /** Bỏ bản nháp và khôi phục các giá trị đang áp dụng. */
  revert: () => void;
  /** Nhận thiết lập đang áp dụng từ cửa sổ khác (cửa sổ ERD): thay `applied` và `draft`, không lưu gì. */
  sync: (values: AppSettingValues) => void;
  /** Tăng/giảm một bậc cỡ chữ SQL editor (0 = về mặc định); lưu sau 300 ms kể từ lần đổi cuối. */
  changeSqlEditorFontSize: (step: 1 | -1 | 0) => void;
  /** Đặt cỡ chữ SQL editor, kẹp về 8..32; bằng cỡ đang hiện thì không đổi (giá trị 0 giữ là 0). */
  setSqlEditorFontSize: (px: number) => void;
  /** Đặt store về mặc định và loại bỏ các lượt tải đang chờ (dùng khi reset ứng dụng). */
  reset: () => boolean;
}

const SCOPE = 'Setting';

/** Các lệnh gọi trình cập nhật chạy lần lượt để thao tác bật/tắt nhanh không làm chúng đến sai thứ tự. */
let updaterQueue: Promise<unknown> = Promise.resolve();

/** Một timer chung: giữ phím hay lăn chuột chỉ ghi cỡ cuối cùng. */
let fontSizeTimer: ReturnType<typeof setTimeout> | undefined;

const clampFontSize = (px: number) => Math.min(SQL_EDITOR_FONT_MAX, Math.max(SQL_EDITOR_FONT_MIN, px));

/** Gửi cả hai tùy chọn cập nhật tới trình cập nhật (chưa lưu) khi `next` khác `previous`. */
const syncUpdater = (previous: AppSettingValues, next: AppSettingValues) => {
  if (!isUpdateOptionsChanged(previous, next)) {
    return;
  }
  updaterQueue = updaterQueue
    .then(() =>
      callIPC(SetUpdateOptions, [next.betaUpdate, next.autoUpdate], {
        scope: `${SCOPE}/syncUpdater`,
        showMessage: false,
      })
    )
    .catch(() => null);
};

/** Thiết lập ứng dụng (giao diện, phông chữ, ngôn ngữ, chạy khi khởi động). */
export const useSettingStore = createAppStore<SettingState & SettingAction>((set, get) => {
  const setBoth = (values: AppSettingValues, action: string): Promise<void> => {
    set(
      state => {
        state.saved = values;
        state.applied = values;
        state.draft = values;
      },
      undefined,
      `${SCOPE}/${action}`
    );
    return applySettings(values);
  };

  const shownFontSize = () => get().sqlEditorFontSize || SQL_EDITOR_DEFAULT_PX[get().applied.size];

  const writeFontSize = (size: number, action: string) => {
    set({ sqlEditorFontSize: size }, undefined, `${SCOPE}/${action}`);
    clearTimeout(fontSizeTimer);
    fontSizeTimer = setTimeout(() => {
      void callIPC(SetSqlEditorFontSize, [size], { scope: `${SCOPE}/${action}` });
    }, 300);
  };

  return {
    saved: DEFAULT_SETTINGS,
    applied: DEFAULT_SETTINGS,
    draft: DEFAULT_SETTINGS,
    autostartSupported: false,
    sqlEditorFontSize: 0,

    load: async () => {
      const output = await callIPC(GetSettings, [], { scope: `${SCOPE}/load`, showMessage: false });
      const values = normalizeSettings(output?.settings);
      await setBoth(values, 'load');
      set(
        {
          autostartSupported: output?.autostartSupported === true,
          sqlEditorFontSize: output?.settings?.sqlEditorFontSize ?? 0,
        },
        undefined,
        `${SCOPE}/load`
      );
    },

    setDraft: patch => {
      const previous = get().draft;
      const draft = { ...previous, ...patch };
      set({ draft }, undefined, `${SCOPE}/setDraft`);
      applySettings(draft);
      syncUpdater(previous, draft);
    },

    save: async () => {
      const output = await callIPC(SaveSettings, [get().draft], { scope: `${SCOPE}/save` });
      if (!output) {
        return false;
      }
      // Backend có thể giữ launchOnStartup ở giá trị khác (STE003), nên dùng giá trị backend trả về.
      setBoth(normalizeSettings(output.settings), 'save');
      return true;
    },

    apply: async () => {
      const { draft, applied } = get();
      let launchOnStartup = draft.launchOnStartup;
      if (launchOnStartup !== applied.launchOnStartup) {
        // launchOnStartup là trạng thái trong registry nên được ghi ngay; Cancel không thể hoàn tác.
        const output = await callIPC(SetLaunchOnStartup, [launchOnStartup], { scope: `${SCOPE}/apply` });
        if (!output) {
          return false;
        }
        // Backend có thể giữ giá trị cũ (STE003), nên dùng giá trị backend trả về.
        launchOnStartup = output.settings?.launchOnStartup === true;
      }
      set(
        state => {
          state.applied = { ...draft, launchOnStartup };
          state.saved.launchOnStartup = launchOnStartup;
          state.draft.launchOnStartup = launchOnStartup;
        },
        undefined,
        `${SCOPE}/apply`
      );
      return true;
    },

    resetDraft: () => {
      const previous = get().draft;
      const draft = { ...DEFAULT_SETTINGS };
      set({ draft }, undefined, `${SCOPE}/resetDraft`);
      applySettings(draft);
      syncUpdater(previous, draft);
    },

    revert: () => {
      const { applied, draft } = get();
      set({ draft: applied }, undefined, `${SCOPE}/revert`);
      applySettings(applied);
      syncUpdater(draft, applied);
    },

    sync: values => {
      set(
        state => {
          state.applied = values;
          state.draft = values;
        },
        undefined,
        `${SCOPE}/sync`
      );
      applySettings(values);
    },

    changeSqlEditorFontSize: step => {
      const size = step && clampFontSize(shownFontSize() + step);
      if (size === get().sqlEditorFontSize) return;
      writeFontSize(size, 'changeSqlEditorFontSize');
    },

    setSqlEditorFontSize: px => {
      const size = clampFontSize(px);
      if (size === shownFontSize()) return;
      writeFontSize(size, 'setSqlEditorFontSize');
    },

    reset: () => {
      invalidateLoads(SCOPE);
      clearTimeout(fontSizeTimer);
      set(
        {
          saved: DEFAULT_SETTINGS,
          applied: DEFAULT_SETTINGS,
          draft: DEFAULT_SETTINGS,
          autostartSupported: false,
          sqlEditorFontSize: 0,
        },
        undefined,
        `${SCOPE}/reset`
      );
      return true;
    },
  };
}, SCOPE);
