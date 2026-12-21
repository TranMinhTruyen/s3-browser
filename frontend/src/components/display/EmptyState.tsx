import { Stack, Text } from '@mantine/core';
import { TriangleAlert } from 'lucide-react';

type EmptyStateProps = {
  text: string;
  /** 'error' dùng màu lỗi và icon cảnh báo. Mặc định 'empty'. */
  kind?: 'empty' | 'error';
};

/** Trạng thái rỗng hoặc lỗi dùng chung cho mọi danh sách. */
function EmptyState({ text, kind = 'empty' }: EmptyStateProps) {
  const error = kind === 'error';
  const color = error ? 'var(--mantine-color-error)' : 'var(--ds-muted)';
  return (
    <Stack align="center" gap="xs" p="md">
      {error ? <TriangleAlert color={color} /> : null}
      <Text size="sm" c={color} ta="center" maw="30rem">
        {text}
      </Text>
    </Stack>
  );
}

export default EmptyState;
