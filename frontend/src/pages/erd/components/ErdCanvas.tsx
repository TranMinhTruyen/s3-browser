import '@xyflow/react/dist/base.css';
import { Center, Group, Loader, Stack, Text, useComputedColorScheme } from '@mantine/core';
import * as AppEvents from '@wails/events';
import { Events, Window } from '@wailsio/runtime';
import {
  Background,
  BackgroundVariant,
  type FitViewOptions,
  MiniMap,
  type NodeHandle,
  type OnNodesChange,
  Panel,
  Position,
  ReactFlow,
  useReactFlow,
  useViewportStore,
} from '@xyflow/react';
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUiScale } from '@/common/hooks/useUiScale';
import ActionIcon from '@/components/buttons/ActionIcon';
import classes from '@/pages/erd/components/ErdCanvas.module.css';
import ErdConnectLine from '@/pages/erd/components/ErdConnectLine';
import ErdFkEdge from '@/pages/erd/components/ErdFkEdge';
import ErdTableNode, { type ErdNode } from '@/pages/erd/components/ErdTableNode';
import { useFkPickerContext } from '@/pages/erd/hooks/useFkPicker';
import { type ErdTab, useErdStore } from '@/pages/erd/stores/erdStore';
import { type ErdEdge, toEdges } from '@/pages/erd/utils/erdGraph';
import { DETAIL_MIN_ZOOM, type ErdPositions, erdNodeSize, getRootPx } from '@/pages/erd/utils/erdLayout';

// Hằng ngoài component: React Flow yêu cầu tham chiếu ổn định.
const NODE_TYPES = { table: ErdTableNode };
const EDGE_TYPES = { fk: ErdFkEdge };
// `includeHiddenNodes`: tính cả bảng ngoài khung nhìn, vốn chưa được vẽ (`onlyRenderVisibleElements`) nên chưa có số đo.
const FIT_OPTIONS: FitViewOptions = { includeHiddenNodes: true, padding: '5%', maxZoom: 1 };
const PRO_OPTIONS = { hideAttribution: true };
const GRID_GAP = 20;
const GRID_MAJOR_GAP = 100;
/** Thu nhỏ dưới mức này thì ô nhỏ của lưới sát nhau thành mảng xám nên chỉ vẽ ô lớn. */
const GRID_MIN_ZOOM = 0.3;
const MINIMAP_WIDTH = 176;
const MINIMAP_HEIGHT = 120;

/**
 * Mốc đường nối ở góc trên hai bên bảng, khai báo sẵn vì bảng ngoài khung nhìn (`onlyRenderVisibleElements`) không có DOM
 * để đo. Chỉ một cặp mỗi bảng (`ErdFkEdge` cộng độ lệch tới hàng cột): mốc theo từng cột làm sơ đồ nghìn bảng rất chậm.
 */
const buildHandles = (width: number): NodeHandle[] => [
  { type: 'target', position: Position.Left, x: 0, y: -0.5, width: 1, height: 1 },
  { type: 'source', position: Position.Right, x: width, y: -0.5, width: 1, height: 1 },
];

const buildNodes = ({ tables, positions, rootPx }: ErdTab): ErdNode[] =>
  tables.map(table => {
    const { width, height } = erdNodeSize(table, rootPx);
    return {
      id: table.id,
      type: 'table',
      position: positions[table.id] ?? { x: 0, y: 0 },
      width,
      height,
      // Có sẵn số đo thì bảng vào khung nhìn không làm cả sơ đồ render lại.
      measured: { width, height },
      handles: buildHandles(width),
      data: { table },
    };
  });

/** Nền lưới: ô nhỏ nét nhạt, cứ 5 ô có một nét đậm hơn. */
function ErdGrid() {
  const showMinor = useViewportStore(s => s.transform[2] >= GRID_MIN_ZOOM);
  return (
    <>
      {showMinor && <Background id="minor" variant={BackgroundVariant.Lines} gap={GRID_GAP} color="var(--ds-grid)" />}
      <Background id="major" variant={BackgroundVariant.Lines} gap={GRID_MAJOR_GAP} color="var(--ds-grid-major)" />
    </>
  );
}

