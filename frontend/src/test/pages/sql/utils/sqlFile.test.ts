import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILE_NAME,
  fileNameOf,
  isTabUnsaved,
  MAX_LISTED_FILES,
  MAX_SQL_TABS,
  normalizePath,
  REOPEN_ENCODINGS,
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
  it('exposes the agreed limits and default name', () => {
    expect(DEFAULT_FILE_NAME).toBe('query.sql');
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
