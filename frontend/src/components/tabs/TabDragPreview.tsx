import { CloseButton, Group } from '@mantine/core';
import { memo, type ReactNode } from 'react';
import chrome from './chromeTab.module.css';
import classes from './SortableTab.module.css';
import { TAB_HEIGHT, TAB_WIDTH } from './tabConst';

type TabDragPreviewProps = {
  label: ReactNode;
  closable: boolean;
};

/** Bản sao chỉ để hiển thị của tab trong DragOverlay (không phải Tabs.Tab nên không tạo role="tab" trùng lặp). */
function TabDragPreview({ label, closable }: TabDragPreviewProps) {
  return (
    <Group
      className={chrome.tab}
      gap="xs"
      wrap="nowrap"
      justify="space-between"
      p="0.5rem"
      h={TAB_HEIGHT}
      w={TAB_WIDTH}
      style={{
        cursor: 'grabbing',
        // Màu như tab đang chọn (chromeTab.module.css); đang được kéo rời khỏi nội dung nên là viên bo tròn.
        background: 'var(--mantine-color-body)',
        color: 'var(--ds-accent)',
        borderRadius: 'var(--mantine-radius-md)',
        border: '1px solid var(--ds-hairline)',
      }}
    >
      <div style={{ minWidth: 0, flex: 1 }}>{label}</div>
      {closable && (
        <CloseButton
          component="span"
          className={`${chrome.close} ${classes.close}`}
          style={{ flexShrink: 0, pointerEvents: 'none' }}
        />
      )}
    </Group>
  );
}
export default memo(TabDragPreview);
