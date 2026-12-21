import { Badge, Box, Card, Group, Loader } from '@mantine/core';
import { Cable, ChevronRight, Unplug } from 'lucide-react';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import ActionIcon from '@/components/buttons/ActionIcon';
import classes from '@/components/display/ProfileCard.module.css';
import TruncatedText from '@/components/display/TruncatedText';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import treeClasses from '@/pages/sql/navbar/DbTreeRow.module.css';
import {
  type DbProfile,
  loginDatabase,
  PROVIDER_LABEL_KEY,
  useDbProfileStore,
} from '@/pages/sql/stores/dbProfileStore';
import { useDbTreeStore } from '@/pages/sql/stores/dbTreeStore';

/** Chiều cao thẻ cố định, giống thẻ profile S3 để danh sách ảo có thể dùng trực tiếp. */
export const CARD_HEIGHT = 68;

/** Dòng thứ hai của thẻ: vị trí database. */
const getLocation = (profile: DbProfile) =>
  profile.provider === 'sqlite'
    ? (profile.config.filePath ?? '')
    : `${profile.config.host}:${profile.config.port}/${loginDatabase(profile)}`;

type DbProfileItemProps = {
  profileKey: string;
  // Phải ổn định (do component cha quản lý) để memo bỏ qua các mục không đổi.
  onConnect: (key: string) => void;
  /** Mở hoặc đóng cây đối tượng bên dưới thẻ (Accordion). */
  onToggleTree: (key: string) => void;
};

// Tự chọn profile của mình nên kết nối một profile chỉ render lại mục tương ứng.
// Menu ngữ cảnh dùng chung do DbProfiles quản lý; mỗi hàng có `data-profile-key` để menu xác định hàng.
function DbProfileItem({ profileKey, onConnect, onToggleTree }: DbProfileItemProps) {
  const { t } = useTranslation('sqlNavbar');
  const profile = useDbProfileStore(s => s.dbProfiles[profileKey]);
  const busy = useDbProfileStore(s => !!s.busy[profileKey]);
  const treeOpen = useDbTreeStore(s => !!s.opened[profileKey]);

  const onDoubleClickCard = useCallback(() => {
    if (!busy) onConnect(profileKey);
  }, [busy, onConnect, profileKey]);
  const onClickToggleTree = useCallback(() => onToggleTree(profileKey), [onToggleTree, profileKey]);

  if (!profile) return null;

  return (
    <Card
      padding="0.5rem"
      withBorder
      orientation="horizontal"
      h={CARD_HEIGHT}
      data-profile-key={profileKey}
      onDoubleClick={onDoubleClickCard}
      c="var(--ds-ink)"
      className={classes.card}
      style={{ '--profile-color': profile.color || DEFAULT_PROFILE_COLOR }}
    >
      <span className={classes.stripe} />
      <Card.Section
        inheritPadding
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          minWidth: '2.5rem',
          justifyContent: 'center',
          // Trạng thái dùng màu của biến thể "light" trong Mantine: xanh khi kết nối, đỏ khi mất kết nối.
          color: profile.isConnected
            ? 'var(--mantine-color-green-light-color)'
            : 'var(--mantine-color-red-light-color)',
          backgroundColor: profile.isConnected ? 'var(--mantine-color-green-light)' : 'var(--mantine-color-red-light)',
          borderRight: '1px solid var(--mantine-color-default-border)',
        }}
      >
        {busy ? (
          <Loader color="var(--mantine-color-blue-filled)" size="sm" />
        ) : profile.isConnected ? (
          <Cable />
        ) : (
          <Unplug />
        )}
      </Card.Section>
      <Card.Section
        px="xs"
        inheritPadding
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {/* miw=0 lets the flex item shrink below its content width so truncate can apply */}
        <Box flex={1} miw={0}>
          <TruncatedText c="inherit">{profile.name}</TruncatedText>
          <Group gap="xs" wrap="nowrap">
            <TruncatedText className={classes.provider}>{getLocation(profile)}</TruncatedText>
            <Badge size="xs" variant="outline" className={classes.badge} style={{ flexShrink: 0 }}>
              {t(`dbType.${PROVIDER_LABEL_KEY[profile.provider]}`)}
            </Badge>
          </Group>
        </Box>
        {profile.isConnected && (
          <ActionIcon
            className="ds-quiet"
            ml="xs"
            tooltip={t(treeOpen ? 'tree.collapse' : 'tree.expand')}
            onClick={onClickToggleTree}
          >
            <ChevronRight className={`${treeClasses.chevronIcon} ${treeOpen ? treeClasses.chevronOpen : ''}`} />
          </ActionIcon>
        )}
      </Card.Section>
    </Card>
  );
}

export default memo(DbProfileItem);
