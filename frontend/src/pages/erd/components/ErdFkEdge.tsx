import { type EdgeProps, SmoothStepEdge } from '@xyflow/react';
import { memo } from 'react';
import type { ErdEdge } from '@/pages/erd/utils/erdGraph';

/** Đường khoá ngoại nối đúng hàng cột: mỗi bảng chỉ có một mốc ở góc trên mỗi bên nên cộng thêm độ lệch tới hàng. */
function ErdFkEdge(props: EdgeProps<ErdEdge>) {
  const { data, sourceY, targetY } = props;
  return (
    <SmoothStepEdge
      {...props}
      sourceY={sourceY + (data?.sourceOffset ?? 0)}
      targetY={targetY + (data?.targetOffset ?? 0)}
    />
  );
}

export default memo(ErdFkEdge);
