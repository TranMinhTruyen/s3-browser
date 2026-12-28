import { acceptCompletion, autocompletion, type CompletionSource } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, redo } from '@codemirror/commands';
import { javascriptLanguage } from '@codemirror/lang-javascript';
import { MariaSQL, MSSQL, MySQL, PostgreSQL, SQLite, type SQLNamespace, StandardSQL, sql } from '@codemirror/lang-sql';
import { bracketMatching, indentOnInput } from '@codemirror/language';
import { Compartment, EditorState, Prec } from '@codemirror/state';
import { drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers, tooltips } from '@codemirror/view';
import { memo, type RefObject, useEffect, useMemo, useRef } from 'react';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import { useSettingStore } from '@/common/stores/settingStore';
import { keepTopLine, restoreTopLine } from '@/pages/sql/components/sqlEditor/keepTopLine';
import { sqlEditorTheme } from '@/pages/sql/components/sqlEditor/sqlEditorTheme';

export type EditorMode = 'sql' | 'mongodb' | 'redis';

export type SqlDialect = 'postgresql' | 'sqlite' | 'mysql' | 'mariadb' | 'mssql' | null;

type SqlEditorProps = {
  /** Được gán `EditorView` khi editor đã mount. */
  viewRef: RefObject<EditorView | null>;
  /** Nội dung khởi tạo của tài liệu. */
  initialDoc?: string;
  /** Phương ngữ SQL dùng để tô sáng; null nghĩa là SQL chuẩn. */
  dialect: SqlDialect;
  /** `sql`: SQL theo `dialect`; `mongodb`: mongosh (JavaScript); `redis`: chữ thường, chỉ gợi ý lệnh. */
  mode?: EditorMode;
  /** Các schema, bảng và cột được gợi ý tự động (`sql`); undefined nghĩa là chỉ gợi ý từ khóa. */
  schema?: SQLNamespace;
  /** Schema mặc định của dialect: bảng trong schema này gợi ý không cần tiền tố. */
  defaultSchema?: string;
  /** Nguồn gợi ý của `mongodb` và `redis`. */
  completionSource?: CompletionSource;
  onFormat?: () => void;
  onFind?: () => void;
  onExecute?: () => void;
  /** Được gọi sau mỗi lần văn bản thay đổi (nhập, hoàn tác, dán, gợi ý tự động...). */
  onDocChange?: (doc: string) => void;
};

const DIALECTS = { postgresql: PostgreSQL, sqlite: SQLite, mysql: MySQL, mariadb: MariaSQL, mssql: MSSQL };

type LanguageOptions = Pick<SqlEditorProps, 'mode' | 'dialect' | 'schema' | 'defaultSchema' | 'completionSource'>;

const getLanguage = ({ mode, dialect, schema, defaultSchema, completionSource }: LanguageOptions) => {
  // Không gọi `javascript()`: nó thêm gợi ý keyword/snippet JS mà shell không chạy được.
  if (mode === 'mongodb') return [javascriptLanguage, javascriptLanguage.data.of({ autocomplete: completionSource })];
  if (mode === 'redis') return EditorState.languageData.of(() => [{ autocomplete: completionSource }]);
  return sql({ dialect: dialect ? DIALECTS[dialect] : StandardSQL, schema, defaultSchema });
};

/** `deltaY` cộng dồn của Ctrl+lăn chuột ứng với một bậc cỡ chữ. */
const WHEEL_STEP = 50;

// CodeMirror chỉ buộc đo lại mọi dòng khi facet theme đổi, nên bật/tắt một theme rỗng. `requestMeasure()` không đủ:
// tài liệu ngắn hơn khung thì chiều cao `.cm-content` giữ nguyên và gutter giữ chiều cao dòng cũ.
const remeasure = new Compartment();
const REMEASURE_THEME = EditorView.theme({});

const changeFontSize = (step: 1 | -1 | 0) => useSettingStore.getState().changeSqlEditorFontSize(step);

const zoom = (step: 1 | -1 | 0) => () => {
  changeFontSize(step);
  return true;
};

/**
 * Cỡ chữ người dùng chọn: đặt thành biến CSS trên `<html>` (popup gợi ý nằm ở body cũng đọc được) và đổi bằng
 * Ctrl+lăn chuột trên editor.
 */
function useEditorFontSize(containerRef: RefObject<HTMLDivElement | null>, viewRef: RefObject<EditorView | null>) {
  const fontSize = useSettingStore(s => s.sqlEditorFontSize);
  const measuredSizeRef = useRef(fontSize);

  useEffect(() => {
    const { style } = document.documentElement;
    if (fontSize) style.setProperty('--sql-editor-font-size', `${fontSize}px`);
    else style.removeProperty('--sql-editor-font-size');
    // Lúc mount view tự đo theo cỡ hiện tại.
    if (measuredSizeRef.current === fontSize) return;
    measuredSizeRef.current = fontSize;
    const view = viewRef.current as EditorView;
    const next = remeasure.get(view.state) === REMEASURE_THEME ? [] : REMEASURE_THEME;
    view.dispatch({ effects: [remeasure.reconfigure(next), ...restoreTopLine(view)] });
  }, [fontSize, viewRef]);

  useEffect(() => {
    const container = containerRef.current as HTMLDivElement;
    let delta = 0;
    const onWheelContainer = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      delta += event.deltaY;
      // Lăn lên (âm) thì tăng cỡ.
      const step = delta < 0 ? 1 : -1;
      for (; Math.abs(delta) >= WHEEL_STEP; delta += step * WHEEL_STEP) changeFontSize(step);
    };
    // `passive: false` để chặn được việc WebView phóng to cả trang.
    container.addEventListener('wheel', onWheelContainer, { passive: false });
    return () => container.removeEventListener('wheel', onWheelContainer);
  }, [containerRef]);
}

