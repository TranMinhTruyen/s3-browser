import { CompletionContext, type CompletionResult, type CompletionSource } from '@codemirror/autocomplete';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import * as language from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it, vi } from 'vitest';
import { mongoCompletionSource, redisCompletionSource } from '@/pages/sql/utils/editorCompletions';
import { REDIS_COMMANDS } from '@/pages/sql/utils/redisCommands';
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
const DB_METHODS = ['getCollection', 'runCommand', 'getCollectionNames', 'createCollection', 'dropDatabase'];
const CURSOR_METHODS = ['sort', 'limit', 'skip', 'batchSize', 'projection'];
const VALUE_FUNCTIONS = ['ObjectId', 'ISODate', 'NumberLong', 'NumberInt', 'Double', 'NumberDecimal', 'UUID'];

/** `doc` có một dấu `|` đánh dấu con trỏ. Dùng `javascriptLanguage` như editor MongoDB. */
const run = (source: CompletionSource, doc: string, explicit = false, prepare = parsedState) => {
  const pos = doc.indexOf('|');
  const text = doc.replace('|', '');
  const state = prepare(EditorState.create({ doc: text, extensions: [javascriptLanguage] }));
  const result = source(new CompletionContext(state, pos, explicit)) as CompletionResult | null;
  return { result, text, pos };
};
const labels = (r: CompletionResult | null) => r?.options.map(o => o.label);

const mongo = (collections: string[] = ['users']) => mongoCompletionSource(collections);
const at = (doc: string, collections?: string[], explicit?: boolean) => run(mongo(collections), doc, explicit);

describe('mongoCompletionSource: db.<collection>', () => {
  it('suggests the collections and the five db methods after `db.`', () => {
    const { result, pos } = at('db.|', ['users', 'orders']);
    expect(labels(result)).toEqual(['users', 'orders', ...DB_METHODS]);
    expect(result?.from).toBe(pos);
    expect(result?.validFor).toEqual(/^[\w$]*$/);
    expect(result?.options.filter(o => o.type === 'class')).toHaveLength(2);
    expect(result?.options.filter(o => o.type === 'function')).toHaveLength(5);
  });

  it('starts at the typed word', () => {
    const { result, pos } = at('db.us|');
    expect(result?.from).toBe(pos - 2);
    expect(labels(result)).toContain('users');
  });

  it('returns no keyword of the JS language', () => {
    expect(labels(at('db.|').result)).not.toContain('function');
    expect(labels(at('db.|').result)).not.toContain('const');
  });

  it('suggests the 14 collection methods after `db.users.`', () => {
    const { result, pos } = at('db.users.|');
    expect(labels(result)).toEqual(COLLECTION_METHODS);
    expect(result?.options.every(o => o.type === 'method')).toBe(true);
    expect(result?.from).toBe(pos);
    expect(result?.options[0].detail).toBe('(filter?, projection?)');
    expect(result?.options.find(o => o.label === 'drop')?.detail).toBe('()');
  });

  it('gives nothing after `db.unknown.`', () => {
    expect(at('db.unknown.|').result).toBeNull();
  });

  it('gives only the db methods after `db.` when there is no collection', () => {
    expect(labels(at('db.|', []).result)).toEqual(DB_METHODS);
  });

  it('handles collections whose names contain dots (`a` and `a.b`)', () => {
    const colls = ['a', 'a.b'];
    expect(labels(at('db.|', colls).result)).toEqual(['a', 'a.b', ...DB_METHODS]);
    const second = at('db.a.|', colls);
    expect(labels(second.result)).toEqual(['b', ...COLLECTION_METHODS]);
    expect(second.result?.from).toBe(second.pos);
    expect(labels(at('db.a.b.|', colls).result)).toEqual(COLLECTION_METHODS);
  });

  it('completes the last segment of a dotted name', () => {
    const { result, pos } = at('db.a.b|', ['a', 'a.b']);
    expect(result?.from).toBe(pos - 1);
    expect(labels(result)).toEqual(['b', ...COLLECTION_METHODS]);
  });

  it('applies getCollection(...) for names that cannot be written after `db.`', () => {
    const { result } = at('db.|', ['my-coll', 'ok', '1x', 'a."q"']);
    const byLabel = Object.fromEntries(result?.options.map(o => [o.label, o.apply]) ?? []);
    expect(byLabel['my-coll']).toBe('getCollection("my-coll")');
    expect(byLabel['1x']).toBe('getCollection("1x")');
    expect(byLabel['a."q"']).toBe('getCollection("a.\\"q\\"")');
    expect(byLabel.ok).toBeUndefined();
  });

  it('drops unwritable names after a dot', () => {
    const { result } = at('db.a.|', ['a', 'a.b-c', 'a.d']);
    expect(labels(result)).toEqual(['d', ...COLLECTION_METHODS]);
  });

  it('suggests the collection methods after db.getCollection("x").', () => {
    for (const doc of ['db.getCollection("my-coll").|', "db.getCollection('c').|", 'db . getCollection( "c" ) . |']) {
      const { result, pos } = at(doc);
      expect(labels(result)).toEqual(COLLECTION_METHODS);
      expect(result?.from).toBe(pos);
    }
    const typed = at('db.getCollection("c").fi|');
    expect(typed.result?.from).toBe(typed.pos - 2);
  });

  it.each([
    ['db.users.find({ name: "db.|'],
    ["db.users.find({ name: 'db.|"],
    ['// db.|'],
    ['/* db.|'],
    ['db.users.find({ n: /db.|'],
    ['`db.|'],
  ])('gives nothing inside a string, regex or comment: %s', doc => {
    expect(at(doc).result).toBeNull();
  });

  it('does not treat `x.db.` or `mydb.` as the db object', () => {
    expect(at('x.db.|').result).toBeNull();
    expect(at('mydb.|').result).toBeNull();
  });
});

