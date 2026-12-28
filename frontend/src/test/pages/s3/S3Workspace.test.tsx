import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import S3Workspace from '@/pages/s3/S3Workspace';
import { describeNavbarSplit } from '@/test/_helpers/navbarSplit';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';
import { declared, styleRules } from '@/test/_helpers/styleRules';
import '@/common/theme/design.css';

vi.mock('@/pages/s3/navbar/S3Navbar', () => ({ default: () => <div>left navbar</div> }));
vi.mock('@/pages/s3/S3TabPage', () => ({ default: () => <div>tab page</div> }));

describe('S3Workspace', () => {
  it('renders the navbar and the tab page in two panes', () => {
    renderWithProviders(<S3Workspace />);

    expect(screen.getByText('left navbar')).toBeInTheDocument();
    expect(screen.getByText('tab page')).toBeInTheDocument();
    expect(screen.getByText('left navbar').closest('.mantine-Splitter-pane')).not.toBe(
      screen.getByText('tab page').closest('.mantine-Splitter-pane')
    );
    expect(document.querySelectorAll('.mantine-Splitter-pane')).toHaveLength(2);
  });

  it('keeps a 1px divider without a thumb, one separator between the panes (RG-F4-02)', () => {
    renderWithProviders(<S3Workspace />);

    const root = document.querySelector<HTMLElement>('.mantine-Splitter-root');
    expect(root?.style.getPropertyValue('--splitter-line-size')).toBe('calc(0.0625rem * var(--mantine-scale))');
    expect(document.querySelector('.mantine-Splitter-thumb')).toBeNull();
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    expect(screen.getByRole('separator')).toHaveAttribute('aria-orientation', 'horizontal');
  });

  // SP-22 F4 bước 3 (UI-5): dải kéo trong suốt thay đường kẻ.
  it('styles its separator with ds-split instead of a handle color', () => {
    renderWithProviders(<S3Workspace />);

    const root = document.querySelector<HTMLElement>('.mantine-Splitter-root');
    expect(screen.getByRole('separator')).toHaveClass('ds-split');
    expect(root?.style.getPropertyValue('--splitter-handle-color')).toBe('');
  });
});

describeNavbarSplit(() => <S3Workspace />);

// SP-22 F4 bước 3: luật `.ds-split` trong design.css, dùng chung cho hai workspace.
describe('ds-split divider style (F4)', () => {
  const rest = () => styleRules(s => s === '.ds-split.ds-split');

  it('is transparent at rest', () => {
    expect(declared(rest(), 'background-color') || declared(rest(), 'background')).toBe('transparent');
  });

  it('has a wider grab area around the line', () => {
    const before = styleRules(s => s.startsWith('.ds-split') && /::?before$/.test(s));

    expect(declared(before, 'position')).toBe('absolute');
    // jsdom ghi lại `inset: 0 -0.25rem` thành dạng có đơn vị.
    expect(declared(before, 'inset')).toBe('0px -0.25rem');
  });

  it.each([':hover', '[data-active]', ':focus-visible'])('turns to the accent color on %s', state => {
    const rules = styleRules(s => s.startsWith('.ds-split') && s.includes(state));

    expect(declared(rules, 'background-color') || declared(rules, 'background')).toBe('var(--ds-accent)');
  });
});
