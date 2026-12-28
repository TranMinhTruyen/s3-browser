import { DndContext } from '@dnd-kit/core';
import { Tabs } from '@mantine/core';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import chrome from '@/components/tabs/chromeTab.module.css';
import SortableTab from '@/components/tabs/SortableTab';
import classes from '@/components/tabs/SortableTab.module.css';
import TabDragPreview from '@/components/tabs/TabDragPreview';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { cascaded, declared, styleRules } from '@/test/_helpers/styleRules';

describe('TabDragPreview', () => {
  it('renders the tab label for the given tab id without a tab role', () => {
    renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable={false} />);
    expect(screen.getByText('label t1')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('renders a non-interactive close icon when closable', () => {
    const { container } = renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable />);
    const close = container.querySelector('.mantine-CloseButton-root') as HTMLElement;
    expect(close).toBeInTheDocument();
    expect(close.style.pointerEvents).toBe('none');
    expect(close).toHaveClass(classes.close);
    expect(close.style.getPropertyValue('--cb-size')).toBe('');
    expect(close.style.getPropertyValue('--cb-icon-size')).toBe('');
  });

  it('renders no close icon when not closable', () => {
    const { container } = renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable={false} />);
    expect(container.querySelector('.mantine-CloseButton-root')).not.toBeInTheDocument();
  });

  const previewRoot = () => screen.getByText('label t1').closest('.mantine-Group-root') as HTMLElement;

  /** Luật `::after` (hai chân cong) áp vào phần tử. */
  const feetRules = (element: Element) =>
    styleRules(selector => selector.endsWith('::after') && element.matches(selector.replace('::after', '')));
  const CUT = 'calc(var(--chrome-foot) + 1px)';

  // UI-14: ảnh kéo liền nội dung như tab đang chọn, không còn là viên bo tròn tách rời.
  it('SP-22 F14: the picture is marked as the selected tab and keeps only the strip variables inline', () => {
    renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable />);
    const root = previewRoot();

    // Không so với class `undefined`.
    expect(chrome.picture).toBeTruthy();
    expect(root).toHaveClass(chrome.tab!, chrome.picture!);
    expect(root).toHaveAttribute('data-active');
    expect(root.style.cursor).toBe('grabbing');
    expect(root.style.getPropertyValue('--chrome-join')).toBe('calc(var(--ds-tab-gap) + 1px)');
    expect(root.style.getPropertyValue('--chrome-spill-start')).toBe('1px');
    for (const property of ['background', 'background-color', 'color', 'border', 'border-radius']) {
      expect(root.style.getPropertyValue(property), property).toBe('');
    }
  });

  it('SP-22 F14: the picture takes the colours, the shape and the curved feet of the selected tab', () => {
    renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable />);
    const root = previewRoot();
    const stripFoot = declared(
      styleRules(selector => selector === `.${chrome.strip}`),
      '--chrome-foot'
    );

    expect(stripFoot).not.toBe('');
    expect(cascaded(root, '--chrome-foot')).toBe(stripFoot);
    expect(cascaded(root, '--chrome-bg')).toBe('var(--mantine-color-body)');
    expect(cascaded(root, '--chrome-line')).toBe('var(--ds-hairline)');
    expect(cascaded(root, 'position')).toBe('relative');
    expect(cascaded(root, 'border-radius')).toBe('var(--mantine-radius-md)');
    expect(cascaded(root, 'background-color')).toBe('var(--chrome-bg)');
    expect(cascaded(root, 'color')).toBe('var(--ds-accent)');
    expect(declared(feetRules(root), 'clip-path')).toBe(
      'inset(0 var(--chrome-cut-right, 0px) 0 var(--chrome-cut-left, 0px))'
    );
  });

  // Ảnh chạm đầu trái của dải: chân trái bị cắt nên mép ngoài thẳng. UI-17: chân phải không bao giờ bị cắt, kể cả ở
  // cuối dải (giống tab cuối sau khi thả).
  it.each([
    ['data-at-start', CUT, ''],
    ['data-at-end', '', ''],
    ['data-neither', '', ''],
  ])('SP-22 F14 + UI-17: inside a wrapper with %s only the left foot can be cut off', (attribute, left, right) => {
    renderWithProviders(
      <div {...{ [attribute]: true }}>
        <TabDragPreview label={<span>label t1</span>} closable />
      </div>
    );
    const rules = feetRules(previewRoot());

    expect(declared(rules, '--chrome-cut-left')).toBe(left);
    expect(declared(rules, '--chrome-cut-right')).toBe(right);
  });

  // Ảnh đi theo con trỏ: nhãn bên trong không được nhận chuột, nếu không tooltip của nhãn mở ra khi đang kéo.
  it('SP-22 F11: the label does not receive the mouse', () => {
    renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable />);

    const wrapper = screen.getByText('label t1').parentElement as HTMLElement;

    expect(wrapper.style.pointerEvents).toBe('none');
  });

  it('UI-11: keeps the padding and size of the real tab so the label does not jump when a drag starts', () => {
    renderWithProviders(
      <>
        <DndContext>
          <Tabs value="t1">
            <Tabs.List>
              <SortableTab
                tabId="t1"
                renderLabel={() => <span>real tab</span>}
                closable
                sortable
                onClickClose={vi.fn()}
                onMoveTab={vi.fn()}
              />
            </Tabs.List>
          </Tabs>
        </DndContext>
        <TabDragPreview label={<span>label t1</span>} closable />
      </>
    );
    const tab = screen.getByRole('tab').style;
    const preview = previewRoot().style;
    const box = (s: CSSStyleDeclaration) =>
      ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-block', 'height'].map(p =>
        s.getPropertyValue(p)
      );

    expect(box(preview)).toEqual(box(tab));
    // Không so hai chuỗi rỗng với nhau.
    expect(preview.paddingLeft).not.toBe('');
    expect(preview.height).not.toBe('');
    expect(preview.width).toBe(tab.minWidth);
    expect(preview.width).toBe(tab.maxWidth);
  });
});
