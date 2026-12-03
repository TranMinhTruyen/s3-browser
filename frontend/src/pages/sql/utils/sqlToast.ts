import { toast } from 'sonner';
import i18n from '@/locales/i18n';

// TODO(sprint PostgreSQL backend): xóa notifyNoBackend khi connect/import/export gọi backend thật.
/** Toast cho các thao tác cần backend DB hiện chưa được triển khai. */
export const notifyNoBackend = () => {
  toast.info(i18n.t('sqlNavbar:toast.noBackend'));
};

const MAX_SQL_LENGTH = 500;

/** Rút gọn câu SQL dài để đưa vào toast, thêm dấu ba chấm nếu có nội dung bị lược bỏ. */
export const truncateSql = (sql: string) => (sql.length > MAX_SQL_LENGTH ? `${sql.slice(0, MAX_SQL_LENGTH)}…` : sql);
