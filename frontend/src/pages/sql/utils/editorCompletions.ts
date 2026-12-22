import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
  ifNotIn,
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { RedisCommand } from '@/pages/sql/utils/redisCommands';

type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>;

const method = (label: string, detail: string, type = 'method'): Completion => ({ label, type, detail });

const COLLECTION_METHODS = [
  method('find', '(filter?, projection?)'),
  method('findOne', '(filter?, projection?)'),
  method('aggregate', '(pipeline, options?)'),
  method('countDocuments', '(filter?)'),
  method('estimatedDocumentCount', '()'),
  method('distinct', '(field, filter?)'),
  method('insertOne', '(document)'),
  method('insertMany', '(documents)'),
  method('updateOne', '(filter, update, options?)'),
  method('updateMany', '(filter, update, options?)'),
  method('replaceOne', '(filter, replacement, options?)'),
  method('deleteOne', '(filter)'),
  method('deleteMany', '(filter)'),
  method('drop', '()'),
];

const DB_METHODS = [
  method('getCollection', '(name)', 'function'),
  method('runCommand', '(command)', 'function'),
  method('getCollectionNames', '()', 'function'),
  method('createCollection', '(name, options?)', 'function'),
  method('dropDatabase', '()', 'function'),
];

const CURSOR_METHODS = [
  method('sort', '(sort)'),
  method('limit', '(n)'),
  method('skip', '(n)'),
  method('batchSize', '(n)'),
  method('projection', '(projection)'),
];
const CURSOR_NAMES = new Set(CURSOR_METHODS.map(item => item.label));

const VALUE_FUNCTIONS = [
  method('ObjectId', '(hex?)', 'function'),
  method('ISODate', '(date?)', 'function'),
  method('NumberLong', '(value)', 'function'),
  method('NumberInt', '(value)', 'function'),
  method('Double', '(value)', 'function'),
  method('NumberDecimal', '("value")', 'function'),
  method('UUID', '("uuid")', 'function'),
];

const DB_OBJECT: Completion[] = [{ label: 'db', type: 'variable' }];

const VALID_FOR = /^[\w$]*$/;
const GET_COLLECTION_BEFORE = /(?<![\w$.])db\s*\.\s*getCollection\(\s*(?:"[^"]+"|'[^']+')\s*\)\s*\.\s*[\w$]*$/;
const DB_BEFORE = /(?<![\w$.])db\.[\w$.]*$/;
const WRITABLE_NAME = /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)*$/;
const STARTS_WITH_DB = /^db\b/;

/** Biểu thức gọi method của `db` (`db.users.find(...)`, `db.getCollection("a").find(...)`). */
const isDbMember = (state: EditorState, node: SyntaxNode | null): boolean =>
  node?.name === 'MemberExpression' && STARTS_WITH_DB.test(state.sliceDoc(node.from, node.from + 4));

/** Method con trỏ: sau `db.<c>.find(...)` và các method con trỏ nối tiếp. Chỉ đi theo cây, không đọc cả document. */
const cursorCompletions = (state: EditorState, node: SyntaxNode): Completion[] | null => {
  if (node.parent?.name !== 'MemberExpression') return null;
  let target = node.parent.firstChild;
  while (target?.name === 'CallExpression') {
    const callee = target.firstChild;
    if (callee?.name !== 'MemberExpression' || !callee.lastChild) return null;
    const name = state.sliceDoc(callee.lastChild.from, callee.lastChild.to);
    if (CURSOR_NAMES.has(name)) {
      target = callee.firstChild;
      continue;
    }
    // `db.find(...)` (không qua collection) không phải truy vấn collection.
    const isFind = name === 'find' && callee.firstChild?.name !== 'VariableName' && isDbMember(state, callee);
    return isFind ? CURSOR_METHODS : null;
  }
  return null;
};

/** `node` nằm trong đối số của một method `db`. */
const isInDbArgs = (state: EditorState, node: SyntaxNode): boolean => {
  let args: SyntaxNode | null = node;
  while (args && args.name !== 'ArgList') args = args.parent;
  const call = args?.parent;
  return call?.name === 'CallExpression' && isDbMember(state, call.firstChild);
};

/** Hàm giá trị (`ObjectId`, ...) trong đối số của method `db` khi đang gõ tên. */
const valueCompletions = (state: EditorState, node: SyntaxNode, pos: number): Completion[] | null => {
  if (node.name !== 'VariableName' || node.from === pos) return null;
  return isInDbArgs(state, node) ? VALUE_FUNCTIONS : null;
};

