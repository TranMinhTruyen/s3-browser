import { writeFile } from 'node:fs/promises';
import { chromium, type Locator, type Page } from '@playwright/test';

/**
 * Một ghi chú trên ảnh bằng chứng: khung đỏ quanh `target` kèm số thứ tự ở góc; `text` và `detail` nằm ở cột chú thích
 * bên phải ảnh, không đè lên UI. `place`, `gap`, `dx`, `dy`, `width` chỉ còn cho `drawAnnotations` (ảnh hướng dẫn
 * người dùng của `docs/scripts/shots.mjs`); `annotatedShot` bỏ qua chúng để spec cũ vẫn chạy.
 */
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
  const GAP = 8; // khe giữa hai viền sát nhau, để viền trắng (rộng 7px) không đè nét đỏ bên cạnh
  const MIN = 12; // thu viền không làm nó hẹp hơn từng này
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
  const frames: Rect[] = items.map(({ box: a }) => {
    const pad = { left: PAD, top: PAD, right: PAD, bottom: PAD };
    // Phần tử sát bên (không giao, không lồng): thu cạnh giáp nhau, lấn vào phần tử nếu cần.
    for (const { box: b } of items) {
      const gapX = Math.max(b.x - a.x - a.width, a.x - b.x - b.width);
      const gapY = Math.max(b.y - a.y - a.height, a.y - b.y - b.height);
      const space = Math.max(gapX, gapY);
      if (a === b || space < -1) continue; // -1: toạ độ lẻ làm hai phần tử liền kề lấn nhau chút ít
      const side = gapX >= gapY ? (a.x < b.x ? 'right' : 'left') : a.y < b.y ? 'bottom' : 'top';
      const least = (box: Box) => Math.min(PAD, (MIN - (gapX >= gapY ? box.width : box.height)) / 2);
      // Chia đôi phần cần thu; bên kia quá nhỏ không thu đủ thì bên này thu bù.
      const other = Math.max((space - GAP) / 2, least(b));
      pad[side] = Math.min(pad[side], Math.max(space - GAP - other, least(a)));
    }
    const x = clamp(a.x - pad.left, EDGE, innerWidth - EDGE);
    const y = clamp(a.y - pad.top, EDGE, innerHeight - EDGE);
    return {
      x,
      y,
      w: clamp(a.x + a.width + pad.right, x, innerWidth - EDGE) - x,
      h: clamp(a.y + a.height + pad.bottom, y, innerHeight - EDGE) - y,
    };
  });
  // Điểm của `r` gần tâm `of` nhất.
  const nearest = (r: Rect, of: Rect) => ({
    x: clamp(of.x + of.w / 2, r.x, r.x + r.w),
    y: clamp(of.y + of.h / 2, r.y, r.y + r.h),
  });
  // Mũi tên từ chữ ở `rect` tới `frame` có đi qua viền khác không (dò từng đoạn 4px).
  const crosses = (rect: Rect, frame: Rect) => {
    const from = nearest(rect, frame);
    const to = nearest(frame, rect);
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4) || 1;
    return Array.from({ length: steps + 1 }, (_, i) => ({
      x: from.x + ((to.x - from.x) * i) / steps,
      y: from.y + ((to.y - from.y) * i) / steps,
      w: 0,
      h: 0,
    })).some(point => frames.some(other => other !== frame && touches(point, other)));
  };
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
    const free = candidates.filter(r => inside(r) && ![...frames, ...captions].some(t => touches(r, t)));
    const rect =
      free.find(r => !crosses(r, frame)) ??
      free[0] ??
      (dx || dy ? candidates.find(inside) : undefined) ??
      scan(frame, w, h);
    captions.push(rect);
    caption.style.left = `${rect.x}px`;
    caption.style.top = `${rect.y}px`;

    stroked('rect', { x: frame.x, y: frame.y, width: frame.w, height: frame.h, rx: 6, fill: 'none' });
    if (touches(rect, frame)) return; // chữ nằm trong chính viền của nó: không cần mũi tên

    // Mũi tên: từ cạnh chữ gần tâm viền nhất tới cạnh viền gần tâm chữ nhất.
    const from = nearest(rect, frame);
    const to = nearest(frame, rect);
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

