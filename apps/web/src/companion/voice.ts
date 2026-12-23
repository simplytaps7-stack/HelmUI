// @ts-nocheck
import { useEffect, useRef, useState } from 'react';

// Speaking and listening with the browser's own speech engines. shortcut: needs Chrome, Edge or Safari; use the server's STT/TTS keys when other browsers matter.
export const LANGUAGES = { English: 'en', Hindi: 'hi-IN', Bengali: 'bn-IN', Tamil: 'ta-IN', Telugu: 'te-IN', Marathi: 'mr-IN', Gujarati: 'gu-IN', Kannada: 'kn-IN', Malayalam: 'ml-IN', Punjabi: 'pa-IN', Urdu: 'ur-IN', Arabic: 'ar', Spanish: 'es-ES', French: 'fr-FR', German: 'de-DE' };
const tag = (language) => (language === 'English' || !LANGUAGES[language]) ? (/^en/i.test(navigator.language) ? navigator.language : 'en-GB') : LANGUAGES[language];
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const canListen = Boolean(Recognition), canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

export function speak(text, voice) {
  if (!canSpeak || !text) return;
  const u = new SpeechSynthesisUtterance(String(text).replace(/[*_#`>]/g, '').replace(/https?:\/\/\S+/g, ' a link '));
  u.lang = tag(voice?.language); u.rate = voice?.speech === 'slow' ? 0.75 : 0.95;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
export const stopSpeaking = () => { if (canSpeak) speechSynthesis.cancel(); };

/** Press once and speak; the sentence is handed over when the person stops talking. */
export function useListen(onText, language) {
  const [listening, setListening] = useState(false), [error, setError] = useState('');
  const rec = useRef(null), done = useRef(onText); done.current = onText;
  useEffect(() => () => rec.current?.abort(), []);
  const toggle = () => {
    if (listening) return rec.current?.stop();
    if (!Recognition) return setError('Voice is not available in this browser. Please type, or open Helm in Chrome, Edge or Safari.');
    stopSpeaking(); setError('');
    const r = new Recognition(); rec.current = r; r.lang = tag(language); r.interimResults = false;
    r.onresult = (e) => done.current([...e.results].map((x) => x[0].transcript).join(' ').trim());
    r.onerror = (e) => { if (e.error !== 'aborted') setError(e.error === 'not-allowed' ? 'The microphone is blocked. Allow it in your browser settings, then try again.' : e.error === 'no-speech' ? "I didn't hear anything. Please try again." : 'I could not hear that. Please try again, or type.'); };
    r.onend = () => setListening(false);
    r.start(); setListening(true);
  };
  return { listening, error, toggle };
}
