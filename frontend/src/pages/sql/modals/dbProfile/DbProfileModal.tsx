import { Divider, Group, Modal, Paper, Stack, Text, Title } from '@mantine/core';
import { schemaResolver, useForm } from '@mantine/form';
import { ChooseAuthFile } from '@wails/S3Browser/internal/handlers/buckethandler';
import { ChooseDbFile, TestDbConnection } from '@wails/S3Browser/internal/handlers/dbhandler';
import { FolderOpen } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useUnmountSignal } from '@/common/hooks/useUnmountSignal';
import { callIPC } from '@/common/utils/ipcUtils';
import { createMantineModal } from '@/common/utils/modalUtils';
import { createUUID } from '@/common/utils/stringUtils';
import ActionIcon from '@/components/buttons/ActionIcon';
import Button from '@/components/buttons/Button';
import CloseButton from '@/components/buttons/CloseButton';
import CheckBoxInput from '@/components/inputs/CheckBoxInput';
import FieldInput from '@/components/inputs/FieldInput';
import SelectInput from '@/components/inputs/SelectInput';
import SwitchInput from '@/components/inputs/SwitchInput';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import { INFO_BG_COLOR } from '@/components/modals/modalColors';
import { MODAL_CHROME_HEIGHT } from '@/components/modals/modalLayout';
import {
  CA_FILE_MODES,
  createDbProfileSchema,
  type DbProfileForm,
  DEFAULT_PORTS,
  getDefaultDbProfileForm,
  PROVIDERS,
  SSL_MODES,
  toConnectDbInput,
  toDbProfileInput,
  toFormValues,
} from '@/pages/sql/modals/dbProfile/dbProfileSchema';
import {
  type DbProfile,
  DEFAULT_DATABASE,
  PROVIDER_LABEL_KEY,
  type Provider,
  useDbProfileStore,
} from '@/pages/sql/stores/dbProfileStore';

const DEFAULT_PORT_LIST: number[] = Object.values(DEFAULT_PORTS);

type DbProfileModalProps = {
  /** Profile cần chỉnh sửa; nếu không có thì modal tạo profile mới. */
  profile?: DbProfile;
  /** `connect`: kết nối ngay; có `profile` thì chỉ nhập mật khẩu cho profile đã lưu. */
  mode?: 'profile' | 'connect';
};

/**
 * Modal profile database (được backend lưu) cho 4 trường hợp: tạo, sửa, connect mới (kết nối ngay, tùy chọn lưu profile
 * và mật khẩu, có Test connection), connect profile đã lưu (khóa cấu hình, chỉ nhập mật khẩu). Khi profile đang kết
 * nối, khóa đường dẫn file, tùy chọn chỉ đọc và loại DB. Lưu thất bại thì giữ modal mở; khi chỉnh sửa cần xác nhận
 * trước. Trả về `true` khi chế độ connect kết nối xong, `false` khi đóng.
 */
