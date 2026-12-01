import { useCallback, useEffect, useRef, useState } from 'react';

const getRecognition = () =>
  window.SpeechRecognition || window.webkitSpeechRecognition;

export const isSpeechSupported = () => Boolean(getRecognition());

/** One-shot listening with the browser's Web Speech API. */
export default function useSpeechRecognition(onTranscript, onError) {
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);
  const handlers = useRef({});
  handlers.current = { onTranscript, onError };

  const settled = useRef(true);

  const stop = useCallback(() => {
    settled.current = true;
    if (recognition.current) recognition.current.abort();
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    const Recognition = getRecognition();
    if (!Recognition) return;
    const instance = new Recognition();
    instance.lang = 'en-US';
    instance.interimResults = false;
    instance.onresult = (event) => {
      const text = event.results[0][0].transcript.trim();
      if (!text) return;
      settled.current = true;
      handlers.current.onTranscript(text);
    };
    instance.onerror = ({ error }) => {
      if (settled.current) return;
      settled.current = true;
      handlers.current.onError(error);
    };
    // Chrome can hear speech, give no result and report no error.
    instance.onend = () => {
      setListening(false);
      if (settled.current) return;
      settled.current = true;
      handlers.current.onError('no-speech');
    };
    recognition.current = instance;
    settled.current = false;
    try {
      instance.start();
      setListening(true);
    } catch (err) {
      setListening(false);
      settled.current = true;
      handlers.current.onError('start-failed');
    }
  }, []);

  return { listening, start, stop };
}
