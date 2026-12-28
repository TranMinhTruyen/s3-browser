import { EditorSelection, type SelectionRange, type StateEffect } from '@codemirror/state';
import { EditorView, ViewPlugin } from '@codemirror/view';
import { useSettingStore } from '@/common/stores/settingStore';

// Khi cỡ chữ đổi, CodeMirror bù vị trí cuộn kiểu tương đối sau khi trình duyệt đã kẹp `scrollTop` (và editor ẩn thì
// giữ nguyên px cũ), nên nhớ dòng trên cùng theo vị trí tài liệu rồi cuộn tuyệt đối tới đó.
class TopLine {
  private readonly view: EditorView;
  private readonly unsubscribe: () => void;
  /** Đầu dòng trên cùng; null khi đang ở đầu tài liệu. */
  private pos: number | null = null;
  /** Đích đang chờ CodeMirror cuộn tới (editor ẩn: tới khi hiện lại); trong lúc chờ, DOM không còn đúng để đọc. */
  private pending: SelectionRange | null = null;

  constructor(view: EditorView) {
    this.view = view;
    view.scrollDOM.addEventListener('scroll', this.remember);
    // Listener chạy đồng bộ trong `set`, tức trước khi cỡ chữ trên DOM đổi.
    this.unsubscribe = useSettingStore.subscribe(this.remember);
  }

  private remember = () => {
    const { scrollDOM, documentPadding } = this.view;
    // Editor ẩn đọc `scrollTop` 0: giữ giá trị đã nhớ lúc còn hiện.
    if (this.pending || !scrollDOM.clientHeight) return;
    const { scrollTop } = scrollDOM;
    this.pos = scrollTop ? this.view.lineBlockAtHeight(scrollTop - documentPadding.top + 1).from : null;
  };

  restore(): StateEffect<unknown>[] {
    if (this.pos === null) return [];
    this.pending = EditorSelection.cursor(this.pos);
    return [EditorView.scrollIntoView(this.pending, { y: 'start' })];
  }

  /** Chỉ đặt `scrollTop`: cuộn mặc định còn đổi cả cuộn ngang và khung cha. Đích khác thì để CodeMirror xử lý. */
  scroll(range: SelectionRange) {
    const own = range === this.pending;
    this.pending = null;
    if (!own) return false;
    // Đợi vòng đo xong mới cuộn (vẫn trước khi vẽ): cuộn ngay thì CodeMirror đo thêm vài lượt trong cùng vòng và
    // editor vừa hiện lại chạm trần "Measure loop restarted more than 5 times".
    queueMicrotask(() => {
      const { scrollDOM, documentPadding } = this.view;
      scrollDOM.scrollTop = this.view.lineBlockAt(range.head).top + documentPadding.top;
      // CodeMirror chỉ dựng lại DOM khi nhận `scroll`; chờ sự kiện của trình duyệt (khung sau) thì một khung bị trắng.
      scrollDOM.dispatchEvent(new Event('scroll'));
    });
    return true;
  }

  destroy() {
    this.view.scrollDOM.removeEventListener('scroll', this.remember);
    this.unsubscribe();
  }
}

/** Extension giữ nguyên dòng trên cùng khi cỡ chữ đổi; sau khi đổi, dispatch `restoreTopLine(view)`. */
export const keepTopLine = ViewPlugin.fromClass(TopLine, {
  provide: plugin => EditorView.scrollHandler.of((view, range) => view.plugin(plugin)?.scroll(range) ?? false),
});

export const restoreTopLine = (view: EditorView) => view.plugin(keepTopLine)?.restore() ?? [];
