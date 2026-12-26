import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CancelDbRequest, CreateForeignKey } from '@wails/S3Browser/internal/handlers/dbhandler';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModalStackStore } from '@/common/stores/modalStackStore';
import CreateForeignKeyModal from '@/pages/erd/modals/CreateForeignKeyModal';
import { fillsByName } from '@/test/_helpers/buttonFill';
import { erdRequest } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@wails/S3Browser/internal/handlers/dbhandler', () => ({
  CancelDbRequest: vi.fn(),
  CreateForeignKey: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }));

const bindingMock = vi.mocked(CreateForeignKey);
const SQL =
  'ALTER TABLE "public"."orders" ADD CONSTRAINT "fk_orders_user_id" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id")';
const ok = (body: unknown = { sql: SQL }, messageList: unknown[] = []) =>
  ({ result: true, messageList, body }) as never;
const failed = (messageList: unknown[]) => ({ result: false, messageList, body: { sql: '' } }) as never;
const dbError = (extra: Record<string, unknown> = {}) => ({
  moduleName: 'db',
  messageCode: 'DBE025',
  messageType: 'E',
  params: { key: 'fk', detail: 'bad type' },
  ...extra,
});

const baseProps = {
  request: erdRequest(),
  source: { schema: 'public', table: 'orders', column: 'user_id' },
  target: { schema: 'public', table: 'users', column: 'id' },
  existingNames: [] as string[],
};
type Result = { status: 'created'; name: string } | { status: 'aborted' } | null;

const user = () => userEvent.setup();
const flush = () => act(async () => {});
/** Chờ qua thời gian debounce của xem trước (300 ms) để kiểm một lệnh KHÔNG được gửi. */
const waitDebounce = () => act(async () => new Promise(resolve => setTimeout(resolve, 400)));
/**
 * Chờ lượt xem trước (sau 300 ms debounce) đủ `count` lần gọi, rồi để kết quả được ghi vào state. Gọi trước khi đổi mock
 * cho lệnh thật, nếu không lượt xem trước đến muộn (máy chậm) sẽ nhận mock đó.
 */
const settle = async (count = 1) => {
  await waitFor(() => expect(calls(true).length).toBeGreaterThanOrEqual(count));
  await flush();
};

async function open(props: Partial<typeof baseProps> & Record<string, unknown> = {}) {
  renderWithProviders(<div />);
  const box: { result?: Promise<Result> } = {};
  act(() => {
    box.result = CreateForeignKeyModal.show({ ...baseProps, ...props });
  });
  await flush();
  let settled: Result | undefined;
  void box.result?.then(value => (settled = value));
  return { result: () => settled, promise: box.result as Promise<Result> };
}
const nameInput = () => screen.getByRole('textbox', { name: 'Constraint name' });
const createButton = () => screen.getByRole('button', { name: 'Create' });
const calls = (dryRun: boolean) => bindingMock.mock.calls.filter(c => c[0].dryRun === dryRun);

