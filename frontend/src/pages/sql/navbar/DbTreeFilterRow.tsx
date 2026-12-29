import { Text } from '@mantine/core';
import { X } from 'lucide-react';
import { type ChangeEvent, type KeyboardEvent, memo, type SyntheticEvent, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import FieldInput from '@/components/inputs/FieldInput';
import classes from '@/pages/sql/navbar/DbTreeRow.module.css';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';

// Thụt như node con của nhóm: phải khớp BASE_INDENT và INDENT (rem) của DbTreeRow.
const indent = (level: number) => ({ paddingLeft: `${0.5 + (level - 1)}rem` });

const stopEvent = (e: SyntheticEvent) => e.stopPropagation();

// Thấp hơn hàng cây (1.75rem) để viền ô nhập không chạm hàng bên cạnh.
const INPUT_STYLES = { input: { height: '1.5rem', minHeight: '1.5rem' } };

type DbTreeFilterRowProps = { group: string; level: number };

/** Ô lọc theo tên của một nhóm Tables/Collections. Phím và chuột trong ô không lan tới cây hay menu ngữ cảnh. */
function DbTreeFilterRow({ group, level }: DbTreeFilterRowProps) {
  const { t } = useTranslation('sqlNavbar');
  const text = useDbTreeStore(s => s.filters[group] ?? '');
  const setFilter = useDbTreeStore(s => s.setFilter);

  const onChangeText = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => setFilter(group, e.currentTarget.value),
    [group, setFilter]
  );
  const onClickClear = useCallback(() => setFilter(group, ''), [group, setFilter]);
  const onKeyDownText = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      e.stopPropagation();
      if (e.key === 'Escape') setFilter(group, '');
    },
    [group, setFilter]
  );

  return (
    <div
      className={classes.status}
      style={indent(level)}
      onClick={stopEvent}
      onDoubleClick={stopEvent}
      onContextMenu={stopEvent}
    >
      <FieldInput
        size="xs"
        flex={1}
        styles={INPUT_STYLES}
        value={text}
        placeholder={t('tree.filterPlaceholder')}
        aria-label={t('tree.filterPlaceholder')}
        onChange={onChangeText}
        onKeyDown={onKeyDownText}
        rightSection={
          text ? (
            <ActionIcon size="xs" className="ds-quiet" onClick={onClickClear} tooltip={t('tree.filterClear')}>
              <X />
            </ActionIcon>
          ) : null
        }
      />
    </div>
  );
}
export default memo(DbTreeFilterRow);

/** Dòng báo không có tên nào khớp chuỗi lọc. */
export const DbTreeNoMatchRow = memo(function DbTreeNoMatchRow({ level }: { level: number }) {
  const { t } = useTranslation('sqlNavbar');
  return (
    <div className={classes.status} style={indent(level)}>
      <Text size="sm" c="var(--ds-muted)">
        {t('tree.noMatch')}
      </Text>
    </div>
  );
});
