import { CommitTableChanges } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { CommitTableChangesInput, CommitTableChangesOutput } from '@wails/S3Browser/models';
import type { Output } from '@wails/S3Browser/models/common';
import type { DbRequest } from '@/common/utils/dbRequest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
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
 * Ghi các thay đổi lên backend và hiện toast. `ok` là false khi lỗi hoặc bị huỷ; `applied` là số thay đổi đã
 * ghi trước khi lỗi (MongoDB standalone không rollback). Huỷ bằng `request.cancel()`, câu trả lời vẫn về.
 */
export const commitTableChanges = async (
  input: CommitTableChangesInput,
  request: DbRequest
): Promise<{ ok: boolean; applied: number }> => {
  let applied = 0;
  // Đã huỷ: chỉ báo khi server cho biết đã ghi, toàn bộ hoặc một phần (DBW001).
  const notify = (output?: Output<CommitTableChangesOutput>) => {
    if (!output) return;
    const wrote = output.result || output.messageList?.some(m => m.messageCode === 'DBW001');
    if (!request.cancelled || wrote) showOutputMessages(output);
  };
  const result = await callIPC(CommitTableChanges, [{ ...input, requestId: request.requestId }], {
    showMessage: false,
    // Chỉ huỷ khi đóng tab: lỗi ném ra sau đó không còn ai chờ.
    ignoreError: () => request.cancelled,
    resolveAction: notify,
    rejectAction: out => {
      applied = out?.body?.applied ?? 0;
      notify(out);
    },
  });
  return { ok: Boolean(result), applied };
};
