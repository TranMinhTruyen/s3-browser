import { describe, expect, it } from 'vitest';
import {
  ADD_TYPES,
  type BsonType,
  bsonType,
  displayValue,
  EDITABLE,
  formatRelaxed,
  getAt,
  NO_VALUE_TYPES,
  parseInput,
  removeAt,
  sameValue,
  setAt,
} from '@/components/display/mongoView/mongoValue';

const summary = { document: (n: number) => `D${n}`, array: (n: number) => `A${n}` };
const OID = '507f1f77bcf86cd799439011';

describe('constants', () => {
  it('lists the editable and add-field types', () => {
    expect([...EDITABLE]).toEqual(['String', 'Int32', 'Int64', 'Double', 'Decimal128', 'Boolean', 'Date', 'ObjectId']);
    expect(ADD_TYPES).toHaveLength(11);
    expect([...NO_VALUE_TYPES]).toEqual(['Null', 'Document', 'Array']);
  });
});

describe('bsonType', () => {
  it.each<[string, unknown, BsonType]>([
    ['string', 'x', 'String'],
    ['boolean', false, 'Boolean'],
    ['null', null, 'Null'],
    ['undefined', undefined, 'Null'],
    ['array', [1], 'Array'],
    ['empty document', {}, 'Document'],
    ['document with 2 keys', { a: 1, b: 2 }, 'Document'],
    ['document with an unknown single key', { a: 1 }, 'Document'],
    ['$numberInt', { $numberInt: '1' }, 'Int32'],
    ['$numberLong', { $numberLong: '1' }, 'Int64'],
    ['$numberDouble', { $numberDouble: '1.5' }, 'Double'],
    ['$numberDecimal', { $numberDecimal: '1.5' }, 'Decimal128'],
    ['$oid', { $oid: OID }, 'ObjectId'],
    ['$date', { $date: '2020-01-01T00:00:00Z' }, 'Date'],
    ['$binary', { $binary: { base64: 'AA==', subType: '00' } }, 'Binary'],
    ['$timestamp', { $timestamp: { t: 1, i: 1 } }, 'Timestamp'],
    ['$regularExpression', { $regularExpression: { pattern: 'a', options: '' } }, 'Regex'],
    ['$code', { $code: 'f()' }, 'Code'],
    ['$code with $scope', { $code: 'f()', $scope: {} }, 'Code'],
    ['two keys with $code only', { $code: 'f()', other: 1 }, 'Document'],
    ['two keys with $scope only', { $scope: {}, other: 1 }, 'Document'],
    ['$symbol', { $symbol: 's' }, 'Symbol'],
    ['$minKey', { $minKey: 1 }, 'MinKey'],
    ['$maxKey', { $maxKey: 1 }, 'MaxKey'],
    ['$undefined', { $undefined: true }, 'Undefined'],
    ['$dbPointer', { $dbPointer: {} }, 'DBPointer'],
    ['bare float', 1.5, 'Double'],
    ['bare small int', 5, 'Int32'],
    ['bare int at int32 max', 2 ** 31 - 1, 'Int32'],
    ['bare int past int32 max', 2 ** 31, 'Int64'],
    ['bare int below int32 min', -(2 ** 31) - 1, 'Int64'],
    ['bare int at int32 min', -(2 ** 31), 'Int32'],
    ['unsupported primitive', 10n, 'Null'],
  ])('%s', (_n, value, type) => {
    expect(bsonType(value)).toBe(type);
  });
});

describe('displayValue', () => {
  it.each<[string, unknown, string | null]>([
    ['string', 'abc', 'abc'],
    ['boolean', true, 'true'],
    ['null', null, null],
    ['Int32', { $numberInt: '42' }, '42'],
    ['Int64', { $numberLong: '9007199254740993' }, '9007199254740993'],
    ['Double', { $numberDouble: '1.5' }, '1.5'],
    ['Decimal128', { $numberDecimal: '1.50' }, '1.50'],
    ['bare number', 7, '7'],
    ['ObjectId', { $oid: OID }, OID],
    ['Date in ISO range (canonical long)', { $date: { $numberLong: '0' } }, '1970-01-01T00:00:00.000Z'],
    ['Date from ISO string', { $date: '2020-01-01T00:00:00Z' }, '2020-01-01T00:00:00.000Z'],
    ['Date from bare number', { $date: 86400000 }, '1970-01-02T00:00:00.000Z'],
    ['Date before 1970', { $date: { $numberLong: '-1' } }, '-1'],
    ['Date after year 9999', { $date: { $numberLong: '253402300800000' } }, '253402300800000'],
    ['Date unreadable string', { $date: 'nope' }, '{"$date":"nope"}'],
    ['Date of other type', { $date: true }, '{"$date":true}'],
    ['Date with non numeric long', { $date: { $numberLong: 'x' } }, '{"$date":{"$numberLong":"x"}}'],
    ['Document', { a: 1, b: 2 }, 'D2'],
    ['Array', [1, 2, 3], 'A3'],
    ['Binary', { $binary: { base64: 'AA==' } }, '{"$binary":{"base64":"AA=="}}'],
  ])('%s', (_n, value, expected) => {
    expect(displayValue(value, summary)).toBe(expected);
  });
});

