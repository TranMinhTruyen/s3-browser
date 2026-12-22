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

/** Giá trị của một thuộc tính trong các luật đã chọn (luật sau thắng), rỗng nếu không luật nào khai báo. */
export function declared(rules: CSSStyleRule[], property: string): string {
  return rules.reduce((value, rule) => rule.style.getPropertyValue(property) || value, '');
}
