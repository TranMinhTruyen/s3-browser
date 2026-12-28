import { CompletionContext, type CompletionResult, type CompletionSource } from '@codemirror/autocomplete';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { EditorState } from '@codemirror/state';
import { describe, expect, it, vi } from 'vitest';
import { mongoCompletionSource } from '@/pages/sql/utils/editorCompletions';
import { parsedState } from '@/test/_helpers/parsedState';

vi.mock('@codemirror/language', async importOriginal => ({
  ...(await importOriginal<typeof import('@codemirror/language')>()),
  ensureSyntaxTree: vi.fn(),
  forceParsing: vi.fn(),
}));

const COLLECTION_METHODS = [
  'find',
  'findOne',
  'aggregate',
  'countDocuments',
  'estimatedDocumentCount',
  'distinct',
  'insertOne',
  'insertMany',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'drop',
];
const VALUE_FUNCTIONS = ['ObjectId', 'ISODate', 'NumberLong', 'NumberInt', 'Double', 'NumberDecimal', 'UUID'];

/** `doc` có một dấu `|` đánh dấu con trỏ; `explicit` nghĩa là người dùng bấm Ctrl+Space. */
const at = (doc: string, explicit = true) => {
  const pos = doc.indexOf('|');
  const state = parsedState(EditorState.create({ doc: doc.replace('|', ''), extensions: [javascriptLanguage] }));
  const source: CompletionSource = mongoCompletionSource(['users']);
  const result = source(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
  return { result, pos };
};
const labels = (r: CompletionResult | null) => r?.options.map(o => o.label);

describe('mongoCompletionSource: Ctrl+Space (F2)', () => {
  it.each([
    ['empty editor', '|', 0],
    ['`d` typed', 'd|', 1],
    ['`db` typed', 'db|', 2],
    ['start of the second statement', 'db.users.find();\n|', 0],
    ['`d` as the second statement', 'db.users.find();\nd|', 1],
  ])('offers `db` at the statement start: %s', (_n, doc, typed) => {
    const { result, pos } = at(doc);

    expect(labels(result)).toEqual(['db']);
    expect(result?.options[0].type).toBe('variable');
    expect(result?.from).toBe(pos - typed);
  });

  it.each([
    ['after `(`', 'db.users.find(|'],
    ['after `:`', 'db.users.find({ _id: |'],
    ['after `[`', 'db.users.find({ _id: { $in: [|'],
    ['after `,` in an array', 'db.users.find({ _id: { $in: [1, |'],
    ['after `,` between arguments', 'db.users.find({}, |'],
    ['in closed brackets', 'db.users.find({ a: | })'],
    ['right after `,` in an array', 'db.users.find({ a: { $in: [1,|] } })'],
    ['right after `,` between arguments', 'db.users.find({},|)'],
  ])('offers the value functions %s with nothing typed', (_n, doc) => {
    const { result, pos } = at(doc);

    expect(labels(result)).toEqual(VALUE_FUNCTIONS);
    expect(result?.from).toBe(pos);
  });

  it.each([
    ['nothing typed', 'db.foo.|', 0],
    ['prefix matching a method', 'db.foo.fi|', 2],
  ])('offers the collection methods for a collection missing from the metadata: %s', (_n, doc, typed) => {
    const { result, pos } = at(doc);

    expect(labels(result)).toEqual(COLLECTION_METHODS);
    expect(result?.from).toBe(pos - typed);
  });
});

describe('mongoCompletionSource: positions that stay silent (RG-F2-01)', () => {
  it.each([['|'], ['d|'], ['db|'], ['db.users.find(|'], ['db.users.find({ a: |'], ['db.users.find({ a: [|']])(
    'suggests nothing while typing normally at %j',
    doc => {
      expect(at(doc, false).result).toBeNull();
    }
  );

  it.each([
    ['a string', 'db.users.find({ a: "x: |" })'],
    ['a template string', 'db.users.find({ a: `(|` })'],
    ['a line comment', '// db.users.find(|'],
    ['a block comment', '/* |'],
    ['a regular expression', 'db.users.find({ a: /x(|/ })'],
    ['a key position after `{`', 'db.users.find({ |'],
    ['a key position after `,` in an object', 'db.users.find({ a: 1, |'],
    ['a key position right after `,` in an object', 'db.users.find({ a: 1,|'],
    ['a key position right after `,` in a closed object', 'db.users.find({ a: 1,| })'],
    ['a key position right after `,` in a nested object', 'db.users.find({ a: { b: 1,|'],
    ['a word that is not a prefix of `db`', 'x|'],
    ['an argument of a call that is not a db command', 'print(|'],
    ['a value outside a db command', 'var x = |'],
  ])('gives nothing on Ctrl+Space in %s', (_n, doc) => {
    expect(at(doc).result).toBeNull();
  });
});
