import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ErdFkEdge from '@/pages/erd/components/ErdFkEdge';

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);

type EdgeProps = ComponentProps<typeof ErdFkEdge>;
const renderEdge = (extra: Record<string, unknown>) =>
  render(<ErdFkEdge {...({ id: 'e1', sourceY: 100, targetY: 200, ...extra } as unknown as EdgeProps)} />);

describe('ErdFkEdge', () => {
  it('adds the row offsets to the source and target y', () => {
    renderEdge({ data: { fkId: 'f', sourceOffset: 30, targetOffset: 12 } });

    const edge = screen.getByTestId('smooth-edge');
    expect(edge).toHaveAttribute('data-source-y', '130');
    expect(edge).toHaveAttribute('data-target-y', '212');
    expect(edge).toHaveAttribute('data-id', 'e1');
  });

  it('adds nothing when the edge has no data', () => {
    renderEdge({ data: undefined });

    const edge = screen.getByTestId('smooth-edge');
    expect(edge).toHaveAttribute('data-source-y', '100');
    expect(edge).toHaveAttribute('data-target-y', '200');
  });
});