/** Bề rộng cột chú thích ghép bên phải ảnh (px CSS). */
export const LEGEND_WIDTH = 460;
const BADGE = 13; // bán kính số thứ tự trên ảnh

type Frame = { x: number; y: number; w: number; h: number };
type Badge = { x: number; y: number; n: number };

/**
 * Khung đỏ (rộng hơn phần tử 4px, nằm trong màn hình) và vị trí số thứ tự ở góc trên trái của từng khung. Số đè số
 * khác thì dời dọc cạnh trên, hết chỗ thì dời dọc cạnh trái, để số nào cũng đọc được.
 */
export function layoutFrames(
  boxes: Box[],
  viewport: { width: number; height: number }
): { frames: Frame[]; badges: Badge[] } {
  const PAD = 4;
  const EDGE = 4;
  const GAP = 8; // khe giữa hai viền sát nhau (như `drawAnnotations`), để viền trắng không đè nét đỏ bên cạnh
  const MIN = 12;
  const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max));
  const frames = boxes.map(a => {
    const pad = { left: PAD, top: PAD, right: PAD, bottom: PAD };
    // Phần tử sát bên (không giao, không lồng): thu cạnh giáp nhau, cùng cách tính với `drawAnnotations`.
    for (const b of boxes) {
      const gapX = Math.max(b.x - a.x - a.width, a.x - b.x - b.width);
      const gapY = Math.max(b.y - a.y - a.height, a.y - b.y - b.height);
      const space = Math.max(gapX, gapY);
      if (a === b || space < -1) continue;
      const side = gapX >= gapY ? (a.x < b.x ? 'right' : 'left') : a.y < b.y ? 'bottom' : 'top';
      const least = (box: Box) => Math.min(PAD, (MIN - (gapX >= gapY ? box.width : box.height)) / 2);
      const other = Math.max((space - GAP) / 2, least(b));
      pad[side] = Math.min(pad[side], Math.max(space - GAP - other, least(a)));
    }
    const x = clamp(a.x - pad.left, EDGE, viewport.width - EDGE);
    const y = clamp(a.y - pad.top, EDGE, viewport.height - EDGE);
    return {
      x,
      y,
      w: clamp(a.x + a.width + pad.right, x, viewport.width - EDGE) - x,
      h: clamp(a.y + a.height + pad.bottom, y, viewport.height - EDGE) - y,
    };
  });
  const badges: Badge[] = [];
  const free = (x: number, y: number) => badges.every(o => Math.hypot(o.x - x, o.y - y) >= BADGE * 2 + 4);
  const inView = (v: number, max: number) => clamp(v, BADGE + 2, max - BADGE - 2);
  const step = BADGE * 2 + 6;
  for (const [index, f] of frames.entries()) {
    const spots = [
      ...Array.from({ length: Math.max(1, Math.floor(f.w / step)) }, (_, k) => ({ x: f.x + k * step, y: f.y })),
      ...Array.from({ length: Math.floor(f.h / step) }, (_, k) => ({ x: f.x, y: f.y + (k + 1) * step })),
    ].map(p => ({ x: inView(p.x, viewport.width), y: inView(p.y, viewport.height) }));
    const spot = spots.find(p => free(p.x, p.y)) ?? spots[0];
    badges.push({ ...spot, n: index + 1 });
  }
  return { frames, badges };
}

