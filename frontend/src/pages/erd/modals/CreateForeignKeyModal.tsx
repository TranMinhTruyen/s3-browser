import { Code, Divider, Group, Modal, Paper, SimpleGrid, Stack, Text } from '@mantine/core';
import { CreateForeignKey } from '@wails/S3Browser/internal/handlers/dbhandler';
import type { CreateForeignKeyOutput, ErdRequest } from '@wails/S3Browser/models';
import type { Output } from '@wails/S3Browser/models/common';
import { ArrowRight } from 'lucide-react';
import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callIPC, showOutputMessages } from '@/common/utils/ipcUtils';
import { createMantineModal, type ModalProps } from '@/common/utils/modalUtils';
import { formatStringJson } from '@/common/utils/stringUtils';
import Button from '@/components/buttons/Button';
import CloseButton from '@/components/buttons/CloseButton';
import TruncatedText from '@/components/display/TruncatedText';
import FieldInput from '@/components/inputs/FieldInput';
import SelectInput from '@/components/inputs/SelectInput';
import i18n from '@/locales/i18n';
import { DEFAULT_FK_ACTION, defaultFkName, fkActions } from '@/pages/erd/utils/foreignKey';

type ColumnPath = { schema: string; table: string; column: string };

type CreateForeignKeyModalProps = ModalProps & {
  request: ErdRequest;
  /** Cột chứa khoá ngoại. */
  source: ColumnPath;
  /** Cột được tham chiếu. */
  target: ColumnPath;
  existingNames: string[];
};

/** `aborted`: đóng hộp thoại khi câu lệnh đang chạy nên không biết khoá ngoại đã được tạo chưa. */
type CreateForeignKeyResult = { status: 'created'; name: string } | { status: 'aborted' };

type FkError = { message: string; detail: string };

const PREVIEW_DELAY_MS = 300;

/** Thông báo lỗi của backend để hiện trong hộp thoại; null khi lời gọi ném lỗi (callIPC đã hiện toast). */
const toFkError = (output?: Output<CreateForeignKeyOutput>): FkError | null => {
  const item = output?.messageList?.[0];
  if (!item) return null;
  return {
    message: formatStringJson(i18n.t(`ipcMessage:${item.moduleName}.${item.messageCode}`), item.params),
    detail: item.errorDetail ?? '',
  };
};

/** Một đầu của khoá ngoại: tên cột và bảng chứa nó. */
function ColumnEnd({ path }: { path: ColumnPath }) {
  return (
    <Stack gap={0} miw={0} flex={1}>
      <TruncatedText size="sm" fw={600}>
        {path.column}
      </TruncatedText>
      <TruncatedText size="xs" c="dimmed">
        {`${path.schema}.${path.table}`}
      </TruncatedText>
    </Stack>
  );
}

