import { describe, expect, it } from 'vitest';
import { REDIS_COMMANDS } from '@/pages/sql/utils/redisCommands';

/** 93 tên lệnh theo plan F12 bước 2, đã sắp theo tên. */
const EXPECTED = [
  'APPEND',
  'CLIENT LIST',
  'CONFIG GET',
  'COPY',
  'DBSIZE',
  'DECR',
  'DECRBY',
  'DEL',
  'ECHO',
  'EXISTS',
  'EXPIRE',
  'EXPIREAT',
  'FLUSHDB',
  'GET',
  'GETDEL',
  'GETEX',
  'GETRANGE',
  'HDEL',
  'HEXISTS',
  'HGET',
  'HGETALL',
  'HINCRBY',
  'HKEYS',
  'HLEN',
  'HMGET',
  'HSCAN',
  'HSET',
  'HSETNX',
  'HVALS',
  'INCR',
  'INCRBY',
  'INCRBYFLOAT',
  'INFO',
  'KEYS',
  'LINDEX',
  'LINSERT',
  'LLEN',
  'LMOVE',
  'LPOP',
  'LPUSH',
  'LRANGE',
  'LREM',
  'LSET',
  'LTRIM',
  'MEMORY USAGE',
  'MGET',
  'MSET',
  'MSETNX',
  'PERSIST',
  'PEXPIRE',
  'PING',
  'PTTL',
  'PUBLISH',
  'RENAME',
  'RPOP',
  'RPUSH',
  'SADD',
  'SCAN',
  'SCARD',
  'SDIFF',
  'SET',
  'SETEX',
  'SETNX',
  'SETRANGE',
  'SINTER',
  'SISMEMBER',
  'SMEMBERS',
  'SMOVE',
  'SPOP',
  'SRANDMEMBER',
  'SREM',
  'SSCAN',
  'STRLEN',
  'SUNION',
  'TIME',
  'TTL',
  'TYPE',
  'UNLINK',
  'XADD',
  'XDEL',
  'XLEN',
  'XRANGE',
  'XREVRANGE',
  'ZADD',
  'ZCARD',
  'ZCOUNT',
  'ZINCRBY',
  'ZRANGE',
  'ZRANK',
  'ZREM',
  'ZREVRANK',
  'ZSCAN',
  'ZSCORE',
];

describe('REDIS_COMMANDS', () => {
  it('has a name, a syntax starting with the name, a summary and a group for every command', () => {
    for (const command of REDIS_COMMANDS) {
      expect(command.name).toMatch(/^[A-Z]+( [A-Z]+)?$/);
      expect(command.syntax.startsWith(command.name)).toBe(true);
      expect(command.summary).not.toBe('');
      expect(command.group).not.toBe('');
    }
  });

  it('lists each command once', () => {
    const names = REDIS_COMMANDS.map(command => command.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('lists exactly the 93 commands of the plan, sorted by name', () => {
    const names = REDIS_COMMANDS.map(command => command.name);
    expect(names).toHaveLength(93);
    expect(names).toEqual(EXPECTED);
    expect(names).toEqual([...names].sort());
  });

  it.each([
    ['LREM', 'summary', 'Removes elements from a list. Deletes the list if the last element was removed.'],
    [
      'SPOP',
      'summary',
      'Returns one or more random members from a set after removing them. Deletes the set if the last member was popped.',
    ],
    [
      'XADD',
      'syntax',
      'XADD key [NOMKSTREAM] [<MAXLEN | MINID> [= | ~] threshold [LIMIT count]] <* | id> field value [field value ...]',
    ],
  ] as const)('keeps the Redis 7.4 text of the %s %s', (name, field, text) => {
    expect(REDIS_COMMANDS.find(command => command.name === name)?.[field]).toBe(text);
  });

  it('includes the subcommands as two-word names', () => {
    expect(REDIS_COMMANDS.filter(command => command.name.includes(' ')).map(command => command.name)).toEqual([
      'CLIENT LIST',
      'CONFIG GET',
      'MEMORY USAGE',
    ]);
  });
});
