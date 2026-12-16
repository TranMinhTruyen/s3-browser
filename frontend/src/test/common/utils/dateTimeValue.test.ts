import { describe, expect, it } from 'vitest';
import {
  type DateTimeKind,
  formatDateTime,
  MONGO_DATE_TARGET,
  nowParts,
  parseDateTime,
  sqlDateTimeTarget,
} from '@/common/utils/dateTimeValue';

const plain = (kind: DateTimeKind) => ({ kind, sep: ' ', tail: '', utc: false });
const offset = (kind: DateTimeKind, tail: string) => ({ kind, sep: ' ', tail, utc: true });

describe('sqlDateTimeTarget', () => {
  it.each([
    ['postgres', 'date', plain('date')],
    ['postgres', 'time', plain('time')],
    ['postgres', 'timetz', offset('time', '+00')],
    ['postgres', 'timestamp', plain('datetime')],
    ['postgres', 'timestamptz', offset('datetime', '+00')],
    ['postgres', ' TimestampTZ ', offset('datetime', '+00')],
    ['postgres', 'text', null],
    ['mysql', 'date', plain('date')],
    ['mysql', 'time', plain('time')],
    ['mysql', 'datetime', plain('datetime')],
    ['mysql', 'timestamp', plain('datetime')],
    ['mysql', 'year', null],
    ['mariadb', 'DATETIME', plain('datetime')],
    ['mariadb', 'date', plain('date')],
    ['sqlserver', 'date', plain('date')],
    ['sqlserver', 'time', plain('time')],
    ['sqlserver', 'datetimeoffset', offset('datetime', ' +00:00')],
    ['sqlserver', 'datetime', plain('datetime')],
    ['sqlserver', 'smalldatetime', plain('datetime')],
    ['sqlserver', 'datetime2', plain('datetime')],
    ['sqlserver', 'nvarchar', null],
    ['sqlite', 'DATE', plain('date')],
    ['sqlite', 'DATETIME', plain('datetime')],
    ['sqlite', 'timestamp', plain('datetime')],
    ['sqlite', 'DATETIME(6)', plain('datetime')],
    ['sqlite', 'date (10)', plain('date')],
    ['sqlite', 'time', null],
    ['sqlite', 'text', null],
    ['sqlite', '', null],
    ['mongodb', 'date', null],
    ['', 'date', null],
  ] as const)('%s / "%s"', (provider, type, expected) => {
    expect(sqlDateTimeTarget(provider, type)).toEqual(expected);
  });
});

describe('MONGO_DATE_TARGET', () => {
  it('is a UTC datetime written as ISO with Z', () => {
    expect(MONGO_DATE_TARGET).toEqual({ kind: 'datetime', sep: 'T', tail: '.000Z', utc: true });
  });
});

