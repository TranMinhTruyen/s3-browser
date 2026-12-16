import * as AppEvents from '@wails/events';
import { Events } from '@wailsio/runtime';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import i18n from '@/locales/i18n';
import CreateForeignKeyModal from '@/pages/erd/modals/CreateForeignKeyModal';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { sameFkName, storedFkName } from '@/pages/erd/utils/foreignKey';

export type ErdColumnRef = { tableId: string; column: string };

type FkPicker = {
  /** Đang ở chế độ nối: click cột để chọn. */
  active: boolean;
  /** Cột chứa khoá ngoại, đã chọn ở lần click đầu. */
  source: ErdColumnRef | null;
  onToggle: () => void;
  onPickColumn: (tableId: string, column: string) => void;
};

const FkPickerContext = createContext<FkPicker>({
  active: false,
  source: null,
  onToggle: () => {},
  onPickColumn: () => {},
});

export const FkPickerProvider = FkPickerContext.Provider;
export const useFkPickerContext = () => useContext(FkPickerContext);

/** Hỏi xác nhận rồi tạo khoá ngoại `source` → `target`, sau đó nạp lại sơ đồ và giữ vị trí bảng. */
async function createForeignKey(tabId: string, source: ErdColumnRef, target: ErdColumnRef): Promise<void> {
  const tab = useErdStore.getState().tabs[tabId];
  const sourceTable = tab?.tables.find(t => t.id === source.tableId);
  const targetTable = tab?.tables.find(t => t.id === target.tableId);
  if (!tab || !sourceTable || !targetTable) return;

  const outcome = await CreateForeignKeyModal.show({
    request: tab.request,
    source: { schema: sourceTable.schema, table: sourceTable.table, column: source.column },
    target: { schema: targetTable.schema, table: targetTable.table, column: target.column },
    existingNames: tab.fks.map(fk => fk.name),
  });
  if (!outcome) return;

  // Huỷ giữa chừng cũng nạp lại: câu lệnh có thể đã chạy xong ở database.
  const { profileId, database } = tab.request;
  void Events.Emit(AppEvents.DbSchemaChanged, { profileId, database });
  await useErdStore.getState().load(tabId, { keepPositions: true });
  if (outcome.status !== 'created') return;

  const loaded = useErdStore.getState().tabs[tabId];
  const stored = storedFkName(tab.request.provider, outcome.name);
  if (loaded?.status === 'ready' && !loaded.fks.some(fk => sameFkName(fk.name, stored))) {
    toast.warning(i18n.t('erd:erd.fk.notCreated', { name: outcome.name }));
  }
}

/** Trạng thái chọn hai cột để tạo khoá ngoại. `enabled` false (mất kết nối, đang nạp, SQLite) thì thoát chế độ nối. */
export function useFkPicker(tabId: string, enabled: boolean): FkPicker {
  const [active, setActive] = useState(false);
  const [source, setSource] = useState<ErdColumnRef | null>(null);

  const exit = useCallback(() => {
    setActive(false);
    setSource(null);
  }, []);

  // Đặt lại ngay lúc render (không qua effect) để không vẽ thừa một lượt ở chế độ nối.
  if (active && !enabled) exit();

  // Esc: bỏ cột đã chọn trước, chưa chọn cột nào thì thoát.
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (source) setSource(null);
      else exit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, source, exit]);

  const onToggle = useCallback(() => {
    setSource(null);
    setActive(value => !value);
  }, []);

  const onPickColumn = useCallback(
    (tableId: string, column: string) => {
      if (!source) {
        setSource({ tableId, column });
        return;
      }
      if (source.tableId === tableId && source.column === column) {
        setSource(null);
        return;
      }
      exit();
      void createForeignKey(tabId, source, { tableId, column });
    },
    [source, exit, tabId]
  );

  return useMemo(() => ({ active, source, onToggle, onPickColumn }), [active, source, onToggle, onPickColumn]);
}
