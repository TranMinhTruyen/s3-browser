import { Center, Code, Loader, Paper, Tabs } from '@mantine/core';
import type { TableInfoOutput } from '@wails/S3Browser/models';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import DataGrid from '@/components/display/dataGrid/DataGrid';
import EmptyState from '@/components/display/EmptyState';
import TableDataView from '@/pages/sql/components/tableStructure/TableDataView';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { loadTableInfo } from '@/pages/sql/utils/dbObjectSource';
import { toColumnRows, toConstraintRows, toForeignKeyRows, toIndexRows } from '@/pages/sql/utils/tableInfoRows';

const TABS = ['data', 'column', 'index', 'constraint', 'fk', 'source'] as const;
const DATA_ONLY_TABS = ['data'] as const;
const GRID_TABS = ['column', 'index', 'constraint', 'fk'] as const;
type GridTab = (typeof GRID_TABS)[number];

type Grid = { headers: string[]; rows: (string | null)[][] };

const EMPTY_TABS: ReadonlySet<string> = new Set();

/** Hiện spinner khi đang tải cấu trúc, văn bản lỗi nếu tải thất bại, hoặc `children` khi thành công. */
function InfoPanel({ loading, loaded, children }: { loading: boolean; loaded: boolean; children: React.ReactNode }) {
  const { t } = useTranslation('tableStructure');
  if (loading) {
    return (
      <Center h="100%">
        <Loader size="sm" />
      </Center>
    );
  }
  if (!loaded) {
    return <EmptyState kind="error" text={t('loadError')} />;
  }
  return children;
}

type TableStructureDetailProps = {
  tabId: string;
};

/**
 * Nội dung tab TableStructure: Data, Column, Index, Constraint, FK và Source của một bảng.
 * Cấu trúc bảng chỉ được tải (một lần, dùng chung cho 5 tab) khi người dùng chọn tab khác Data lần đầu;
 * đổi bảng/profile thì bỏ kết quả cũ và tải lại nếu đang xem tab cấu trúc.
 * Panel chưa từng mở thì không render; đã mở thì giữ mounted (display: none) để giữ vị trí cuộn khi chuyển tab.
 */
