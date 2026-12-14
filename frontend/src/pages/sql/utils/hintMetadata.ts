import type { Completion } from '@codemirror/autocomplete';
import type { SQLNamespace } from '@codemirror/lang-sql';
import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import type { Provider } from '@/pages/sql/stores/dbProfileStore';

/** Khoá cache gợi ý: Redis có một danh sách lệnh cho cả profile, provider khác theo từng database. */
export const hintKey = (profileId: string, provider: Provider, database: string | null): string =>
  provider === 'redis' ? `${profileId}|` : `${profileId}|${database ?? ''}`;

/** Chú thích đầu câu (`--`, `/* *\/`, `//`) và khoảng trắng đứng trước. */
const LEADING_NOISE = /^(?:\s+|--[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\/)+/;
const SQL_CHANGE = /^(?:create|alter|drop|rename)\b/i;
const MONGO_KEY = String.raw`["']?(?:create|drop|renameCollection|dropDatabase)["']?\s*:`;
const MONGO_CHANGE = new RegExp(
  String.raw`^(?:\{\s*${MONGO_KEY}|db\s*\.\s*runCommand\(\s*\{\s*${MONGO_KEY}|db\s*\.\s*(?:createCollection|dropDatabase)\s*\(|db\s*\.\s*(?:getCollection\(\s*(?:"[^"]*"|'[^']*')\s*\)|[\w$.]+?)\s*\.\s*drop\s*\()`
);

/** Câu lệnh có thể đổi schema (tạo, sửa, xoá bảng/collection/database) nên cần nạp lại gợi ý. Redis không có schema. */
export const isSchemaChange = (provider: Provider, sql: string): boolean => {
  if (provider === 'redis') return false;
  const text = sql.replace(LEADING_NOISE, '');
  if (provider === 'mongodb') return MONGO_CHANGE.test(text);
  return SQL_CHANGE.test(text) || /sp_rename/i.test(text);
};

const PLAIN_NAME = /^[a-z_][a-z_\d]*$/;
const PLAIN_NAME_ANY_CASE = /^[a-z_][a-z_\d]*$/i;

/** Tên bọc trong ký tự quote của dialect, ký tự đóng bên trong nhân đôi. */
const quoteName = (name: string, provider: Provider): string => {
  switch (provider) {
    case 'mysql':
    case 'mariadb':
      return `\`${name.replaceAll('`', '``')}\``;
    case 'sqlserver':
      return `[${name.replaceAll(']', ']]')}]`;
    default:
      return `"${name.replaceAll('"', '""')}"`;
  }
};

/** `apply` chỉ có khi tên phải quote; `lang-sql` không tự quote các `Completion` dựng tay. */
const applyOf = (name: string, provider: Provider): { apply?: string } =>
  (provider === 'postgres' ? PLAIN_NAME : PLAIN_NAME_ANY_CASE).test(name) ? {} : { apply: quoteName(name, provider) };

/** Khoá namespace của `lang-sql`: dấu `.` trong tên phải viết `\.`. */
const nsKey = (name: string): string => name.replaceAll('.', '\\.');

const DEFAULT_SCHEMA: Partial<Record<Provider, string>> = { sqlite: 'main', postgres: 'public', sqlserver: 'dbo' };

type SqlHints = { namespace: SQLNamespace; defaultSchema: string | undefined };

/** Dựng một lần cho mỗi lần nạp: có thể tới 50.000 `Completion`. */
const cache = new WeakMap<SchemaMetadataOutput, SqlHints>();

/** Namespace lồng `schema → bảng → cột` cho `lang-sql` và schema mặc định của dialect. */
export const toSqlHints = (meta: SchemaMetadataOutput, provider: Provider): SqlHints => {
  const cached = cache.get(meta);
  if (cached) return cached;

  const namespace: Record<string, SQLNamespace> = {};
  for (const schema of meta.schemas) {
    const tables: Record<string, SQLNamespace> = {};
    for (const table of schema.tables) {
      const columns: Completion[] = table.columns.map(column => ({
        label: column.name,
        type: 'property',
        detail: column.type,
        ...applyOf(column.name, provider),
      }));
      tables[nsKey(table.name)] = {
        self: { label: table.name, type: table.view ? 'type' : 'class', ...applyOf(table.name, provider) },
        children: columns,
      };
    }
    namespace[nsKey(schema.name)] = {
      self: { label: schema.name, type: 'namespace', ...applyOf(schema.name, provider) },
      children: tables,
    };
  }
  const defaultSchema =
    provider === 'mysql' || provider === 'mariadb' ? meta.schemas[0]?.name : DEFAULT_SCHEMA[provider];
  const hints = { namespace, defaultSchema };
  cache.set(meta, hints);
  return hints;
};