describe('CreateForeignKeyModal', () => {
  beforeEach(() => {
    useModalStackStore.getState().reset();
    bindingMock.mockReset().mockResolvedValue(ok());
    vi.mocked(CancelDbRequest).mockReset().mockResolvedValue(ok(true));
    for (const fn of Object.values(toast)) vi.mocked(fn).mockReset();
  });

  describe('content', () => {
    it('shows the two columns with their tables, the suggested name and NO ACTION for both actions', async () => {
      await open();

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('user_id')).toBeInTheDocument();
      expect(screen.getByText('public.orders')).toBeInTheDocument();
      expect(screen.getByText('id')).toBeInTheDocument();
      expect(screen.getByText('public.users')).toBeInTheDocument();
      expect(nameInput()).toHaveValue('fk_orders_user_id');
      expect(screen.getByRole('combobox', { name: 'ON DELETE' })).toHaveValue('NO ACTION');
      expect(screen.getByRole('combobox', { name: 'ON UPDATE' })).toHaveValue('NO ACTION');
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });

    it('names the dialog after its title', async () => {
      await open();

      expect(screen.getByRole('dialog', { name: 'New Foreign Key' })).toBeInTheDocument();
    });

    it('suggests a name that is not already taken, ignoring case', async () => {
      await open({ existingNames: ['FK_ORDERS_USER_ID'] });

      expect(nameInput()).toHaveValue('fk_orders_user_id_2');
    });

    it('is 36rem wide by default', async () => {
      await open();

      const holder = screen.getByRole('dialog').closest('[style*="--modal-size"]') as HTMLElement;
      expect(holder.style.getPropertyValue('--modal-size')).toBe('36rem');
    });

    it('SP-22 F16: leaves the dialog corner to the default radius', async () => {
      await open();
      const content = screen.getByRole('dialog');

      expect(content).toHaveClass('mantine-Modal-content');
      expect(content.style.getPropertyValue('--paper-radius')).toBe('');
    });
  });

  describe('actions', () => {
    it.each([
      ['postgres', ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT']],
      ['mysql', ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL']],
      ['sqlserver', ['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']],
    ])('offers the actions of %s', async (provider, expected) => {
      await open({ request: erdRequest({ provider }) });

      await user().click(screen.getByRole('combobox', { name: 'ON DELETE' }));

      expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(expected);
    });

    it('sends the chosen ON DELETE and ON UPDATE to the preview and to the real call', async () => {
      const u = user();
      await open();

      await u.click(screen.getByRole('combobox', { name: 'ON DELETE' }));
      await u.click(screen.getByRole('option', { name: 'CASCADE' }));
      await u.click(screen.getByRole('combobox', { name: 'ON UPDATE' }));
      await u.click(screen.getByRole('option', { name: 'SET NULL' }));
      await waitFor(() => expect(calls(true).at(-1)?.[0]).toMatchObject({ onDelete: 'CASCADE', onUpdate: 'SET NULL' }));
      await flush();
      await u.click(createButton());
      await flush();
      expect(calls(false)[0][0]).toMatchObject({ onDelete: 'CASCADE', onUpdate: 'SET NULL' });
    });
  });

  describe('SQL preview', () => {
    it('asks the backend for a dry run 300 ms after opening, with the column paths, and shows the SQL (the front end builds none)', async () => {
      await open();

      await settle();
      await waitDebounce();

      expect(bindingMock).toHaveBeenCalledTimes(1);
      expect(bindingMock.mock.calls[0][0]).toEqual({
        profileId: 'p1',
        database: 'app',
        schema: 'public',
        table: 'orders',
        column: 'user_id',
        refSchema: 'public',
        refTable: 'users',
        refColumn: 'id',
        name: 'fk_orders_user_id',
        onDelete: 'NO ACTION',
        onUpdate: 'NO ACTION',
        dryRun: true,
      });
      expect(screen.getByText(SQL)).toBeInTheDocument();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('waits for the user to stop typing: edits made in quick succession send one request with the final name', async () => {
      await open();
      await settle();
      bindingMock.mockClear();

      act(() => {
        for (const value of ['f', 'fk', 'fk_new']) fireEvent.change(nameInput(), { target: { value } });
      });
      await settle();
      await waitDebounce();

      expect(bindingMock).toHaveBeenCalledTimes(1);
      expect(bindingMock.mock.calls[0][0]).toMatchObject({ name: 'fk_new', dryRun: true });
    });

    it('trims the name before sending it', async () => {
      await open();
      await settle();
      bindingMock.mockClear();

      act(() => {
        fireEvent.change(nameInput(), { target: { value: '  spaced  ' } });
      });
      await settle();

      expect(bindingMock.mock.calls[0][0].name).toBe('spaced');
    });

    it('aborts the previous request and drops its late answer', async () => {
      let finishOld!: (value: never) => void;
      bindingMock.mockReturnValueOnce(new Promise<never>(resolve => (finishOld = resolve)) as never);
      const u = user();
      await open();
      await settle();
      expect(calls(true)).toHaveLength(1);

      bindingMock.mockResolvedValue(ok({ sql: 'NEW SQL' }));
      await u.type(nameInput(), 'x');
      await settle(2);
      finishOld(ok({ sql: 'OLD SQL' }));
      await flush();

      expect(screen.getByText('NEW SQL')).toBeInTheDocument();
      expect(screen.queryByText('OLD SQL')).not.toBeInTheDocument();
    });

    it('shows an empty preview when the answer has no SQL', async () => {
      bindingMock.mockResolvedValue(ok({}));
      await open();
      await settle();

      expect(screen.queryByText(SQL)).not.toBeInTheDocument();
    });

    it('shows the backend error of the preview in the dialog', async () => {
      bindingMock.mockResolvedValue(failed([dbError({ errorDetail: 'column types differ' })]));
      await open();
      await settle();

      const alert = screen.getByRole('alert');
      expect(within(alert).getByText('Cannot insert row [fk]: bad type')).toBeInTheDocument();
      expect(within(alert).getByText('column types differ')).toBeInTheDocument();
    });
  });

  describe('empty name', () => {
    it('shows the field error, disables Create, clears the preview and calls nothing', async () => {
      const u = user();
      await open();
      await settle();
      expect(screen.getByText(SQL)).toBeInTheDocument();
      bindingMock.mockClear();

      await u.clear(nameInput());
      await waitDebounce();

      expect(nameInput()).toHaveAttribute('aria-invalid', 'true');
      expect(createButton()).toBeDisabled();
      expect(screen.queryByText(SQL)).not.toBeInTheDocument();
      expect(bindingMock).not.toHaveBeenCalled();
    });

    it('treats a name of spaces as empty', async () => {
      const u = user();
      await open();

      await u.clear(nameInput());
      await u.type(nameInput(), '   ');

      expect(createButton()).toBeDisabled();
    });
  });

  describe('Create', () => {
    it('runs the real statement without backend toasts, shows its success message, closes and returns the created name', async () => {
      const u = user();
      const { promise } = await open();
      await settle();
      bindingMock.mockResolvedValue(
        ok({ sql: SQL }, [
          { moduleName: 'db', messageCode: 'DBS002', messageType: 'S', params: { name: 'fk_orders_user_id' } },
        ])
      );

      await u.click(createButton());
      await flush();

      expect(calls(false)).toHaveLength(1);
      expect(calls(false)[0][0]).toMatchObject({ name: 'fk_orders_user_id', dryRun: false });
      expect(toast.success).toHaveBeenCalledTimes(1);
      expect(toast.success).toHaveBeenCalledWith('Foreign key [fk_orders_user_id] was created.', { description: '' });
      await expect(promise).resolves.toEqual({ status: 'created', name: 'fk_orders_user_id' });
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('returns the trimmed name', async () => {
      const u = user();
      const { promise } = await open();
      await u.clear(nameInput());
      await u.type(nameInput(), ' mine ');

      await u.click(createButton());
      await flush();

      await expect(promise).resolves.toEqual({ status: 'created', name: 'mine' });
    });

    it('keeps the dialog and its content open and shows the message and detail when the database refuses', async () => {
      const u = user();
      const { result } = await open();
      await u.clear(nameInput());
      await u.type(nameInput(), 'fk_keep');
      await settle();
      bindingMock.mockResolvedValue(failed([dbError({ errorDetail: 'incompatible types' })]));

      await u.click(createButton());
      await flush();

      const alert = screen.getByRole('alert');
      expect(within(alert).getByText('Cannot insert row [fk]: bad type')).toBeInTheDocument();
      expect(within(alert).getByText('incompatible types')).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(nameInput()).toHaveValue('fk_keep');
      expect(result()).toBeUndefined();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('shows the message without detail when the backend gives none', async () => {
      const u = user();
      await open();
      await settle();
      bindingMock.mockResolvedValue(failed([dbError()]));

      await u.click(createButton());
      await flush();

      const alert = screen.getByRole('alert');
      expect(alert.children).toHaveLength(1);
    });

    it('shows no message in the dialog when a failed answer carries none', async () => {
      const u = user();
      await open();
      await settle();
      bindingMock.mockResolvedValue(failed([]));

      await u.click(createButton());
      await flush();

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('relies on the generic toast when the call itself throws, and stays open', async () => {
      const u = user();
      await open();
      await settle();
      bindingMock.mockRejectedValue(new Error('network'));

      await u.click(createButton());
      await flush();

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('RG-F18-01: a failure while the dialog is open is shown in it and cancels nothing', async () => {
      const u = user();
      const { result } = await open();
      await settle();
      bindingMock.mockResolvedValue(failed([dbError()]));

      await u.click(createButton());
      await flush();

      expect(within(screen.getByRole('alert')).getByText('Cannot insert row [fk]: bad type')).toBeInTheDocument();
      expect(result()).toBeUndefined();
      expect(CancelDbRequest).not.toHaveBeenCalled();
    });

    it('clears the previous error when it runs again, and can then succeed', async () => {
      const u = user();
      const { promise } = await open();
      await settle();
      bindingMock.mockResolvedValueOnce(failed([dbError()]));
      await u.click(createButton());
      await flush();
      expect(screen.getByRole('alert')).toBeInTheDocument();

      bindingMock.mockResolvedValue(ok());
      await u.click(createButton());
      await flush();

      await expect(promise).resolves.toEqual({ status: 'created', name: 'fk_orders_user_id' });
    });
  });

  describe('closing', () => {
    it.each(['Cancel', 'Close'])('closes with nothing created through %s when no statement is running', async label => {
      const u = user();
      const { promise } = await open();

      await u.click(screen.getByRole('button', { name: label }));
      await flush();

      await expect(promise).resolves.toBeNull();
      expect(calls(false)).toHaveLength(0);
    });

    it('closes with Escape when no statement is running', async () => {
      const u = user();
      const { promise } = await open();

      await u.keyboard('{Escape}');
      await flush();

      await expect(promise).resolves.toBeNull();
    });

    it.each(['Cancel', 'Close'])(
      'through %s while the statement runs: aborts it, closes and reports it as aborted',
      async label => {
        const u = user();
        bindingMock.mockImplementation(((input: { dryRun: boolean }) => {
          if (input.dryRun) return Promise.resolve(ok());
          return new Promise(() => {});
        }) as never);
        const { promise } = await open();
        await settle();

        await u.click(createButton());
        await flush();
        // Cancel/Close lúc câu lệnh còn chạy.
        await u.click(screen.getByRole('button', { name: label }));
        await flush();

        await expect(promise).resolves.toEqual({ status: 'aborted' });
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(toast.success).not.toHaveBeenCalled();
      }
    );

    /** Bấm Create rồi Cancel khi câu lệnh còn chạy; trả hàm kết thúc câu lệnh đó. */
    const closeWhileRunning = async () => {
      const u = user();
      let finish!: (value: never) => void;
      bindingMock.mockImplementation(((input: { dryRun: boolean }) =>
        input.dryRun ? Promise.resolve(ok()) : new Promise(resolve => (finish = resolve))) as never);
      await open();
      await settle();
      await u.click(createButton());
      await flush();
      await u.click(screen.getByRole('button', { name: 'Cancel' }));
      await flush();
      return (value: never) => finish(value);
    };

    it('F18 step 3: closing while the statement runs asks native to cancel that request', async () => {
      await closeWhileRunning();

      const sent = calls(false)[0][0] as { requestId?: string };
      expect(sent.requestId).toEqual(expect.any(String));
      expect(CancelDbRequest).toHaveBeenCalledExactlyOnceWith({ requestId: sent.requestId });
    });

    it('F18 step 3: still reports the foreign key that was created after the dialog closed', async () => {
      const finish = await closeWhileRunning();
      const created = {
        moduleName: 'db',
        messageCode: 'DBS002',
        messageType: 'S',
        params: { name: 'fk_orders_user_id' },
      };

      finish(ok({ sql: SQL }, [created]));
      await flush();

      expect(vi.mocked(toast.success).mock.calls.map(c => c[0])).toEqual([
        'Foreign key [fk_orders_user_id] was created.',
      ]);
    });

    it('F18 step 3: stays silent when the statement failed after the dialog closed', async () => {
      const finish = await closeWhileRunning();

      finish(failed([dbError()]));
      await flush();

      expect(toast.error).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('F18 step 4: stays silent when the call itself throws after the dialog closed', async () => {
      const u = user();
      let fail!: (reason: unknown) => void;
      bindingMock.mockImplementation(((input: { dryRun: boolean }) =>
        input.dryRun ? Promise.resolve(ok()) : new Promise((_resolve, reject) => (fail = reject))) as never);
      const { promise } = await open();
      await settle();
      await u.click(createButton());
      await flush();
      await u.click(screen.getByRole('button', { name: 'Cancel' }));
      await flush();

      fail(new Error('network'));
      await flush();

      await expect(promise).resolves.toEqual({ status: 'aborted' });
      expect(toast.error).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });

    it('ignores the late answer of an aborted statement', async () => {
      const u = user();
      let finish!: (value: never) => void;
      bindingMock.mockImplementation(((input: { dryRun: boolean }) =>
        input.dryRun ? Promise.resolve(ok()) : new Promise(resolve => (finish = resolve))) as never);
      const { promise } = await open();
      await settle();
      await u.click(createButton());
      await flush();
      await u.click(screen.getByRole('button', { name: 'Cancel' }));
      await flush();

      finish(ok());
      await flush();

      await expect(promise).resolves.toEqual({ status: 'aborted' });
      expect(toast.success).not.toHaveBeenCalled();
    });
  });

  describe('clearing the error', () => {
    const message = 'Cannot insert row [fk]: bad type';

    it('removes a preview error as soon as the name is edited', async () => {
      bindingMock.mockResolvedValue(failed([dbError()]));
      await open();
      await settle();
      expect(screen.getByRole('alert')).toBeInTheDocument();
      bindingMock.mockResolvedValue(ok());

      act(() => {
        fireEvent.change(nameInput(), { target: { value: 'fk_other' } });
      });

      expect(screen.queryByText(message)).not.toBeInTheDocument();
      await settle(2);
      expect(screen.getByText(SQL)).toBeInTheDocument();
    });

    it('removes a preview error when an action is changed', async () => {
      const u = user();
      bindingMock.mockResolvedValue(failed([dbError()]));
      await open();
      await settle();
      bindingMock.mockResolvedValue(ok());

      await u.click(screen.getByRole('combobox', { name: 'ON DELETE' }));
      await u.click(screen.getByRole('option', { name: 'CASCADE' }));

      expect(screen.queryByText(message)).not.toBeInTheDocument();
      await settle(2);
    });

    it('removes a Create error when the content is edited, but keeps it while nothing changes', async () => {
      const u = user();
      await open();
      await settle();
      bindingMock.mockResolvedValue(failed([dbError()]));
      await u.click(createButton());
      await flush();
      expect(screen.getByText(message)).toBeInTheDocument();

      await waitDebounce();
      expect(screen.getByText(message)).toBeInTheDocument();

      act(() => {
        fireEvent.change(nameInput(), { target: { value: 'fk_changed' } });
      });
      expect(screen.queryByText(message)).not.toBeInTheDocument();
      await settle(2);
    });
  });

  it('SP-22 F7: fills Cancel red and Create green', async () => {
    await open();

    expect(fillsByName('Cancel', 'Create')).toEqual({ Cancel: 'red', Create: 'green' });
  });
});