/** Chỉ khi người dùng bấm Ctrl+Space: `db` ở đầu câu lệnh, hàm giá trị ở chỗ chờ giá trị mà chưa gõ chữ. */
const explicitCompletions = (context: CompletionContext, node: SyntaxNode): CompletionResult | null => {
  const word = context.matchBefore(/[\w$]*$/) as { from: number; text: string };
  const isStatementStart =
    word.text === ''
      ? node.name === 'Script'
      : node.parent?.name === 'ExpressionStatement' && node.parent.parent?.name === 'Script';
  if (isStatementStart) {
    return 'db'.startsWith(word.text) ? { from: word.from, options: DB_OBJECT, validFor: VALID_FOR } : null;
  }
  if (word.text !== '') return null;
  const head = context.state.sliceDoc(0, context.pos).trimEnd();
  // Sau `,` ngay trong object là chỗ chờ tên khóa; con trỏ sát dấu phẩy thì node là chính dấu đó.
  const owner = node.name === ',' ? node.parent : node;
  const awaitsValue = /[([:,]$/.test(head) && !(head.endsWith(',') && owner?.name === 'ObjectExpression');
  if (!awaitsValue || !isInDbArgs(context.state, node)) return null;
  return { from: context.pos, options: VALUE_FUNCTIONS, validFor: VALID_FOR };
};

/** Gợi ý theo cú pháp mongosh: collection sau `db.`, method của collection/con trỏ, hàm giá trị trong đối số. */
export const mongoCompletionSource = (collections: string[]): CompletionSource =>
  ifNotIn(['String', 'TemplateString', 'RegExp', 'LineComment', 'BlockComment'], (context: CompletionContext) => {
    const viaGetCollection = context.matchBefore(GET_COLLECTION_BEFORE);
    if (viaGetCollection) {
      const from = viaGetCollection.from + viaGetCollection.text.search(/[\w$]*$/);
      return { from, options: COLLECTION_METHODS, validFor: VALID_FOR };
    }

    const afterDb = context.matchBefore(DB_BEFORE);
    if (afterDb) {
      // Tên collection có thể chứa dấu `.`: gợi ý theo từng đoạn dựa trên collection đã biết.
      const rest = afterDb.text.slice(3);
      const lastDot = rest.lastIndexOf('.');
      const prefix = lastDot < 0 ? '' : rest.slice(0, lastDot);
      const options: Completion[] = [];
      for (const name of collections) {
        if (prefix !== '' && !name.startsWith(`${prefix}.`)) continue;
        const label = prefix === '' ? name : name.slice(prefix.length + 1);
        const completion: Completion = { label, type: 'class' };
        if (!WRITABLE_NAME.test(name)) {
          if (prefix !== '') continue;
          completion.apply = `getCollection(${JSON.stringify(name)})`;
        }
        options.push(completion);
      }
      if (prefix === '') options.push(...DB_METHODS);
      // Ctrl+Space sau collection không có trong metadata (không tên nào khớp) vẫn gợi ý method.
      else if (collections.includes(prefix) || (context.explicit && options.length === 0))
        options.push(...COLLECTION_METHODS);
      if (options.length === 0) return null;
      return { from: afterDb.from + 3 + lastDot + 1, options, validFor: VALID_FOR };
    }

    // Cây chưa phân tích tới con trỏ thì không có node phù hợp: lần gõ sau có lại.
    const node = syntaxTree(context.state).resolveInner(context.pos, -1);
    if (node.name === '.' || node.name === 'PropertyName') {
      const options = cursorCompletions(context.state, node);
      return options && { from: node.name === '.' ? context.pos : node.from, options, validFor: VALID_FOR };
    }
    const options = valueCompletions(context.state, node, context.pos);
    if (options) return { from: node.from, options, validFor: VALID_FOR };
    return context.explicit ? explicitCompletions(context, node) : null;
  });

/** Gợi ý tên lệnh Redis kèm cú pháp; lệnh con (`CONFIG GET`) hiện sau khi gõ từ đầu và dấu cách. Không gợi ý key. */
export const redisCompletionSource =
  (commands: RedisCommand[]): CompletionSource =>
  context => {
    const match = context.matchBefore(/^\s*\S+( \S*)?$/);
    if (!match) return null;
    const lead = match.text.search(/\S/);
    const words = match.text.slice(lead).split(' ');
    const prefix = words.length > 1 ? `${words[0].toUpperCase()} ` : null;
    const options = commands
      .filter(command => prefix === null || command.name.startsWith(prefix))
      .map(command => ({ label: command.name, detail: command.syntax, info: command.summary, type: 'keyword' }));
    return options.length === 0 ? null : { from: match.from + lead, options };
  };
