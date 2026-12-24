import { Tabs } from '@mantine/core';
import { act, fireEvent, screen } from '@testing-library/react';
import { type ReactNode, useCallback } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import SortableTabRow from '@/components/tabs/SortableTabRow';
import { motionState } from '@/test/_helpers/mockMotion';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { declared, styleRules } from '@/test/_helpers/styleRules';

// Giữ dnd-kit thật (kéo bằng sự kiện con trỏ chạy được trong jsdom), chỉ ghi lại props của `DndContext`, `DragOverlay`.
const dnd = vi.hoisted(() => ({ props: {} as Record<string, any>, overlay: {} as Record<string, any> }));
vi.mock('@dnd-kit/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@dnd-kit/core')>();
  return {
    ...actual,
    DndContext: (props: any) => {
      dnd.props = props;
      return <actual.DndContext {...props} />;
    },
    DragOverlay: (props: any) => {
      dnd.overlay = props;
      return <actual.DragOverlay {...props} />;
    },
  };
});
vi.mock('motion/react', async () => (await import('@/test/_helpers/mockMotion')).motionMock);
// Đếm số lần ảnh kéo render lại (vẫn memo như bản thật).
const previewRender = vi.hoisted(() => vi.fn());
vi.mock('@/components/tabs/TabDragPreview', async importOriginal => {
  const { default: Preview } = await importOriginal<typeof import('@/components/tabs/TabDragPreview')>();
  const { memo } = await import('react');
  return {
    default: memo(function CountedPreview(props: { label: ReactNode; closable: boolean }) {
      previewRender();
      return <Preview {...props} />;
    }),
  };
});

const closeTab = vi.fn();
const moveTab = vi.fn();
const onSelect = vi.fn();
const onChangeTab = vi.fn();
const renderLabel = (id: string) => <span>label {id}</span>;
const renderRow = (tabs: ReactNode) => <Tabs.List className={chrome.row}>{tabs}</Tabs.List>;
const IDS = ['a', 'b', 'c'];

/** `storeIds`: thứ tự trong store khi lệch với các tab đang vẽ (tab đang đóng còn trên màn hình). */
function Row({ ids = IDS, activeTab = 'a', storeIds }: { ids?: string[]; activeTab?: string; storeIds?: string[] }) {
  const getTabIds = useCallback(() => storeIds ?? ids, [ids, storeIds]);
  return (
    <Tabs value={activeTab} onChange={onSelect}>
      <SortableTabRow
        tabIds={ids}
        activeTab={activeTab}
        closable
        renderLabel={renderLabel}
        renderRow={renderRow}
        getTabIds={getTabIds}
        closeTab={closeTab}
        moveTab={moveTab}
        onChangeTab={onChangeTab}
      />
    </Tabs>
  );
}

/** Tab trong dải (không phải ảnh kéo). */
const tab = (id: string) =>
  screen
    .getAllByText(`label ${id}`)
    .map(el => el.closest('[role="tab"]'))
    .find(Boolean) as HTMLElement;
const shields = () => Array.from(document.querySelectorAll<HTMLElement>('[data-tab-drag-shield]'));
/** Số nhãn `id` đang vẽ: 1 là chỉ tab, 2 là có thêm ảnh tab đang kéo. */
const copies = (id: string) => screen.queryAllByText(`label ${id}`).length;

