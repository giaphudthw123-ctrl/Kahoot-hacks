// Read rendered search content only. No hidden state, account data or network interception.
export function readSearchPage(doc = document, lens = false) {
  const shown = node => {
    const r = node.getBoundingClientRect(), style = getComputedStyle(node);
    return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  if (doc.querySelector('form[action*="sorry"],iframe[src*="recaptcha"],#captcha-form,form[action*="consent"]')) return { blocked: true, blocks: [] };
  const blocks = [], seen = new Set();
  const add = (kind, node) => {
    if (!node || !shown(node) || node.closest('form,header,nav')) return;
    const value = node.innerText?.trim();
    if (!value || value.length > 18000 || seen.has(value)) return;
    seen.add(value); blocks.push({ kind, text: value.slice(0, 12000) });
  };
  const heading = /^(?:AI Overview|Thông tin tổng quan do AI tạo|Tổng quan do AI tạo)$/iu;
  // Anchor on the actual overview heading, not a page-wide body containing the query.
  for (const node of doc.querySelectorAll('h1,h2,h3,[role="heading"],div,span')) {
    if (!heading.test(node.textContent?.trim() ?? '') || !shown(node)) continue;
    const container = node.closest('[data-mcpr],[data-attrid="SGE"],.M8OgIe');
    if (container && container !== node) { add('ai-overview', container); continue; }
    let parent = node.parentElement;
    for (let depth = 0; parent && depth < 4; depth++, parent = parent.parentElement) {
      if (parent.matches('body,main,#search,#rso')) break;
      const value = parent.innerText?.trim() ?? '';
      if (value.length > 18000) break;
      if (value.length > (node.innerText?.length ?? 0) + 25) { add('ai-overview', parent); break; }
    }
  }
  for (const node of doc.querySelectorAll('.ILfuVd,.hgKElc,[data-attrid="wa:/description"]')) add('direct', node);
  for (const node of doc.querySelectorAll('#rso .VwiC3b')) add('snippet', node);
  const labels = lens ? [...new Set([...doc.querySelectorAll('[data-attrid="title"],[data-attrid="kc:/collection/knowledge_panels/has_title:title"]')]
    .filter(node => shown(node) && !node.closest('header, form, nav'))
    .map(node => node.innerText?.trim())
    .filter(value => value && value.length <= 100 && !value.includes('\n')))] : [];
  return { blocked: false, blocks: blocks.slice(0, 20), ...(lens ? { labels } : {}) };
}
