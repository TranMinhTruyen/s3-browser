import { DndContext } from '@dnd-kit/core';
import { Tabs } from '@mantine/core';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SortableTab from '@/components/tabs/SortableTab';
import classes from '@/components/tabs/SortableTab.module.css';
import TabDragPreview from '@/components/tabs/TabDragPreview';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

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

  it('UI-11: looks like the selected tab, as a detached rounded chip', () => {
    renderWithProviders(<TabDragPreview label={<span>label t1</span>} closable />);
    const { style } = previewRoot();

    expect(style.background).toBe('var(--mantine-color-body)');
    expect(style.color).toBe('var(--ds-accent)');
    expect(style.border).toBe('1px solid var(--ds-hairline)');
    expect(style.borderRadius).toBe('var(--mantine-radius-md)');
    expect(style.cursor).toBe('grabbing');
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