const pointer = { isPrimary: true, button: 0, clientY: 10 };
const press = (id: string) => fireEvent.pointerDown(tab(id), { ...pointer, clientX: 10 });
const move = (x: number) => fireEvent.pointerMove(document, { ...pointer, clientX: x });
const release = () => fireEvent.pointerUp(document, pointer);
/** Để dnd-kit đo lại và cập nhật state trong `act`. */
const settle = () => act(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
const startDrag = async (id: string) => {
  press(id);
  move(60);
  await settle();
  // Ảnh tab đang kéo hiện ra: lượt kéo đã thật sự bắt đầu.
  expect(copies(id)).toBe(2);
};

/** Bắt đầu kéo bằng cách gọi handler, không cần con trỏ. */
const startOn = (id: string) => act(() => dnd.props.onDragStart({ active: { id } }));

/** Gọi `collisionDetection` với các chỗ rộng 100, cho trước mép trái của từng chỗ. */
const detector = (lefts: Record<string, number>, activeId: string) => {
  const rect = (left: number) => ({ left, right: left + 100, width: 100 });
  const droppableRects = new Map(Object.entries(lefts).map(([id, left]) => [id, rect(left)]));
  return (left: number) =>
    dnd.props.collisionDetection({
      active: { id: activeId },
      collisionRect: rect(left),
      droppableRects,
      droppableContainers: IDS.map(id => ({ id })),
    });
};

/** jsdom không dựng layout: đặt mép cho khung cuộn (cha của hàng tab) và đệm 16px cho hàng tab. */
const layoutStrip = (left: number, right: number) => {
  const row = document.querySelector<HTMLElement>(`.${chrome.row}`) as HTMLElement;
  row.style.paddingLeft = '16px';
  boxed(row.parentElement as HTMLElement, left, 0, right - left, 40);
};

const boxed = (element: HTMLElement, left: number, top: number, width: number, height: number) => {
  const box = { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
  element.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
  return element;
};

/** Chạy lần lượt các modifier của `DndContext` như dnd-kit. */
const applyModifiers = (x: number, draggingNodeRect: unknown) =>
  (dnd.props.modifiers ?? []).reduce(
    (transform: unknown, modifier: (args: Record<string, unknown>) => unknown) =>
      modifier({ transform, draggingNodeRect }),
    { x, y: 30, scaleX: 1, scaleY: 1 }
  ) as { x: number; y: number };

describe('SortableTabRow', () => {
  // Kết thúc lượt kéo còn dở và chờ dnd-kit gỡ bộ chặn click (50ms) để test sau không bị ảnh hưởng.
  afterEach(async () => {
    release();
    await act(() => new Promise(resolve => setTimeout(resolve, 60)));
    motionState.reducedMotion = false;
  });

  describe('SP-22 F11: shield over the window while a tab is dragged', () => {
    it('puts no shield over the window while nothing is dragged', () => {
      renderWithProviders(<Row />);

      expect(shields()).toHaveLength(0);
    });

    it('covers the whole window, under the drag picture, while a tab is dragged', async () => {
      renderWithProviders(<Row />);

      await startDrag('a');

      expect(shields()).toHaveLength(1);
      const [shield] = shields() as [HTMLElement];
      // Con của body: không bị khung cuộn của dải tab cắt.
      expect(shield.parentElement).toBe(document.body);
      expect(shield.style.position).toBe('fixed');
      expect(shield.style.inset).toMatch(/^0(px)?$/);
      // DragOverlay của dnd-kit ở z-index 999.
      expect(shield.style.zIndex).toBe('998');
      expect(shield.style.cursor).toBe('grabbing');
      expect(shield.style.pointerEvents).not.toBe('none');
    });

    it.each([
      ['drop', release],
      ['Escape', () => fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })],
      ['a cancelled pointer', () => fireEvent.pointerCancel(document, pointer)],
    ])('removes the shield when the drag ends by %s', async (_name, finish) => {
      renderWithProviders(<Row />);
      await startDrag('b');
      expect(shields()).toHaveLength(1);

      finish();

      expect(shields()).toHaveLength(0);
      // DragOverlay gỡ ảnh kéo ở microtask kế tiếp.
      await settle();
      expect(copies('b')).toBe(1);
    });

    // Chọn schema xong thì tab đổi id, có thể đúng lúc đang kéo: tấm chắn kẹt lại sẽ khóa cả cửa sổ.
    it('removes the shield when the dragged tab gets another id before the drop', async () => {
      const { rerender } = renderWithProviders(<Row />);
      await startDrag('a');
      expect(shields()).toHaveLength(1);

      rerender(<Row ids={['a2', 'b', 'c']} activeTab="a2" />);
      release();

      expect(shields()).toHaveLength(0);
      await settle();
      expect(screen.queryByText('label a')).not.toBeInTheDocument();
    });

    it('does not cover the window when the pointer moves less than 5px, and the click still selects', () => {
      renderWithProviders(<Row />);

      press('b');
      move(14);

      expect(copies('b')).toBe(1);
      expect(shields()).toHaveLength(0);
      release();
      fireEvent.click(tab('b'));
      expect(onSelect).toHaveBeenCalledWith('b');
    });

    it('cannot drag the only tab, so nothing covers the window', () => {
      renderWithProviders(<Row ids={['a']} />);

      press('a');
      move(80);

      expect(copies('a')).toBe(1);
      expect(shields()).toHaveLength(0);
      release();
      expect(moveTab).not.toHaveBeenCalled();
    });
  });

  describe('RG-F11-01: reorder, select and close', () => {
    it.each([
      ['b', 'ArrowLeft', 'a'],
      ['b', 'ArrowRight', 'c'],
    ])('Ctrl+Shift on tab %s with %s moves it to the place of %s', (from, key, over) => {
      renderWithProviders(<Row />);

      fireEvent.keyDown(tab(from), { key, ctrlKey: true, shiftKey: true });

      expect(moveTab).toHaveBeenCalledWith(from, over);
      expect(onSelect).not.toHaveBeenCalled();
    });

    it.each([
      ['a', 'ArrowLeft'],
      ['c', 'ArrowRight'],
    ])('Ctrl+Shift does nothing past the end (tab %s, %s)', (from, key) => {
      renderWithProviders(<Row />);

      fireEvent.keyDown(tab(from), { key, ctrlKey: true, shiftKey: true });

      expect(moveTab).not.toHaveBeenCalled();
    });

    it('closes a tab from its close button without selecting it', () => {
      renderWithProviders(<Row />);

      fireEvent.click(screen.getAllByRole('button', { name: 'Close tab' })[1] as HTMLElement);

      expect(closeTab).toHaveBeenCalledWith('b');
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('moves the tab onto the drop target, and nothing without a target', () => {
      renderWithProviders(<Row />);

      act(() => dnd.props.onDragEnd({ active: { id: 'a' }, over: null }));
      expect(moveTab).not.toHaveBeenCalled();

      act(() => dnd.props.onDragEnd({ active: { id: 'a' }, over: { id: 'c' } }));
      expect(moveTab).toHaveBeenCalledWith('a', 'c');
    });

    it('takes a place when it covers half of it, and gives it back only after moving 10px further', () => {
      renderWithProviders(<Row />);
      // `c` chưa đo được kích thước.
      const detect = detector({ a: 0, b: 100 }, 'a');
      startOn('a');

      expect(detect(49)).toEqual([{ id: 'a' }]);
      expect(detect(50)).toEqual([{ id: 'b' }]);
      expect(detect(45)).toEqual([{ id: 'b' }]);
      expect(detect(41)).toEqual([{ id: 'b' }]);
      expect(detect(40)).toEqual([{ id: 'a' }]);
    });
  });

  describe('SP-22 F14: the dragged tab is the selected one', () => {
    it.each([
      ['b', 1],
      ['a', 0],
    ])('dragging tab %s selects it %i time(s), already when the drag starts', async (id, calls) => {
      renderWithProviders(<Row />);

      await startDrag(id);

      expect(onChangeTab).toHaveBeenCalledTimes(calls);
      if (calls) expect(onChangeTab).toHaveBeenCalledWith(id);
      expect(moveTab).not.toHaveBeenCalled();
    });

    // Chọn một tab đã rời store sẽ làm nơi gọi (`TabStrip`) render lặp vô hạn.
    it('does not select a dragged tab that the store no longer has', async () => {
      renderWithProviders(<Row storeIds={['a', 'c']} />);

      await startDrag('b');

      expect(onChangeTab).not.toHaveBeenCalled();
    });

    it('Escape puts the tab back without moving it, and it stays selected', async () => {
      renderWithProviders(<Row />);
      await startDrag('b');

      fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' });
      await settle();

      expect(copies('b')).toBe(1);
      expect(moveTab).not.toHaveBeenCalled();
      expect(onChangeTab).toHaveBeenCalledTimes(1);
      expect(onChangeTab).toHaveBeenCalledWith('b');
    });
  });

  // Khung cuộn 84–716, đệm hàng 16px: ảnh kéo chỉ được đi trong 100–700.
  describe('SP-22 F14: the picture stops at the ends of the strip', () => {
    const picture = { left: 100, right: 300, width: 200, top: 0, bottom: 40, height: 40 };

    it.each([
      ['far before the first tab', -500, 0],
      ['far after the last tab', 1000, 400],
      ['inside the strip', 150, 150],
    ])('limits the horizontal move %s and drops the vertical one', (_name, x, expected) => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('a');

      const transform = applyModifiers(x, picture);

      expect(transform.x).toBe(expected);
      expect(transform.y).toBe(0);
    });

    it('takes the limits of the strip again at each drag, and leaves a picture wider than the strip alone', () => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('a');
      expect(applyModifiers(-500, picture).x).toBe(0);
      act(() => dnd.props.onDragCancel({ active: { id: 'a' } }));

      layoutStrip(84, 250);
      startOn('a');

      expect(applyModifiers(-500, picture).x).toBe(-500);
    });

    it('leaves the move alone while the picture is not measured', () => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('a');

      expect(applyModifiers(-500, null).x).toBe(-500);
    });

    it('applies the limit to the whole drag, not to the picture only', () => {
      renderWithProviders(<Row />);

      expect(dnd.props.modifiers).toHaveLength(2);
      expect(dnd.overlay.modifiers).toBeUndefined();
    });
  });

  describe('SP-22 F14 + UI-17: the picture has a straight outer edge at the start of the strip only', () => {
    const wrapper = () => document.querySelector<HTMLElement>('[data-tab-drag-picture]') as HTMLElement;
    const ends = () => {
      expect(wrapper(), 'no wrapper around the drag picture').not.toBeNull();
      return ['data-at-start', 'data-at-end'].filter(name => wrapper().hasAttribute(name));
    };
    /** Chân cong bị cắt trên ảnh kéo đang hiện, theo các luật CSS áp vào nó. */
    const cutFeet = () => {
      const picture = wrapper().querySelector<HTMLElement>(`.${chrome.picture}`);
      expect(picture, 'no drag picture').not.toBeNull();
      const rules = styleRules(
        selector => selector.endsWith('::after') && (picture as HTMLElement).matches(selector.replace('::after', ''))
      );
      // Không khai và khai 0 đều là không cắt.
      return ['left', 'right'].filter(side => declared(rules, `--chrome-cut-${side}`).replace(/^0(px)?$/, '') !== '');
    };
    const moveTo = (left: number | null) =>
      act(() =>
        dnd.props.onDragMove({
          active: {
            id: 'b',
            rect: { current: { translated: left === null ? null : { left, right: left + 200, width: 200 } } },
          },
        })
      );

    it('draws the picture inside the wrapper and keeps the shield directly on body', async () => {
      renderWithProviders(<Row />);

      await startDrag('a');

      const copy = screen.getAllByText('label a').find(el => !el.closest('[role="tab"]')) as HTMLElement;
      expect(wrapper()).not.toBeNull();
      expect(wrapper()).toContainElement(copy);
      expect((shields()[0] as HTMLElement).parentElement).toBe(document.body);
    });

    it.each([
      ['a', ['data-at-start']],
      ['b', []],
      ['c', []],
    ])('when the drag of tab %s starts, marks %j', (id, expected) => {
      renderWithProviders(<Row />);

      startOn(id);

      expect(ends()).toEqual(expected);
    });

    // Vùng 100–700, chân 16px, ảnh rộng 200.
    it.each([
      [115, ['data-at-start']],
      [116, []],
      [485, []],
    ])('when the picture is at left %i while dragging, marks %j', (left, expected) => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('b');

      moveTo(left);

      expect(ends()).toEqual(expected);
    });

    // UI-17: ảnh đang giữ ở cuối dải (chưa thả) đủ hai chân.
    it.each([
      ['the last tab at its own place', 'c', 485, []],
      ['a middle tab held at the end', 'b', 485, []],
      ['the first tab dragged to the end', 'a', 485, []],
      ['a middle tab held at the start', 'b', 115, ['left']],
    ])('UI-17: the picture of %s (tab %s at left %i) cuts the feet %j', async (_name, id, left, expected) => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      await startDrag(id);

      moveTo(left);

      expect(cutFeet()).toEqual(expected);
    });

    it('marks no end when a drag is cancelled before it has started', () => {
      renderWithProviders(<Row />);

      act(() => dnd.props.onDragCancel({ active: { id: 'a' } }));

      expect(ends()).toEqual([]);
      expect(shields()).toHaveLength(0);
    });

    it('keeps the marks when the picture has no position', () => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('b');
      moveTo(115);

      moveTo(null);

      expect(ends()).toEqual(['data-at-start']);
    });

    it('marks the end the tab is dropped on, using the order before the move', () => {
      const ids = [...IDS];
      moveTab.mockImplementation((from: string, to: string) => {
        const target = ids.indexOf(to);
        ids.splice(target, 0, ...ids.splice(ids.indexOf(from), 1));
      });
      renderWithProviders(<Row ids={ids} />);
      startOn('a');
      expect(ends()).toEqual(['data-at-start']);

      // Thả xuống cuối: hết thẳng trái, và cuối dải không đánh dấu gì.
      act(() => dnd.props.onDragEnd({ active: { id: 'a' }, over: { id: 'c' } }));

      expect(ids).toEqual(['b', 'c', 'a']);
      expect(ends()).toEqual([]);

      // Thả lên đầu: chỗ sẽ tới được xét theo thứ tự trước khi đổi.
      startOn('a');
      act(() => dnd.props.onDragEnd({ active: { id: 'a' }, over: { id: 'b' } }));

      expect(ids).toEqual(['a', 'b', 'c']);
      expect(ends()).toEqual(['data-at-start']);
    });

    it('marks the place of the tab itself when it is dropped outside, or the drag is cancelled', () => {
      renderWithProviders(<Row />);
      layoutStrip(84, 716);
      startOn('a');
      moveTo(300);
      expect(ends()).toEqual([]);

      act(() => dnd.props.onDragCancel({ active: { id: 'a' } }));
      expect(ends()).toEqual(['data-at-start']);

      startOn('c');
      moveTo(115);
      expect(ends()).toEqual(['data-at-start']);
      act(() => dnd.props.onDragEnd({ active: { id: 'c' }, over: null }));
      expect(ends()).toEqual([]);
    });
  });

  describe('SP-22 F15: where the dragged tab goes', () => {
    it('does not jump back and forth when the hand shakes on the half way line', () => {
      renderWithProviders(<Row />);
      const detect = detector({ a: 0, b: 100 }, 'a');
      startOn('a');
      expect(detect(50)).toEqual([{ id: 'b' }]);

      for (const left of [49, 51, 49, 51]) expect(detect(left), `left ${left}`).toEqual([{ id: 'b' }]);
      // Không phủ chỗ nào: giữ chỗ trước.
      expect(detect(1000)).toEqual([{ id: 'b' }]);
    });

    it('takes a place further from the start as soon as it covers half of it', () => {
      renderWithProviders(<Row />);
      const detect = detector({ a: 0, b: 100, c: 200 }, 'a');
      startOn('a');
      expect(detect(50)).toEqual([{ id: 'b' }]);

      expect(detect(151)).toEqual([{ id: 'c' }]);
    });

    it('works the same way towards the left', () => {
      renderWithProviders(<Row />);
      const detect = detector({ a: 0, b: 100, c: 200 }, 'c');
      startOn('c');

      expect(detect(151)).toEqual([{ id: 'c' }]);
      expect(detect(150)).toEqual([{ id: 'b' }]);
      expect(detect(159)).toEqual([{ id: 'b' }]);
      expect(detect(160)).toEqual([{ id: 'c' }]);
    });

    it('takes a place on the other side at the same distance when the pointer jumps there', () => {
      renderWithProviders(<Row />);
      const detect = detector({ a: 0, b: 100, c: 200 }, 'b');
      startOn('b');
      expect(detect(200)).toEqual([{ id: 'c' }]);

      expect(detect(0)).toEqual([{ id: 'a' }]);
    });

    it('takes the covered place when the dragged tab has no size any more', () => {
      renderWithProviders(<Row />);
      const detect = detector({ b: 100 }, 'a');
      startOn('a');

      expect(detect(50)).toEqual([{ id: 'b' }]);
    });

    it('leaves a place that has no size any more', () => {
      renderWithProviders(<Row />);
      startOn('a');
      expect(detector({ a: 0, b: 100 }, 'a')(50)).toEqual([{ id: 'b' }]);

      expect(detector({ a: 0 }, 'a')(45)).toEqual([{ id: 'a' }]);
    });

    it.each([
      ['slides into place', false, { duration: 150, easing: 'ease-out' }],
      ['jumps into place when motion is reduced', true, null],
    ])('on drop the picture %s', (_name, reducedMotion, expected) => {
      motionState.reducedMotion = reducedMotion;

      renderWithProviders(<Row />);

      expect(dnd.overlay.dropAnimation).toEqual(expected);
    });

    // Ảnh kéo trượt về đúng chỗ tab (102–302), không phải khung bọc còn chứa chân cong (100–304).
    it('measures the tab inside the dragged element, not the element itself', () => {
      renderWithProviders(<Row />);
      const node = boxed(document.createElement('div'), 100, 10, 204, 40);
      const inner = boxed(document.createElement('div'), 102, 12, 200, 36);
      inner.setAttribute('role', 'tab');
      node.append(inner);

      expect(dnd.props.measuring?.draggable.measure(node)).toEqual({
        left: 102,
        top: 12,
        width: 200,
        height: 36,
        right: 302,
        bottom: 48,
      });
    });

    it('measures the element itself when it holds no tab', () => {
      renderWithProviders(<Row />);
      const node = boxed(document.createElement('div'), 100, 10, 204, 40);

      expect(dnd.props.measuring?.draggable.measure(node)).toMatchObject({
        left: 100,
        top: 10,
        width: 204,
        height: 40,
        right: 304,
        bottom: 50,
      });
    });

    it('changes only how the dragged element is measured, with the same object on every render', () => {
      const { rerender } = renderWithProviders(<Row />);
      const measuring = dnd.props.measuring;
      expect(measuring).toBeDefined();
      expect(Object.keys(measuring)).toEqual(['draggable']);

      rerender(<Row activeTab="b" />);

      expect(dnd.props.measuring).toBe(measuring);
    });

    it('PERF-F15-01: 100 moves with 20 tabs render no tab label and no picture again', async () => {
      const ids = Array.from({ length: 20 }, (_, i) => `t${i}`);
      const label = vi.fn((id: string) => <span>label {id}</span>);
      const getTabIds = () => ids;
      renderWithProviders(
        <Tabs value="t0">
          <SortableTabRow
            tabIds={ids}
            activeTab="t0"
            closable
            renderLabel={label}
            renderRow={renderRow}
            getTabIds={getTabIds}
            closeTab={closeTab}
            moveTab={moveTab}
            onChangeTab={onChangeTab}
          />
        </Tabs>
      );
      // Dải đủ rộng để giới hạn kéo không giữ ảnh đứng yên.
      layoutStrip(0, 10_000);
      await startDrag('t0');
      await settle();
      // Bộ đếm có chạy.
      expect(previewRender).toHaveBeenCalled();
      label.mockClear();
      previewRender.mockClear();

      for (let i = 1; i <= 100; i++) move(60 + i);
      await settle();

      // Tab đang kéo (ẩn) được dnd-kit render lại theo từng lần di chuyển (chứng tỏ các lần di chuyển có tác dụng);
      // các tab khác và ảnh kéo thì không.
      expect(label.mock.calls.some(([id]) => id === 't0')).toBe(true);
      expect(label.mock.calls.filter(([id]) => id !== 't0')).toEqual([]);
      expect(previewRender).not.toHaveBeenCalled();
      expect(onChangeTab).not.toHaveBeenCalled();
      expect(moveTab).not.toHaveBeenCalled();
    });
  });

  describe('scrolling to the active tab', () => {
    const scrollIntoView = () => vi.mocked(window.HTMLElement.prototype.scrollIntoView);

    it('scrolls when the active tab changes, not when the tabs are only reordered', () => {
      const { rerender } = renderWithProviders(<Row />);

      scrollIntoView().mockClear();
      rerender(<Row activeTab="b" />);
      expect(scrollIntoView().mock.contexts).toEqual([tab('b')]);

      scrollIntoView().mockClear();
      rerender(<Row ids={['b', 'a', 'c']} activeTab="b" />);
      expect(scrollIntoView()).not.toHaveBeenCalled();

      rerender(<Row ids={['b', 'a', 'c']} activeTab="" />);
      expect(scrollIntoView()).not.toHaveBeenCalled();
    });

    it('does not scroll under the pointer while a tab is dragged', async () => {
      const { rerender } = renderWithProviders(<Row />);
      await startDrag('a');
      scrollIntoView().mockClear();

      rerender(<Row activeTab="c" />);

      expect(scrollIntoView()).not.toHaveBeenCalled();
    });
  });
});
