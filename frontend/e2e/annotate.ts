import { writeFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';

/** Một ghi chú trên ảnh: viền đỏ quanh `target`, chữ `text` và mũi tên từ chữ tới viền. */
export interface Note {
  /** Phần tử cần đánh dấu; nhiều phần tử khớp thì viền bao hết. */
  target: Locator;
  /** Mô tả bước, ví dụ "1. Chọn ngôn ngữ, rồi nhấp Áp dụng". */
  text: string;
  /** Dòng phụ nhỏ hơn dưới `text`, xuống dòng bằng `\n`, ví dụ "Mong đợi: 2px\nThực tế: 2px". */
  detail?: string;
  /** Chụp thêm ảnh phóng to phần tử (không có lớp phủ) vào `<tên>-zoom<số thứ tự ghi chú>.png`. */
  zoom?: boolean;
  /** Phía đặt chữ so với viền (mặc định `right`); không vừa màn hình hoặc đè ghi chú khác thì thử phía khác. */
  place?: 'right' | 'left' | 'top' | 'bottom';
  /** Khoảng cách chữ tới viền (px, mặc định 56). */
  gap?: number;
  /** Dịch chữ khỏi vị trí tính được (px). */
  dx?: number;
  dy?: number;
  /** Bề rộng tối đa của chữ (px, mặc định 300). */
  width?: number;
}

type Box = { x: number; y: number; width: number; height: number };
type Item = Omit<Note, 'target' | 'zoom'> & { box: Box };

const OVERLAY_ID = 'e2e-annotation';

/**
 * Chạy trong trang: vẽ lớp phủ có viền đỏ quanh từng ghi chú, chữ đỏ đậm viền trắng và mũi tên từ chữ tới viền. Lớp
 * phủ bỏ qua chuột nên không đóng menu đang mở. `docs/scripts/shots.mjs` dùng chung hàm này (Node import thẳng file nên
 * chỉ dùng cú pháp TypeScript xoá được kiểu); `lang` để trình duyệt chọn mặt chữ và ngắt dòng CJK đúng ngôn ngữ.
 */
export function drawAnnotations({ items, overlayId, lang }: { items: Item[]; overlayId: string; lang?: string }) {
  const RED = '#e03131';
  const MARGIN = 8;
  const PAD = 4; // viền rộng hơn phần tử từng này
  const SVG = 'http://www.w3.org/2000/svg';
  const OPPOSITE = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' } as const;
  type Rect = { x: number; y: number; w: number; h: number };
  const root = document.createElement('div');
  root.id = overlayId;
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', String(innerWidth));
  svg.setAttribute('height', String(innerHeight));
  svg.style.cssText = 'position:absolute;left:0;top:0';
  root.append(svg);
  document.body.append(root);

  const draw = (tag: string, attrs: Record<string, string | number>) => {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
    svg.append(element);
  };
  // Bản trắng nằm dưới hình đỏ để vẫn thấy rõ trên nền tối hoặc nền đỏ.
  const stroked = (tag: string, attrs: Record<string, string | number>) => {
    draw(tag, { ...attrs, stroke: '#fff', 'stroke-width': 7, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    draw(tag, { ...attrs, stroke: RED, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
  };
  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
  const touches = (a: Rect, b: Rect) =>
    a.x < b.x + b.w + 6 && b.x < a.x + a.w + 6 && a.y < b.y + b.h + 6 && b.y < a.y + a.h + 6;

  // Phần tử phủ gần hết màn hình: kéo viền vào trong để vẫn thấy đủ bốn cạnh.
  const EDGE = 4;
  const frames: Rect[] = items.map(({ box }) => {
    const x = clamp(box.x - PAD, EDGE, innerWidth - EDGE);
    const y = clamp(box.y - PAD, EDGE, innerHeight - EDGE);
    return {
      x,
      y,
      w: clamp(box.x + box.width + PAD, x, innerWidth - EDGE) - x,
      h: clamp(box.y + box.height + PAD, y, innerHeight - EDGE) - y,
    };
  });
  const captions: Rect[] = [];
  // Mọi phía quanh viền đều vướng: quét cả màn hình, tránh chữ khác trước, rồi tránh viền, rồi chọn chỗ gần nhất.
  const scan = (frame: Rect, w: number, h: number): Rect => {
    let best: Rect = { x: MARGIN, y: MARGIN, w, h };
    let bestScore = Number.POSITIVE_INFINITY;
    for (let y = MARGIN; y + h <= innerHeight - MARGIN; y += 12) {
      for (let x = MARGIN; x + w <= innerWidth - MARGIN; x += 12) {
        const r = { x, y, w, h };
        const score =
          captions.filter(c => touches(r, c)).length * 1e6 +
          frames.filter(f => touches(r, f)).length * 1e4 +
          Math.hypot(x + w / 2 - frame.x - frame.w / 2, y + h / 2 - frame.y - frame.h / 2);
        if (score < bestScore) {
          best = r;
          bestScore = score;
        }
      }
    }
    return best;
  };
  items.forEach(({ text, detail, place = 'right', gap = 56, dx = 0, dy = 0, width = 300 }, index) => {
    const frame = frames[index];
    const caption = document.createElement('div');
    caption.textContent = text;
    if (detail) {
      const line = document.createElement('span');
      line.textContent = `\n${detail}`;
      line.style.cssText = 'white-space:pre-line;font-size:16px;font-weight:600;color:#212529';
      caption.append(line);
    }
    if (lang) caption.lang = lang;
    caption.style.cssText = `position:absolute;left:0;top:0;width:max-content;max-width:${width}px;color:${RED};
      font:700 20px/1.25 var(--mantine-font-family),sans-serif;-webkit-text-stroke:5px #fff;paint-order:stroke fill;
      text-wrap:balance;line-break:strict;word-break:auto-phrase`;
    root.append(caption);
    // text-wrap:balance giữ hộp ở max-width: thu về đúng bề rộng chữ để mũi tên bắt đầu từ chữ
    const range = document.createRange();
    range.selectNodeContents(caption);
    caption.style.width = `${Math.ceil(range.getBoundingClientRect().width)}px`;
    const { width: w, height: h } = caption.getBoundingClientRect();
    const fit = (side: keyof typeof OPPOSITE, g: number): Rect => {
      const cx = frame.x + frame.w / 2 - w / 2;
      const cy = frame.y + frame.h / 2 - h / 2;
      const at = {
        right: { x: frame.x + frame.w + g, y: clamp(cy, MARGIN, innerHeight - MARGIN - h) },
        left: { x: frame.x - g - w, y: clamp(cy, MARGIN, innerHeight - MARGIN - h) },
        top: { x: clamp(cx, MARGIN, innerWidth - MARGIN - w), y: frame.y - g - h },
        bottom: { x: clamp(cx, MARGIN, innerWidth - MARGIN - w), y: frame.y + frame.h + g },
      }[side];
      return { x: at.x + dx, y: at.y + dy, w, h };
    };
    const inside = (r: Rect) =>
      r.x >= MARGIN && r.y >= MARGIN && r.x + r.w <= innerWidth - MARGIN && r.y + r.h <= innerHeight - MARGIN;
    const sides = [
      place,
      OPPOSITE[place],
      ...(['right', 'left', 'top', 'bottom'] as const).filter(s => s !== place && s !== OPPOSITE[place]),
    ];
    const candidates = [gap, gap / 2].flatMap(g => sides.map(side => fit(side, g)));
    const rect =
      candidates.find(r => inside(r) && ![...frames, ...captions].some(t => touches(r, t))) ??
      (dx || dy ? candidates.find(inside) : undefined) ??
      scan(frame, w, h);
    captions.push(rect);
    caption.style.left = `${rect.x}px`;
    caption.style.top = `${rect.y}px`;

    stroked('rect', { x: frame.x, y: frame.y, width: frame.w, height: frame.h, rx: 6, fill: 'none' });
    if (touches(rect, frame)) return; // chữ nằm trong chính viền của nó: không cần mũi tên

    // Mũi tên: từ cạnh chữ gần tâm viền nhất tới cạnh viền gần tâm chữ nhất.
    const from = {
      x: clamp(frame.x + frame.w / 2, rect.x, rect.x + rect.w),
      y: clamp(frame.y + frame.h / 2, rect.y, rect.y + rect.h),
    };
    const to = {
      x: clamp(rect.x + rect.w / 2, frame.x, frame.x + frame.w),
      y: clamp(rect.y + rect.h / 2, frame.y, frame.y + frame.h),
    };
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const HEAD = 14;
    const base = { x: to.x - Math.cos(angle) * HEAD * 0.8, y: to.y - Math.sin(angle) * HEAD * 0.8 };
    const wing = (side: number) => `${to.x - Math.cos(angle + side) * HEAD},${to.y - Math.sin(angle + side) * HEAD}`;
    stroked('line', { x1: from.x, y1: from.y, x2: base.x, y2: base.y });
    stroked('polygon', { points: `${to.x},${to.y} ${wing(0.45)} ${wing(-0.45)}`, fill: RED });
  });
}

/** Hộp bao mọi phần tử khớp `target`; báo lỗi rõ khi không thấy phần tử. */
async function boxOf(target: Locator, text: string): Promise<Box> {
  await target
    .first()
    .waitFor({ state: 'visible', timeout: 10_000 })
    .catch(() => {
      throw new Error(`annotatedShot: không thấy phần tử của ghi chú "${text}"`);
    });
  const boxes = (await Promise.all((await target.all()).map(match => match.boundingBox()))).filter(
    (b): b is Box => b !== null
  );
  const x = Math.min(...boxes.map(b => b.x));
  const y = Math.min(...boxes.map(b => b.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map(b => b.x + b.width)) - x,
    height: Math.max(...boxes.map(b => b.y + b.height)) - y,
  };
}

/** Chụp vùng quanh `box` phóng to tối đa 4 lần, vẽ lại ở độ phân giải cao (CDP) nên viền, màu, icon nhỏ vẫn sắc nét. */
async function zoomShot(page: Page, path: string, box: Box) {
  const PAD = 16;
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const x = Math.max(0, box.x - PAD);
  const y = Math.max(0, box.y - PAD);
  const width = Math.min(viewport.width, box.x + box.width + PAD) - x;
  const height = Math.min(viewport.height, box.y + box.height + PAD) - y;
  const scale = Math.max(1, Math.min(4, viewport.width / width, viewport.height / height));
  const cdp = await page.context().newCDPSession(page);
  try {
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale } });
    await writeFile(path, Buffer.from(data, 'base64'));
  } finally {
    await cdp.detach();
  }
}

/**
 * Chụp ảnh có ghi chú các bước (viền đỏ, mũi tên, chữ) rồi gỡ lớp phủ, để các bước sau của test không bị ảnh hưởng.
 * Ví dụ: `await annotatedShot(page, 'out/VF-X-01.png', [{ target: page.getByRole('combobox', { name: 'Language' }), text: '1. Chọn ngôn ngữ' }])`.
 */
export async function annotatedShot(page: Page, path: string, notes: Note[]) {
  const items = await Promise.all(
    notes.map(async ({ target, zoom: _, ...layout }) => ({ ...layout, box: await boxOf(target, layout.text) }))
  );
  await page.evaluate(drawAnnotations, { items, overlayId: OVERLAY_ID });
  try {
    await page.screenshot({ path });
  } finally {
    await page.evaluate(id => document.getElementById(id)?.remove(), OVERLAY_ID);
  }
  for (const [index, { zoom }] of notes.entries()) {
    if (zoom) await zoomShot(page, path.replace(/\.png$/, `-zoom${index + 1}.png`), items[index].box);
  }
}
