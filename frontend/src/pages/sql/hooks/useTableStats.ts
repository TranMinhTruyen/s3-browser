import { CloseDbTab } from '@wails/S3Browser/internal/handlers/dbhandler';
import { useCallback, useEffect, useRef, useState } from 'react';
import { callIPC } from '@/common/utils/ipcUtils';
import { OBJECTS_TAB_ID } from '@/pages/sql/stores/sqlTabStore';
import { countTableRows, listTableStats, type ObjectScope, type TableStat } from '@/pages/sql/utils/dbObjectSource';

export const tableKey = ({ schema, name }: TableStat) => JSON.stringify([schema, name]);

const NO_COUNTS: Partial<Record<string, number>> = {};

/**
 * Danh sách bảng của phạm vi và số dòng đã đếm chính xác. Chỉ tải khi `active`; lượt tải không bị huỷ khi tab ẩn.
 * `scope` đã sẵn sàng và phải giữ ổn định tham chiếu; mất phạm vi thì nơi gọi unmount. `tables`: undefined là đang
 * tải, null là lỗi.
 */
export function useTableStats(scope: ObjectScope, active: boolean) {
  const [version, setVersion] = useState(0);
  const [data, setData] = useState<{ id: string; tables: TableStat[] | null } | null>(null);
  const [counts, setCounts] = useState(NO_COUNTS);
  const [counting, setCounting] = useState<string | null>(null);
  const load = useRef<{ id: string; controller: AbortController } | null>(null);
  const count = useRef<{ key: string; controller: AbortController } | null>(null);
  const counted = useRef(false);

  const id = JSON.stringify([version, scope.profileId, scope.database, scope.schema]);
  const connection = JSON.stringify([scope.profileId, scope.database]);

  const cancelCount = useCallback(() => {
    count.current?.controller.abort();
    count.current = null;
    setCounting(null);
  }, []);

  useEffect(() => {
    if (load.current?.id === id || !active) return;
    load.current?.controller.abort();
    const controller = new AbortController();
    load.current = { id, controller };
    void listTableStats(scope, controller.signal).then(tables => {
      if (!controller.signal.aborted) setData({ id, tables });
    });
  }, [id, scope, active]);

  useEffect(
    () => () => {
      load.current?.controller.abort();
      load.current = null;
    },
    []
  );

  // Đổi kết nối hoặc unmount (mất phạm vi): bỏ số đã đếm và đóng kết nối đếm của phạm vi cũ.
  useEffect(() => {
    return () => {
      cancelCount();
      setCounts(NO_COUNTS);
      if (!counted.current) return;
      counted.current = false;
      void callIPC(CloseDbTab, [{ tabId: OBJECTS_TAB_ID }]);
    };
  }, [connection, cancelCount]);

  const toggleCount = useCallback(
    (table: TableStat) => {
      const key = tableKey(table);
      const running = count.current?.key;
      cancelCount();
      if (running === key) return;
      const controller = new AbortController();
      count.current = { key, controller };
      counted.current = true;
      setCounting(key);
      void countTableRows(scope, table, controller.signal).then(rows => {
        if (controller.signal.aborted) return;
        count.current = null;
        setCounting(null);
        if (rows !== null) setCounts(previous => ({ ...previous, [key]: rows }));
      });
    },
    [scope, cancelCount]
  );

  const refresh = useCallback(() => {
    cancelCount();
    setCounts(NO_COUNTS);
    setVersion(value => value + 1);
  }, [cancelCount]);

  const tables = data && data.id === id ? data.tables : undefined;
  return { tables, counts, counting, toggleCount, refresh };
}