describe('formatRelaxed', () => {
  it.each<[string, string, string]>([
    ['Int32 in a tag becomes a bare number', '{"a":{"$numberInt":"5"}}', '{\n  "a": 5\n}'],
    ['Int64 keeps every digit', '{"a":{"$numberLong":"9007199254740993"}}', '{\n  "a": 9007199254740993\n}'],
    ['Double becomes a bare number', '{"a":{"$numberDouble":"1.5"}}', '{\n  "a": 1.5\n}'],
    ['NaN keeps its tag', '{"a":{"$numberDouble":"NaN"}}', '{\n  "a": {\n    "$numberDouble": "NaN"\n  }\n}'],
    ['non digit Int32 keeps its tag', '{"a":{"$numberInt":"x"}}', '{\n  "a": {\n    "$numberInt": "x"\n  }\n}'],
    ['non string Int32 keeps its tag', '{"a":{"$numberInt":5}}', '{\n  "a": {\n    "$numberInt": 5\n  }\n}'],
    [
      'Date in range becomes ISO',
      '{"d":{"$date":{"$numberLong":"0"}}}',
      '{\n  "d": {\n    "$date": "1970-01-01T00:00:00.000Z"\n  }\n}',
    ],
    [
      'Date from an ISO string stays ISO',
      '{"d":{"$date":"2020-01-01T00:00:00Z"}}',
      '{\n  "d": {\n    "$date": "2020-01-01T00:00:00.000Z"\n  }\n}',
    ],
    [
      'Date out of range prints its milliseconds',
      '{"d":{"$date":{"$numberLong":"-1"}}}',
      '{\n  "d": {\n    "$date": -1\n  }\n}',
    ],
    [
      'plain document without tags is indented',
      '{"a":1,"b":{"c":[1,2]}}',
      '{\n  "a": 1,\n  "b": {\n    "c": [\n      1,\n      2\n    ]\n  }\n}',
    ],
    ['empty array', '[]', '[]'],
    ['empty document', '{}', '{}'],
    ['scalar', '"x"', '"x"'],
    ['null', 'null', 'null'],
    ['not JSON', 'not { json', 'not { json'],
  ])('%s', (_n, raw, expected) => {
    expect(formatRelaxed(raw)).toBe(expected);
  });
});

describe('parseInput', () => {
  it.each<[string, string, BsonType, unknown]>([
    ['String keeps spaces', '  hi ', 'String', '  hi '],
    ['String empty', '', 'String', ''],
    ['Int32 max', '2147483647', 'Int32', { $numberInt: '2147483647' }],
    ['Int32 over max', '2147483648', 'Int32', undefined],
    ['Int32 min', '-2147483648', 'Int32', { $numberInt: '-2147483648' }],
    ['Int32 under min', '-2147483649', 'Int32', undefined],
    ['Int32 trims and drops plus', ' +5 ', 'Int32', { $numberInt: '5' }],
    ['Int32 not a number', 'abc', 'Int32', undefined],
    ['Int32 float', '1.5', 'Int32', undefined],
    ['Int64 max', '9223372036854775807', 'Int64', { $numberLong: '9223372036854775807' }],
    ['Int64 over max', '9223372036854775808', 'Int64', undefined],
    ['Int64 min', '-9223372036854775808', 'Int64', { $numberLong: '-9223372036854775808' }],
    ['Int64 under min', '-9223372036854775809', 'Int64', undefined],
    ['Double integer gets .0', '1', 'Double', { $numberDouble: '1.0' }],
    ['Double fraction', '1.5', 'Double', { $numberDouble: '1.5' }],
    ['Double exponent', '1e21', 'Double', { $numberDouble: '1e+21' }],
    ['Double NaN', 'NaN', 'Double', { $numberDouble: 'NaN' }],
    ['Double Infinity', 'Infinity', 'Double', { $numberDouble: 'Infinity' }],
    ['Double -Infinity', '-Infinity', 'Double', { $numberDouble: '-Infinity' }],
    ['Double garbage', 'abc', 'Double', undefined],
    ['Double overflow', '1e999', 'Double', undefined],
    ['Decimal128 ok', '1.50', 'Decimal128', { $numberDecimal: '1.50' }],
    ['Decimal128 garbage', 'x', 'Decimal128', undefined],
    ['Boolean TRUE', 'TRUE', 'Boolean', true],
    ['Boolean false', ' false ', 'Boolean', false],
    ['Boolean garbage', 'yes', 'Boolean', undefined],
    ['Date ISO', '1970-01-01T00:00:00.000Z', 'Date', { $date: { $numberLong: '0' } }],
    ['Date garbage', 'nope', 'Date', undefined],
    ['ObjectId lowercases', OID.toUpperCase(), 'ObjectId', { $oid: OID }],
    ['ObjectId 23 hex', OID.slice(1), 'ObjectId', undefined],
    ['ObjectId 25 hex', `${OID}0`, 'ObjectId', undefined],
    ['unsupported type', 'x', 'Binary', undefined],
  ])('%s', (_n, text, type, expected) => {
    expect(parseInput(text, type)).toEqual(expected);
  });
});

