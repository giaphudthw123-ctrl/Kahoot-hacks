const normalize = value => value.normalize('NFKC').toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const optionText = value => value.replace(/^\s*[A-T]\s*[.):：]\s*/u, '');
const answerCue = /(?:đáp án(?: đúng)?(?: là)?|câu trả lời(?: đúng)?(?: là)?|(?:the )?(?:correct )?answer(?: is)?)\s*[:：–—-]?\s*(.{1,250})/iu;

function leadingOption(question, value, preferredId = null) {
  const normalized = normalize(value);
  const matches = question.options.map(option => ({ id: option.id, text: normalize(optionText(option.text)) }))
    .filter(option => option.text && (normalized === option.text || normalized.startsWith(`${option.text} `)))
    .sort((a,b) => b.text.length - a.text.length);
  if (!matches.length) return null;
  // An alternative answer is still ambiguous. A nested phrase inside one complete
  // answer ("running" in "is running") is not a second answer.
  const remainder = ` ${normalized.slice(matches[0].text.length).trim()} `;
  if (/(?: or | and | hoặc | hay | và )/iu.test(remainder)) {
    const mentioned = question.options.filter(option => ` ${normalized} `.includes(` ${normalize(optionText(option.text))} `));
    if (mentioned.length > 1) return null;
  }
  if (preferredId && matches.some(option => option.id === preferredId && option.text.length === matches[0].text.length)) return preferredId;
  if (matches[1] && matches[0].text.length === matches[1].text.length) return null;
  return matches[0].id;
}

function overviewAnswer(question, value) {
  // Google can expose screen-reader highlight boundaries and a check mark on
  // separate lines before the answer. They are metadata, not answer clauses.
  value = value.split(/\r?\n/u).map(line => line.trim()).filter(line =>
    /[\p{L}\p{N}]/u.test(line) &&
    !/^\[(?:(?:Bắt đầu|Kết thúc) phần được đánh dấu|(?:Start|End) of highlighted text)\]$/iu.test(line)
  ).join('\n');
  const cue = answerCue.exec(value);
  const headerless = value.trim().replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(?:AI Overview|Thông tin tổng quan do AI tạo|Tổng quan do AI tạo)\s*/iu, '');
  const clause = (cue ? cue[1] : headerless.split('\n').find(line => line.trim()) ?? '').trim().replace(/^[^\p{L}\p{N}]+/u, '');
  if (/\b(?:maybe|perhaps|possibly)\b|có thể|chưa rõ/iu.test(clause)) return null;
  // An explicit label is authoritative only within an answer statement, never a list of options.
  const label = /^\(?([A-T])\)?(?:[.):：]|\s|$)/iu.exec(clause);
  if (label) {
    const option = question.options.find(o => o.id === label[1].toUpperCase());
    if (!option) return null;
    const rest = clause.slice(label[0].length).trim();
    if (!rest) return option.id;
    if (/(?:^|\s)[A-T][.):：]\s+/u.test(rest)) return null; // A list of options is not one selected answer.
    return leadingOption(question, rest, option.id) === option.id ? option.id : null;
  }
  // Without a label, accept the uniquely matching option text in an explicit answer,
  // or an exact first answer sentence. Explanations can mention rejected alternatives.
  const candidate = cue ? clause.split(/[\n;]/u)[0] : clause.split(/[\n.!?]/u)[0];
  const normalized = normalize(candidate);
  if (/\b(?:maybe|perhaps|possibly)\b|có thể|chưa rõ/iu.test(candidate)) return null;
  if (cue) return leadingOption(question, candidate);
  const found = question.options.filter(o => {
    const option = normalize(optionText(o.text));
    return option && (cue ? ` ${normalized} `.includes(` ${option} `) : normalized === option);
  });
  return found.length === 1 ? found[0].id : null;
}
export function searchUrl(question) {
  const choices = question.options.map(o => `${o.id}. ${optionText(o.text)}`).join(' | ');
  const labels = question.options.map(o => o.id).join(' ');
  const instruction = {
    single: `Chọn đáp án đúng.\nChỉ trả về một ký tự trong ${labels}.`,
    boolean: 'Xác định mệnh đề đúng hay sai.\nChỉ trả về Đúng hoặc Sai.',
    text: 'Bỏ tên gọi khác, phương án thay thế và giải thích.\nChỉ trả về đúng một đáp án trên một dòng, chỉ ghi nội dung đáp án ngắn gọn.',
    multiple: 'Chọn tất cả đáp án đúng.\nChỉ trả về các nhãn được chọn, cách nhau bằng dấu phẩy.',
    order: `Sắp xếp các lựa chọn để tạo đáp án đúng. Dùng mỗi ký tự đúng một lần.\nChỉ trả về ký tự ${labels} theo thứ tự đúng trên một dòng, cách nhau bằng dấu phẩy.`,
  }[question.kind] ?? 'Chỉ trả về đáp án ngắn gọn.';
  const content = [question.prompt, choices].filter(Boolean).join(' | ');
  const url = new URL('https://www.google.com/search');
  url.searchParams.set('q', `${content.slice(0, 5999 - instruction.length)}\n${instruction}`);
  return url.href;
}

// Conservative v1: search is not a general reasoning engine. Return unknown for
// unsupported or ambiguous evidence; never choose solely from query-term matches.
export function matchEvidence(question, blocks) {
  if (!['single', 'boolean'].includes(question.kind)) return null;
  const overviews = blocks.filter(block => block?.kind === 'ai-overview' && typeof block.text === 'string' && block.text.length <= 12000);
  if (overviews.length) {
    const ids = new Set(overviews.map(block => overviewAnswer(question, block.text)).filter(Boolean));
    // Wait for the AI answer to become clear; ordinary snippets must not race it.
    return ids.size === 1 ? { ids: [...ids] } : null;
  }
  const negatedQuestion = /(?:\bnot\b|\bexcept\b|không|ngoại trừ)/iu.test(question.prompt);
  const matches = new Set();
  for (const block of blocks) {
    if (!block || typeof block.text !== 'string' || block.text.length > 12000) continue;
    if (negatedQuestion || block.text.length > 3000) continue;
    // A result about another question may contain one of the same short choices.
    const stopwords = new Set(['what','which','the','is','are','does','do','a','an','to','of','là','gì','nào','câu','hỏi','đáp','án','đúng']);
    const terms = [...new Set(normalize(question.prompt).split(' ').filter(t => t.length >= 2 && !stopwords.has(t)))];
    const context = ` ${normalize(block.text)} `;
    if (!terms.length || terms.filter(term => context.includes(` ${term} `)).length < Math.min(2, terms.length)) continue;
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
      const option = normalize(optionText(o.text));
      // Very short tokens and true/false need contextual reasoning, not substring matching.
      return option.length >= 3 && !['true', 'false', 'đúng', 'sai', 'yes', 'no'].includes(option) &&
        normalized.includes(` ${option} `);
    });
    if (found.length > 1) return null;
    if (found.length === 1) matches.add(found[0].id);
  }
  return matches.size === 1 ? { ids: [...matches] } : null;
}
