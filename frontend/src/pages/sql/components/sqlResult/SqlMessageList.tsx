import { Box, Group, Text } from '@mantine/core';
import { useVirtualizer } from '@tanstack/react-virtual';
import type { StatementResult } from '@wails/S3Browser/models';
import { memo, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRemeasureOnScale, useUiScale } from '@/common/hooks/useUiScale';
import TruncatedText from '@/components/display/TruncatedText';
import { canLoadMore } from '@/pages/sql/hooks/useSqlRunner';
import { truncateSql } from '@/pages/sql/utils/sqlToast';

// Chiều cao hàng ở cỡ giao diện trung bình, co giãn theo `useUiScale`; hàng được đo lại nên đây chỉ là ước lượng đầu.
const ESTIMATED_ROW_HEIGHT = 56;

// Câu bị dừng do huỷ không phải lỗi: chỉ hiện trạng thái, không kèm mã hay message.
const STOPPED_LINES: Record<string, string> = {
  cancelled: 'message.statementCancelled',
  notRun: 'message.statementNotRun',
};

type SqlMessageListProps = {
  statements: StatementResult[];
  /** Lượt chạy bị hủy trước khi hoàn tất. */
  cancelled: boolean;
};

/** Thông báo của một lượt chạy: văn bản, kết quả và thời gian của từng câu lệnh; câu lệnh thất bại sẽ hiện lỗi. */
function SqlMessageList({ statements, cancelled }: SqlMessageListProps) {
  const { t, i18n } = useTranslation('sqlTab');
  const secondsFormat = useMemo(
    () => new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 3, maximumFractionDigits: 3 }),
    [i18n.language]
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const scale = useUiScale();

  // React Compiler đang tắt nên quy tắc lint chỉ dành cho compiler này không áp dụng.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: statements.length + (cancelled ? 1 : 0),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ESTIMATED_ROW_HEIGHT * scale,
    overscan: 5,
  });
  useRemeasureOnScale(virtualizer, scale);

  return (
    <div ref={scrollRef} style={{ height: '100%', overflow: 'auto' }}>
      <div style={{ position: 'relative', height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map(row => {
          const statement = statements[row.index];
          const stoppedLine = STOPPED_LINES[statement?.error?.code ?? ''];
          return (
            <Box
              key={row.key}
              ref={virtualizer.measureElement}
              data-index={row.index}
              px="0.5rem"
              py="0.25rem"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${row.start}px)`,
                borderBottom: '1px solid var(--ds-hairline)',
              }}
            >
              {statement ? (
                <>
                  <Group gap="xs" wrap="nowrap">
                    <Text size="sm" c="var(--ds-muted)" style={{ flexShrink: 0 }}>
                      {`#${row.index + 1}`}
                    </Text>
                    <TruncatedText size="sm" ff="monospace">
                      {truncateSql(statement.sql).replace(/\s+/g, ' ')}
                    </TruncatedText>
                  </Group>
                  {stoppedLine ? (
                    <Text size="sm" c="var(--ds-muted)">
                      {t(stoppedLine)}
                    </Text>
                  ) : statement.error ? (
                    <Text size="sm" c="var(--ds-danger)" style={{ overflowWrap: 'anywhere' }}>
                      {`${t(`ipcMessage:db.${statement.error.code}`)}: ${statement.error.message}`}
                    </Text>
                  ) : (
                    <Text size="sm">
                      {[
                        statement.kind === 'rows' &&
                          t('message.rowsReturned', {
                            n: `${statement.rows.length}${canLoadMore(statement) ? '+' : ''}`,
                          }),
                        // Không có số dòng khi câu đã xong nhưng bị huỷ trước khi hỏi được.
                        statement.kind !== 'rows' &&
                          statement.rowsAffected !== null &&
                          t('message.rowsAffected', { n: statement.rowsAffected }),
                        t('message.elapsed', { seconds: secondsFormat.format(statement.elapsedMs / 1000) }),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  )}
                </>
              ) : (
                <Text size="sm" c="var(--ds-muted)">
                  {t('message.cancelled')}
                </Text>
              )}
            </Box>
          );
        })}
      </div>
    </div>
  );
}
export default memo(SqlMessageList);
