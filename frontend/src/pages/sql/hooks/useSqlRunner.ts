import { ExecuteSql, FetchRows } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { StatementResult } from '@wails/S3Browser/models';
import type { Output } from '@wails/S3Browser/models/common';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { createDbRequest, type DbRequest } from '@/common/utils/dbRequest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import i18n from '@/locales/i18n';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { streamCursorRows } from '@/pages/sql/utils/dbObjectSource';

/** Các câu lệnh của lần chạy gần nhất. `runId` thay đổi sau mỗi lần chạy để panel có thể reset state riêng. */
type RunState = { runId: number; statements: StatementResult[]; cancelled: boolean };

const INITIAL_STATE: RunState = { runId: 0, statements: [], cancelled: false };

/** Trả về true nếu câu lệnh là SELECT và chưa tải hết các hàng. */
export const canLoadMore = (statement: StatementResult): boolean =>
  statement.kind === 'rows' && !statement.error && statement.cursorId !== null && !statement.done;

/** Con trỏ đã bỏ khi chưa đọc hết hàng (người dùng huỷ): chỉ còn các hàng đầu. */
const truncate = (statement: StatementResult): StatementResult => ({ ...statement, cursorId: null, truncated: true });

/** Thông báo và lỗi chỉ hiện khi `ref` còn chờ đúng lượt `request` (chưa rời tab, chưa có lượt khác). */
const messagesWhileWaiting = (ref: RefObject<DbRequest | null>, request: DbRequest) => {
  const show = (output?: Output<unknown>) => {
    if (output && ref.current === request) showOutputMessages(output);
  };
  return { showMessage: false, ignoreError: () => ref.current !== request, resolveAction: show, rejectAction: show };
};

/**
 * Chạy SQL của một tab trên backend (profile phải đã kết nối), trong `database` của tab (PostgreSQL).
 * Các hàng được lưu ở đây thay vì zustand store: kết quả có thể chứa hơn 100.000 hàng và immer sẽ sao chép, đóng băng
 * chúng sau mỗi trang. Chỉ câu lệnh cuối cùng giữ con trỏ nên `loadMore` luôn tải thêm dữ liệu cho câu đó.
 * Huỷ thì vẫn chờ kết quả của server; rời tab thì bỏ lượt đang chạy (`ref` không còn giữ nó).
 */
