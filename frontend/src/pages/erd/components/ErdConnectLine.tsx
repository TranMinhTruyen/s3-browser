import { useReactFlow, ViewportPortal } from '@xyflow/react';
import { useEffect, useRef } from 'react';
import classes from '@/pages/erd/components/ErdCanvas.module.css';
import type { ErdNode } from '@/pages/erd/components/ErdTableNode';
import type { ErdColumnRef } from '@/pages/erd/hooks/useFkPicker';
import { erdNodeSize, erdRowCenter } from '@/pages/erd/utils/erdLayout';

/** Đường nối tạm từ cột đã chọn tới con trỏ; ghi thẳng vào `d` nên di chuột không render lại sơ đồ. */
function ErdConnectLine({ source }: { source: ErdColumnRef }) {
  const { getNode, screenToFlowPosition } = useReactFlow<ErdNode>();
  const pathRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    const node = getNode(source.tableId);
    if (!node) return;
    const { table } = node.data;
    const { width } = erdNodeSize(table);
    const y = node.position.y + erdRowCenter(table.columns.findIndex(c => c.name === source.column));

    const onMouseMove = (e: MouseEvent) => {
      const to = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      // Đi ra từ mép gần con trỏ hơn.
      const x = node.position.x + (to.x < node.position.x + width / 2 ? 0 : width);
      pathRef.current?.setAttribute('d', `M${x},${y} L${to.x},${to.y}`);
    };
    window.addEventListener('mousemove', onMouseMove);
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, [getNode, screenToFlowPosition, source]);

  return (
    <ViewportPortal>
      <svg className={classes.connectLine} aria-hidden="true">
        <path ref={pathRef} />
      </svg>
    </ViewportPortal>
  );
}

export default ErdConnectLine;
