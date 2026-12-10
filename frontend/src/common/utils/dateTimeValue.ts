/** Đọc/ghi chuỗi ngày giờ của ô lưới cho hộp chọn ngày giờ (R11). Thuần: không phụ thuộc React/Mantine. */

export type DateTimeKind = 'date' | 'time' | 'datetime';

/**
 * Kiểu của cột: `sep`/`tail` dùng khi ô NULL/rỗng/không đọc được; `utc` = "bây giờ" lấy theo UTC (kiểu có offset, Mongo).
 */
export type DateTimeTarget = { kind: DateTimeKind; sep: ' ' | 'T'; tail: string; utc: boolean };

/** `date` `YYYY-MM-DD`, `time` `HH:mm:ss`; `tail` = phần lẻ giây + offset/`Z` giữ nguyên văn. */
export type DateTimeParts = { date: string; time: string; sep: ' ' | 'T'; tail: string };

const plain = (kind: DateTimeKind): DateTimeTarget => ({ kind, sep: ' ', tail: '', utc: false });
const withOffset = (kind: DateTimeKind, tail: string): DateTimeTarget => ({ kind, sep: ' ', tail, utc: true });

/** Kiểu SQL (theo tên kiểu từng driver) -> target; `null` khi không phải kiểu ngày giờ hỗ trợ. */
export function sqlDateTimeTarget(provider: string, type: string): DateTimeTarget | null {
  const name = type.trim().toLowerCase();
  switch (provider) {
    case 'postgres':
      if (name === 'date') return plain('date');
      if (name === 'time') return plain('time');
      if (name === 'timetz') return withOffset('time', '+00');
      if (name === 'timestamp') return plain('datetime');
      if (name === 'timestamptz') return withOffset('datetime', '+00');
      return null;
    case 'mysql':
    case 'mariadb':
      if (name === 'date') return plain('date');
      if (name === 'time') return plain('time');
      return name === 'datetime' || name === 'timestamp' ? plain('datetime') : null;
    case 'sqlserver':
      if (name === 'date') return plain('date');
      if (name === 'time') return plain('time');
      if (name === 'datetimeoffset') return withOffset('datetime', ' +00:00');
      return name === 'datetime' || name === 'smalldatetime' || name === 'datetime2' ? plain('datetime') : null;
    case 'sqlite': {
      // Kiểu khai báo tự do: bỏ phần độ dài/độ chính xác `(...)`; `time`, `text`, rỗng không hỗ trợ (Q59).
      const base = name.split('(')[0].trim();
      if (base === 'date') return plain('date');
      return base === 'datetime' || base === 'timestamp' ? plain('datetime') : null;
    }
    default:
      return null;
  }
}

/** Mongo hiện và chọn Date theo UTC như ô (Q63=A), ghi lại có `Z`. */
export const MONGO_DATE_TARGET: DateTimeTarget = { kind: 'datetime', sep: 'T', tail: '.000Z', utc: true };

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?(\.\d+)?([+-]\d{2}(?::?\d{2}){0,2})?$/;
const DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:([ T])(\d{2}):(\d{2})(?::(\d{2}))?(\.\d+)?(Z| ?[+-]\d{2}(?::?\d{2}){0,2})?)?$/;

/** Năm 1000–9999 và ngày tồn tại thật (không có 31/02). */
const isValidDate = (y: string, m: string, d: string) => {
  const year = Number(y);
  if (year < 1000) return false;
  const ms = Date.UTC(year, Number(m) - 1, Number(d));
  const check = new Date(ms);
  return check.getUTCFullYear() === year && check.getUTCMonth() === Number(m) - 1 && check.getUTCDate() === Number(d);
};

const isValidTime = (h: string, mi: string, s: string) => Number(h) <= 23 && Number(mi) <= 59 && Number(s) <= 59;

/** Đọc chuỗi ô theo `kind`; `null` khi không đọc được (hộp xử lý như ô NULL). Không dùng `Date.parse` để không đổi múi giờ. */
export function parseDateTime(text: string, kind: DateTimeKind): DateTimeParts | null {
  if (kind === 'date') {
    const m = DATE_RE.exec(text);
    return m && isValidDate(m[1], m[2], m[3]) ? { date: text, time: '', sep: ' ', tail: '' } : null;
  }
  if (kind === 'time') {
    const m = TIME_RE.exec(text);
    const s = m?.[3] ?? '00';
    if (!m || !isValidTime(m[1], m[2], s)) return null;
    return { date: '', time: `${m[1]}:${m[2]}:${s}`, sep: ' ', tail: (m[4] ?? '') + (m[5] ?? '') };
  }
  const m = DATETIME_RE.exec(text);
  if (!m || !isValidDate(m[1], m[2], m[3])) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  // Không có phần giờ: giờ 00:00:00, sep/tail mặc định.
  if (m[5] === undefined) return { date, time: '00:00:00', sep: ' ', tail: '' };
  const s = m[7] ?? '00';
  if (!isValidTime(m[5], m[6], s)) return null;
  return { date, time: `${m[5]}:${m[6]}:${s}`, sep: m[4] as ' ' | 'T', tail: (m[8] ?? '') + (m[9] ?? '') };
}

export function formatDateTime(parts: DateTimeParts, kind: DateTimeKind): string {
  if (kind === 'date') return parts.date;
  if (kind === 'time') return parts.time + parts.tail;
  return parts.date + parts.sep + parts.time + parts.tail;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

/** Ngày/giờ của `now` (UTC khi `target.utc`, giờ máy khi không) cùng `sep`/`tail` mặc định của `target`. */
export function nowParts(target: DateTimeTarget, now: Date = new Date()): DateTimeParts {
  const u = target.utc;
  const year = u ? now.getUTCFullYear() : now.getFullYear();
  const month = (u ? now.getUTCMonth() : now.getMonth()) + 1;
  const day = u ? now.getUTCDate() : now.getDate();
  const h = u ? now.getUTCHours() : now.getHours();
  const mi = u ? now.getUTCMinutes() : now.getMinutes();
  const s = u ? now.getUTCSeconds() : now.getSeconds();
  return {
    date: `${pad(year, 4)}-${pad(month)}-${pad(day)}`,
    time: `${pad(h)}:${pad(mi)}:${pad(s)}`,
    sep: target.sep,
    tail: target.tail,
  };
}
