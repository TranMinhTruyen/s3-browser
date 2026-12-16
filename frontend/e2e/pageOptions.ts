// Thiết lập trang dùng chung cho Playwright của frontend (playwright.config.ts) và script chụp ảnh tài liệu
// (docs/scripts/shots.mjs), để ảnh hai nơi luôn cùng kích thước. Node import thẳng file này nên chỉ dùng cú pháp
// TypeScript xoá được kiểu.
export const pageOptions = {
  viewport: { width: 1920, height: 1080 },
  locale: 'en-US',
};