/** Trình soạn thảo SQL (CodeMirror 6). View chỉ tạo một lần; đổi phương ngữ/schema chỉ cấu hình lại ngôn ngữ. */
function SqlEditor({
  viewRef,
  initialDoc = '',
  dialect,
  mode = 'sql',
  schema,
  defaultSchema,
  completionSource,
  onFormat,
  onFind,
  onExecute,
  onDocChange,
}: SqlEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const languageRef = useRef(new Compartment());
  // Các callback mới nhất để keymap sử dụng, nhờ đó không cần tạo lại view.
  const handlersRef = useRef({ onFormat, onFind, onExecute, onDocChange });
  const languageOptionsRef = useRef<LanguageOptions>({ mode, dialect, schema, defaultSchema, completionSource });

  useEffect(() => {
    handlersRef.current = { onFormat, onFind, onExecute, onDocChange };
  }, [onFormat, onFind, onExecute, onDocChange]);

  useEffect(() => {
    const run = (name: 'onFormat' | 'onFind' | 'onExecute') => () => {
      handlersRef.current[name]?.();
      return true;
    };
    const view = new EditorView({
      parent: containerRef.current as HTMLDivElement,
      state: EditorState.create({
        doc: initialDoc,
        extensions: [
          lineNumbers(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          bracketMatching(),
          indentOnInput(),
          languageRef.current.of(getLanguage(languageOptionsRef.current)),
          // preventDefault ngăn WebView tự xử lý các phím này (tìm kiếm, thanh địa chỉ...).
          Prec.highest(
            keymap.of([
              { key: 'Ctrl-q', mac: 'Cmd-q', run: run('onFormat'), preventDefault: true },
              { key: 'Ctrl-f', mac: 'Cmd-f', run: run('onFind'), preventDefault: true },
              { key: 'Ctrl-e', mac: 'Cmd-e', run: run('onExecute'), preventDefault: true },
              { key: 'Ctrl-=', mac: 'Cmd-=', run: zoom(1), preventDefault: true },
              { key: 'Ctrl-+', mac: 'Cmd-+', run: zoom(1), preventDefault: true },
              { key: 'Ctrl--', mac: 'Cmd--', run: zoom(-1), preventDefault: true },
              { key: 'Ctrl-0', mac: 'Cmd-0', run: zoom(0), preventDefault: true },
            ])
          ),
          // historyKeymap không có Ctrl-Shift-z trên Windows; nếu thiếu phím này, WebView tự redo và làm hỏng tài liệu.
          keymap.of([{ key: 'Mod-Shift-z', run: redo, preventDefault: true }, ...defaultKeymap, ...historyKeymap]),
          // Popup được gắn vào body vì khung tab có overflow hidden và sẽ cắt popup.
          tooltips({ parent: document.body }),
          // Keymap gợi ý mặc định: Ctrl-Space mở popup; Enter, Esc, phím mũi tên chỉ hoạt động khi popup mở,
          // nên Enter vẫn xuống dòng và Esc không làm gì khi popup đóng. Tab cũng chấp nhận gợi ý.
          autocompletion({ activateOnTyping: true }),
          Prec.high(keymap.of([{ key: 'Tab', run: acceptCompletion }])),
          // Thả file: để Wails (listener trên document) mở file thành tab mới; trả true để CodeMirror
          // không tự đọc file và chèn nội dung vào tài liệu đang mở. Kéo thả chữ vẫn do CodeMirror xử lý.
          EditorView.domEventHandlers({
            drop: event => event.dataTransfer?.types.includes('Files') ?? false,
          }),
          EditorView.updateListener.of(update => {
            if (update.docChanged) handlersRef.current.onDocChange?.(update.state.doc.toString());
          }),
          sqlEditorTheme,
          keepTopLine,
          remeasure.of([]),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [viewRef]);

  useEffect(() => {
    const prev = languageOptionsRef.current;
    // Khi mount, view đã được tạo với các giá trị này.
    if (
      prev.mode === mode &&
      prev.dialect === dialect &&
      prev.schema === schema &&
      prev.defaultSchema === defaultSchema &&
      prev.completionSource === completionSource
    )
      return;
    const next = { mode, dialect, schema, defaultSchema, completionSource };
    languageOptionsRef.current = next;
    viewRef.current?.dispatch({ effects: languageRef.current.reconfigure(getLanguage(next)) });
  }, [mode, dialect, schema, defaultSchema, completionSource, viewRef]);

  // CodeMirror lưu đệm chiều cao dòng và độ rộng ký tự: đo lại khi cỡ phông gốc thay đổi.
  const scale = useUiScale();
  const measurer = useMemo(
    () => ({
      measure: () => {
        const view = viewRef.current as EditorView;
        // Cỡ chữ riêng thì chiều cao dòng không đổi: cuộn lại chỉ kéo dòng đang cuộn dở về sát mép.
        const effects = useSettingStore.getState().sqlEditorFontSize ? [] : restoreTopLine(view);
        // Dispatch đích cuộn đã kéo theo một lượt đo.
        if (effects.length) view.dispatch({ effects });
        else view.requestMeasure();
      },
    }),
    [viewRef]
  );
  useRemeasureOnScale(measurer, scale);
  useEditorFontSize(containerRef, viewRef);

  return <div ref={containerRef} style={{ height: '100%', minHeight: 0 }} />;
}
export default memo(SqlEditor);
