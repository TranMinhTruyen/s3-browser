// Dùng chung cho SortableTab và bản xem trước khi kéo. Chiều cao bằng ActionIcon cỡ lg (nút +).
export const TAB_HEIGHT = 'calc(round(nearest, 2.125rem, 2px))';
export const TAB_WIDTH = '12.5rem';

// Biến của chromeTab.module.css cho dải tab nằm trên nội dung có khung (S3, SQL, ERD).
export const STRIP_STYLE = {
  // Khe dưới tab cộng viền trên 1px của nội dung.
  '--chrome-join': 'calc(var(--ds-tab-gap) + 1px)',
  // Ngoài mép trái không có đường viền để chân cong nhập vào: chỉ chừa 1px cho viền tab ở vị trí lẻ px.
  '--chrome-spill-start': '1px',
};
