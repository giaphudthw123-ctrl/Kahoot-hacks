const normalize = value => value.normalize('NFKC').toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function searchUrl(question) {
  const choices = question.options.map(o => `${o.id}. ${o.text}`).join(' | ');
  const query = `${question.prompt} ${choices} Đáp án đúng, trả về nhãn lựa chọn.`;
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', query.slice(0, 6000)); return url.href;
}

// Conservative v1: search is not a general reasoning engine. Return unknown for
// unsupported or ambiguous evidence; never choose solely from query-term matches.
export function matchEvidence(question, blocks) {
  if (!['single', 'boolean'].includes(question.kind)) return null;
  if (/(?:\bnot\b|\bexcept\b|không|ngoại trừ)/iu.test(question.prompt)) return null;
  const matches = new Set();
  for (const block of blocks) {
    if (!block || typeof block.text !== 'string' || block.text.length > 3000) continue;
    let evidence = block.text;
    if (/(?:\bnot\b|\bexcept\b|không|ngoại trừ)/iu.test(evidence)) continue;
    if (block.kind !== 'direct') {
      // Only the text after an explicit answer cue counts in ordinary snippets.
      const cue = /(?:đáp án(?: đúng)?(?: là)?|câu trả lời(?: đúng)?(?: là)?|(?:correct )?answer(?: is)?)\s*[:：–—-]?\s*(.{1,250})/iu.exec(evidence);
      if (!cue) continue;
      evidence = cue[1];
    }
    const normalized = ` ${normalize(evidence)} `;
    const found = question.options.filter(o => {
      const option = normalize(o.text);
      // Very short tokens and true/false need contextual reasoning, not substring matching.
      return option.length >= 3 && !['true', 'false', 'đúng', 'sai', 'yes', 'no'].includes(option) &&
        normalized.includes(` ${option} `);
    });
    if (found.length > 1) return null;
    if (found.length === 1) matches.add(found[0].id);
  }
  return matches.size === 1 ? { ids: [...matches] } : null;
}