export function useSqlRunner(tabId: string) {
  const { t } = useTranslation('sqlTab');
  const [state, setState] = useState<RunState>(INITIAL_STATE);
  const [running, setRunning] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchAll, setFetchAll] = useState(false);
  const runRef = useRef<DbRequest | null>(null);
  const fetchRef = useRef<DbRequest | null>(null);
  const cursorRef = useRef<number | null>(null);

  const updateLastStatement = useCallback((update: (statement: StatementResult) => StatementResult) => {
    setState(prev => {
      const lastIndex = prev.statements.length - 1;
      const last = prev.statements[lastIndex];
      if (!last) return prev;
      return { ...prev, statements: [...prev.statements.slice(0, -1), update(last)] };
    });
  }, []);

  // Huỷ cả lượt chạy lẫn lượt tải thêm rồi bỏ chúng: kết quả về muộn không còn được áp vào tab.
  const abandon = useCallback(() => {
    runRef.current?.cancel();
    fetchRef.current?.cancel();
    runRef.current = null;
    fetchRef.current = null;
  }, []);

  useEffect(() => abandon, [abandon]);

  const run = useCallback(
    async (profileId: string | null, database: string | null, sql: string) => {
      // Lượt trước chưa trả kết quả (kể cả đang huỷ): nút Run đã bị khóa, chặn luôn cả phím tắt.
      if (runRef.current) return;
      const { getDbProfileById, busy } = useDbProfileStore.getState();
      const profile = getDbProfileById(profileId);
      if (!profile) {
        toast.warning(t('toast.noProfile'));
        return;
      }
      // Profile đang kết nối/ngắt kết nối: nút Run đã bị khóa, chặn luôn cả phím tắt.
      if (busy[profile.id]) return;
      if (!profile.isConnected) {
        toast.warning(t('toast.notConnected', { name: profile.name }));
        return;
      }
      if (!sql.trim()) {
        toast.warning(t('toast.emptySql'));
        return;
      }

      abandon();
      cursorRef.current = null;
      setLoadingMore(false);
      setFetchAll(false);
      const request = createDbRequest();
      runRef.current = request;
      setRunning(true);

      try {
        const output = await callIPC(
          ExecuteSql,
          [
            {
              profileId: profile.id,
              tabId,
              sql,
              requestId: request.requestId,
              ...(database === null ? {} : { database }),
            },
          ],
          messagesWhileWaiting(runRef, request)
        );
        if (runRef.current !== request) {
          // Đã rời tab: chỉ cần báo khi server xác nhận dữ liệu đã được ghi.
          if (output?.wrote) toast.success(t('toast.savedAfterClose'));
          return;
        }

        const statements = output?.statements ?? [];
        const last = statements[statements.length - 1];
        // Đã bấm Cancel mà SELECT cuối vẫn về trang đầu: hiện trang đó nhưng không tải thêm.
        const cut = request.cancelled && last && last.cursorId !== null;
        cursorRef.current = !cut && last && canLoadMore(last) ? last.cursorId : null;
        setState(prev => ({
          runId: prev.runId + 1,
          statements: cut ? [...statements.slice(0, -1), truncate(last)] : statements,
          cancelled: request.cancelled && statements.length === 0,
        }));
      } finally {
        if (runRef.current === request) {
          runRef.current = null;
          setRunning(false);
          setCanceling(false);
        }
      }
    },
    [tabId, t, abandon]
  );

  const cancel = useCallback(() => {
    if (!runRef.current) return;
    runRef.current.cancel();
    setCanceling(true);
  }, []);

  /** Tab đã chuyển sang profile khác: kết nối backend cũ không còn, nên dừng thao tác đang chạy và bỏ con trỏ. */
  const detach = useCallback(() => {
    abandon();
    cursorRef.current = null;
    setRunning(false);
    setCanceling(false);
    setLoadingMore(false);
    setFetchAll(false);
  }, [abandon]);

  const loadMore = useCallback(async () => {
    const cursorId = cursorRef.current;
    if (cursorId === null || fetchRef.current) return;

    const request = createDbRequest();
    fetchRef.current = request;
    setLoadingMore(true);
    try {
      const page = await callIPC(
        FetchRows,
        [{ tabId, cursorId, all: false, requestId: request.requestId }],
        messagesWhileWaiting(fetchRef, request)
      );
      if (fetchRef.current !== request) return;

      const done = page?.done ?? !request.cancelled;
      // Đã huỷ mà chưa tới trang cuối: backend đã đóng con trỏ.
      const cut = request.cancelled && !done;
      if (done || cut) cursorRef.current = null;
      updateLastStatement(last => {
        const next = {
          ...last,
          rows: page ? [...last.rows, ...page.rows] : last.rows,
          done,
          cursorId: done ? null : last.cursorId,
        };
        return cut ? truncate(next) : next;
      });
    } finally {
      if (fetchRef.current === request) {
        fetchRef.current = null;
        setLoadingMore(false);
      }
    }
  }, [tabId, updateLastStatement]);

  // Stream Fetch All dừng trước trang cuối: con trỏ không còn đọc được.
  const dropCursor = useCallback(
    (cancelled: boolean) => {
      cursorRef.current = null;
      updateLastStatement(last => (cancelled ? truncate(last) : { ...last, done: true, cursorId: null }));
    },
    [updateLastStatement]
  );

  const fetchAllRows = useCallback(async () => {
    const cursorId = cursorRef.current;
    if (cursorId === null || fetchRef.current) return;

    const request = createDbRequest();
    fetchRef.current = request;
    setLoadingMore(true);
    const streamStartedAt = performance.now();
    let streamedRows = 0;
    try {
      const completed = await streamCursorRows(
        tabId,
        cursorId,
        // Không bao giờ abort: huỷ qua `request` để còn nhận trang đang đọc, sau đó backend tự đóng stream.
        new AbortController().signal,
        page => {
          if (fetchRef.current !== request) return;
          streamedRows += page.rows.length;
          if (page.done) cursorRef.current = null;
          updateLastStatement(last => ({
            ...last,
            rows: [...last.rows, ...page.rows],
            done: page.done,
            cursorId: page.done ? null : last.cursorId,
          }));
        },
        request
      );
      console.info('SQL Fetch All stream completed', {
        duration_ms: Math.round(performance.now() - streamStartedAt),
        rows: streamedRows,
        outcome: request.cancelled ? 'cancelled' : completed ? 'completed' : 'incomplete',
      });
      if (fetchRef.current === request && !completed) dropCursor(request.cancelled);
    } catch (error) {
      console.info('SQL Fetch All stream completed', {
        duration_ms: Math.round(performance.now() - streamStartedAt),
        rows: streamedRows,
        outcome: request.cancelled ? 'cancelled' : 'failed',
      });
      if (fetchRef.current !== request) return;
      if (!request.cancelled) {
        toast.error(i18n.t('ipcMessage:common.CME001'), {
          description: error instanceof Error ? error.message : String(error),
        });
      }
      dropCursor(request.cancelled);
    } finally {
      if (fetchRef.current === request) {
        fetchRef.current = null;
        setLoadingMore(false);
      }
    }
  }, [tabId, updateLastStatement, dropCursor]);

  /** Bỏ chọn khi đang tải: yêu cầu huỷ, `loadingMore` vẫn bật tới khi lượt tải kết thúc. */
  const setFetchAllRows = useCallback(
    (checked: boolean) => {
      setFetchAll(checked);
      if (checked) void fetchAllRows();
      else fetchRef.current?.cancel();
    },
    [fetchAllRows]
  );

  return { ...state, running, canceling, loadingMore, fetchAll, run, cancel, detach, loadMore, setFetchAllRows };
}
