import type { EditorState } from '@codemirror/state';
import { vi } from 'vitest';

// Bản thật: file test có thể mock `ensureSyntaxTree` để kiểm code production không gọi nó.
const { ensureSyntaxTree } = await vi.importActual<typeof import('@codemirror/language')>('@codemirror/language');

/**
 * `EditorState.create` chỉ phân tích cú pháp trong 20 ms; máy tải nặng thì cây chưa tới con trỏ.
 * Trả về state có cây phủ hết document, để test đọc cây không phụ thuộc tốc độ máy.
 */
export function parsedState(state: EditorState): EditorState {
  if (!ensureSyntaxTree(state, state.doc.length, 10_000)) throw new Error('syntax tree is incomplete');
  // `syntaxTree(state)` chỉ thấy cây mới sau một transaction.
  return state.update({}).state;
}
