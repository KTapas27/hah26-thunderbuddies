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

  const stop = useCallback(() => {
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
      if (text) handlers.current.onTranscript(text);
    };
    instance.onerror = ({ error }) => {
      if (error !== 'aborted') handlers.current.onError(error);
    };
    instance.onend = () => setListening(false);
    recognition.current = instance;
    try {
      instance.start();
      setListening(true);
    } catch (err) {
      setListening(false);
      handlers.current.onError('start-failed');
    }
  }, []);

  return { listening, start, stop };
}
