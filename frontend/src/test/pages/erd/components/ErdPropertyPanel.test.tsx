import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErdPropertyPanel from '@/pages/erd/components/ErdPropertyPanel';
import { useErdStore } from '@/pages/erd/stores/erdStore';
import { loadTableInfo } from '@/pages/sql/utils/dbObjectSource';
import { erdColumn, erdRequest, erdTabId, FK_USER, GHOST, ORDERS, seedErdTab, USERS } from '@/test/_helpers/erd';
import { renderWithProviders } from '@/test/_helpers/renderWithProviders';

vi.mock('@/pages/sql/utils/dbObjectSource', () => ({ loadTableInfo: vi.fn() }));

const loadMock = vi.mocked(loadTableInfo);
const tabId = erdTabId();
const renderPanel = () => renderWithProviders(<ErdPropertyPanel tabId={tabId} />);
const select = (selected: { kind: 'table' | 'fk'; id: string } | null) =>
  act(() => useErdStore.getState().select(tabId, selected));
const info = (foreignKeys: unknown[]) => ({ foreignKeys }) as never;
const dbFk = (extra: Record<string, unknown> = {}) => ({
  columns: ['user_id'],
  refTable: 'users',
  refColumns: ['id'],
  onDelete: 'CASCADE',
  onUpdate: 'SET NULL',
  ...extra,
});
/** Ô giá trị của một thuộc tính theo nhãn. */
const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

