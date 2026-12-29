import type { TreeNodeData } from '@mantine/core';
import {
  CountTableRows,
  FetchRows,
  GetSchemaMetadata,
  GetSchemaTree,
  GetTableInfo,
  ListDatabases,
  ListTableStats,
  OpenTableRows,
} from '@wails/S3Browser/internal/handlers/dbhandler';
import type {
  FetchRowsOutput,
  SchemaMetadataOutput,
  SchemaTreeOutput,
  TableInfoOutput,
  TableStatsOutput,
} from '@wails/S3Browser/models';
import type { Output } from '@wails/S3Browser/models/common';
import { JSONStream } from '@wailsio/runtime';
import { isDraft, original } from 'immer';
import type { DbRequest } from '@/common/utils/dbRequest';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import type { Provider } from '@/pages/sql/stores/dbProfileStore';
import { OBJECTS_TAB_ID } from '@/pages/sql/utils/sqlFile';

/*
 * Nguồn lấy cây đối tượng, cấu trúc bảng và các hàng từ backend.
 * Mỗi hàm trả về null nếu lời gọi thất bại hoặc bị hủy (backend đã hiển thị toast).
 */

export type DbSchema = SchemaTreeOutput['schemas'][number];

export type NodeKind = 'database' | 'schema' | 'group' | 'table' | 'view' | 'index' | 'trigger';
type GroupKind = 'tables' | 'collections' | 'views' | 'indexes' | 'triggers';

/** Trạng thái của node database (DB nhiều database): chưa mở, đang mở, hoặc đã mở và có schema. */
type DbNodeState = 'closed' | 'loading' | 'ready';

/**
 * Kiểu dữ liệu của một node trong cây. `name` là tên đối tượng (hoặc id nhóm nếu là nhóm), lưu trong `nodeProps`.
 * `database` là database chứa node (null với SQLite); `state` chỉ có ở node database.
 */
export type NodeMeta = {
  kind: NodeKind;
  database: string | null;
  schema: string;
  name: string;
  group?: GroupKind;
  state?: DbNodeState;
  /** Chữ hiển thị khi khác `name` (db Redis hiện `dbN`). */
  label?: string;
  /** Node lá của database: không mở/đóng được (db Redis). */
  leaf?: true;
};

const SEP = '\u001f';

/** Giá trị node, duy nhất giữa các profile: id profile nối với đường dẫn của node. */
const nodeValue = (profileId: string, ...path: string[]) => [profileId, ...path].join(SEP);

/** Giá trị của node database. */
export const databaseNodeValue = (profileId: string, database: string) => nodeValue(profileId, database);

/** Trả về true nếu giá trị node thuộc cây của profile đó. */
export const isNodeOf = (profileId: string, value: string) => value.startsWith(`${profileId}${SEP}`);

/** Database chứa node (phần đường dẫn thứ hai); null nếu node không thuộc profile hoặc không nằm trong database. */
export const databaseOfNode = (profileId: string, value: string): string | null =>
  (isNodeOf(profileId, value) ? value.split(SEP)[1] : '') || null;

const leaf = (profileId: string, path: string[], meta: NodeMeta): TreeNodeData => ({
  value: nodeValue(profileId, ...path),
  label: meta.name,
  nodeProps: meta,
});

const schemaNode = (
  profileId: string,
  database: string | null,
  schema: DbSchema,
  provider: Provider | null
): TreeNodeData => {
  const { name } = schema;
  const path = [database ?? '', name];
  const group = (id: GroupKind, kind: NodeKind, names: string[]): TreeNodeData => ({
    value: nodeValue(profileId, ...path, id),
    label: id,
    nodeProps: { kind: 'group', database, schema: name, name: id, group: id } satisfies NodeMeta,
    children: names.map(item => leaf(profileId, [...path, id, item], { kind, database, schema: name, name: item })),
  });
  return {
    value: nodeValue(profileId, ...path),
    label: name,
    nodeProps: { kind: 'schema', database, schema: name, name } satisfies NodeMeta,
    children:
      provider === 'mongodb'
        ? [group('collections', 'table', schema.tables ?? []), group('views', 'view', schema.views ?? [])]
        : [
            group('tables', 'table', schema.tables ?? []),
            group('views', 'view', schema.views ?? []),
            group(
              'indexes',
              'index',
              (schema.indexes ?? []).map(item => item.name)
            ),
            group(
              'triggers',
              'trigger',
              (schema.triggers ?? []).map(item => item.name)
            ),
          ],
  };
};

/** Provider không có tầng schema: nhóm đối tượng nằm ngay dưới database. */
const FLAT_PROVIDERS: ReadonlySet<Provider> = new Set<Provider>(['mysql', 'mariadb', 'mongodb']);

/**
 * Cây của profile: schema ở cấp trên cùng (SQLite `main`), hoặc một node database phía trên chúng (DB nhiều database).
 * `flat`: bỏ node schema, nhóm của schema đầu tiên làm con trực tiếp của database (MySQL/MariaDB/MongoDB).
 * `provider` chọn các nhóm của schema (MongoDB: Collections và Views).
 */
