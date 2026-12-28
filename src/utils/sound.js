// Web Audio API sound effects + Web Speech API German pronunciation
import { safeGetItem, safeSetItem } from './storage.js';

const SPEECH_RATE_KEY = 'da_speech_rate';
let audioCtx = null;
let defaultSpeechRate = (() => {
  const saved = Number(safeGetItem(SPEECH_RATE_KEY));
  return saved === 0.75 || saved === 0.95 ? saved : 0.95;
})();

export function getSpeechRate() {
  return defaultSpeechRate;
}

export function setSpeechRate(rate) {
  const next = rate <= 0.8 ? 0.75 : 0.95;
  defaultSpeechRate = next;
  safeSetItem(SPEECH_RATE_KEY, String(next));
  return next;
}

function getAudioContext() {
  if (!audioCtx && typeof window !== 'undefined') {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playJumpSound(isDouble = false) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  const startFreq = isDouble ? 360 : 250;
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(startFreq * 1.55, now + 0.09);

  gain.gain.setValueAtTime(0.07, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.11);
}

export function playSuccessSound(combo = 1) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  // Pitch rises slightly with combo
  const baseFreq = Math.min(440 + combo * 45, 880);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.14);

  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.23);
}

export function playErrorSound() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(210, now);
  osc.frequency.exponentialRampToValueAtTime(130, now + 0.2);

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + 0.23);
}

export function playVictorySound() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const now = ctx.currentTime + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.3);
  });
}

let cachedGermanVoice = null;
let voicesListenerAttached = false;

const PREFERRED_VOICE_PATTERNS = [
  /anna/i,
  /markus/i,
  /helena/i,
  /petra/i,
  /google\s+deutsch/i,
  /katja/i,
  /conrad/i,
];

function pickBestGermanVoice(voices) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const germanVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
  if (germanVoices.length === 0) return null;

  for (const pattern of PREFERRED_VOICE_PATTERNS) {
    const match = germanVoices.find((v) => pattern.test(v.name || ''));
    if (match) return match;
  }

  return (
    germanVoices.find((v) => v.lang === 'de-DE' && v.localService) ||
    germanVoices.find((v) => v.lang === 'de-DE') ||
    germanVoices[0]
  );
}

function getGermanVoice() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const synth = window.speechSynthesis;

  if (!voicesListenerAttached && typeof synth.addEventListener === 'function') {
    voicesListenerAttached = true;
    synth.addEventListener('voiceschanged', () => {
      cachedGermanVoice = pickBestGermanVoice(synth.getVoices());
    });
  }

  if (!cachedGermanVoice) {
    cachedGermanVoice = pickBestGermanVoice(synth.getVoices());
  }
  return cachedGermanVoice;
}

export function stopSpeech() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech errors on unsupported browsers
  }
}

export function speakGerman(text, rate = null) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (synth.paused) {
      synth.resume();
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = typeof rate === 'number' ? rate : defaultSpeechRate;

    const germanVoice = getGermanVoice();
    if (germanVoice) {
      utterance.voice = germanVoice;
    }

    synth.speak(utterance);
  } catch {
    // Ignore speech errors on unsupported browsers
  }
}