/** Xác nhận tạo khoá ngoại: tên, hành động, câu SQL xem trước (do backend dựng). Lỗi hiện ngay trong hộp thoại. */
export default createMantineModal<CreateForeignKeyModalProps, CreateForeignKeyResult>(props => {
  const { request, source, target, existingNames, mantine, size = '36rem', centered = true, ...rest } = props;
  const { t } = useTranslation('erd');
  const { resolve, hide } = mantine.handler;
  const { onClose } = mantine.props;

  const [name, setName] = useState(() => defaultFkName(source.table, source.column, existingNames));
  const [onDelete, setOnDelete] = useState(DEFAULT_FK_ACTION);
  const [onUpdate, setOnUpdate] = useState(DEFAULT_FK_ACTION);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState<FkError | null>(null);
  // Câu lệnh đang chạy; null khi không chạy.
  const running = useRef<AbortController | null>(null);

  const trimmed = name.trim();
  const actions = useMemo(() => [...fkActions(request.provider)], [request.provider]);

  const input = useMemo(
    () => ({
      profileId: request.profileId,
      database: request.database,
      schema: source.schema,
      table: source.table,
      column: source.column,
      refSchema: target.schema,
      refTable: target.table,
      refColumn: target.column,
      name: trimmed,
      onDelete,
      onUpdate,
    }),
    [request, source, target, trimmed, onDelete, onUpdate]
  );

  useEffect(() => {
    // Lỗi cũ thuộc về nội dung trước khi sửa.
    setError(null);
    if (!input.name) {
      setPreview('');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const output = await callIPC(CreateForeignKey, [{ ...input, dryRun: true }], {
        signal: controller.signal,
        showMessage: false,
        rejectAction: failed => setError(toFkError(failed)),
      });
      if (!controller.signal.aborted) setPreview(output?.sql ?? '');
    }, PREVIEW_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input]);

  const onChangeName = useCallback((e: ChangeEvent<HTMLInputElement>) => setName(e.currentTarget.value), []);
  const onChangeDelete = useCallback((value: string | null) => value && setOnDelete(value), []);
  const onChangeUpdate = useCallback((value: string | null) => value && setOnUpdate(value), []);

  const onCloseModal = useCallback(() => {
    if (!running.current) {
      onClose();
      return;
    }
    running.current.abort();
    resolve({ status: 'aborted' });
    hide();
  }, [onClose, resolve, hide]);

  const onClickCreate = useCallback(async () => {
    const controller = new AbortController();
    running.current = controller;
    setError(null);
    const output = await callIPC(CreateForeignKey, [{ ...input, dryRun: false }], {
      signal: controller.signal,
      showMessage: false,
      resolveAction: done => done && showOutputMessages(done),
      rejectAction: failed => setError(toFkError(failed)),
    });
    if (controller.signal.aborted) return;
    running.current = null;
    if (!output) return;
    resolve({ status: 'created', name: input.name });
    hide();
  }, [input, resolve, hide]);

  return (
    <Modal.Root {...mantine.props} onClose={onCloseModal} size={size} centered={centered} {...rest}>
      <Modal.Overlay />
      <Modal.Content radius="lg">
        <Modal.Header px="1rem" py="0.5rem" mih="0">
          <Modal.Title className="ds-title">{t('erd.fk.new')}</Modal.Title>
          <CloseButton className="ds-quiet" tooltip={t('common:button.close')} onClick={onCloseModal} />
        </Modal.Header>
        <Divider />

        <Modal.Body p="1rem">
          <Paper withBorder p="0.75rem">
            <Stack gap="0.75rem">
              <Group gap="0.75rem" wrap="nowrap">
                <ColumnEnd path={source} />
                <ArrowRight size="1rem" color="var(--ds-muted)" style={{ flexShrink: 0 }} />
                <ColumnEnd path={target} />
              </Group>
              <FieldInput
                data-autofocus
                label={t('erd.fk.constraintName')}
                value={name}
                error={trimmed ? undefined : 'V000001'}
                onChange={onChangeName}
              />
              <SimpleGrid cols={2} spacing="0.75rem">
                <SelectInput
                  label={t('erd.fk.onDelete')}
                  data={actions}
                  value={onDelete}
                  allowDeselect={false}
                  onChange={onChangeDelete}
                />
                <SelectInput
                  label={t('erd.fk.onUpdate')}
                  data={actions}
                  value={onUpdate}
                  allowDeselect={false}
                  onChange={onChangeUpdate}
                />
              </SimpleGrid>
              <Stack gap="0.25rem">
                <Text className="ds-label">{t('erd.fk.preview')}</Text>
                <Code
                  block
                  mih="4.5rem"
                  bg="var(--ds-fill)"
                  style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
                >
                  {preview}
                </Code>
              </Stack>
              {error && (
                <Stack gap={0} role="alert">
                  <Text size="sm" c="var(--mantine-color-error)">
                    {error.message}
                  </Text>
                  {error.detail && (
                    <Text size="xs" c="dimmed" style={{ overflowWrap: 'anywhere' }}>
                      {error.detail}
                    </Text>
                  )}
                </Stack>
              )}
            </Stack>
          </Paper>
        </Modal.Body>

        <Divider />
        <Group px="1rem" py="0.625rem" justify="space-between" wrap="nowrap">
          <Button className="ds-pill" variant="outline" onClick={onCloseModal}>
            {t('common:button.cancel')}
          </Button>
          <Button className="ds-pill" variant="filled" disabled={!trimmed} onClick={onClickCreate}>
            {t('erd.fk.create')}
          </Button>
        </Group>
      </Modal.Content>
    </Modal.Root>
  );
});