describe('ErdPropertyPanel', () => {
  beforeEach(() => {
    loadMock.mockReset().mockResolvedValue(info([dbFk()]));
    seedErdTab();
  });

  it('asks to select something when nothing is selected', () => {
    renderPanel();

    expect(screen.getByText('Select a table or foreign key to see its properties.')).toBeInTheDocument();
    expect(loadMock).not.toHaveBeenCalled();
  });

  it('shows the same hint when the selected id is no longer in the diagram', () => {
    seedErdTab({ selected: { kind: 'table', id: 'gone' } });
    renderPanel();

    expect(screen.getByText('Select a table or foreign key to see its properties.')).toBeInTheDocument();
  });

  describe('a table', () => {
    it('shows its name, schema, number of columns and every column with type, PK and NOT NULL', () => {
      seedErdTab({
        tables: [
          {
            ...USERS,
            columns: [
              erdColumn('id', { type: 'uuid', pk: true, notNull: true }),
              erdColumn('email', { type: 'text', notNull: true }),
              erdColumn('bio', { type: 'text' }),
            ],
          },
        ],
        fks: [],
        selected: { kind: 'table', id: USERS.id },
      });
      renderPanel();

      expect(screen.getByText('users')).toBeInTheDocument();
      expect(valueOf('Schema')).toBe('public');
      expect(screen.getByText('Columns (3)')).toBeInTheDocument();
      expect(screen.getByText('uuid · PK · Not null')).toBeInTheDocument();
      expect(screen.getByText('text · Not null')).toBeInTheDocument();
      expect(screen.getByText('text')).toBeInTheDocument();
    });

    it('does not read anything from the database', () => {
      seedErdTab({ selected: { kind: 'table', id: USERS.id } });
      renderPanel();

      expect(loadMock).not.toHaveBeenCalled();
    });

    it('is view only: there is no input to edit a property', () => {
      seedErdTab({ selected: { kind: 'table', id: USERS.id } });
      renderPanel();

      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('a foreign key', () => {
    beforeEach(() => {
      seedErdTab({ selected: { kind: 'fk', id: FK_USER.id } });
    });

    it('shows the name, source and referenced columns and tables, then ON DELETE and ON UPDATE read from the source table', async () => {
      renderPanel();

      expect(screen.getByText(FK_USER.name)).toBeInTheDocument();
      expect(valueOf('Columns')).toBe('orders.user_id');
      expect(valueOf('Referenced table')).toBe('public.users');
      expect(valueOf('Referenced columns')).toBe('id');
      await waitFor(() => expect(valueOf('ON DELETE')).toBe('CASCADE'));
      expect(valueOf('ON UPDATE')).toBe('SET NULL');
      expect(loadMock).toHaveBeenCalledWith(
        { profileId: 'p1', database: 'app', schema: 'public', table: 'orders' },
        expect.any(AbortSignal)
      );
    });

    it('shows a dash first, while the details are being read', () => {
      loadMock.mockReturnValue(new Promise(() => {}));
      renderPanel();

      expect(valueOf('ON DELETE')).toBe('—');
      expect(valueOf('ON UPDATE')).toBe('—');
    });

    it('passes a null database for providers without databases', async () => {
      const sqlite = erdRequest({ database: '', provider: 'sqlite' });
      seedErdTab({ selected: { kind: 'fk', id: FK_USER.id } }, sqlite);
      renderWithProviders(<ErdPropertyPanel tabId={erdTabId(sqlite)} />);

      await waitFor(() => expect(loadMock).toHaveBeenCalled());
      expect(loadMock.mock.calls[0][0]).toMatchObject({ database: null });
    });

    it('matches the database foreign key by both column lists', async () => {
      loadMock.mockResolvedValue(
        info([
          dbFk({ columns: ['other'], onDelete: 'RESTRICT' }),
          dbFk({ refColumns: ['id', 'x'], onDelete: 'RESTRICT' }),
          dbFk({ refColumns: ['zzz'], onDelete: 'RESTRICT' }),
          dbFk({ onDelete: 'SET DEFAULT', onUpdate: 'NO ACTION' }),
        ])
      );
      renderPanel();

      await waitFor(() => expect(valueOf('ON DELETE')).toBe('SET DEFAULT'));
      expect(valueOf('ON UPDATE')).toBe('NO ACTION');
    });

    it('still shows the actions when the database leaves the referenced columns empty (SQLite implicit primary key)', async () => {
      loadMock.mockResolvedValue(info([dbFk({ refColumns: [], onDelete: 'CASCADE', onUpdate: 'RESTRICT' })]));
      renderPanel();

      await waitFor(() => expect(valueOf('ON DELETE')).toBe('CASCADE'));
      expect(valueOf('ON UPDATE')).toBe('RESTRICT');
    });

    it('picks the foreign key of the selected target when one column has two foreign keys', async () => {
      loadMock.mockResolvedValue(
        info([
          dbFk({ refTable: 'accounts', onDelete: 'CASCADE', onUpdate: 'CASCADE' }),
          dbFk({ refTable: 'users', onDelete: 'NO ACTION', onUpdate: 'RESTRICT' }),
        ])
      );
      renderPanel();

      await waitFor(() => expect(valueOf('ON DELETE')).toBe('NO ACTION'));
      expect(valueOf('ON UPDATE')).toBe('RESTRICT');
    });

    it('compares the referenced table and columns ignoring case', async () => {
      loadMock.mockResolvedValue(info([dbFk({ refTable: 'USERS', refColumns: ['ID'], onDelete: 'SET NULL' })]));
      renderPanel();

      await waitFor(() => expect(valueOf('ON DELETE')).toBe('SET NULL'));
    });

    it('keeps the source columns case sensitive', async () => {
      loadMock.mockResolvedValue(info([dbFk({ columns: ['USER_ID'] })]));
      renderPanel();

      await waitFor(() => expect(loadMock).toHaveBeenCalled());
      await act(async () => {});
      expect(valueOf('ON DELETE')).toBe('—');
    });

    describe('referenced table in another schema', () => {
      const ghostFk = { ...FK_USER, targetId: 'audit/log', refSchema: 'audit', refTable: 'log' };
      beforeEach(() => {
        seedErdTab({ tables: [USERS, ORDERS, GHOST], fks: [ghostFk], selected: { kind: 'fk', id: ghostFk.id } });
      });

      it('matches the database name written as schema.table', async () => {
        loadMock.mockResolvedValue(info([dbFk({ refTable: 'audit.log', onDelete: 'SET NULL' })]));
        renderPanel();

        await waitFor(() => expect(valueOf('ON DELETE')).toBe('SET NULL'));
      });

      it('does not match the same table name in another schema', async () => {
        loadMock.mockResolvedValue(info([dbFk({ refTable: 'other.log', onDelete: 'SET NULL' })]));
        renderPanel();

        await waitFor(() => expect(loadMock).toHaveBeenCalled());
        await act(async () => {});
        expect(valueOf('ON DELETE')).toBe('—');
      });
    });

    it.each([
      ['no foreign key matches', info([dbFk({ columns: ['other'] })])],
      ['the table has no foreign keys', info([])],
      ['the answer has no list', {} as never],
      ['the read fails', null],
    ])('keeps the dashes when %s', async (_, answer) => {
      loadMock.mockResolvedValue(answer);
      renderPanel();

      await waitFor(() => expect(loadMock).toHaveBeenCalled());
      await act(async () => {});
      expect(valueOf('ON DELETE')).toBe('—');
      expect(valueOf('ON UPDATE')).toBe('—');
    });

    it('does not read and shows dashes when the connection is closed', async () => {
      seedErdTab({ selected: { kind: 'fk', id: FK_USER.id }, connected: false });
      renderPanel();
      await act(async () => {});

      expect(loadMock).not.toHaveBeenCalled();
      expect(valueOf('ON DELETE')).toBe('—');
    });

    it('does not read when the source table is not in the diagram', async () => {
      seedErdTab({ tables: [USERS], selected: { kind: 'fk', id: FK_USER.id } });
      renderPanel();
      await act(async () => {});

      expect(loadMock).not.toHaveBeenCalled();
    });

    it('aborts the read when another item is selected and ignores its late answer', async () => {
      let finish!: (value: unknown) => void;
      loadMock.mockReturnValueOnce(new Promise(resolve => (finish = resolve)) as never);
      renderPanel();
      const signal = loadMock.mock.calls[0][1];

      select({ kind: 'table', id: USERS.id });
      expect(signal.aborted).toBe(true);
      finish(info([dbFk()]));
      await act(async () => {});

      expect(screen.queryByText('ON DELETE')).not.toBeInTheDocument();
    });

    it('drops the answer of the previously selected foreign key', async () => {
      const second = { ...FK_USER, id: 'public/orders#1', name: 'fk_second', columns: ['id'], refColumns: ['id'] };
      seedErdTab({ fks: [FK_USER, second], selected: { kind: 'fk', id: FK_USER.id } });
      loadMock.mockResolvedValueOnce(info([dbFk()])).mockReturnValueOnce(new Promise(() => {}));
      renderPanel();
      await waitFor(() => expect(valueOf('ON DELETE')).toBe('CASCADE'));

      select({ kind: 'fk', id: second.id });

      expect(screen.getByText('fk_second')).toBeInTheDocument();
      expect(valueOf('ON DELETE')).toBe('—');
    });
  });
});
