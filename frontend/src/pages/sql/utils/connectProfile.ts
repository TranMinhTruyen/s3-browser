import { toast } from 'sonner';
import i18n from '@/locales/i18n';
import DbProfileModal from '@/pages/sql/modals/dbProfile/DbProfileModal';
import { useDbProfileStore } from '@/pages/sql/stores/dbProfileStore';

/**
 * Kết nối profile đã lưu và báo toast; trả `true` khi vừa kết nối xong. Profile mạng chưa lưu mật khẩu thì mở modal
 * Connect điền sẵn (modal tự kết nối và tự toast), đóng modal là huỷ.
 */
export const connectProfile = async (profileId: string): Promise<boolean> => {
  const { getDbProfileById, connectDbProfile, busy } = useDbProfileStore.getState();
  const profile = getDbProfileById(profileId);
  if (!profile || profile.isConnected || busy[profileId]) return false;
  if (profile.provider !== 'sqlite' && !profile.hasSecret && !profile.config.noPassword) {
    return !!(await DbProfileModal.show({ profile, mode: 'connect' }));
  }
  if (!(await connectDbProfile(profileId))) return false;
  toast.success(i18n.t('sqlNavbar:toast.connected', { name: profile.name }));
  return true;
};
