import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ErdFk, ErdTable } from '@/pages/erd/utils/erdGraph';

const elk = vi.hoisted(() => ({ layout: vi.fn(), created: 0, options: undefined as unknown }));

vi.mock('elkjs/lib/elk-api', () => ({
  default: class {
    constructor(options: unknown) {
      elk.created += 1;
      elk.options = options;
    }
    layout = elk.layout;
  },
}));
vi.mock('elkjs/lib/elk-worker.min.js?url', () => ({ default: '/worker.js' }));

const table = (id: string, columns = 2): ErdTable => ({
  id,
  schema: 's',
  table: id,
  ghost: false,
  columns: Array.from({ length: columns }, (_, i) => ({
    name: `c${i}`,
    type: 'int',
    notNull: false,
    pk: false,
    fk: false,
  })),
});
const fk = (id: string, sourceId: string, targetId: string): ErdFk => ({
  id,
  name: id,
  sourceId,
  columns: ['c0'],
  targetId,
  refSchema: 's',
  refTable: targetId,
  refColumns: ['c0'],
});

const setRootFont = (px: string) => {
  document.documentElement.style.fontSize = px;
};

describe('erdLayout', () => {
  beforeEach(() => {
    elk.layout.mockReset();
    setRootFont('16px');
  });

  describe('sizes', () => {
    it.each([
      ['14px', 14],
      ['16px', 16],
      ['18px', 18],
    ])('reads the root font size %s', async (font, px) => {
      const { erdNodeSize, erdRowCenter, getRootPx } = await import('@/pages/erd/utils/erdLayout');
      setRootFont(font);

      expect(getRootPx()).toBe(px);
      expect(erdNodeSize(table('a', 4))).toEqual({ width: 16 * px, height: (2 + 1.5 * 4) * px });
      expect(erdRowCenter(0)).toBe(2.75 * px);
      expect(erdRowCenter(2)).toBe(5.75 * px);
    });

    it('takes an explicit root size', async () => {
      const { erdNodeSize, erdRowCenter } = await import('@/pages/erd/utils/erdLayout');

      expect(erdNodeSize(table('a', 2), 10)).toEqual({ width: 160, height: 50 });
      expect(erdRowCenter(1, 10)).toBe(42.5);
    });

    it('falls back to 16 when the root font size is not a number', async () => {
      const { getRootPx } = await import('@/pages/erd/utils/erdLayout');
      const spy = vi.spyOn(window, 'getComputedStyle').mockReturnValue({ fontSize: '' } as CSSStyleDeclaration);

      expect(getRootPx()).toBe(16);
      spy.mockRestore();
    });
  });

  describe('layoutErd', () => {
    it('returns nothing and does not start ELK for no table', async () => {
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');

      expect(await layoutErd([], [])).toEqual({});
      expect(elk.layout).not.toHaveBeenCalled();
    });

    it('sends sized nodes and the edges between two different known tables with the layered options', async () => {
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');
      elk.layout.mockResolvedValue({
        children: [
          { id: 'a', x: 10, y: 20 },
          { id: 'b', x: 30 },
          { id: 'c', y: 5 },
        ],
      });

      const result = await layoutErd(
        [table('a', 1), table('b', 3)],
        [fk('f1', 'a', 'b'), fk('self', 'a', 'a'), fk('ghost', 'a', 'missing')],
        10
      );

      expect(result).toEqual({ a: { x: 10, y: 20 }, b: { x: 30, y: 0 }, c: { x: 0, y: 5 } });
      expect(elk.layout).toHaveBeenCalledWith({
        id: 'root',
        layoutOptions: {
          'elk.algorithm': 'layered',
          'elk.direction': 'RIGHT',
          'elk.layered.spacing.nodeNodeBetweenLayers': '120',
          'elk.spacing.nodeNode': '40',
          'elk.spacing.componentComponent': '60',
        },
        children: [
          { id: 'a', width: 160, height: 35 },
          { id: 'b', width: 160, height: 65 },
        ],
        edges: [{ id: 'f1', sources: ['a'], targets: ['b'] }],
      });
    });

    it('uses the current root font size by default', async () => {
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');
      setRootFont('18px');
      elk.layout.mockResolvedValue({ children: [] });

      await layoutErd([table('a', 2)], []);

      expect(elk.layout.mock.calls[0][0].children[0]).toEqual({ id: 'a', width: 288, height: 90 });
    });

    it('tolerates a result without children', async () => {
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');
      elk.layout.mockResolvedValue({});

      expect(await layoutErd([table('a')], [])).toEqual({});
    });

    it('rejects when ELK fails', async () => {
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');
      elk.layout.mockRejectedValue(new Error('worker failed'));

      await expect(layoutErd([table('a')], [])).rejects.toThrow('worker failed');
    });

    it('creates a single ELK instance on the worker url, at the first call', async () => {
      vi.resetModules();
      const { layoutErd } = await import('@/pages/erd/utils/erdLayout');
      elk.layout.mockResolvedValue({ children: [] });
      const before = elk.created;

      expect(elk.created).toBe(before);
      await layoutErd([table('a')], []);
      await layoutErd([table('a')], []);

      expect(elk.created - before).toBe(1);
      expect(elk.options).toEqual({ workerUrl: '/worker.js' });
    });
  });
});