/** Sơ đồ khi đã có dữ liệu. Vị trí khi kéo giữ ở state cục bộ, chỉ lưu vào store lúc gỡ component. */
function ErdDiagram({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const scheme = useComputedColorScheme('light');
  const scale = useUiScale();
  const { getNodes, getViewport, zoomIn, zoomOut, fitView } = useReactFlow<ErdNode>();
  const { active, source } = useFkPickerContext();
  const select = useErdStore(s => s.select);
  const saveView = useErdStore(s => s.saveView);
  const tables = useErdStore(s => s.tabs[tabId].tables);
  const fks = useErdStore(s => s.tabs[tabId].fks);
  const rootPx = useErdStore(s => s.tabs[tabId].rootPx);
  const selectedId = useErdStore(s => s.tabs[tabId].selected?.id);

  // Chỉ đọc lúc mount: mỗi lượt nạp hoặc xếp lại đều mount lại sơ đồ (trạng thái `loading` ở giữa).
  const [initial] = useState(() => {
    const tab = useErdStore.getState().tabs[tabId];
    return { nodes: buildNodes(tab), viewport: tab.viewport, startedAt: performance.now() };
  });
  const [nodes, setNodes] = useState(initial.nodes);
  const onNodesChange = useCallback<OnNodesChange<ErdNode>>(changes => setNodes(prev => changes.applyTo(prev)), []);

  // Tên dài hơn khoảng cách giữa hai bảng nên chỉ hiện ở khoá ngoại đang chọn.
  const edges = useMemo(
    () =>
      toEdges(tables, fks, rootPx).map((edge): ErdEdge => {
        const selected = edge.data?.fkId === selectedId;
        return selected ? { ...edge, className: classes.edgeSelected, zIndex: 1 } : { ...edge, label: undefined };
      }),
    [tables, fks, rootPx, selectedId]
  );

  // Chưa khởi tạo xong thì chưa có gì để lưu (StrictMode dọn effect ngay sau lần mount đầu).
  const initialized = useRef(false);
  const onInit = useCallback(() => {
    initialized.current = true;
    if (!initial.viewport) performance.measure('erd:render', { start: initial.startedAt, end: performance.now() });
  }, [initial]);

  useEffect(
    () => () => {
      if (!initialized.current) return;
      const positions: ErdPositions = {};
      for (const node of getNodes()) positions[node.id] = node.position;
      saveView(tabId, positions, getViewport());
    },
    [getNodes, getViewport, saveView, tabId]
  );

  const onClickNode = useCallback(
    (_: unknown, node: ErdNode) => select(tabId, { kind: 'table', id: node.id }),
    [select, tabId]
  );
  const onClickEdge = useCallback(
    (_: unknown, edge: ErdEdge) => select(tabId, { kind: 'fk', id: edge.data?.fkId as string }),
    [select, tabId]
  );
  const onClickPane = useCallback(() => select(tabId, null), [select, tabId]);

  // Mở bảng ở cửa sổ chính rồi đưa cửa sổ đó lên trước.
  const onDoubleClickNode = useCallback(
    (_: unknown, node: ErdNode) => {
      const { connected, request } = useErdStore.getState().tabs[tabId];
      if (!connected || active) return;
      const { schema, table } = node.data.table;
      void Events.Emit(AppEvents.DbOpenTable, {
        profileId: request.profileId,
        database: request.database,
        schema,
        table,
      });
      const main = Window.Get('main');
      void main.UnMinimise();
      void main.Focus();
    },
    [tabId, active]
  );

  const onClickZoomIn = useCallback(() => void zoomIn(), [zoomIn]);
  const onClickZoomOut = useCallback(() => void zoomOut(), [zoomOut]);
  const onClickFit = useCallback(() => void fitView(FIT_OPTIONS), [fitView]);

  return (
    <ReactFlow
      className={classes.flow}
      nodes={nodes}
      edges={edges}
      nodeTypes={NODE_TYPES}
      edgeTypes={EDGE_TYPES}
      onNodesChange={onNodesChange}
      onInit={onInit}
      onNodeClick={onClickNode}
      onNodeDoubleClick={onDoubleClickNode}
      onEdgeClick={onClickEdge}
      onPaneClick={onClickPane}
      nodesDraggable={!active}
      nodesConnectable={false}
      connectOnClick={false}
      // Lựa chọn do store giữ (dùng chung với danh sách và panel thuộc tính).
      elementsSelectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      deleteKeyCode={null}
      zoomOnDoubleClick={false}
      onlyRenderVisibleElements
      minZoom={0.1}
      fitView={!initial.viewport}
      fitViewOptions={FIT_OPTIONS}
      defaultViewport={initial.viewport ?? undefined}
      forceColorMode={scheme}
      proOptions={PRO_OPTIONS}
    >
      <ErdGrid />
      <MiniMap
        pannable
        zoomable
        maskStrokeColor="var(--ds-accent)"
        maskStrokeWidth={2}
        width={Math.round(MINIMAP_WIDTH * scale)}
        height={Math.round(MINIMAP_HEIGHT * scale)}
      />
      <Panel position="bottom-left">
        <Group className="ds-float" gap="0.125rem" p="0.125rem" wrap="nowrap">
          <ActionIcon className="ds-quiet" radius="xl" tooltip={t('erd.zoomOut')} onClick={onClickZoomOut}>
            <ZoomOut size="1.125rem" />
          </ActionIcon>
          <ActionIcon className="ds-quiet" radius="xl" tooltip={t('erd.zoomIn')} onClick={onClickZoomIn}>
            <ZoomIn size="1.125rem" />
          </ActionIcon>
          <ActionIcon className="ds-quiet" radius="xl" tooltip={t('erd.fitView')} onClick={onClickFit}>
            <Maximize size="1.125rem" />
          </ActionIcon>
        </Group>
      </Panel>
      {active && source && <ErdConnectLine source={source} />}
    </ReactFlow>
  );
}

/** Vùng sơ đồ: đang nạp, lỗi, schema rỗng hoặc sơ đồ; kèm dải thông báo mất kết nối và hướng dẫn chọn cột. */
function ErdCanvas({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const status = useErdStore(s => s.tabs[tabId].status);
  const connected = useErdStore(s => s.tabs[tabId].connected);
  const isEmpty = useErdStore(s => s.tabs[tabId].tables.length === 0);
  const rootPx = useErdStore(s => s.tabs[tabId].rootPx);
  const relayout = useErdStore(s => s.relayout);
  const scale = useUiScale();
  const { active, source } = useFkPickerContext();

  // Kích thước bảng theo rem: cỡ giao diện đổi (kể cả khi tab này đang ẩn) thì xếp lại. `scale` báo cỡ phông gốc vừa đổi.
  useEffect(() => {
    if (status === 'ready' && rootPx !== getRootPx()) void relayout(tabId);
  }, [status, rootPx, scale, relayout, tabId]);

  // Thu nhỏ thì bảng không vẽ cột nên chưa chọn được.
  const isCompact = useViewportStore(s => s.transform[2] < DETAIL_MIN_ZOOM);
  const pickHint = isCompact ? 'erd.fk.zoomIn' : source ? 'erd.fk.pickTarget' : 'erd.fk.pickSource';
  const pickNotice = active ? t(pickHint) : '';
  const notice = connected ? pickNotice : t('erd.disconnected');

  return (
    <div style={{ position: 'relative', height: '100%' }}>
      {status === 'loading' ? (
        <Center h="100%">
          <Stack align="center" gap="sm">
            <Loader />
            <Text size="sm" c="dimmed">
              {t('erd.loading')}
            </Text>
          </Stack>
        </Center>
      ) : status === 'ready' && !isEmpty ? (
        <ErdDiagram tabId={tabId} />
      ) : (
        <Center h="100%" p="xl">
          <Text c="dimmed" ta="center">
            {t(status === 'error' ? 'erd.loadError' : status === 'layoutError' ? 'erd.layoutError' : 'erd.empty')}
          </Text>
        </Center>
      )}
      {notice && (
        <Text className={`ds-float ${classes.notice}`} size="sm" ta="center" role="status">
          {notice}
        </Text>
      )}
    </div>
  );
}

export default ErdCanvas;
