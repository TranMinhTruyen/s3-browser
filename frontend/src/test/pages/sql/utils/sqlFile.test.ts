import { describe, expect, it } from 'vitest';
import {
  defaultFileName,
  fileGroupOf,
  fileNameOf,
  isTabUnsaved,
  MAX_FILE_ENCODINGS,
  MAX_LISTED_FILES,
  MAX_SQL_TABS,
  normalizePath,
  REOPEN_ENCODINGS,
  resolveEncoding,
  type SqlTabFile,
} from '@/pages/sql/utils/sqlFile';

const file = (dirty: boolean): SqlTabFile => ({
  path: 'C:\\a.sql',
  encoding: 'UTF-8',
  bom: false,
  eol: 'crlf',
  stamp: '1:2',
  dirty,
});

describe('sqlFile constants', () => {
  it('exposes the agreed limits', () => {
    expect(MAX_SQL_TABS).toBe(100);
    expect(MAX_LISTED_FILES).toBe(5);
  });

  it('lists the 9 reopen encodings in order', () => {
    expect([...REOPEN_ENCODINGS]).toEqual([
      'UTF-8',
      'UTF-16LE',
      'UTF-16BE',
      'Shift_JIS',
      'EUC-JP',
      'GBK',
      'Big5',
      'windows-1252',
      'windows-1258',
    ]);
  });
});

describe('fileGroupOf', () => {
  it.each([
    ['mongodb', 'mongodb'],
    ['redis', 'redis'],
    ['postgres', 'sql'],
    ['mysql', 'sql'],
    ['mariadb', 'sql'],
    ['sqlserver', 'sql'],
    ['sqlite', 'sql'],
    [null, 'sql'],
    [undefined, 'sql'],
  ])('%j -> %s', (provider, expected) => {
    expect(fileGroupOf(provider as never)).toBe(expected);
  });
});

describe('defaultFileName', () => {
  it.each([
    ['sql', 'query.sql'],
    ['mongodb', 'query.js'],
    ['redis', 'query.redis'],
  ] as const)('%s -> %s', (group, expected) => {
    expect(defaultFileName(group)).toBe(expected);
  });
});

describe('normalizePath', () => {
  it.each([
    ['C:/A/b.SQL', 'c:\\a\\b.sql'],
    ['C:\\A\\b.sql', 'c:\\a\\b.sql'],
    ['', ''],
  ])('%j -> %j', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });

  it('treats paths that differ only by case and slash kind as equal', () => {
    expect(normalizePath('C:/Dir/A.sql')).toBe(normalizePath('c:\\dir\\a.SQL'));
  });
});

describe('fileNameOf', () => {
  it.each([
    ['C:\\dir\\a.sql', 'a.sql'],
    ['C:/dir/a.sql', 'a.sql'],
    ['C:\\dir/mixed\\b.sql', 'b.sql'],
    ['plain.sql', 'plain.sql'],
    ['C:\\dir\\', ''],
  ])('%j -> %j', (input, expected) => {
    expect(fileNameOf(input)).toBe(expected);
  });
});

describe('isTabUnsaved', () => {
  it.each([
    ['unknown tab', undefined, 'SELECT 1', false],
    ['table tab with a query', { table: { schema: 's', name: 'n' } }, 'SELECT 1', false],
    ['table tab with a dirty file', { table: {}, file: file(true) }, 'x', false],
    ['file tab dirty', { file: file(true) }, '', true],
    ['file tab clean with text', { file: file(false) }, 'SELECT 1', false],
    ['draft empty', {}, '', false],
    ['draft whitespace only', {}, '  \n\t', false],
    ['draft with text', {}, ' x', true],
    ['draft without query', {}, undefined, false],
  ])('%s -> %s', (_name, tab, query, expected) => {
    expect(isTabUnsaved(tab as never, query)).toBe(expected);
  });
});

describe('resolveEncoding', () => {
  const read = (over: Partial<{ encoding: string; bom: boolean; content: string }> = {}) => ({
    encoding: 'UTF-8',
    bom: false,
    content: 'SELECT 1;\r\n',
    ...over,
  });

  it('exposes the remembered-file limit', () => {
    expect(MAX_FILE_ENCODINGS).toBe(200);
  });

  it.each([
    ['ASCII UTF-8 without BOM and a remembered encoding', read(), 'Shift_JIS', 'Shift_JIS'],
    ['empty content', read({ content: '' }), 'GBK', 'GBK'],
    ['no remembered encoding', read(), undefined, 'UTF-8'],
    ['empty remembered encoding', read(), '', 'UTF-8'],
    ['remembered UTF-16LE', read(), 'UTF-16LE', 'UTF-8'],
    ['remembered UTF-16BE', read(), 'UTF-16BE', 'UTF-8'],
    ['detected encoding is not UTF-8', read({ encoding: 'GBK' }), 'Shift_JIS', 'GBK'],
    ['file has a BOM', read({ bom: true }), 'Shift_JIS', 'UTF-8'],
    ['content has a non-ASCII character', read({ content: 'SELECT \u00e9' }), 'Shift_JIS', 'UTF-8'],
    ['content has a character just above 0x7f', read({ content: '\u0080' }), 'Shift_JIS', 'UTF-8'],
    ['content has NUL and tab control characters (still ASCII)', read({ content: '\u0000\t\u007f' }), 'GBK', 'GBK'],
    ['content ends with 0x7f (still ASCII)', read({ content: 'a\u007f' }), 'Shift_JIS', 'Shift_JIS'],
  ])('%s', (_name, input, remembered, expected) => {
    expect(resolveEncoding(input, remembered)).toBe(expected);
  });
});
