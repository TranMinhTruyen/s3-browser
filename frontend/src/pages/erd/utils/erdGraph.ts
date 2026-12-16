import type { SchemaMetadataOutput } from '@wails/S3Browser/models';
import { type Edge, MarkerType } from '@xyflow/react';
import { erdRowCenter } from '@/pages/erd/utils/erdLayout';

type ErdColumn = { name: string; type: string; notNull: boolean; pk: boolean; fk: boolean };

/** Một bảng của sơ đồ; `ghost` là bảng ngoài schema đang xem mà một khoá ngoại trỏ tới. */
export type ErdTable = { id: string; schema: string; table: string; columns: ErdColumn[]; ghost: boolean };

export type ErdFk = {
  id: string;
  name: string;
  sourceId: string;
  columns: string[];
  targetId: string;
  refSchema: string;
  refTable: string;
  refColumns: string[];
};

/** Id node: hai tên qua `encodeURIComponent` nên không trùng nhau khi tên có dấu chấm hay dấu gạch chéo. */
const erdTableId = (schema: string, table: string): string =>
  `${encodeURIComponent(schema)}/${encodeURIComponent(table)}`;

/** `sourceOffset`, `targetOffset`: khoảng cách (px) từ mép trên của bảng tới giữa hàng cột. */
export type ErdEdge = Edge<{ fkId: string; sourceOffset: number; targetOffset: number }>;

/**
 * Đổi metadata của `schema` thành bảng và khoá ngoại (bỏ view). Khoá ngoại trỏ bảng không có trong kết quả
 * thì thêm một bảng ghost chỉ gồm các cột được tham chiếu.
 */
export function buildErdGraph(meta: SchemaMetadataOutput, schema: string): { tables: ErdTable[]; fks: ErdFk[] } {
  const source = (meta.schemas ?? []).find(s => s.name === schema)?.tables.filter(t => !t.view) ?? [];
  const tables = new Map<string, ErdTable>();
  const fks: ErdFk[] = [];

  for (const t of source) {
    const id = erdTableId(schema, t.name);
    const fkColumns = new Set((t.foreignKeys ?? []).flatMap(fk => fk.columns));
    tables.set(id, {
      id,
      schema,
      table: t.name,
      ghost: false,
      columns: t.columns.map(c => ({
        name: c.name,
        type: c.type,
        notNull: c.notNull,
        pk: c.pk > 0,
        fk: fkColumns.has(c.name),
      })),
    });
  }

  for (const t of source) {
    const sourceId = erdTableId(schema, t.name);
    (t.foreignKeys ?? []).forEach((fk, index) => {
      const targetId = erdTableId(fk.refSchema, fk.refTable);
      let target = tables.get(targetId);
      if (!target) {
        target = { id: targetId, schema: fk.refSchema, table: fk.refTable, columns: [], ghost: true };
        tables.set(targetId, target);
      }
      if (target.ghost) {
        for (const name of fk.refColumns) {
          if (!target.columns.some(c => c.name === name)) {
            target.columns.push({ name, type: '', notNull: false, pk: false, fk: false });
          }
        }
      }
      fks.push({
        id: `${sourceId}#${index}`,
        name: fk.name,
        sourceId,
        columns: fk.columns,
        targetId,
        refSchema: fk.refSchema,
        refTable: fk.refTable,
        refColumns: fk.refColumns,
      });
    });
  }

  return { tables: [...tables.values()], fks };
}

/** Một edge cho mỗi cặp cột (bỏ cặp không rõ cột đích, vd. SQLite trỏ bảng không tồn tại); nhãn (tên khoá ngoại) chỉ ở cặp đầu. */
export function toEdges(tables: ErdTable[], fks: ErdFk[], rootPx: number): ErdEdge[] {
  const byId = new Map(tables.map(t => [t.id, t]));
  // Không thấy cột (metadata lệch) thì `findIndex` là -1: đường nối vào header của bảng.
  const offset = (tableId: string, column: string) =>
    erdRowCenter(byId.get(tableId)?.columns.findIndex(c => c.name === column) ?? 0, rootPx);
  return fks.flatMap(fk =>
    fk.columns.slice(0, fk.refColumns.length).map((column, i) => ({
      id: `${fk.id}:${i}`,
      source: fk.sourceId,
      target: fk.targetId,
      type: 'fk',
      markerEnd: { type: MarkerType.ArrowClosed },
      data: {
        fkId: fk.id,
        sourceOffset: offset(fk.sourceId, column),
        targetOffset: offset(fk.targetId, fk.refColumns[i]),
      },
      ...(i === 0 ? { label: fk.name } : {}),
    }))
  );
}