export const buildTreeNodes = (
  profileId: string,
  database: string | null,
  schemas: DbSchema[],
  flat = false,
  provider: Provider | null = null
): TreeNodeData[] => {
  const nodes = schemas.map(schema => schemaNode(profileId, database, schema, provider));
  if (database === null) return nodes;
  return [
    {
      value: databaseNodeValue(profileId, database),
      label: database,
      nodeProps: { kind: 'database', database, schema: '', name: database, state: 'ready' } satisfies NodeMeta,
      children: flat ? (nodes[0]?.children ?? []) : nodes,
    },
  ];
};

/** Chữ hiển thị của database: Redis đánh số nên hiện `dbN`, provider khác hiện đúng tên. */
export const databaseLabel = (provider: Provider, name: string): string => (provider === 'redis' ? `db${name}` : name);

/** Các database đã mở trên cây, theo tên: đang tải hoặc đã có schema. */
type OpenDatabases = Partial<Record<string, { status: 'loading' | 'ready'; schemas: DbSchema[] }>>;

/**
 * Node đã dựng của database `ready`, theo entry trong store. Node chỉ phụ thuộc profile, tên database và schemas của
 * entry (cố định theo entry), nên entry không đổi thì dùng lại node, không dựng lại theo tổng số object.
 */
const readyNodes = new WeakMap<object, TreeNodeData>();

/** Cây DB nhiều database: mọi database trên server; database đã mở có schema, database chưa mở hoặc đang mở không có con. */
export const buildDatabaseNodes = (
  profileId: string,
  databases: string[],
  dbs: OpenDatabases,
  provider: Provider
): TreeNodeData[] =>
  databases.map(database => {
    if (provider === 'redis') {
      // Redis chỉ có db đánh số, không có schema: node lá, không mở/đóng.
      return {
        value: databaseNodeValue(profileId, database),
        label: databaseLabel(provider, database),
        nodeProps: {
          kind: 'database',
          database,
          schema: '',
          name: database,
          state: 'ready',
          leaf: true,
          label: databaseLabel(provider, database),
        } satisfies NodeMeta,
      };
    }
    const entry = dbs[database];
    if (entry?.status === 'ready') {
      // Trong `set` của immer entry là draft (proxy mới mỗi lần): khoá cache theo bản gốc; entry mới gán là object thường.
      const key = isDraft(entry) ? original(entry) : entry;
      let node = key && readyNodes.get(key);
      if (!node) {
        node = buildTreeNodes(profileId, database, entry.schemas, FLAT_PROVIDERS.has(provider), provider)[0];
        if (key) readyNodes.set(key, node);
      }
      return node;
    }
    return {
      value: databaseNodeValue(profileId, database),
      label: database,
      nodeProps: {
        kind: 'database',
        database,
        schema: '',
        name: database,
        state: entry ? 'loading' : 'closed',
      } satisfies NodeMeta,
    };
  });

/** Chỉ gửi `database` khi có (DB nhiều database) để lời gọi của SQLite giữ nguyên. */
const withDatabase = (database: string | null) => (database === null ? {} : { database });

/** Các schema của profile đã kết nối, trong `database` (null với SQLite). `showMessage` false: lỗi không hiện toast. */
export const loadSchemas = async (
  profileId: string,
  database: string | null,
  signal: AbortSignal,
  scope?: string,
  showMessage = true
): Promise<DbSchema[] | null> => {
  const output = await callIPC(GetSchemaTree, [{ profileId, ...withDatabase(database) }], {
    signal,
    scope,
    ...(showMessage ? {} : { showMessage }),
  });
  return output ? (output.schemas ?? []) : null;
};

/**
 * Schema, bảng, cột và khóa ngoại của `database` (null với SQLite/Redis), hoặc chỉ một `schema`; Redis: danh sách lệnh.
 * `showMessage` false: nạp ngầm cho gợi ý, lỗi không hiện toast.
 */
export const loadSchemaMetadata = async (
  profileId: string,
  database: string | null,
  schema: string | null,
  signal: AbortSignal,
  showMessage: boolean
): Promise<SchemaMetadataOutput | null> =>
  (await callIPC(
    GetSchemaMetadata,
    [{ profileId, ...withDatabase(database), ...(schema === null ? {} : { schema }) }],
    {
      signal,
      showMessage,
    }
  )) ?? null;

/** Các database trên server của profile nhiều database đã kết nối. */
export const listDatabases = async (
  profileId: string,
  signal: AbortSignal,
  scope: string
): Promise<string[] | null> => {
  const output = await callIPC(ListDatabases, [{ profileId }], { signal, scope });
  return output ? (output.databases ?? []) : null;
};

export type TableStat = TableStatsOutput['tables'][number];

/** Phạm vi của tab Đối tượng; `schema` null là cả database, `database` null với SQLite. */
export type ObjectScope = {
  profileId: string;
  provider: Provider;
  database: string | null;
  schema: string | null;
  ready: boolean;
};

type ScopeTree = { status: string; provider: Provider; dbs: Partial<Record<string, { status: string }>> };

