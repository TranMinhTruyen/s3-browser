import type { ConnectDbInput, DbProfileInput } from '@wails/S3Browser/models';
import z from 'zod';
import { DEFAULT_PROFILE_COLOR } from '@/components/modals/modalColors';
import type { DbProfile, Provider, SslMode } from '@/pages/sql/stores/dbProfileStore';

export const SSL_MODES: SslMode[] = ['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full'];
/** Chế độ TLS cần file CA: chỉ ở các chế độ này backend dùng `caFile`. */
export const CA_FILE_MODES: SslMode[] = ['verify-ca', 'verify-full'];
/** Thứ tự hiển thị trong ô chọn loại DB. */
export const PROVIDERS = [
  'postgres',
  'mysql',
  'mariadb',
  'sqlserver',
  'sqlite',
  'mongodb',
  'redis',
] as const satisfies readonly Provider[];
/** Provider bắt buộc username (MongoDB, Redis cho phép để trống). */
const USERNAME_REQUIRED: ReadonlySet<Provider> = new Set<Provider>(['postgres', 'mysql', 'mariadb', 'sqlserver']);
export const DEFAULT_PORTS: Record<Exclude<Provider, 'sqlite'>, number> = {
  postgres: 5432,
  mysql: 3306,
  mariadb: 3306,
  sqlserver: 1433,
  mongodb: 27017,
  redis: 6379,
};
const MIN_PORT = 1;
const MAX_PORT = 65535;
const MAX_REDIS_DATABASE = 65535;

/** Giá trị form; `port` là chuỗi trong lúc người dùng nhập vào NumberInput. */
export type DbProfileForm = {
  name: string;
  color: string;
  provider: Provider;
  host: string;
  port: number | string;
  database: string;
  username: string;
  password: string;
  sslMode: SslMode;
  caFile: string;
  filePath: string;
  readOnly: boolean;
  /** Chỉ chế độ Connect: lưu mật khẩu cùng profile mới. */
  savePassword: boolean;
};

const text = z.string().trim();
const required = text.nonempty('V000001');

/**
 * Kiểm tra dữ liệu của form profile. `isNameTaken` cho biết profile khác đã dùng tên này chưa;
 * chỉ kiểm tra các trường thuộc loại DB đang chọn.
 */
export const createDbProfileSchema = (isNameTaken: (name: string) => boolean) =>
  z
    .object({
      name: required,
      color: text,
      provider: z.enum(PROVIDERS),
      host: text,
      port: z.union([z.number(), z.string()]),
      database: text,
      username: text,
      password: z.string(),
      sslMode: z.enum(SSL_MODES),
      caFile: text,
      filePath: text,
      readOnly: z.boolean(),
      savePassword: z.boolean(),
    })
    .superRefine((value, ctx) => {
      const fail = (path: keyof DbProfileForm, message: string) =>
        ctx.addIssue({ code: 'custom', path: [path], message });

      if (isNameTaken(value.name)) fail('name', 'V000013');

      if (value.provider === 'sqlite') {
        if (!value.filePath) fail('filePath', 'V000001');
        return;
      }
      if (!value.host) fail('host', 'V000001');
      if (!value.username && USERNAME_REQUIRED.has(value.provider)) fail('username', 'V000001');
      // Database của Redis là số thứ tự 0..65535.
      if (value.provider === 'redis' && value.database) {
        const index = Number(value.database);
        if (!/^\d+$/.test(value.database) || index > MAX_REDIS_DATABASE)
          fail('database', `V000003:0,${MAX_REDIS_DATABASE}`);
      }

      const port = value.port === '' ? Number.NaN : Number(value.port);
      if (value.port === '') fail('port', 'V000001');
      else if (!Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
        fail('port', `V000003:${MIN_PORT},${MAX_PORT}`);
      }
    });

/** Form trống với tên profile mặc định đã cho. */
export const getDefaultDbProfileForm = (name: string): DbProfileForm => ({
  name,
  color: DEFAULT_PROFILE_COLOR,
  provider: 'postgres',
  host: '',
  port: DEFAULT_PORTS.postgres,
  database: '',
  username: '',
  password: '',
  sslMode: 'prefer',
  caFile: '',
  filePath: '',
  readOnly: false,
  savePassword: false,
});

/** Giá trị form của profile đã lưu; mật khẩu không bao giờ được tải nên trường này luôn bắt đầu trống. */
export const toFormValues = (profile: DbProfile): DbProfileForm => {
  const { config } = profile;
  return {
    name: profile.name,
    color: profile.color,
    provider: profile.provider,
    host: config.host ?? '',
    port: config.port || (profile.provider === 'sqlite' ? DEFAULT_PORTS.postgres : DEFAULT_PORTS[profile.provider]),
    database: config.database ?? '',
    username: config.username ?? '',
    password: '',
    sslMode: (config.sslMode as SslMode | undefined) ?? 'prefer',
    caFile: config.caFile ?? '',
    filePath: config.filePath ?? '',
    readOnly: config.readOnly ?? false,
    savePassword: false,
  };
};

/** Dữ liệu gửi backend: chỉ gửi các trường cấu hình của provider đang chọn. `id` được đặt khi chỉnh sửa. */
export const toDbProfileInput = (values: DbProfileForm, id?: string): DbProfileInput => {
  const base = { id, name: values.name.trim(), color: values.color, provider: values.provider };
  return values.provider === 'sqlite'
    ? { ...base, config: { filePath: values.filePath.trim(), readOnly: values.readOnly } }
    : {
        ...base,
        config: {
          host: values.host.trim(),
          port: Number(values.port),
          database: values.database.trim(),
          username: values.username.trim(),
          sslMode: values.sslMode,
          caFile: CA_FILE_MODES.includes(values.sslMode) ? values.caFile.trim() : '',
        },
        secret: values.password,
      };
};

/** Dữ liệu gửi `ConnectDbWithInput`/`TestDbConnection`; SQLite không có mật khẩu để lưu. */
export const toConnectDbInput = (values: DbProfileForm, id?: string): ConnectDbInput => ({
  profile: toDbProfileInput(values, id),
  savePassword: values.provider !== 'sqlite' && values.savePassword,
});
