// Personal sentence history. Stays on this device, except that the last 50
// sentences are sent to the AI service with each prediction.
const KEY = 'speakeasy.history';
const MAX = 50;

export function getHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(value)
      ? value.filter((s) => typeof s === 'string').slice(-MAX)
      : [];
  } catch (err) {
    return [];
  }
}

/** Saves the symbols in the output bar as one sentence. */
export function recordSentence(symbols) {
  const sentence = symbols
    .map(({ label }) => (typeof label === 'string' ? label.trim() : ''))
    .filter(Boolean)
    .join(' ');
  if (!sentence) return;
  const history = getHistory();
  // Speak followed by clear is one sentence, not two.
  if (history[history.length - 1] === sentence) return;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify([...history, sentence].slice(-MAX))
    );
  } catch (err) {
    // Storage full or blocked: predictions still work without history.
  }
}
