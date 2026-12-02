/** File `.sql` đang gắn với một tab SQL. */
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

/** Tên mặc định ở hộp thoại lưu của tab nháp. */
export const DEFAULT_FILE_NAME = 'query.sql';
/** Số tab SQL tối đa, khớp `maxTabs` của Go submodule_tab_mng.go. */
export const MAX_SQL_TABS = 100;
/** Số tên file tối đa liệt kê trong toast file không còn tồn tại. */
export const MAX_LISTED_FILES = 5;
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