describe('mongoCompletionSource: cursor methods', () => {
  it.each([
    ['db.users.find().|'],
    ['db.users.find({}).|'],
    ['db.users.find({ a: { $in: [1, 2] } }).|'],
    ['db.users.find({ s: ")." }).|'],
    ['db.users.find({ n: /\\)/ }).|'],
    ['db.users.find({\n  a: 1,\n  b: { $gt: 2 },\n})\n  .so|'],
    ['db.users.find().sort({ a: 1 }).limit(5).|'],
    ['db.getCollection("x").find().|'],
    ['db.a.b.find().|'],
    ['db.users.find().sort({ a: 1 }).sort({ b: 1 }).|'],
    ['db.users.find().|\ndb.b.find()'],
    ['db.users.find({ a: 1 }).sk|'],
  ])('suggests the five cursor methods: %j', doc => {
    const { result } = at(doc);
    expect(labels(result)).toEqual(CURSOR_METHODS);
    expect(result?.options.every(o => o.type === 'method')).toBe(true);
  });

  it('starts at the dot, or at the start of the typed method', () => {
    const afterDot = at('db.users.find().|');
    expect(afterDot.result?.from).toBe(afterDot.pos);
    const typed = at('db.users.find({\n a: 1\n})\n  .so|');
    expect(typed.result?.from).toBe(typed.pos - 2);
    expect(typed.result?.validFor).toEqual(/^[\w$]*$/);
  });

  it.each([
    ['db.users.findOne().|'],
    ['db.users.aggregate([]).|'],
    ['db.users.countDocuments().|'],
    ['db.find().|'],
    ['foo.a.find().|'],
    ['db.users.find().foo().|'],
    ['db.users.find().sort({ a: 1 }).foo().|'],
    ['x.|'],
    ['db.users.find.|'],
    ['db.users.find().sort.|'],
    ['(db.users.find()).|'],
    ['db.users.find().sort({ a: 1 }).limit.|'],
  ])('gives nothing: %j', doc => {
    expect(at(doc).result).toBeNull();
  });
});

