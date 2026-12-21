// Cấu hình Playwright cho bản desktop thật (case auto-desktop). MẪU ĐỂ DUYỆT, chưa chạy trên Windows.
// Không có webServer: `s3b-check desktop` mở và tắt app, fixture e2e/desktop.fixtures.ts gắn vào qua CDP.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: process.env.E2E_DIR ?? './e2e',
  testMatch: '**/*.desktop.spec.mts',
  workers: 1, // một app, một cổng CDP
  fullyParallel: false,
  timeout: 60_000,
  outputDir: 'e2e/.run/desktop/results',
  reporter: [['list'], ['html', { outputFolder: 'e2e/.run/desktop/report', open: 'never' }]],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
});