describe('getAt', () => {
  const doc = { a: { b: [{ c: 1 }, 2] }, 'x.y': 3, n: null };

  it.each<[string, string[], unknown]>([
    ['empty path is the value itself', [], doc],
    ['nested key', ['a', 'b', '0', 'c'], 1],
    ['array index', ['a', 'b', '1'], 2],
    ['key containing a dot', ['x.y'], 3],
    ['missing key', ['zzz'], undefined],
    ['inherited key is not read', ['toString'], undefined],
    ['non numeric array index', ['a', 'b', 'x'], undefined],
    ['index out of range', ['a', 'b', '9'], undefined],
    ['through a scalar', ['x.y', 'z'], undefined],
    ['through null', ['n', 'z'], undefined],
  ])('%s', (_n, path, expected) => {
    expect(getAt(doc, path)).toEqual(expected);
  });
});

describe('setAt', () => {
  it('replaces the root for an empty path', () => {
    expect(setAt({ a: 1 }, [], 5)).toBe(5);
  });

  it('keeps key order, appends new keys and does not mutate the source', () => {
    const doc = { a: 1, b: 2 };
    const next = setAt(doc, ['a'], 9);
    expect(Object.keys(next as object)).toEqual(['a', 'b']);
    expect(next).toEqual({ a: 9, b: 2 });
    expect(doc).toEqual({ a: 1, b: 2 });
    expect(Object.keys(setAt(doc, ['c'], 3) as object)).toEqual(['a', 'b', 'c']);
  });

  it('creates missing intermediate documents, also over a scalar', () => {
    expect(setAt({}, ['a', 'b'], 1)).toEqual({ a: { b: 1 } });
    expect(setAt({ a: 5 }, ['a', 'b'], 1)).toEqual({ a: { b: 1 } });
    expect(setAt(undefined, ['a'], 1)).toEqual({ a: 1 });
  });

  it('sets inside arrays without mutating them', () => {
    const doc = { l: [1, { x: 1 }] };
    const next = setAt(doc, ['l', '1', 'x'], 2);
    expect(next).toEqual({ l: [1, { x: 2 }] });
    expect(doc.l[1]).toEqual({ x: 1 });
  });
});

describe('removeAt', () => {
  it('returns the document for an empty path', () => {
    const doc = { a: 1 };
    expect(removeAt(doc, [])).toBe(doc);
  });

  it('removes a key and keeps the order of the others', () => {
    const doc = { a: 1, b: 2, c: 3 };
    const next = removeAt(doc, ['b']);
    expect(Object.keys(next as object)).toEqual(['a', 'c']);
    expect(doc).toEqual({ a: 1, b: 2, c: 3 });
  });

  it.each<[string, unknown, string[]]>([
    ['missing key', { a: 1 }, ['z']],
    ['parent is a scalar', 5, ['z']],
    ['parent is an array', [1, 2], ['0']],
    ['missing nested parent', { a: 1 }, ['z', 'b']],
    ['nested key that is absent', { a: { b: 1 } }, ['a', 'z']],
    ['array child without the key', { l: [{ x: 1 }] }, ['l', '0', 'z']],
    ['through a scalar', { a: 1 }, ['a', 'b']],
  ])('returns the same document for %s', (_n, doc, path) => {
    expect(removeAt(doc, path)).toBe(doc);
  });

  it('removes inside nested documents and through arrays', () => {
    const doc = { a: { b: 1, c: 2 }, l: [{ x: 1, y: 2 }, 5] };
    expect(removeAt(doc, ['a', 'b'])).toEqual({ a: { c: 2 }, l: [{ x: 1, y: 2 }, 5] });
    const next = removeAt(doc, ['l', '0', 'x']);
    expect(next).toEqual({ a: { b: 1, c: 2 }, l: [{ y: 2 }, 5] });
    expect(doc.l[0]).toEqual({ x: 1, y: 2 });
  });
});

describe('sameValue', () => {
  it('compares by serialized value', () => {
    expect(sameValue({ a: 1 }, { a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameValue(undefined, undefined)).toBe(true);
    expect(sameValue(undefined, null)).toBe(false);
  });
});
