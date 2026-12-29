import type { Provider } from '@/pages/sql/stores/dbProfileStore';

/** File query đang gắn với một tab SQL. */
export type SqlTabFile = {
  path: string;
  encoding: string;
  bom: boolean;
  eol: 'lf' | 'crlf';
  /** Dấu thời gian của file lúc đọc/lưu gần nhất, dùng để phát hiện file bị sửa ngoài app. */
  stamp: string;
  /** Nội dung tab đã khác file trên đĩa. */
  dirty: boolean;
};

/** Nhóm file query ở hộp thoại Open/Save as; khớp `groupOf` của Go submodule_sql_file_mng.go. */
export type FileGroup = 'sql' | 'mongodb' | 'redis';

/** Nhóm file theo provider của profile gắn với tab; chưa gắn profile hoặc SQL thì `sql`. */
export const fileGroupOf = (provider: Provider | null | undefined): FileGroup =>
  provider === 'mongodb' || provider === 'redis' ? provider : 'sql';

/** Tên mặc định ở hộp thoại lưu của tab nháp. */
export const defaultFileName = (group: FileGroup): string =>
  group === 'mongodb' ? 'query.js' : group === 'redis' ? 'query.redis' : 'query.sql';
/** Số tab SQL tối đa, khớp `maxTabs` của Go submodule_tab_mng.go. */
export const MAX_SQL_TABS = 100;
/** Id của tab cố định Objects, cũng là `tabId` cho kết nối backend của nó. */
export const OBJECTS_TAB_ID = 'objects';
/** Số tên file tối đa liệt kê trong toast file không còn tồn tại. */
export const MAX_LISTED_FILES = 5;
/** Số file tối đa được nhớ encoding; khớp `maxFileEncodings` của Go submodule_tab_mng.go. */
export const MAX_FILE_ENCODINGS = 200;

/** Chuỗi chỉ gồm ký tự ASCII (mã ≤ 0x7f). Dùng vòng lặp thay regex để source không chứa ký tự điều khiển. */
const isAscii = (text: string) => {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x7f) return false;
  return true;
};

/**
 * Encoding hiển thị cho file vừa đọc: file chỉ có ASCII được dò ra UTF-8 dù đã lưu bằng encoding khác
 * (byte giống hệt), nên dùng encoding đã nhớ. UTF-16 luôn có BOM nên không cần nhớ.
 */
export const resolveEncoding = (
  read: { encoding: string; bom: boolean; content: string },
  remembered: string | undefined
): string =>
  remembered && !remembered.startsWith('UTF-16') && read.encoding === 'UTF-8' && !read.bom && isAscii(read.content)
    ? remembered
    : read.encoding;

/** Các encoding của menu "Mở lại với encoding". */
export const REOPEN_ENCODINGS = [
  'UTF-8',
  'UTF-16LE',
  'UTF-16BE',
  'Shift_JIS',
  'EUC-JP',
  'GBK',
  'Big5',
  'windows-1252',
  'windows-1258',
] as const;

/** Chuẩn hoá đường dẫn Windows để so sánh (không phân biệt hoa thường và kiểu gạch chéo). */
export const normalizePath = (path: string) => path.replaceAll('/', '\\').toLowerCase();

export const fileNameOf = (path: string) => path.slice(Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/')) + 1);

/**
 * Tab có nội dung chưa lưu không: tab bảng không tính; tab file theo `file.dirty`;
 * tab nháp khi có ít nhất một ký tự không phải khoảng trắng.
 */
export function isTabUnsaved(tab: { table?: unknown; file?: SqlTabFile } | undefined, query: string | undefined) {
  if (!tab || tab.table) return false;
  if (tab.file) return tab.file.dirty;
  return /\S/.test(query ?? '');
}
