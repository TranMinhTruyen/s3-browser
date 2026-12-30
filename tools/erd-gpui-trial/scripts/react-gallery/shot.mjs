// Chụp trang mẫu React; `gallery.ps1` gọi: node shot.mjs --url <url> --out <dir> --scale <dpi/96>
import { createRequire } from 'node:module';
import { join } from 'node:path';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (i % 2 ? pairs : [...pairs, [arg.slice(2), all[i + 1]]]), [])
);
// Chạy từ `frontend/gallery-tmp/` nên package của frontend nằm ở thư mục cha.
const { chromium } = createRequire(join(import.meta.dirname, '..', 'package.json'))('@playwright/test');

const SECTIONS = ['buttons', 'display', 'inputs', 'combobox', 'modals', 'tabs', 'data_grid', 'mongo'];
const OPENS = ['combobox', 'confirm', 'date_time', 'export_profile', 'import_password', 'toast', 'grid_menu'];
const sectionOf = open => ({ combobox: 'combobox', grid_menu: 'data_grid' })[open] ?? 'modals';
const shots = [
  ...SECTIONS.map(section => ({ name: section, section })),
  ...OPENS.map(open => ({ name: `open_${open}`, section: sectionOf(open), open })),
];

/** Lớp nổi cần con trỏ; các lớp còn lại do trang tự mở. */
const POINTER = {
  combobox: page => page.locator('[data-shot="combobox"] .mantine-InputBase-input').first().click(),
  grid_menu: page => page.locator('[data-shot="grid"]').click({ button: 'right', position: { x: 260, y: 90 } }),
};

const browser = await chromium.launch();
const failures = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: Number(args.scale),
    reducedMotion: 'reduce',
  });
  for (const theme of ['light', 'dark']) {
    for (const { name, section, open } of shots) {
      const page = await context.newPage();
      page.on('pageerror', error => failures.push(`${name} ${theme}: ${error.message}`));
      page.on('console', message => {
        if (message.type() === 'error') console.log(`console ${name} ${theme}: ${message.text().slice(0, 200)}`);
      });
      const query = new URLSearchParams({ section, theme, ...(open && { open }) });
      await page.goto(`${args.url}?${query}`);
      await page.locator('.mantine-SegmentedControl-root').first().waitFor({ timeout: 60_000 });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      await POINTER[open]?.(page);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(args.out, `${name}-${theme}-react.png`) });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`react: ${shots.length * 2} shots`);
