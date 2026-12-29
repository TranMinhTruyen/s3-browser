import { describe, expect, it } from 'vitest';

const files = import.meta.glob<{ contextMenu: Record<string, string> }>('/src/locales/*/pages/sql/sqlNavbar.json', {
  eager: true,
  import: 'default',
});

describe('F1 step 3: contextMenu.viewErdRust', () => {
  it.each(['de', 'en', 'ja', 'ru', 'vi', 'zh-CN', 'zh-TW'])('is "View ERD (Rust)" in %s', language => {
    expect(files[`/src/locales/${language}/pages/sql/sqlNavbar.json`].contextMenu.viewErdRust).toBe('View ERD (Rust)');
  });
});
