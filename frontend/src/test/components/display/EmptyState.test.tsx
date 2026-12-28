import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import EmptyState from '@/components/display/EmptyState';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

describe('EmptyState', () => {
  it('shows the text in muted color without an icon by default', () => {
    const { container } = renderWithProviders(<EmptyState text="Nothing here" />);

    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    expect(screen.getByText('Nothing here').getAttribute('style')).toContain('var(--ds-muted)');
    expect(container.querySelector('.lucide-triangle-alert')).not.toBeInTheDocument();
  });

  it('shows the text with a warning icon in error color for kind="error"', () => {
    const { container } = renderWithProviders(<EmptyState text="Load failed" kind="error" />);

    expect(screen.getByText('Load failed').getAttribute('style')).toContain('var(--mantine-color-error)');
    expect(container.querySelector('.lucide-triangle-alert')).toBeInTheDocument();
  });

  it('treats kind="empty" the same as the default', () => {
    const { container } = renderWithProviders(<EmptyState text="Empty" kind="empty" />);

    expect(container.querySelector('.lucide-triangle-alert')).not.toBeInTheDocument();
    expect(screen.getByText('Empty').getAttribute('style')).toContain('var(--ds-muted)');
  });
});
