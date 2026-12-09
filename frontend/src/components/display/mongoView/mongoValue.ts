/** Giá trị document MongoDB dạng canonical Extended JSON (kết quả `JSON.parse` chuỗi từ backend, xem plan.md §4.1.6). */
export type MongoValue = unknown;
/** Đường dẫn tới một giá trị: khoá của Document, chỉ số mảng dạng chuỗi (`'0'`). */
export type MongoPath = readonly string[];

export type BsonType =
  | 'String'
  | 'Int32'
  | 'Int64'
  | 'Double'
  | 'Decimal128'
  | 'Boolean'
  | 'Null'
  | 'ObjectId'
  | 'Date'
  | 'Document'
  | 'Array'
  | 'Binary'
  | 'Timestamp'
  | 'Regex'
  | 'Code'
  | 'Symbol'
  | 'MinKey'
  | 'MaxKey'
  | 'Undefined'
  | 'DBPointer';

export type MongoEditError =
  | { kind: 'value'; value: string; type: BsonType }
  | { kind: 'name' }
  | { kind: 'exists'; name: string };

type Summary = { document: (count: number) => string; array: (count: number) => string };

const TAGS = new Map<string, BsonType>([
  ['$numberInt', 'Int32'],
  ['$numberLong', 'Int64'],
  ['$numberDouble', 'Double'],
  ['$numberDecimal', 'Decimal128'],
  ['$oid', 'ObjectId'],
  ['$date', 'Date'],
  ['$binary', 'Binary'],
  ['$timestamp', 'Timestamp'],
  ['$regularExpression', 'Regex'],
  ['$code', 'Code'],
  ['$symbol', 'Symbol'],
  ['$minKey', 'MinKey'],
  ['$maxKey', 'MaxKey'],
  ['$undefined', 'Undefined'],
  ['$dbPointer', 'DBPointer'],
]);

/** Kiểu cho phép sửa ở ô lá (Q36=A). */
export const EDITABLE: ReadonlySet<BsonType> = new Set<BsonType>([
  'String',
  'Int32',
  'Int64',
  'Double',
  'Decimal128',
  'Boolean',
  'Date',
  'ObjectId',
]);

/** Kiểu chọn được khi thêm field (Q41=B), theo thứ tự hiện trong Select. */
export const ADD_TYPES: readonly BsonType[] = [
  'String',
  'Int32',
  'Int64',
  'Double',
  'Decimal128',
  'Boolean',
  'Date',
  'ObjectId',
  'Null',
  'Document',
  'Array',
];

/** Kiểu thêm field không cần nhập giá trị. */
export const NO_VALUE_TYPES: ReadonlySet<BsonType> = new Set<BsonType>(['Null', 'Document', 'Array']);

const INT32_MIN = -(2n ** 31n);
const INT32_MAX = 2n ** 31n - 1n;
const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;
const INTEGER = /^[+-]?\d+$/;
const DIGITS = /^-?\d+$/;
const FLOAT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;
const INDEX = /^\d+$/;
/** Ngày hợp lệ của `Date.toISOString` giới hạn ở năm 9999. */
const MAX_ISO_MS = 253402300799999;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Kiểu BSON của một giá trị đã parse. */
export function bsonType(v: MongoValue): BsonType {
  if (typeof v === 'string') return 'String';
  if (typeof v === 'boolean') return 'Boolean';
  if (v === null || v === undefined) return 'Null';
  if (Array.isArray(v)) return 'Array';
  if (isObject(v)) {
    // Thẻ canonical là object đúng một khoá (`$code` có thể kèm `$scope`).
    const keys = Object.keys(v);
    if (keys.length === 1) return TAGS.get(keys[0]) ?? 'Document';
    return keys.length === 2 && Object.hasOwn(v, '$code') && Object.hasOwn(v, '$scope') ? 'Code' : 'Document';
  }
  // Dữ liệu không canonical (số trần).
  if (typeof v === 'number') {
    if (!Number.isInteger(v)) return 'Double';
    return v >= -(2 ** 31) && v < 2 ** 31 ? 'Int32' : 'Int64';
  }
  return 'Null';
}

/** Mili giây của giá trị `$date` (canonical, ISO hoặc số); `undefined` khi không đọc được. */
function dateMs(x: unknown): number | undefined {
  let ms = Number.NaN;
  if (isObject(x) && typeof x.$numberLong === 'string') ms = Number(x.$numberLong);
  else if (typeof x === 'string') ms = Date.parse(x);
  else if (typeof x === 'number') ms = x;
  return Number.isNaN(ms) ? undefined : ms;
}

const inIsoRange = (ms: number) => ms >= 0 && ms <= MAX_ISO_MS;

/** Chữ hiển thị của một giá trị: `null` là NULL; Document/Array dùng `summary`. */
export function displayValue(v: MongoValue, summary: Summary): string | null {
  const type = bsonType(v);
  switch (type) {
    case 'String':
      return v as string;
    case 'Boolean':
      return String(v);
    case 'Null':
      return null;
    case 'Int32':
    case 'Int64':
    case 'Decimal128':
    case 'Double':
      return isObject(v) ? String(v[Object.keys(v)[0]]) : String(v);
    case 'ObjectId':
      return String((v as Record<string, unknown>).$oid);
    case 'Date': {
      const ms = dateMs((v as Record<string, unknown>).$date);
      if (ms === undefined) return JSON.stringify(v);
      return inIsoRange(ms) ? new Date(ms).toISOString() : String(ms);
    }
    case 'Document':
      return summary.document(Object.keys(v as object).length);
    case 'Array':
      return summary.array((v as unknown[]).length);
    default:
      return JSON.stringify(v);
  }
}

