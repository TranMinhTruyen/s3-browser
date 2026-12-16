import { type ReactNode, useEffect } from 'react';
import { vi } from 'vitest';

/**
 * Giả `@xyflow/react` cho test của `pages/erd`: jsdom không có layout nên React Flow thật không dựng node. Mock chỉ giữ
 * những gì component dùng: `ReactFlow` lưu prop để test gọi handler, `useReactFlow` trả các hàm giả dùng chung.
 * Dùng: `vi.mock('@xyflow/react', async () => (await import('@/test/_helpers/xyflowMock')).xyflowMock)`.
 */
type AnyProps = Record<string, any>;

export const flow = {
  /** Prop của lần render `ReactFlow` mới nhất. */
  props: undefined as AnyProps | undefined,
  /** Gọi `onInit` sau lần mount đầu như React Flow thật. */
  autoInit: true,
  /** Mức zoom mà `useViewportStore` trả về. */
  zoom: 1,
  api: {
    getNodes: vi.fn(),
    getNode: vi.fn(),
    getViewport: vi.fn(),
    getZoom: vi.fn(),
    setCenter: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    fitView: vi.fn(),
    screenToFlowPosition: vi.fn(),
  },
  reset() {
    flow.props = undefined;
    flow.autoInit = true;
    flow.zoom = 1;
    for (const fn of Object.values(flow.api)) fn.mockReset();
    flow.api.getNodes.mockReturnValue([]);
    flow.api.getViewport.mockReturnValue({ x: 0, y: 0, zoom: 1 });
    flow.api.getZoom.mockReturnValue(1);
    flow.api.screenToFlowPosition.mockImplementation((p: { x: number; y: number }) => p);
  },
};

function ReactFlow(props: AnyProps) {
  const { onInit } = props;
  useEffect(() => {
    flow.props = props;
  });
  useEffect(() => {
    if (flow.autoInit) onInit?.({});
  }, [onInit]);
  return <div data-testid="flow">{props.children}</div>;
}

export const xyflowMock = {
  MarkerType: { ArrowClosed: 'arrowclosed' },
  Position: { Left: 'left', Right: 'right' },
  ReactFlowProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  ReactFlow,
  BackgroundVariant: { Lines: 'lines' },
  Background: (props: AnyProps) => <div data-testid="background" data-id={props.id} data-gap={props.gap} />,
  MiniMap: (props: AnyProps) => (
    <div
      data-testid="minimap"
      data-width={props.width}
      data-height={props.height}
      data-mask-stroke-color={props.maskStrokeColor}
      data-mask-stroke-width={props.maskStrokeWidth}
    />
  ),
  Panel: ({ children }: { children: ReactNode }) => <div data-testid="panel">{children}</div>,
  ViewportPortal: ({ children }: { children: ReactNode }) => <div data-testid="viewport-portal">{children}</div>,
  Handle: (props: AnyProps) => (
    <span data-handle={props.id} data-type={props.type} data-connectable={String(props.isConnectable)} />
  ),
  SmoothStepEdge: (props: AnyProps) => (
    <div data-testid="smooth-edge" data-source-y={props.sourceY} data-target-y={props.targetY} data-id={props.id} />
  ),
  useReactFlow: () => flow.api,
  useViewportStore: (selector: (state: AnyProps) => unknown) => selector({ transform: [0, 0, flow.zoom] }),
};
