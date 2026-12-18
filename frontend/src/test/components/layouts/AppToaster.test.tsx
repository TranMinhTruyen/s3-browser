import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AppToaster from '@/components/layouts/AppToaster';

const toaster = vi.hoisted(() => ({ props: undefined as Record<string, unknown> | undefined }));
vi.mock('sonner', () => ({
  Toaster: (props: Record<string, unknown>) => {
    toaster.props = props;
    return <div>toaster</div>;
  },
}));

describe('AppToaster (shared by the main window and the ERD window)', () => {
  it('renders one top-centered toaster with close button, rich colors and a 5 second duration', () => {
    render(<AppToaster />);

    expect(screen.getByText('toaster')).toBeInTheDocument();
    expect(toaster.props).toMatchObject({
      position: 'top-center',
      richColors: true,
      closeButton: true,
      duration: 5000,
    });
  });

  it('sizes toasts in rem so they follow the interface size', () => {
    render(<AppToaster />);

    expect(toaster.props?.style).toEqual({ '--width': '22.25rem' });
    expect(toaster.props?.toastOptions).toEqual({
      style: {
        fontSize: 'var(--mantine-font-size-sm)',
        padding: '1rem',
        borderRadius: 'var(--mantine-radius-md)',
        border: '1px solid var(--ds-hairline)',
        boxShadow: 'none',
      },
    });
  });
});