function TableStructureDetail({ tabId }: TableStructureDetailProps) {
  const { t } = useTranslation('tableStructure');
  const profileId = useSqlTabStore(s => s.tabList[tabId]?.profileId);
  const schema = useSqlTabStore(s => s.tabList[tabId]?.table?.schema);
  const table = useSqlTabStore(s => s.tabList[tabId]?.table?.name);
  const database = useSqlTabStore(s => s.tabList[tabId]?.database ?? null);
  const provider = useDbProfileStore(s => (profileId ? s.dbProfiles[profileId]?.provider : undefined));
  // Kết quả và các tab đã mở gắn với `tableKey`: đổi bảng/profile thì tự coi là cũ, không cần reset bằng effect.
  const tableKey = `${profileId}|${database}|${schema}|${table}|${provider}`;
  const [result, setResult] = useState<{ key: string; info: TableInfoOutput | null } | null>(null);
  const [active, setActive] = useState('data');
  const [visitedState, setVisitedState] = useState<{ key: string; tabs: ReadonlySet<string> }>({
    key: '',
    tabs: new Set(),
  });
  const visited = visitedState.key === tableKey ? visitedState.tabs : EMPTY_TABS;
  // Tab đang chọn luôn được tính là đã mở.
  const isOpened = useCallback((key: string) => key === active || visited.has(key), [active, visited]);
  const infoRequested = active !== 'data' || visited.size > 0;
  const loading = result?.key !== tableKey;
  const info = loading ? null : result.info;

  const onChangeTab = useCallback(
    (value: string | null) => {
      if (!value || value === active) return;
      if (active !== 'data') {
        setVisitedState(prev => ({
          key: tableKey,
          tabs: new Set(prev.key === tableKey ? prev.tabs : EMPTY_TABS).add(active),
        }));
      }
      setActive(value);
    },
    [active, tableKey]
  );

  useEffect(() => {
    if (!infoRequested || !loading || !profileId || schema === undefined || table === undefined || !provider) return;
    const controller = new AbortController();
    void (async () => {
      const loaded = await loadTableInfo({ profileId, database, schema, table }, controller.signal);
      if (!controller.signal.aborted) setResult({ key: tableKey, info: loaded });
    })();
    return () => controller.abort();
  }, [infoRequested, loading, profileId, database, schema, table, provider, tableKey]);

  // Collection MongoDB không có cấu trúc bảng: chỉ có tab Data.
  const dataOnly = provider === 'mongodb';
  const yes = t('yes');
  const no = t('no');
  const copyLabels = useMemo(() => ({ copy: t('edit.copy'), copyWithHeaders: t('edit.copyWithHeaders') }), [t]);
  const grids = useMemo((): Record<GridTab, Grid> | null => {
    if (!info) return null;
    return {
      column: {
        headers: ['name', 'type', 'nullable', 'default', 'primaryKey'].map(key => t(`column.${key}`)),
        rows: toColumnRows(info, yes, no),
      },
      index: {
        headers: ['name', 'unique', 'origin', 'partial', 'columns'].map(key => t(`index.${key}`)),
        rows: toIndexRows(info, yes, no),
      },
      constraint: {
        headers: ['kind', 'name', 'columns', 'expression'].map(key => t(`constraint.${key}`)),
        rows: toConstraintRows(info),
      },
      fk: {
        headers: ['columns', 'refTable', 'refColumns', 'onUpdate', 'onDelete'].map(key => t(`fk.${key}`)),
        rows: toForeignKeyRows(info),
      },
    };
  }, [info, yes, no, t]);

  if (!profileId || schema === undefined || table === undefined || !provider) return null;

  return (
    <Paper withBorder h="100%" display="flex" style={{ flexDirection: 'column', overflow: 'hidden' }}>
      {/* display-none, not Activity: Activity tears down the effects of a hidden panel, so Data would reload from page 1. */}
      <Tabs
        value={active}
        onChange={onChangeTab}
        keepMountedMode="display-none"
        h="100%"
        display="flex"
        style={{ flexDirection: 'column' }}
      >
        <Tabs.List style={{ flexShrink: 0, flexWrap: 'nowrap', overflowX: 'auto' }}>
          {(dataOnly ? DATA_ONLY_TABS : TABS).map(key => (
            <Tabs.Tab key={key} value={key}>
              {t(`tab.${key}`)}
            </Tabs.Tab>
          ))}
        </Tabs.List>

        <Tabs.Panel value="data" flex={1} style={{ minHeight: 0 }}>
          <TableDataView tabId={tabId} profileId={profileId} database={database} schema={schema} table={table} />
        </Tabs.Panel>
        {(dataOnly ? [] : GRID_TABS).map(key => (
          <Tabs.Panel key={key} value={key} flex={1} style={{ minHeight: 0 }}>
            {isOpened(key) && (
              <InfoPanel loading={loading} loaded={!!grids}>
                {grids && (
                  <DataGrid
                    columns={grids[key].headers}
                    rows={grids[key].rows}
                    nullText={t('nullValue')}
                    copyLabels={copyLabels}
                  />
                )}
              </InfoPanel>
            )}
          </Tabs.Panel>
        ))}
        {!dataOnly && (
          <Tabs.Panel value="source" flex={1} style={{ minHeight: 0 }}>
            {isOpened('source') && (
              <InfoPanel loading={loading} loaded={!!info}>
                <Code block m="0.5rem" style={{ height: 'calc(100% - 1rem)', overflow: 'auto' }}>
                  {info?.ddl ?? t('noSource')}
                </Code>
              </InfoPanel>
            )}
          </Tabs.Panel>
        )}
      </Tabs>
    </Paper>
  );
}

export default memo(TableStructureDetail);
