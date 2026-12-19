// Fixture Playwright cho bản desktop thật của S3Browser (WebView2). MẪU ĐỂ DUYỆT, chưa chạy trên Windows.
// App do `s3b-check desktop` mở (bản portable, dữ liệu trống) và tắt; fixture chỉ gắn vào qua CDP.
// Lệnh chạy (ở gốc repo):
//   tools/s3b-check/target/release/s3b-check.exe desktop --exe <exe portable> --with <dll> -- \
//     frontend/node_modules/.bin/playwright.exe test -c frontend/playwright.desktop.config.ts
// Biến môi trường do s3b-check đặt: E2E_CDP_URL, E2E_DESKTOP_PID, E2E_DESKTOP_PID_FILE.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test as base, chromium, expect, type Browser, type Locator, type Page } from '@playwright/test';

const S3B_CHECK =
  process.env.S3B_CHECK ??
  resolve(
    import.meta.dirname,
    '../../tools/s3b-check/target/release',
    process.platform === 'win32' ? 's3b-check.exe' : 's3b-check',
  );

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu ${name}: hãy chạy test qua \`s3b-check desktop ... -- <lệnh test>\``);
  return value;
}

/**
 * Kéo thả file thật của Windows vào giữa `target` (đúng sự kiện WindowFilesDropped như khi kéo từ Explorer).
 * `s3b-check drop` chỉ dời con trỏ chuột rồi trả về chỗ cũ, không bấm chuột. Cần màn hình đang mở khoá.
 */
export async function dropFiles(page: Page, target: Locator, files: string[]): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error('Vùng thả không hiện trên màn hình');
  const dpr = await page.evaluate(() => window.devicePixelRatio);
  const at = `${box.x + box.width / 2},${box.y + box.height / 2}`;
  const args = ['drop', '--pid-file', requireEnv('E2E_DESKTOP_PID_FILE'), '--at', at, '--dpr', String(dpr)];
  for (const f of files) args.push('--file', resolve(f));
  execFileSync(S3B_CHECK, args, { encoding: 'utf8', timeout: 30_000 });
}

type DesktopFixtures = { consoleErrors: string[] };
type DesktopWorker = { desktop: { browser: Browser; page: Page } };

export const test = base.extend<DesktopFixtures, DesktopWorker>({
  desktop: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright cần tham số đầu là object
    async ({}, use) => {
      const browser = await chromium.connectOverCDP(requireEnv('E2E_CDP_URL'));
      const context = browser.contexts()[0];
      const page = context.pages()[0] ?? (await context.waitForEvent('page'));
      await page.waitForLoadState('domcontentloaded');
      await use({ browser, page });
      await browser.close(); // chỉ ngắt CDP; s3b-check tắt app
    },
    { scope: 'worker', timeout: 60_000 },
  ],
  page: async ({ desktop }, use) => {
    await use(desktop.page);
  },
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    const onConsole = (m: { type(): string; text(): string }) => {
      if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`);
    };
    const onPageError = (e: Error) => errors.push(`pageerror: ${e.message}`);
    page.on('console', onConsole);
    page.on('pageerror', onPageError);
    await use(errors);
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    expect(errors, 'console phải sạch').toEqual([]);
  },
});

export { expect };
