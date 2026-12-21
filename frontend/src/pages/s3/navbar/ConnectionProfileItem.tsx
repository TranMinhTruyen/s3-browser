import { Badge, Box, Card, Group, Loader } from '@mantine/core';
import { Cable, Unplug } from 'lucide-react';
import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import classes from '@/components/display/ProfileCard.module.css';
import TruncatedText from '@/components/display/TruncatedText';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import { useProfileStore } from '@/pages/s3/stores/profileStore';
import { getAuthType } from '@/pages/s3/utils/authUtils';

/** Chiều cao thẻ cố định: hàng không đổi kích thước theo nội dung hoặc phông chữ nên danh sách ảo dùng trực tiếp được. */
export const CARD_HEIGHT = 68;

type ConnectionProfileItemProps = {
  profileKey: string;
  connecting: boolean;
  // Phải ổn định (do component cha quản lý) để memo bỏ qua các mục không đổi.
  onConnect: (key: string) => void;
};

// Tự chọn profile của mình nên kết nối/ngắt kết nối một profile chỉ render lại mục tương ứng.
// Menu ngữ cảnh dùng chung do ConnectionProfiles quản lý; mỗi hàng có `data-profile-key` để menu xác định hàng.
function ConnectionProfileItem({ profileKey, connecting, onConnect }: ConnectionProfileItemProps) {
  const { t } = useTranslation('connectModal');
  const profile = useProfileStore(s => s.connectionProfiles[profileKey]);

  const onDoubleClickCard = useCallback(() => onConnect(profileKey), [onConnect, profileKey]);

  if (!profile) return null;

  return (
    <Card
      padding="0.5rem"
      withBorder
      orientation="horizontal"
      h="100%"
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
          // Dùng vạch phân cách nhạt để ô trạng thái vẫn tách biệt khi profile có màu cùng tông.
          borderRight: '1px solid var(--mantine-color-default-border)',
        }}
      >
        {connecting ? (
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
            <TruncatedText className={classes.provider}>{profile.provider}</TruncatedText>
            <Badge size="xs" variant="outline" className={classes.badge} style={{ flexShrink: 0 }}>
              {t(`authType.${getAuthType(profile)}.label`)}
            </Badge>
          </Group>
        </Box>
      </Card.Section>
    </Card>
  );
}

export default memo(ConnectionProfileItem);
