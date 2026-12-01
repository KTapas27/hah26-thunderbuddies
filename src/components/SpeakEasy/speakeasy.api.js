// Client for the SpeakEasy AI service. Nothing here throws into the UI: callers
// treat a rejected promise as "service down" and hide themselves.
const DEFAULT_URL =
  process.env.NODE_ENV === 'development' ? 'http://localhost:8000' : '';
const BASE_URL = (process.env.REACT_APP_AI_URL || DEFAULT_URL).replace(
  /\/$/,
  ''
);
// The service answers within 1.2s; the margin covers the network.
export const PREDICT_TIMEOUT = 1500;

export const isConfigured = () => Boolean(BASE_URL);

async function post(path, body, timeout, outerSignal) {
  if (!BASE_URL) throw new Error('AI service not configured');
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeout);
  if (outerSignal) outerSignal.addEventListener('abort', abort);
  const isForm = body instanceof FormData;
  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: isForm ? undefined : { 'Content-Type': 'application/json' },
      body: isForm ? body : JSON.stringify(body),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`AI service: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
    if (outerSignal) outerSignal.removeEventListener('abort', abort);
  }
}

export const predict = (body, signal) =>
  post('/predict', body, PREDICT_TIMEOUT, signal);

export function photoToBoard(file, title) {
  const form = new FormData();
  form.append('image', file);
  if (title) form.append('title', title);
  return post('/photo2board', form, 30000);
}

export const suggestReplies = (caregiverText) =>
  post('/reply_suggestions', { caregiver_text: caregiverText }, 4000);