/** Chuỗi JSON thụt lề cho chế độ JSON: số trong thẻ in nguyên chữ số, ngày trong khoảng in ISO. */
function print(v: unknown, pad: string): string {
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    const inner = `${pad}  `;
    return `[\n${v.map(x => `${inner}${print(x, inner)}`).join(',\n')}\n${pad}]`;
  }
  if (!isObject(v)) return JSON.stringify(v);
  const keys = Object.keys(v);
  if (keys.length === 1) {
    const [key] = keys;
    const x = v[key];
    if ((key === '$numberInt' || key === '$numberLong') && typeof x === 'string' && DIGITS.test(x)) return x;
    if (key === '$numberDouble' && typeof x === 'string' && FLOAT.test(x)) return x;
    if (key === '$date') {
      const ms = dateMs(x);
      if (ms !== undefined && inIsoRange(ms)) {
        return `{\n${pad}  "$date": ${JSON.stringify(new Date(ms).toISOString())}\n${pad}}`;
      }
    }
  }
  if (keys.length === 0) return '{}';
  const inner = `${pad}  `;
  return `{\n${keys.map(k => `${inner}${JSON.stringify(k)}: ${print(v[k], inner)}`).join(',\n')}\n${pad}}`;
}

/** JSON thụt lề 2 khoảng trắng; chuỗi không phải JSON hợp lệ giữ nguyên. */
export function formatRelaxed(raw: string): string {
  try {
    return print(JSON.parse(raw), '');
  } catch {
    return raw;
  }
}

/** Giá trị canonical từ chữ người dùng nhập theo `type`; `undefined` khi sai định dạng. */
export function parseInput(text: string, type: BsonType): MongoValue | undefined {
  const t = text.trim();
  switch (type) {
    case 'String':
      return text;
    case 'Int32':
    case 'Int64': {
      if (!INTEGER.test(t)) return undefined;
      const n = BigInt(t);
      const ok = type === 'Int32' ? n >= INT32_MIN && n <= INT32_MAX : n >= INT64_MIN && n <= INT64_MAX;
      return ok ? { [type === 'Int32' ? '$numberInt' : '$numberLong']: n.toString() } : undefined;
    }
    case 'Double': {
      if (t === 'NaN' || t === 'Infinity' || t === '-Infinity') return { $numberDouble: t };
      if (!FLOAT.test(t) || !Number.isFinite(Number(t))) return undefined;
      const s = String(Number(t));
      return { $numberDouble: /^-?\d+$/.test(s) ? `${s}.0` : s };
    }
    case 'Decimal128':
      return FLOAT.test(t) ? { $numberDecimal: t } : undefined;
    case 'Boolean': {
      const lower = t.toLowerCase();
      return lower === 'true' ? true : lower === 'false' ? false : undefined;
    }
    case 'Date': {
      const ms = Date.parse(t);
      return Number.isNaN(ms) ? undefined : { $date: { $numberLong: String(ms) } };
    }
    case 'ObjectId':
      return OBJECT_ID.test(t) ? { $oid: t.toLowerCase() } : undefined;
    default:
      return undefined;
  }
}

/** Giá trị tại `path`; thiếu thì `undefined`. */
export function getAt(v: MongoValue, path: MongoPath): MongoValue | undefined {
  let cur = v;
  for (const seg of path) {
    if (Array.isArray(cur)) cur = INDEX.test(seg) ? cur[Number(seg)] : undefined;
    else if (isObject(cur)) cur = Object.hasOwn(cur, seg) ? cur[seg] : undefined;
    else return undefined;
  }
  return cur;
}

/** Bản sao của `doc` với `value` đặt tại `path` (giữ vị trí khoá cũ, khoá mới nối cuối). */
export function setAt(doc: MongoValue, path: MongoPath, value: MongoValue): MongoValue {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  if (Array.isArray(doc)) {
    const copy = doc.slice();
    copy[Number(head)] = setAt(copy[Number(head)], rest, value);
    return copy;
  }
  const base = isObject(doc) ? doc : {};
  return { ...base, [head]: setAt(base[head], rest, value) };
}

/** Bản sao của `doc` bỏ khoá cuối của `path` khỏi Document cha; không áp dụng được thì trả nguyên `doc`. */
export function removeAt(doc: MongoValue, path: MongoPath): MongoValue {
  if (path.length === 0) return doc;
  const [head, ...rest] = path;
  if (rest.length === 0) {
    if (!isObject(doc) || !Object.hasOwn(doc, head)) return doc;
    return Object.fromEntries(Object.entries(doc).filter(([k]) => k !== head));
  }
  if (Array.isArray(doc)) {
    const child = doc[Number(head)];
    const next = removeAt(child, rest);
    if (next === child) return doc;
    const copy = doc.slice();
    copy[Number(head)] = next;
    return copy;
  }
  if (isObject(doc) && Object.hasOwn(doc, head)) {
    const next = removeAt(doc[head], rest);
    return next === doc[head] ? doc : { ...doc, [head]: next };
  }
  return doc;
}

export const sameValue = (a: MongoValue, b: MongoValue) => JSON.stringify(a) === JSON.stringify(b);
