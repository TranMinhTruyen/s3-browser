/** Hành động ON DELETE / ON UPDATE theo provider (khớp danh sách Rust chấp nhận). */
const FK_ACTIONS: Record<string, readonly string[]> = {
  postgres: ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT'],
  mysql: ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL'],
  mariadb: ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL'],
  sqlserver: ['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT'],
};

export const DEFAULT_FK_ACTION = 'NO ACTION';

export const fkActions = (provider: string): readonly string[] => FK_ACTIONS[provider] ?? [DEFAULT_FK_ACTION];

/** Chừa chỗ cho hậu tố `_N` dưới giới hạn 63 byte của PostgreSQL. */
const MAX_NAME_BYTES = 60;

/** Cắt chuỗi còn tối đa `max` byte UTF-8, không cắt giữa ký tự. */
const truncateBytes = (text: string, max: number): string => {
  const encoder = new TextEncoder();
  let bytes = 0;
  let out = '';
  for (const char of text) {
    bytes += encoder.encode(char).length;
    if (bytes > max) break;
    out += char;
  }
  return out;
};

/** Tên constraint mà database thực sự lưu: PostgreSQL tự cắt tên còn 63 byte. */
export const storedFkName = (provider: string, name: string): string =>
  provider === 'postgres' ? truncateBytes(name, 63) : name;

/** So tên constraint không phân biệt hoa thường. */
export const sameFkName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Tên đề xuất `fk_<bảng>_<cột>`; trùng tên đã có thì thêm `_2`, `_3`... */
export function defaultFkName(table: string, column: string, existing: readonly string[]): string {
  const base = truncateBytes(`fk_${table}_${column}`, MAX_NAME_BYTES);
  const taken = new Set(existing.map(name => name.toLowerCase()));
  let name = base;
  for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${base}_${i}`;
  return name;
}
