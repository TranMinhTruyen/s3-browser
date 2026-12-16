import ELK from 'elkjs/lib/elk-api';
import workerUrl from 'elkjs/lib/elk-worker.min.js?url';
import type { ErdFk, ErdTable } from '@/pages/erd/utils/erdGraph';

export type ErdPositions = Record<string, { x: number; y: number }>;

// Kích thước node tính theo rem (khớp ErdTableNode): rộng 16, header 2, mỗi cột 1.5.
const NODE_WIDTH_REM = 16;
const NODE_HEADER_REM = 2;
const NODE_ROW_REM = 1.5;

/** Thu nhỏ dưới mức này thì chữ cột dưới 4px, không đọc được, nên bảng chỉ vẽ khung và header để sơ đồ nghìn bảng vẫn mượt. */
export const DETAIL_MIN_ZOOM = 0.3;

let elk: InstanceType<typeof ELK> | null = null;

/** Cỡ phông gốc hiện tại (px): 14/16/18 theo thiết lập cỡ giao diện. */
export const getRootPx = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** Kích thước node (px) để ELK xếp trước khi node được vẽ. */
export const erdNodeSize = (table: ErdTable, rootPx: number = getRootPx()): { width: number; height: number } => ({
  width: NODE_WIDTH_REM * rootPx,
  height: (NODE_HEADER_REM + NODE_ROW_REM * table.columns.length) * rootPx,
});

/** Tung độ (px) giữa hàng cột thứ `index`, tính từ mép trên của node. */
export const erdRowCenter = (index: number, rootPx: number = getRootPx()): number =>
  (NODE_HEADER_REM + NODE_ROW_REM * (index + 0.5)) * rootPx;

/** Xếp vị trí các bảng theo lớp, từ trái sang phải; ELK chạy trong Web Worker nên không chặn luồng chính. */
export async function layoutErd(tables: ErdTable[], fks: ErdFk[], rootPx: number = getRootPx()): Promise<ErdPositions> {
  if (tables.length === 0) return {};
  elk ??= new ELK({ workerUrl });
  const ids = new Set(tables.map(t => t.id));
  const result = await elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.spacing.nodeNodeBetweenLayers': '120',
      'elk.spacing.nodeNode': '40',
      'elk.spacing.componentComponent': '60',
    },
    children: tables.map(t => ({ id: t.id, ...erdNodeSize(t, rootPx) })),
    // Khoá ngoại tự tham chiếu không ảnh hưởng thứ tự lớp nên không đưa vào ELK.
    edges: fks
      .filter(fk => fk.sourceId !== fk.targetId && ids.has(fk.targetId))
      .map(fk => ({ id: fk.id, sources: [fk.sourceId], targets: [fk.targetId] })),
  });
  const positions: ErdPositions = {};
  for (const child of result.children ?? []) {
    positions[child.id] = { x: child.x ?? 0, y: child.y ?? 0 };
  }
  return positions;
}
