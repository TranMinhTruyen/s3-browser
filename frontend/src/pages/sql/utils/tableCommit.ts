import { CommitTableChanges } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { CommitTableChangesInput } from '@wails/S3Browser/models';
import { callIPC } from '@/common/utils/ipcUtils';
import type { ChangeSet } from '@/pages/sql/hooks/useTableEdits';

type CommitRef = { tabId: string; profileId: string; database: string | null; schema: string; table: string };

/** Đổi thay đổi đang chờ thành input của backend: bỏ `rowIndex`, `inserts` theo thứ tự cũ → mới (`newRows` để mới nhất trước). */
export const toCommitInput = (ref: CommitRef, columns: string[], cs: ChangeSet): CommitTableChangesInput => ({
  tabId: ref.tabId,
  profileId: ref.profileId,
  ...(ref.database === null ? {} : { database: ref.database }),
  schema: ref.schema,
  table: ref.table,
  columns,
  updates: cs.updates.map(({ original, changes }) => ({ original, changes })),
  inserts: cs.inserts.toReversed(),
  deletes: cs.deletes.map(({ original }) => ({ original })),
});

/**
 * Ghi các thay đổi lên backend (backend đã hiện toast). `ok` là false khi lỗi hoặc bị huỷ; `applied` là số thay đổi đã
 * ghi trước khi lỗi (MongoDB standalone không rollback).
 */
export const commitTableChanges = async (
  input: CommitTableChangesInput,
  signal: AbortSignal
): Promise<{ ok: boolean; applied: number }> => {
  let applied = 0;
  const result = await callIPC(CommitTableChanges, [input], {
    signal,
    rejectAction: out => {
      applied = out?.body?.applied ?? 0;
    },
  });
  return { ok: Boolean(result), applied };
};