/** Phạm vi theo node đang chọn trong cây; null nếu không phải node của một cây đang có. */
export const scopeOfNode = (value: string, trees: Partial<Record<string, ScopeTree>>): ObjectScope | null => {
  const [profileId, databasePart, schemaPart] = value.split(SEP);
  const tree = trees[profileId];
  if (!tree || databasePart === undefined) return null;
  const database = databasePart || null;
  const { provider } = tree;
  return {
    profileId,
    provider,
    database,
    schema: database && !FLAT_PROVIDERS.has(provider) ? (schemaPart ?? null) : null,
    ready: tree.status === 'ready' && (!database || tree.dbs[database]?.status === 'ready'),
  };
};

/** Thống kê các bảng trong phạm vi. */
export const listTableStats = async (
  { profileId, database, schema }: ObjectScope,
  signal: AbortSignal
): Promise<TableStat[] | null> => {
  const input = { profileId, ...withDatabase(database), ...(schema === null ? {} : { schema }) };
  const output = await callIPC(ListTableStats, [input], { signal });
  return output ? (output.tables ?? []) : null;
};

/** Đếm chính xác số dòng của một bảng, trên kết nối riêng của tab Đối tượng. */
export const countTableRows = async (
  { profileId, database }: ObjectScope,
  { schema, name }: TableStat,
  signal: AbortSignal
): Promise<number | null> => {
  const input = { profileId, tabId: OBJECTS_TAB_ID, ...withDatabase(database), schema, table: name };
  const rows = await callIPC(CountTableRows, [input], { signal });
  // Go bỏ `body` bằng 0 (omitempty): thiếu body là 0 dòng, còn lỗi hoặc huỷ là null.
  return rows === undefined ? 0 : rows;
};

export type TableRef = { profileId: string; database: string | null; schema: string; table: string };

const toInput = ({ profileId, database, schema, table }: TableRef) => ({
  profileId,
  schema,
  table,
  ...withDatabase(database),
});

/** Cột, chỉ mục, ràng buộc, khóa ngoại và DDL của một bảng. */
export const loadTableInfo = async (ref: TableRef, signal: AbortSignal): Promise<TableInfoOutput | null> =>
  (await callIPC(GetTableInfo, [toInput(ref)], { signal })) ?? null;

/** Một trang dữ liệu. Trang có thể ít hàng hơn kích thước trang mà vẫn chưa phải trang cuối. */
export type RowPage = { rows: (string | null)[][]; done: boolean };

/**
 * Stream every remaining page from an open row cursor. Cancelling through `request` keeps the stream open so the page
 * being read still arrives; aborting `signal` closes it at once.
 */
export const streamCursorRows = (
  tabId: string,
  cursorId: number,
  signal: AbortSignal,
  onPage: (page: RowPage) => void,
  request?: DbRequest
): Promise<boolean> => {
  const stream = JSONStream('db-fetch-rows');

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (completed: boolean, error?: Error) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve(completed);
    };

    const onAbort = () => {
      stream.close();
      finish(false);
    };

    stream.onopen = () => {
      if (signal.aborted) {
        onAbort();
        return;
      }
      stream.send({ tabId, cursorId, all: true, ...(request && { requestId: request.requestId }) });
    };

    stream.onmessage = event => {
      const output = event.data as Output<FetchRowsOutput>;
      showOutputMessages(output);
      if (!output.result || !output.body) {
        stream.close();
        finish(false);
        return;
      }

      try {
        onPage(output.body);
      } catch (error) {
        stream.close();
        finish(false, error instanceof Error ? error : new Error(String(error)));
        return;
      }

      if (output.body.done) {
        try {
          stream.send({ type: 'ack' });
        } catch (error) {
          stream.close();
          finish(false, error instanceof Error ? error : new Error(String(error)));
          return;
        }
        finish(true);
      }
    };

    stream.onclose = () => {
      if (signal.aborted || request?.cancelled) finish(false);
      else if (!settled) finish(false, new Error('Rows stream closed before all rows arrived'));
    };

    stream.onerror = () => {
      finish(false, new Error('Rows stream failed'));
    };

    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
};

/** Trang đầu của bảng; `cursorId` là null khi đã đọc hết dữ liệu. */
export type TableRows = RowPage & { columns: string[]; columnTypes: string[]; cursorId: number | null };

/** Trang đầu các hàng của bảng, trên kết nối của tab `tabId`. */
export const openTableRows = async (tabId: string, ref: TableRef, signal: AbortSignal): Promise<TableRows | null> => {
  const result = await callIPC(OpenTableRows, [{ ...toInput(ref), tabId }], { signal });
  if (!result) return null;
  const { columns, rows, done, cursorId } = result;
  return {
    columns: columns.map(column => column.name),
    columnTypes: columns.map(column => column.type),
    rows,
    done,
    cursorId,
  };
};

/** Trang kế tiếp của con trỏ; `all` đọc toàn bộ số hàng còn lại trong một lần gọi. */
export const fetchTableRows = async (
  tabId: string,
  cursorId: number,
  signal: AbortSignal,
  all = false
): Promise<RowPage | null> => (await callIPC(FetchRows, [{ tabId, cursorId, all }], { signal })) ?? null;