export default createMantineModal<DbProfileModalProps, boolean>(
  props => {
    const { profile, mode = 'profile', mantine } = props;
    const { t } = useTranslation('dbProfileModal');
    const saveDbProfile = useDbProfileStore(s => s.saveDbProfile);
    const connectWithInput = useDbProfileStore(s => s.connectWithInput);
    const getSignal = useUnmountSignal();
    const isConnect = mode === 'connect';
    // Connect profile đã lưu: cấu hình lấy từ profile, người dùng chỉ nhập mật khẩu.
    const configLocked = isConnect && !!profile;
    // Cờ trạng thái trực tiếp (prop `profile` chỉ là ảnh chụp): profile có thể kết nối hoặc ngắt kết nối khi modal đang mở.
    const locked = useDbProfileStore(s => !!(profile && s.dbProfiles[profile.id]?.isConnected));

    // useForm chỉ đọc initialValues lúc mount; tính một lần thay vì mỗi lần nhấn phím.
    const [initialValues] = useState(() =>
      profile ? toFormValues(profile) : getDefaultDbProfileForm(`Connection No.${createUUID()}`)
    );

    const form = useForm<DbProfileForm>({
      mode: 'uncontrolled',
      initialValues,
      validate: values => {
        // Có profile khác trùng tên (không phân biệt hoa thường và khoảng trắng đầu/cuối); bỏ qua profile đang chỉnh sửa.
        const isNameTaken = (name: string) =>
          Object.values(useDbProfileStore.getState().dbProfiles).some(
            p => p && p.id !== profile?.id && p.name.trim().toLowerCase() === name.trim().toLowerCase()
          );
        return schemaResolver(createDbProfileSchema(isNameTaken), { sync: true })(values);
      },
    });

    const provider = form.useWatchValue('provider');
    const sslMode = form.useWatchValue('sslMode');

    form.watch('provider', ({ previousValue, value }) => {
      form.clearErrors(); // errors of the other DB type no longer apply
      const previous = previousValue as Provider;
      const next = value as Provider;
      if (next === 'sqlite') return;
      // Đổi cổng mặc định của loại DB cũ sang loại mới; cổng người dùng đã gõ thì giữ nguyên.
      const port = form.getValues().port;
      // Loại cũ là SQLite: form mang cổng ẩn (của loại trước đó), nên coi cổng mặc định của loại mạng nào cũng là chưa gõ.
      const isDefaultPort =
        previous === 'sqlite' ? DEFAULT_PORT_LIST.includes(port as number) : port === DEFAULT_PORTS[previous];
      if (port === '' || isDefaultPort) {
        form.setFieldValue('port', DEFAULT_PORTS[next]);
      }
    });

    const providerOptions = useMemo(
      () => PROVIDERS.map(value => ({ value, label: t(`form.dbType.${PROVIDER_LABEL_KEY[value]}`) })),
      [t]
    );

    const usernameOptional = provider === 'mongodb' || provider === 'redis';
    const usernameKey = usernameOptional ? 'form.label.usernameOptional' : 'form.label.username';

    // Khi chỉnh sửa, chỉ giữ mật khẩu đã lưu nếu provider không thay đổi.
    const showKeepPassword = !isConnect && !!profile?.hasSecret && provider === profile.provider;

    const sslOptions = useMemo(() => SSL_MODES.map(value => ({ value, label: t(`form.sslMode.${value}`) })), [t]);

    const onSubmitProfile = useCallback(
      async (values: DbProfileForm) => {
        if (profile && !(await ConfirmModal.show({ type: 'info', confirmCode: 'C000001' }))) return;
        const input = toDbProfileInput(values, profile?.id);
        if (!(await saveDbProfile(input, !!profile))) return;
        toast.success(t(profile ? 'toast.updated' : 'toast.created', { name: input.name }));
        mantine.handler.hide();
      },
      [profile, saveDbProfile, t, mantine.handler]
    );

    const onSubmitConnect = useCallback(
      async (values: DbProfileForm) => {
        if (!(await connectWithInput(toConnectDbInput(values, profile?.id), getSignal()))) return;
        toast.success(t('sqlNavbar:toast.connected', { name: values.name.trim() }));
        mantine.handler.resolve(true);
        mantine.handler.hide();
      },
      [profile, connectWithInput, getSignal, t, mantine.handler]
    );

    const onSubmitTestConnection = useCallback(
      async (values: DbProfileForm) => {
        const signal = getSignal();
        const ok = await callIPC(TestDbConnection, [toConnectDbInput(values, profile?.id)], { signal });
        if (!ok || signal?.aborted) return;
        toast.success(t('toast.testSucceeded'));
      },
      [profile, getSignal, t]
    );

    // Cùng validate với Connect.
    const onClickTestConnection = useCallback(
      () => form.onSubmit(onSubmitTestConnection)(),
      [form, onSubmitTestConnection]
    );

    const onClickChooseFile = useCallback(async () => {
      const path = await callIPC(ChooseDbFile, []);
      if (path) form.setFieldValue('filePath', path); // empty = dialog canceled
    }, [form]);

    const onClickChooseCaFile = useCallback(async () => {
      const path = await callIPC(ChooseAuthFile, ['ca']);
      if (path) form.setFieldValue('caFile', path); // empty = dialog canceled
    }, [form]);

    return (
      <Modal.Root {...mantine.props} centered size="lg">
        <Modal.Overlay />
        <form onSubmit={form.onSubmit(isConnect ? onSubmitConnect : onSubmitProfile)}>
          <Modal.Content>
            <Modal.Header
              pos="relative"
              p="0.5rem"
              mih="0"
              style={{ justifyContent: 'flex-end', backgroundColor: INFO_BG_COLOR }}
            >
              <Title
                order={4}
                style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
              >
                {t(isConnect ? 'title.connect' : profile ? 'title.edit' : 'title.create')}
              </Title>
              <CloseButton tooltip={t('common:button.close')} onClick={mantine.props.onClose} />
            </Modal.Header>

            <Divider />

            {/* Header và footer cố định, chỉ thân cuộn; không đặt trần px vì chiều cao thay đổi theo provider/mode. */}
            <Modal.Body
              p="1rem"
              style={{
                overflow: 'auto',
                maxHeight: `calc(100dvh - 2 * var(--modal-y-offset) - ${MODAL_CHROME_HEIGHT})`,
              }}
            >
              <Paper withBorder p="md">
                <Stack gap="sm">
                  {locked && provider === 'sqlite' && (
                    <Text size="sm" c="dimmed">
                      {t('form.description.disconnectToEdit')}
                    </Text>
                  )}

                  <SelectInput
                    data={providerOptions}
                    label={t('form.label.dbType')}
                    allowDeselect={false}
                    disabled={locked || configLocked}
                    key={form.key('provider')}
                    {...form.getInputProps('provider')}
                  />

                  <FieldInput
                    type="text"
                    label={t('form.label.name')}
                    placeholder={t('form.label.name')}
                    withAsterisk
                    disabled={configLocked}
                    key={form.key('name')}
                    {...form.getInputProps('name')}
                  />

                  <FieldInput
                    type="color"
                    label={t('form.label.color')}
                    placeholder={t('form.label.color')}
                    disabled={configLocked}
                    key={form.key('color')}
                    {...form.getInputProps('color')}
                  />

                  {provider !== 'sqlite' ? (
                    <>
                      <FieldInput
                        type="text"
                        label={t('form.label.host')}
                        placeholder={t('form.label.host')}
                        withAsterisk
                        disabled={configLocked}
                        key={form.key('host')}
                        {...form.getInputProps('host')}
                      />

                      <FieldInput
                        type="number"
                        label={t('form.label.port')}
                        placeholder={t('form.label.port')}
                        withAsterisk
                        hideControls
                        allowDecimal={false}
                        allowNegative={false}
                        disabled={configLocked}
                        key={form.key('port')}
                        {...form.getInputProps('port')}
                      />

                      <FieldInput
                        type="text"
                        label={t('form.label.database')}
                        placeholder={t('form.label.database')}
                        description={
                          provider === 'mongodb'
                            ? t('form.description.databaseMongo')
                            : provider === 'redis'
                              ? t('form.description.databaseRedis')
                              : t('form.description.database', { database: DEFAULT_DATABASE[provider] })
                        }
                        disabled={configLocked}
                        key={form.key('database')}
                        {...form.getInputProps('database')}
                      />

                      <FieldInput
                        type="text"
                        label={t(usernameKey)}
                        placeholder={t(usernameKey)}
                        withAsterisk={!usernameOptional}
                        disabled={configLocked}
                        key={form.key('username')}
                        {...form.getInputProps('username')}
                      />

                      <FieldInput
                        type="password"
                        label={t('form.label.password')}
                        placeholder={t('form.label.password')}
                        description={showKeepPassword ? t('form.description.keepPassword') : undefined}
                        key={form.key('password')}
                        {...form.getInputProps('password')}
                      />

                      {isConnect && (
                        <CheckBoxInput
                          label={t('form.label.savePassword')}
                          key={form.key('savePassword')}
                          {...form.getInputProps('savePassword', { type: 'checkbox' })}
                        />
                      )}

                      <SelectInput
                        label={t('form.label.sslMode')}
                        data={sslOptions}
                        allowDeselect={false}
                        disabled={configLocked}
                        key={form.key('sslMode')}
                        {...form.getInputProps('sslMode')}
                      />

                      {CA_FILE_MODES.includes(sslMode) && (
                        <FieldInput
                          type="text"
                          label={t('form.label.caFile')}
                          placeholder={t('form.label.caFile')}
                          description={t('form.description.caFile')}
                          rightSection={
                            <ActionIcon
                              variant="subtle"
                              disabled={configLocked}
                              onClick={onClickChooseCaFile}
                              tooltip={t('form.tooltip.chooseFile')}
                            >
                              <FolderOpen size="1rem" />
                            </ActionIcon>
                          }
                          disabled={configLocked}
                          key={form.key('caFile')}
                          {...form.getInputProps('caFile')}
                        />
                      )}
                    </>
                  ) : (
                    <>
                      <FieldInput
                        type="text"
                        label={t('form.label.filePath')}
                        placeholder={t('form.label.filePath')}
                        withAsterisk
                        disabled={locked}
                        rightSection={
                          <ActionIcon
                            variant="subtle"
                            disabled={locked}
                            onClick={onClickChooseFile}
                            tooltip={t('form.tooltip.chooseFile')}
                          >
                            <FolderOpen size="1rem" />
                          </ActionIcon>
                        }
                        key={form.key('filePath')}
                        {...form.getInputProps('filePath')}
                      />
                      <SwitchInput
                        label={t('form.label.readOnly')}
                        description={t('form.description.readOnly')}
                        disabled={locked}
                        key={form.key('readOnly')}
                        {...form.getInputProps('readOnly', { type: 'checkbox' })}
                      />
                    </>
                  )}
                </Stack>
              </Paper>
            </Modal.Body>

            <Divider />

            <Group p="0.5rem" justify="space-between" wrap="nowrap">
              <Button type="button" color="red" onClick={mantine.props.onClose} disabled={form.submitting}>
                {t('common:button.cancel')}
              </Button>
              {isConnect ? (
                <Group gap="xs" wrap="nowrap" miw="0">
                  <Button type="button" loading={form.submitting} onClick={onClickTestConnection}>
                    {t('form.button.testConnection')}
                  </Button>
                  <Button type="submit" loading={form.submitting}>
                    {t('common:button.connect')}
                  </Button>
                </Group>
              ) : (
                <Button type="submit" loading={form.submitting}>
                  {t(profile ? 'form.button.edit' : 'form.button.create')}
                </Button>
              )}
            </Group>
          </Modal.Content>
        </form>
      </Modal.Root>
    );
  },
  { cancelValue: false }
);
