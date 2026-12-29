import { Center, Group, Loader, Stack, Text } from '@mantine/core';
import { RefreshCw } from 'lucide-react';
import { type ChangeEvent, type ReactNode, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import ActionIcon from '@/components/buttons/ActionIcon';
import EmptyState from '@/components/display/EmptyState';
import TruncatedText from '@/components/display/TruncatedText';
import FieldInput from '@/components/inputs/FieldInput';
import { useTableStats } from '@/pages/sql/hooks/useTableStats';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';
import { useSqlTabStore } from '@/pages/sql/stores/sqlTabStore';
import { type ObjectScope, scopeOfNode, type TableStat } from '@/pages/sql/utils/dbObjectSource';
import type { ColumnId } from './ObjectRow';
import ObjectsTable, { type Sort } from './ObjectsTable';
import { sortTables } from './sortTables';

const columnsOf = ({ provider, schema }: ObjectScope): ColumnId[] => {
  const hasSchema = (provider === 'postgres' || provider === 'sqlserver') && schema === null;
  const columns: ColumnId[] = hasSchema ? ['name', 'schema', 'rows'] : ['name', 'rows'];
  if (provider !== 'sqlite') columns.push('size');
  if (provider !== 'sqlite' && provider !== 'mongodb') columns.push('comment');
  return columns;
};

/** Trạng thái chưa thể liệt kê bảng; null nếu liệt kê được. */
const unavailable = (scope: ObjectScope) => {
  if (scope.provider === 'redis') return 'objects.unsupported';
  return scope.ready ? null : 'objects.notOpen';
};

function ScopeObjects({ scope, active }: { scope: ObjectScope; active: boolean }) {
  const { t } = useTranslation('sqlTab');
  const { tables, counts, counting, toggleCount, refresh } = useTableStats(scope, active);
  const profileName = useDbProfileStore(s => s.dbProfiles[scope.profileId]?.name);
  const openTableTab = useSqlTabStore(s => s.openTableTab);
  const [search, setSearch] = useState('');
  const keyword = useDeferredValue(search.trim().toLowerCase());
  const [sort, setSort] = useState<Sort | null>(null);
  const onChangeSearch = useCallback((e: ChangeEvent<HTMLInputElement>) => setSearch(e.currentTarget.value), []);
  const onSort = useCallback((column: ColumnId) => {
    setSort(current => {
      if (current?.column !== column) return { column, descending: false };
      return current.descending ? null : { column, descending: true };
    });
  }, []);
  const onOpen = useCallback(
    (table: TableStat) => openTableTab(scope.profileId, scope.database, table.schema, table.name),
    [openTableTab, scope]
  );

  const matched = useMemo(
    () => (tables ?? []).filter(table => table.name.toLowerCase().includes(keyword)),
    [tables, keyword]
  );
  // Số đã đếm chỉ đổi thứ tự khi đang sắp theo số dòng.
  const sortCounts = sort?.column === 'rows' ? counts : undefined;
  const rows = useMemo(() => sortTables(matched, sort, sortCounts ?? {}), [matched, sort, sortCounts]);
  const columns = useMemo(() => columnsOf(scope), [scope]);

  let body: ReactNode = (
    <ObjectsTable
      columns={columns}
      tables={rows}
      sort={sort}
      onSort={onSort}
      counts={counts}
      counting={counting}
      onOpen={onOpen}
      onToggleCount={toggleCount}
    />
  );
  if (tables === undefined) {
    body = (
      <Center p="md">
        <Loader size="sm" />
      </Center>
    );
  } else if (tables === null) body = <EmptyState kind="error" text={t('objects.loadError')} />;
  else if (!tables.length) body = <EmptyState text={t('objects.empty')} />;
  else if (!rows.length) body = <EmptyState text={t('objects.noMatch')} />;

  return (
    <Stack h="100%" gap="xs" p="xs">
      <Group gap="xs">
        <TruncatedText size="sm" fw={600} maw="20rem">
          {[scope.database, scope.schema].filter(Boolean).join('.') || profileName}
        </TruncatedText>
        <FieldInput
          type="search"
          size="xs"
          aria-label={t('objects.search')}
          placeholder={t('objects.search')}
          value={search}
          onChange={onChangeSearch}
        />
        <ActionIcon tooltip={t('objects.refresh')} onClick={refresh}>
          <RefreshCw />
        </ActionIcon>
        {tables && (
          <Text size="sm" c="var(--ds-muted)" ml="auto">
            {t('objects.total', { shown: rows.length, total: tables.length })}
          </Text>
        )}
      </Group>
      {body}
    </Stack>
  );
}

/** Tab "Đối tượng": các bảng trong phạm vi của node đang chọn trên cây. */
function ObjectsView({ active }: { active: boolean }) {
  const { t } = useTranslation('sqlTab');
  // useShallow giữ tham chiếu phạm vi khi cây đổi ở chỗ khác.
  const scope = useDbTreeStore(useShallow(s => (s.selected ? scopeOfNode(s.selected, s.trees) : null)));
  // Chưa liệt kê được thì ScopeObjects unmount: hook huỷ lượt tải, lượt đếm và đóng kết nối.
  if (!scope) return <EmptyState text={t('objects.noSelection')} />;
  const state = unavailable(scope);
  return state ? <EmptyState text={t(state)} /> : <ScopeObjects scope={scope} active={active} />;
}
export default ObjectsView;
