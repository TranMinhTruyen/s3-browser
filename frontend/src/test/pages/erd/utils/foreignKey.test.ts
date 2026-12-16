import { describe, expect, it } from 'vitest';
import { DEFAULT_FK_ACTION, defaultFkName, fkActions, sameFkName, storedFkName } from '@/pages/erd/utils/foreignKey';

describe('fkActions', () => {
  it.each([
    ['postgres', ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT']],
    ['mysql', ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL']],
    ['mariadb', ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL']],
    ['sqlserver', ['NO ACTION', 'CASCADE', 'SET NULL', 'SET DEFAULT']],
    ['sqlite', ['NO ACTION']],
    ['mongodb', ['NO ACTION']],
  ])('lists the actions of %s', (provider, expected) => {
    expect(fkActions(provider)).toEqual(expected);
  });

  it('defaults to NO ACTION', () => {
    expect(DEFAULT_FK_ACTION).toBe('NO ACTION');
  });
});

describe('sameFkName', () => {
  it.each([
    ['FK_A', 'fk_a', true],
    ['fk_a', 'fk_a', true],
    ['fk_a', 'fk_b', false],
  ])('compares %s and %s ignoring case: %s', (a, b, expected) => {
    expect(sameFkName(a, b)).toBe(expected);
  });
});

describe('storedFkName', () => {
  const bytes = (text: string) => new TextEncoder().encode(text).length;

  it('cuts a PostgreSQL name to 63 bytes', () => {
    expect(storedFkName('postgres', 'a'.repeat(70))).toBe('a'.repeat(63));
  });

  it('cuts a PostgreSQL multi-byte name without splitting a character', () => {
    const stored = storedFkName('postgres', 'é'.repeat(40));

    expect(stored).toBe('é'.repeat(31));
    expect(bytes(stored)).toBeLessThanOrEqual(63);
  });

  it('keeps a PostgreSQL name that is short enough', () => {
    expect(storedFkName('postgres', 'a'.repeat(63))).toBe('a'.repeat(63));
    expect(storedFkName('postgres', 'fk_a')).toBe('fk_a');
  });

  it.each(['mysql', 'mariadb', 'sqlserver', 'sqlite'])('does not cut the name for %s', provider => {
    expect(storedFkName(provider, 'a'.repeat(70))).toBe('a'.repeat(70));
  });
});

describe('defaultFkName', () => {
  const bytes = (text: string) => new TextEncoder().encode(text).length;

  it('uses fk_<table>_<column>', () => {
    expect(defaultFkName('orders', 'user_id', [])).toBe('fk_orders_user_id');
  });

  it.each([
    [['fk_orders_user_id'], 'fk_orders_user_id_2'],
    [['FK_ORDERS_USER_ID', 'fk_orders_user_id_2'], 'fk_orders_user_id_3'],
    [['other'], 'fk_orders_user_id'],
  ])('avoids taken names %j', (existing, expected) => {
    expect(defaultFkName('orders', 'user_id', existing)).toBe(expected);
  });

  it('cuts a long name to 60 bytes', () => {
    const name = defaultFkName('t'.repeat(80), 'c', []);

    expect(bytes(name)).toBe(60);
    expect(name).toBe(`fk_${'t'.repeat(57)}`);
  });

  it('does not cut in the middle of a multi-byte character', () => {
    const name = defaultFkName('表'.repeat(30), 'c', []);

    // 3 byte của "fk_" + 19 ký tự CJK x 3 byte = 60.
    expect(bytes(name)).toBe(60);
    expect(name).toBe(`fk_${'表'.repeat(19)}`);
    expect(name).not.toContain('\uFFFD');
  });

  it('keeps the suffix after a truncated base', () => {
    const base = defaultFkName('t'.repeat(80), 'c', []);

    expect(defaultFkName('t'.repeat(80), 'c', [base])).toBe(`${base}_2`);
  });
});
