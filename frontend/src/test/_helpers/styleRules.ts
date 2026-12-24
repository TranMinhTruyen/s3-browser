// jsdom không dựng layout và không tính style của pseudo-element, nên kiểm CSS qua luật đã được Vite chèn vào trang
// (`css: true`). Chỉ dùng cho khai báo mà plan ghi rõ; phần nhìn thấy thật kiểm bằng Playwright.

function collect(rules: CSSRuleList, out: CSSStyleRule[]) {
  for (const rule of Array.from(rules)) {
    if ('selectorText' in rule) out.push(rule as CSSStyleRule);
    else if ('cssRules' in rule) collect((rule as CSSGroupingRule).cssRules, out);
  }
  return out;
}

/** Các luật có ít nhất một selector (đã tách theo dấu phẩy) thoả `match`. */
export function styleRules(match: (selector: string) => boolean): CSSStyleRule[] {
  const all = Array.from(document.styleSheets).flatMap(sheet => collect(sheet.cssRules, []));
  return all.filter(rule => rule.selectorText.split(',').some(selector => match(selector.trim())));
}

// Đủ cho selector của CSS module trong app: đếm class, thuộc tính và pseudo-class (không có id, không có thẻ).
const weight = (selector: string) => selector.match(/\.[\w-]+|\[[^\]]*\]|:(?!not\(|where\()[\w-]+/g)?.length ?? 0;

// Tách theo dấu phẩy làm vỡ `:is(a, b)`, và jsdom không hiểu mọi selector của stylesheet toàn cục: coi là không khớp.
const matches = (element: Element, selector: string) => {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/**
 * Giá trị một thuộc tính mà phần tử nhận từ stylesheet, xét độ ưu tiên selector (bằng nhau thì luật sau thắng).
 * jsdom không tự làm việc này đủ tin cậy. Bỏ qua pseudo-element.
 * `shorthand`: jsdom không tách được shorthand chứa var() (ví dụ `background: var(--x)`) thành thuộc tính con, nên
 * muốn so đúng độ ưu tiên thì phải đọc cả shorthand.
 */
export function cascaded(element: Element, property: string, shorthand?: string): string {
  let best = { weight: -1, value: '' };
  for (const rule of styleRules(() => true)) {
    const value = rule.style.getPropertyValue(property) || (shorthand ? rule.style.getPropertyValue(shorthand) : '');
    if (!value) continue;
    for (const selector of rule.selectorText.split(',').map(s => s.trim())) {
      if (selector.includes('::') || !matches(element, selector)) continue;
      if (weight(selector) >= best.weight) best = { weight: weight(selector), value };
    }
  }
  return best.value;
}

/** Giá trị của một thuộc tính trong các luật đã chọn (luật sau thắng), rỗng nếu không luật nào khai báo. */
export function declared(rules: CSSStyleRule[], property: string): string {
  return rules.reduce((value, rule) => rule.style.getPropertyValue(property) || value, '');
}