/** Chạy trong trang: vẽ khung và số đã tính sẵn (viền trắng dưới nét đỏ để rõ trên nền tối), bỏ qua chuột. */
export function drawFrames({ frames, badges, overlayId }: { frames: Frame[]; badges: Badge[]; overlayId: string }) {
  const RED = '#e03131';
  const SVG = 'http://www.w3.org/2000/svg';
  const root = document.createElement('div');
  root.id = overlayId;
  root.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', String(innerWidth));
  svg.setAttribute('height', String(innerHeight));
  svg.style.cssText = 'position:absolute;left:0;top:0';
  root.append(svg);
  document.body.append(root);
  const draw = (tag: string, attrs: Record<string, string | number>, text?: string) => {
    const element = document.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
    if (text) element.textContent = text;
    svg.append(element);
  };
  for (const f of frames) {
    const box = { x: f.x, y: f.y, width: f.w, height: f.h, rx: 6, fill: 'none' };
    draw('rect', { ...box, stroke: '#fff', 'stroke-width': 7 });
    draw('rect', { ...box, stroke: RED, 'stroke-width': 3 });
  }
  for (const b of badges) {
    draw('circle', { cx: b.x, cy: b.y, r: 13, fill: RED, stroke: '#fff', 'stroke-width': 3 });
    const font = 'font:700 15px sans-serif';
    draw('text', { x: b.x, y: b.y + 5, 'text-anchor': 'middle', fill: '#fff', style: font }, String(b.n));
  }
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Trang ghép: ảnh màn hình bên trái, cột chú thích bên phải (số, `text` bỏ số đầu dòng, `detail` giữ xuống dòng). */
export function legendHtml(
  image: string,
  size: { width: number; height: number },
  notes: Pick<Note, 'text' | 'detail'>[]
) {
  const items = notes
    .map(({ text, detail }, index) => {
      const title = escapeHtml(text.replace(/^\s*\d+[.)]\s*/, ''));
      const lines = detail ? `<div class="d">${escapeHtml(detail)}</div>` : '';
      return `<li><span class="n">${index + 1}</span><div><div class="t">${title}</div>${lines}</div></li>`;
    })
    .join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{display:flex;align-items:flex-start;background:#fff;font:16px/1.4 "Segoe UI",system-ui,sans-serif;color:#212529}
    img{display:block;width:${size.width}px;height:${size.height}px;flex:none}
    ol{list-style:none;width:${LEGEND_WIDTH}px;min-height:${size.height}px;padding:20px 20px 20px 18px;border-left:2px solid #dee2e6;flex:none}
    li{display:flex;gap:12px;padding:12px 0;border-bottom:1px solid #f1f3f5}
    .n{flex:none;width:26px;height:26px;border-radius:50%;background:#e03131;color:#fff;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center}
    .t{font-weight:700;font-size:17px;color:#c92a2a}
    .d{white-space:pre-line;margin-top:4px;font-size:15px}
  </style></head><body><img src="${image}" alt=""><ol>${items}</ol></body></html>`;
}

/**
 * Chụp trang ghép trong một trang mới của cùng context; context không mở được trang mới (WebView2 nối qua CDP) thì mở
 * Chromium headless của Playwright riêng cho việc này.
 */
async function composeSheet(page: Page, path: string, html: string, size: { width: number; height: number }) {
  const render = async (sheet: Page) => {
    await sheet.setViewportSize({ width: size.width + LEGEND_WIDTH, height: size.height });
    await sheet.setContent(html);
    await sheet.screenshot({ path, fullPage: true });
  };
  const sheet = await page
    .context()
    .newPage()
    .catch(() => null);
  if (sheet) {
    try {
      return await render(sheet);
    } finally {
      await sheet.close();
    }
  }
  const browser = await chromium.launch();
  try {
    await render(await browser.newPage());
  } finally {
    await browser.close();
  }
}

/**
 * Chụp ảnh bằng chứng: khung đỏ và số thứ tự trên UI, rồi ghép cột chú thích bên phải (trang Playwright thứ hai,
 * không cần thư viện ảnh). Ảnh rộng bằng viewport + `LEGEND_WIDTH`, cao bằng viewport (cột dài hơn thì ảnh cao hơn).
 * `zoom: true` chụp thêm ảnh phóng to không lớp phủ như trước. Ví dụ:
 * `await annotatedShot(page, 'out/VF-X-01.png', [{ target: page.getByRole('combobox', { name: 'Language' }), text: 'Chọn ngôn ngữ', detail: 'Mong đợi: ...' }])`.
 */
export async function annotatedShot(page: Page, path: string, notes: Note[]) {
  const boxes = await Promise.all(notes.map(({ target, text }) => boxOf(target, text)));
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const { frames, badges } = layoutFrames(boxes, size);
  await page.evaluate(drawFrames, { frames, badges, overlayId: OVERLAY_ID });
  let shot: Buffer;
  try {
    shot = await page.screenshot();
  } finally {
    await page.evaluate(id => document.getElementById(id)?.remove(), OVERLAY_ID);
  }
  await composeSheet(page, path, legendHtml(`data:image/png;base64,${shot.toString('base64')}`, size, notes), size);
  for (const [index, { zoom }] of notes.entries()) {
    if (zoom) await zoomShot(page, path.replace(/\.png$/, `-zoom${index + 1}.png`), boxes[index]);
  }
}
