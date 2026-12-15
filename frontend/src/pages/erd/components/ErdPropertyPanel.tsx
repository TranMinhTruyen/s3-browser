import { Center, Stack, Text } from '@mantine/core';
import type { TableInfoOutput } from '@wails/S3Browser/models';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import TruncatedText from '@/components/display/TruncatedText';
import classes from '@/pages/erd/components/ErdPanels.module.css';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import type { ErdFk, ErdTable } from '@/pages/erd/utils/erdGraph';
import { loadTableInfo } from '@/pages/sql/utils/dbObjectSource';

const NO_VALUE = '—';

function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap={0}>
      <Text className="ds-label">{label}</Text>
      <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
        {children}
      </Text>
    </Stack>
  );
}

function TableProperties({ table }: { table: ErdTable }) {
  const { t } = useTranslation('erd');
  return (
    <Stack gap="0.75rem">
      <Text className="ds-title" style={{ overflowWrap: 'anywhere' }}>
        {table.table}
      </Text>
      <Property label={t('erd.schema')}>{table.schema}</Property>
      <div>
        <Text className="ds-label">{`${t('erd.columns')} (${table.columns.length})`}</Text>
        {table.columns.map(column => (
          <div key={column.name} className={classes.column}>
            <TruncatedText size="sm" fw={column.pk ? 600 : 400} flex={1} miw={0}>
              {column.name}
            </TruncatedText>
            <TruncatedText size="xs" c="dimmed" maw="60%" ta="right">
              {[column.type, column.pk && t('erd.primaryKey'), column.notNull && t('erd.notNull')]
                .filter(Boolean)
                .join(' · ')}
            </TruncatedText>
          </div>
        ))}
      </div>
    </Stack>
  );
}

const sameColumns = (a: string[], b: string[]) => a.length === b.length && a.every((name, i) => name === b[i]);
const lower = (names: string[]) => names.map(name => name.toLowerCase());

/**
 * Khoá ngoại `item` của `GetTableInfo` có phải `fk` trên sơ đồ. Bảng đích có dạng `bảng` hoặc `schema.bảng`; phía đích
 * so không phân biệt hoa thường và cột đích có thể trống, vì SQLite trả đúng những gì đã viết trong `REFERENCES`.
 */
const isSameFk = (item: NonNullable<TableInfoOutput['foreignKeys']>[number], fk: ErdFk) =>
  sameColumns(item.columns, fk.columns) &&
  (item.refColumns.length === 0 || sameColumns(lower(item.refColumns), lower(fk.refColumns))) &&
  lower([fk.refTable, `${fk.refSchema}.${fk.refTable}`]).includes(item.refTable.toLowerCase());

/** ON DELETE / ON UPDATE không có trong metadata của sơ đồ nên đọc riêng cho khoá ngoại đang chọn. */
function useFkActions(tabId: string, fk: ErdFk) {
  const request = useErdStore(s => s.tabs[tabId].request);
  const connected = useErdStore(s => s.tabs[tabId].connected);
  const source = useErdStore(s => s.tabs[tabId].tables.find(table => table.id === fk.sourceId));
  const [actions, setActions] = useState<{ fk: ErdFk; onDelete: string; onUpdate: string } | null>(null);

  useEffect(() => {
    if (!connected || !source) return;
    const controller = new AbortController();
    const { profileId, database } = request;
    const { schema, table } = source;
    void loadTableInfo({ profileId, database: database || null, schema, table }, controller.signal).then(info => {
      if (controller.signal.aborted) return;
      const found = info?.foreignKeys?.find(item => isSameFk(item, fk));
      if (found) setActions({ fk, onDelete: found.onDelete, onUpdate: found.onUpdate });
    });
    return () => controller.abort();
  }, [connected, request, source, fk]);

  // Bỏ kết quả của khoá ngoại đã chọn trước đó.
  return actions?.fk === fk ? actions : null;
}

function FkProperties({ tabId, fk }: { tabId: string; fk: ErdFk }) {
  const { t } = useTranslation('erd');
  const actions = useFkActions(tabId, fk);
  const sourceTable = useErdStore(s => s.tabs[tabId].tables.find(table => table.id === fk.sourceId));
  return (
    <Stack gap="0.75rem">
      <Text className="ds-title" style={{ overflowWrap: 'anywhere' }}>
        {fk.name}
      </Text>
      <Property label={t('erd.columns')}>
        {fk.columns.map(column => `${sourceTable?.table}.${column}`).join(', ')}
      </Property>
      <Property label={t('erd.referencedTable')}>{`${fk.refSchema}.${fk.refTable}`}</Property>
      <Property label={t('erd.referencedColumns')}>{fk.refColumns.join(', ')}</Property>
      <Property label={t('erd.fk.onDelete')}>{actions?.onDelete || NO_VALUE}</Property>
      <Property label={t('erd.fk.onUpdate')}>{actions?.onUpdate || NO_VALUE}</Property>
    </Stack>
  );
}

/** Panel phải: thuộc tính (chỉ xem) của bảng hoặc khoá ngoại đang chọn. */
function ErdPropertyPanel({ tabId }: { tabId: string }) {
  const { t } = useTranslation('erd');
  const table = useErdStore(s => {
    const { selected, tables } = s.tabs[tabId];
    return selected?.kind === 'table' ? tables.find(item => item.id === selected.id) : undefined;
  });
  const fk = useErdStore(s => {
    const { selected, fks } = s.tabs[tabId];
    return selected?.kind === 'fk' ? fks.find(item => item.id === selected.id) : undefined;
  });

  return (
    <div className={classes.properties}>
      {table ? (
        <TableProperties table={table} />
      ) : fk ? (
        <FkProperties tabId={tabId} fk={fk} />
      ) : (
        <Center h="100%">
          <Text size="sm" c="dimmed" ta="center">
            {t('erd.noSelection')}
          </Text>
        </Center>
      )}
    </div>
  );
}

export default ErdPropertyPanel;
