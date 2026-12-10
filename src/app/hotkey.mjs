const keys = /^(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Space|Enter|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;
export function normalizeHotkey(value) {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || !keys.test(value.key) ||
      ['ctrl','alt','shift'].some(k => typeof value[k] !== 'boolean')) throw new Error('Phím tắt không hợp lệ.');
  if (!value.ctrl && !value.alt && !value.shift && !/^F\d+$/.test(value.key)) throw new Error('Chọn Ctrl, Alt hoặc Shift; hoặc dùng phím F1–F12.');
  return {key:value.key,ctrl:value.ctrl,alt:value.alt,shift:value.shift};
}
export function hotkeyLabel(value) {
  return value ? [...(value.ctrl?['Ctrl']:[]),...(value.alt?['Alt']:[]),...(value.shift?['Shift']:[]),value.key].join(' + ') : 'Chưa đặt phím tắt';
}
export function matchesHotkey(value,event) {
  return Boolean(value && !event.repeat && !event.isComposing && !event.metaKey &&
    value.ctrl===event.ctrlKey && value.alt===event.altKey && value.shift===event.shiftKey &&
    value.key===(event.code?.startsWith('Key')?event.code.slice(3):event.code?.startsWith('Digit')?event.code.slice(5):event.code));
}