describe('mongoCompletionSource: value functions', () => {
  it.each([
    ['db.users.find({ _id: Obj|'],
    ['db.users.find({ _id: Obj| })'],
    ['db.users.find({ a: { $gt: ISO|'],
    ['db.users.find({ a: { $in: [Num|'],
    ['db.users.insertOne({ a: 1, b: new Obj|'],
    ['db.runCommand({ find: "a", filter: { _id: Obj|'],
    ['db.users.find({ _id: Obj|\ndb.b.find()'],
    ['db.users.find(Obj|'],
    ['db.getCollection("c").find({ _id: Obj|'],
  ])('suggests the seven value functions: %j', doc => {
    const { result, pos } = at(doc);
    expect(labels(result)).toEqual(VALUE_FUNCTIONS);
    expect(result?.from).toBe(pos - 3);
    expect(result?.options.every(o => o.type === 'function')).toBe(true);
    expect(labels(result)).not.toContain('Date');
    expect(labels(result)).not.toContain('Long');
    expect(labels(result)).not.toContain('Int32');
    expect(labels(result)).not.toContain('Decimal128');
  });

  it.each([
    ['db.users.find({ Obj|'],
    ['db.users.find({ a: 1, Obj|'],
    ['db.users.find({ a: "Obj|'],
    ['db.users.find({ a: /Obj|'],
    ['// Obj|'],
    ['/* Obj|'],
    ['db.users.find({ a: b.Obj|'],
    ['db.users.find({ _id: ObjectId(Obj|'],
    ['Obj|'],
    ['{"find": "a", "filter": {"_id": Obj|'],
    ['foo({ a: Obj|'],
    ['var x = Obj|'],
    ['db.users.find({ a: |'],
  ])('gives nothing: %j', doc => {
    expect(at(doc).result).toBeNull();
  });

  it('offers the value functions on an explicit request when no letter was typed', () => {
    expect(labels(at('db.users.find({ a: |', ['users'], true).result)).toEqual(VALUE_FUNCTIONS);
    expect(labels(at('db.users.find({ a: [|', ['users'], true).result)).toEqual(VALUE_FUNCTIONS);
  });
});

describe('mongoCompletionSource: cost', () => {
  it('does not force the syntax tree or read the whole document', () => {
    at('db.users.find({ _id: Obj|');
    at('db.users.find().|');
    expect(language.ensureSyntaxTree).not.toHaveBeenCalled();
    expect(language.forceParsing).not.toHaveBeenCalled();
  });

  it('records the time of one call on a 10,000-line document (informational)', async ({ annotate }) => {
    const line = 'db.users.find({ a: { $in: [1, 2, 3] } }).sort({ a: 1 })\n';
    const doc = `${line.repeat(10_000)}db.users.find({ _id: Obj|`;
    const start = performance.now();
    // Không phân tích trước: đo đúng một lần gọi trên state như editor tạo ra.
    const { result } = run(mongo(), doc, false, state => state);
    const elapsed = performance.now() - start;
    await annotate(`mongoCompletionSource 10,000 lines: ${elapsed.toFixed(1)} ms`);
    // The tree may not reach the end of a very long document: then there is simply no suggestion.
    expect(result === null || labels(result)?.length === VALUE_FUNCTIONS.length).toBe(true);
    expect(language.ensureSyntaxTree).not.toHaveBeenCalled();
  });
});

describe('redisCompletionSource', () => {
  const redis = (doc: string, commands = REDIS_COMMANDS) => run(redisCompletionSource(commands), doc);

  it('suggests every command for the first word', () => {
    const { result } = redis('|');
    expect(result).toBeNull();
    const typed = redis('HS|');
    expect(typed.result?.from).toBe(0);
    expect(labels(typed.result)).toEqual(REDIS_COMMANDS.map(c => c.name));
  });

  it('gives the syntax as detail, the summary as info and the keyword type', () => {
    const set = redis('HS|').result?.options.find(o => o.label === 'HSET');
    expect(set).toMatchObject({ label: 'HSET', type: 'keyword' });
    expect(set?.detail).toMatch(/^HSET key field value/);
    expect(typeof set?.info).toBe('string');
    expect(set?.info).not.toBe('');
  });

  it('starts at the first non-blank character', () => {
    const { result } = redis('   GE|');
    expect(result?.from).toBe(3);
  });

  it('suggests the subcommands of the first word after a space', () => {
    const { result, pos } = redis('config |');
    expect(labels(result)).toEqual(['CONFIG GET']);
    expect(result?.from).toBe(0);
    expect(pos).toBe(7);
    expect(labels(redis('CLIENT L|').result)).toEqual(['CLIENT LIST']);
    expect(labels(redis('MEMORY |').result)).toEqual(['MEMORY USAGE']);
  });

  it('gives nothing for a command without subcommands (`GET foo`)', () => {
    expect(redis('GET foo|').result).toBeNull();
    expect(redis('GET |').result).toBeNull();
  });

  it('gives nothing after a third word', () => {
    expect(redis('CONFIG GET maxmemory|').result).toBeNull();
  });

  it('only looks at the current line', () => {
    expect(labels(redis('GET a\nHS|').result)).toEqual(REDIS_COMMANDS.map(c => c.name));
  });

  it('uses the commands it was given and gives nothing for an empty list', () => {
    const own = [{ name: 'FOO', syntax: 'FOO key', summary: 's', group: 'g' }];
    expect(labels(redis('F|', own).result)).toEqual(['FOO']);
    expect(redis('F|', []).result).toBeNull();
  });
});