describe('parseDateTime', () => {
  it.each([
    ['date', '2024-01-02', { date: '2024-01-02', time: '', sep: ' ', tail: '' }],
    ['time', '03:04:05', { date: '', time: '03:04:05', sep: ' ', tail: '' }],
    ['time', '03:04', { date: '', time: '03:04:00', sep: ' ', tail: '' }],
    ['time', '03:04:05.123456+07', { date: '', time: '03:04:05', sep: ' ', tail: '.123456+07' }],
    ['time', '03:04:05-0530', { date: '', time: '03:04:05', sep: ' ', tail: '-0530' }],
    ['time', '03:04:05.5', { date: '', time: '03:04:05', sep: ' ', tail: '.5' }],
    ['datetime', '2024-01-02', { date: '2024-01-02', time: '00:00:00', sep: ' ', tail: '' }],
    ['datetime', '2024-01-02 03:04:05', { date: '2024-01-02', time: '03:04:05', sep: ' ', tail: '' }],
    ['datetime', '2024-01-02 03:04', { date: '2024-01-02', time: '03:04:00', sep: ' ', tail: '' }],
    ['datetime', '2024-01-02 03:04:05.5', { date: '2024-01-02', time: '03:04:05', sep: ' ', tail: '.5' }],
    ['datetime', '2024-01-02T03:04:05.678Z', { date: '2024-01-02', time: '03:04:05', sep: 'T', tail: '.678Z' }],
    ['datetime', '2024-01-02 03:04:05 +00:00', { date: '2024-01-02', time: '03:04:05', sep: ' ', tail: ' +00:00' }],
    ['datetime', '2024-01-02 03:04:05+07', { date: '2024-01-02', time: '03:04:05', sep: ' ', tail: '+07' }],
    ['datetime', '2024-02-29 23:59:59', { date: '2024-02-29', time: '23:59:59', sep: ' ', tail: '' }],
  ] as const)('%s reads "%s"', (kind, text, expected) => {
    expect(parseDateTime(text, kind)).toEqual(expected);
  });

  it.each([
    ['date', ''],
    ['date', 'infinity'],
    ['date', '0000-00-00'],
    ['date', '0999-01-01'],
    ['date', '2023-02-29'],
    ['date', '2024-13-01'],
    ['date', '2024-01-02 03:04:05'],
    ['date', '2024-01-32'],
    ['time', '-12:00:00'],
    ['time', '838:59:59'],
    ['time', '24:00:00'],
    ['time', '03:60:00'],
    ['time', '03:04:60'],
    ['time', 'not-a-date'],
    ['datetime', '1704164645'],
    ['datetime', 'not-a-date'],
    ['datetime', ''],
    ['datetime', '2024-01-02 BC'],
    ['datetime', '0000-00-00 00:00:00'],
    ['datetime', '2024-02-31 03:04:05'],
    ['datetime', '2024-01-02 24:04:05'],
    ['datetime', '2024-01-02 03:60:05'],
    ['datetime', '2024-01-02 03:04:60'],
  ] as const)('%s rejects "%s"', (kind, text) => {
    expect(parseDateTime(text, kind)).toBeNull();
  });
});

describe('formatDateTime', () => {
  const parts = { date: '2024-01-09', time: '03:04:05', sep: 'T', tail: '.5Z' } as const;

  it.each([
    ['date', '2024-01-09'],
    ['time', '03:04:05.5Z'],
    ['datetime', '2024-01-09T03:04:05.5Z'],
  ] as const)('formats %s', (kind, expected) => {
    expect(formatDateTime(parts, kind)).toBe(expected);
  });

  it('round-trips a parsed value unchanged', () => {
    const text = '2024-01-02 03:04:05.5 +07:00';
    expect(formatDateTime(parseDateTime(text, 'datetime')!, 'datetime')).toBe(text);
  });
});

describe('nowParts', () => {
  // 2024-01-02T03:04:05Z đặt bằng giờ máy để kết quả giờ máy xác định được ở mọi múi giờ.
  const local = new Date(2024, 0, 2, 3, 4, 5);
  const utc = new Date(Date.UTC(2024, 11, 31, 23, 59, 8));

  it('uses local time with the target sep/tail when not utc', () => {
    expect(nowParts({ kind: 'datetime', sep: ' ', tail: '', utc: false }, local)).toEqual({
      date: '2024-01-02',
      time: '03:04:05',
      sep: ' ',
      tail: '',
    });
  });

  it('uses UTC time with the target sep/tail when utc', () => {
    expect(nowParts(MONGO_DATE_TARGET, utc)).toEqual({
      date: '2024-12-31',
      time: '23:59:08',
      sep: 'T',
      tail: '.000Z',
    });
  });

  it('pads the year to 4 digits', () => {
    expect(nowParts(MONGO_DATE_TARGET, new Date(Date.UTC(1000, 0, 1))).date).toBe('1000-01-01');
  });

  it('defaults to the current time', () => {
    const before = Date.now();
    const { date } = nowParts({ kind: 'date', sep: ' ', tail: '', utc: true });
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Date.parse(`${date}T00:00:00Z`)).toBeLessThanOrEqual(before + 86_400_000);
  });
});
