import { Stack } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useReactFlow } from '@xyflow/react';
import { Search, Spline, Table2, X } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { type ChangeEvent, type MouseEvent, useCallback, useDeferredValue, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import ActionIcon from '@/components/buttons/ActionIcon';
import TruncatedText from '@/components/display/TruncatedText';
import FieldInput from '@/components/inputs/FieldInput';
import classes from '@/pages/erd/components/ErdPanels.module.css';
import { type ErdSelection, useErdStore } from '@/pages/erd/stores/erdStore';
import { DETAIL_MIN_ZOOM, erdNodeSize } from '@/pages/erd/utils/erdLayout';

type ListRow =
  | { type: 'group'; key: string; label: string; count: number }
  | { type: 'item'; key: string; label: string; selection: ErdSelection; nodeIds: string[] };

/** Chiều cao hàng (px) ở cỡ giao diện trung bình. */
const ROW_HEIGHT = 32;

/** Panel trái: tìm bảng và khoá ngoại; chọn một mục thì đưa nó vào giữa sơ đồ. */
function ErdObjectList({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const tables = useErdStore(s => s.tabs[tabId].tables);
  const fks = useErdStore(s => s.tabs[tabId].fks);
  const selected = useErdStore(s => s.tabs[tabId].selected);
  const select = useErdStore(s => s.select);
  const { getNode, getZoom, setCenter, fitView } = useReactFlow();
  const reducedMotion = useReducedMotion();

  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim().toLowerCase());
  const onChangeSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => setSearch(e.currentTarget.value), []);
  const onClickClear = useCallback(() => setSearch(''), []);

  const rows = useMemo((): ListRow[] => {
    const match = (row: ListRow) => row.label.toLowerCase().includes(keyword);
    const tableRows = tables
      .map(
        ({ id, schema, table, ghost }): ListRow => ({
          type: 'item',
          key: id,
          label: ghost ? `${schema}.${table}` : table,
          selection: { kind: 'table', id },
          nodeIds: [id],
        })
      )
      .filter(match);
    const fkRows = fks
      .map(
        ({ id, name, sourceId, targetId }): ListRow => ({
          type: 'item',
          key: id,
          label: name,
          selection: { kind: 'fk', id },
          nodeIds: [sourceId, targetId],
        })
      )
      .filter(match);
    return [
      { type: 'group', key: 'tables', label: t('erd.tables'), count: tableRows.length },
      ...tableRows,
      { type: 'group', key: 'fks', label: t('erd.foreignKeys'), count: fkRows.length },
      ...fkRows,
    ];
  }, [tables, fks, keyword, t]);

  const scale = useUiScale();
  const scrollRef = useRef<HTMLDivElement>(null);
  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => Math.round(ROW_HEIGHT * scale),
    getItemKey: index => rows[index].key,
    overscan: 10,
  });
  useRemeasureOnScale(virtualizer, scale);

  const onClickRow = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      const row = rows[Number(e.currentTarget.dataset.index)];
      if (row?.type !== 'item') return;
      select(tabId, row.selection);
      const node = getNode(row.nodeIds[0]);
      const table = tables.find(item => item.id === row.nodeIds[0]);
      if (!node || !table) return;
      const zoom = getZoom();
      const move = {
        duration: reducedMotion ? 0 : 300,
        // Mặc định ('smooth') thu nhỏ giữa đường nên phải vẽ hàng trăm bảng, giật ở sơ đồ lớn.
        interpolate: 'linear',
      } as const;
      if (row.selection.kind === 'fk') {
        // Đưa cả hai bảng vào giữa, thu nhỏ khi không vừa khung nhìn. Trần ít nhất là 1 để lần chọn sau được phóng lại.
        const nodes = row.nodeIds.map(id => ({ id }));
        void fitView({ ...move, nodes, includeHiddenNodes: true, maxZoom: Math.max(zoom, 1) });
        return;
      }
      const { width, height } = erdNodeSize(table);
      void setCenter(node.position.x + width / 2, node.position.y + height / 2, {
        ...move,
        // Đang thu nhỏ quá mức (sau khi xem khoá ngoại ở xa) thì phóng tới mức còn thấy cột.
        zoom: Math.max(zoom, DETAIL_MIN_ZOOM),
      });
    },
    [rows, tables, select, tabId, getNode, getZoom, setCenter, fitView, reducedMotion]
  );

  return (
    <Stack h="100%" gap="0.5rem" pt="0.75rem">
      <FieldInput
        type="search"
        mx="0.75rem"
        radius="xl"
        aria-label={t('erd.search')}
        placeholder={t('erd.search')}
        value={search}
        onChange={onChangeSearch}
        leftSection={<Search size="1rem" />}
        rightSection={
          search ? (
            <ActionIcon
              className="ds-quiet"
              size="sm"
              radius="xl"
              tooltip={t('common:button.clear')}
              onClick={onClickClear}
            >
              <X size="0.875rem" />
            </ActionIcon>
          ) : null
        }
      />
      <div ref={scrollRef} className={classes.list}>
        <div style={{ position: 'relative', height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(item => {
            const row = rows[item.index];
            const position = { height: item.size, transform: `translateY(${item.start}px)` };
            if (row.type === 'group') {
              return (
                <div key={item.key} className={`${classes.row} ds-label`} style={position}>
                  {`${row.label} (${row.count})`}
                </div>
              );
            }
            const Icon = row.selection.kind === 'table' ? Table2 : Spline;
            const isSelected = selected?.kind === row.selection.kind && selected.id === row.selection.id;
            return (
              <button
                key={item.key}
                type="button"
                className={`${classes.row} ${classes.item} ds-row`}
                data-index={item.index}
                data-selected={isSelected || undefined}
                aria-pressed={isSelected}
                style={position}
                onClick={onClickRow}
              >
                <Icon size="1rem" className={classes.icon} />
                <TruncatedText size="sm">{row.label}</TruncatedText>
              </button>
            );
          })}
        </div>
      </div>
    </Stack>
  );
}

export default ErdObjectList;
