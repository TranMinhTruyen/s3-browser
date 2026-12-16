import { fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdConnectLine from '@/pages/erd/components/ErdConnectLine';
import { erdNodeSize, erdRowCenter } from '@/pages/erd/utils/erdLayout';
import { ORDERS } from '@/test/_helpers/erd';
import { flow } from '@/test/_helpers/xyflowMock';

vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock);

const POSITION = { x: 100, y: 50 };
const { width } = erdNodeSize(ORDERS);
const rowY = POSITION.y + erdRowCenter(1);
const path = (container: HTMLElement) => container.querySelector('path') as SVGPathElement;
const move = (x: number, y: number) => fireEvent.mouseMove(window, { clientX: x, clientY: y });

describe('ErdConnectLine', () => {
  beforeEach(() => {
    flow.reset();
    flow.api.getNode.mockReturnValue({ id: ORDERS.id, position: POSITION, data: { table: ORDERS } });
  });

  it('draws inside the viewport portal, hidden from assistive technology, with an empty path at first', () => {
    const { container, getByTestId } = render(<ErdConnectLine source={{ tableId: ORDERS.id, column: 'user_id' }} />);

    expect(getByTestId('viewport-portal')).toContainElement(container.querySelector('svg'));
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(path(container)).not.toHaveAttribute('d');
    expect(flow.api.getNode).toHaveBeenCalledWith(ORDERS.id);
  });

  it('leaves from the right edge of the source row when the pointer is on the right side', () => {
    const { container } = render(<ErdConnectLine source={{ tableId: ORDERS.id, column: 'user_id' }} />);

    move(900, 300);

    expect(flow.api.screenToFlowPosition).toHaveBeenCalledWith({ x: 900, y: 300 });
    expect(path(container)).toHaveAttribute('d', `M${POSITION.x + width},${rowY} L900,300`);
  });

  it('leaves from the left edge when the pointer is left of the middle of the node', () => {
    const { container } = render(<ErdConnectLine source={{ tableId: ORDERS.id, column: 'user_id' }} />);

    move(20, 10);

    expect(path(container)).toHaveAttribute('d', `M${POSITION.x},${rowY} L20,10`);
  });

  it('converts the pointer from screen to flow coordinates', () => {
    flow.api.screenToFlowPosition.mockImplementation(({ x, y }: { x: number; y: number }) => ({ x: x / 2, y: y / 2 }));
    const { container } = render(<ErdConnectLine source={{ tableId: ORDERS.id, column: 'id' }} />);

    move(1000, 400);

    expect(path(container)).toHaveAttribute('d', `M${POSITION.x + width},${POSITION.y + erdRowCenter(0)} L500,200`);
  });

  it('stops following the pointer after unmount', () => {
    const { container, unmount } = render(<ErdConnectLine source={{ tableId: ORDERS.id, column: 'user_id' }} />);
    const line = path(container);
    unmount();

    move(900, 300);

    expect(line).not.toHaveAttribute('d');
  });

  it('draws nothing and listens to nothing when the source node is gone', () => {
    flow.api.getNode.mockReturnValue(undefined);
    const { container } = render(<ErdConnectLine source={{ tableId: 'gone', column: 'x' }} />);

    move(900, 300);

    expect(flow.api.screenToFlowPosition).not.toHaveBeenCalled();
    expect(path(container)).not.toHaveAttribute('d');
  });
});
