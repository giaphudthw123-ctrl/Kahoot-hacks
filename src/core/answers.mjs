// FR-01/03/05: accept a minimal question contract; never interpret provider output as code.
const kinds = new Set(['single', 'multiple', 'boolean', 'text', 'order']);
const nonempty = value => typeof value === 'string' && value.trim().length > 0;

export function isSolvable(q) {
  if (!q || !nonempty(q.sessionId) || !nonempty(q.questionId) ||
      !kinds.has(q.kind) || q.hasMedia === true || (!nonempty(q.prompt) && !nonempty(q.imageUrl)) ||
      !Number.isFinite(q.detectedAt) ||
      (q.expiresAt != null && !Number.isFinite(q.expiresAt))) return false;
  if (q.kind === 'text') return true;
  if (!Array.isArray(q.options) || q.options.length < 2 ||
      q.options.some(o => !o || !nonempty(o.id) || !nonempty(o.text)) ||
      new Set(q.options.map(o => o.id)).size !== q.options.length) return false;
  if (q.kind === 'boolean' && q.options.length !== 2) return false;
  if (q.kind === 'multiple') {
    const min = q.minSelections ?? 1;
    const max = q.maxSelections ?? q.options.length;
    if (!Number.isInteger(min) || !Number.isInteger(max) ||
        min < 1 || min > max || max > q.options.length) return false;
  }
  return true;
}

export function validateAnswer(q, value) {
  if (!isSolvable(q) || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (q.kind === 'text') {
    if (Object.keys(value).some(k => k !== 'text') || !nonempty(value.text) || value.text.length > 2000) return null;
    return { text: value.text.trim() };
  }
  if (Object.keys(value).some(k => k !== 'ids') || !Array.isArray(value.ids) ||
      value.ids.length === 0 || value.ids.some(id => typeof id !== 'string') ||
      new Set(value.ids).size !== value.ids.length) return null;
  const allowed = new Set(q.options.map(o => o.id));
  if (value.ids.some(id => !allowed.has(id))) return null;
  if ((q.kind === 'single' || q.kind === 'boolean') && value.ids.length !== 1) return null;
  if (q.kind === 'order' && value.ids.length !== allowed.size) return null;
  if (q.kind === 'multiple' && (value.ids.length < (q.minSelections ?? 1) ||
      value.ids.length > (q.maxSelections ?? allowed.size))) return null;
  return { ids: [...value.ids] };
}

export function fallbackAnswer(q, random = Math.random) {
  if (!isSolvable(q) || q.kind === 'text' || q.imageUrl) return null;
  const pick = n => {
    const r = random();
    if (!Number.isFinite(r) || r < 0 || r >= 1) throw new RangeError('Invalid random source');
    return Math.floor(r * n);
  };
  const ids = q.options.map(o => o.id);
  if (q.kind === 'single' || q.kind === 'boolean') return { ids: [ids[pick(ids.length)]] };
  for (let i = ids.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (q.kind === 'order') return { ids };
  const min = q.minSelections ?? 1;
  const max = q.maxSelections ?? ids.length;
  return { ids: ids.slice(0, min + pick(max - min + 1)) };
}
