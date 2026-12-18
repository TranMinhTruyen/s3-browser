import { X } from 'lucide-react';
import ActionIcon from '@/components/buttons/ActionIcon';

type CloseButtonProps = Omit<React.ComponentProps<typeof ActionIcon>, 'children' | 'type'>;

/** Neutral "X" action icon (`ds-quiet`) shared by window controls, modals, drawers and panels. Default size `md`. */
function CloseButton({ className, size = 'md', ...props }: CloseButtonProps) {
  return (
    <ActionIcon size={size} {...props} type="button" className={className ? `ds-quiet ${className}` : 'ds-quiet'}>
      <X size="1rem" />
    </ActionIcon>
  );
}

export default CloseButton;
