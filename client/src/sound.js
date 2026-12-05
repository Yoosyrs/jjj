// Tonos de aviso generados en el propio dispositivo con WebAudio.
// No se descargan archivos: cada tono es una pequeña melodía de notas.

export const TONES = [
  {
    id: 'campanilla',
    name: 'Campanilla',
    emoji: '🔔',
    wave: 'sine',
    notes: [
      [880, 0.16, 0],
      [1318.5, 0.28, 0.15],
    ],
  },
  {
    id: 'latido',
    name: 'Latido',
    emoji: '💗',
    wave: 'triangle',
    notes: [
      [196, 0.13, 0],
      [174.6, 0.18, 0.16],
      [196, 0.13, 0.38],
    ],
  },
  {
    id: 'burbuja',
    name: 'Burbuja',
    emoji: '🫧',
    wave: 'sine',
    notes: [
      [523.25, 0.1, 0],
      [783.99, 0.1, 0.09],
      [1046.5, 0.16, 0.18],
    ],
  },
  {
    id: 'estrella',
    name: 'Estrella',
    emoji: '✨',
    wave: 'sine',
    notes: [
      [1567.98, 0.1, 0],
      [2093, 0.1, 0.08],
      [1567.98, 0.18, 0.16],
    ],
  },
  {
    id: 'cascada',
    name: 'Cascada',
    emoji: '🌊',
    wave: 'triangle',
    notes: [
      [659.25, 0.12, 0],
      [587.33, 0.12, 0.1],
      [523.25, 0.12, 0.2],
      [440, 0.2, 0.3],
    ],
  },
  {
    id: 'noche',
    name: 'Noche',
    emoji: '🌙',
    wave: 'sine',
    notes: [
      [349.23, 0.24, 0],
      [261.63, 0.34, 0.2],
    ],
  },
  {
    id: 'silencio',
    name: 'Silencio',
    emoji: '🤫',
    wave: 'sine',
    notes: [],
  },
];

export const DEFAULT_SOUND = 'campanilla';

export const toneById = (id) => TONES.find((tone) => tone.id === id) || TONES[0];

let ctx = null;

function audioContext() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Reproduce un tono. Devuelve false si el navegador no permite audio. */
export function playTone(id, { volume = 0.18 } = {}) {
  const tone = toneById(id);
  const audio = audioContext();
  if (!audio || !tone.notes.length) return false;
  const now = audio.currentTime;
  for (const [freq, duration, delay] of tone.notes) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = tone.wave;
    osc.frequency.value = freq;
    const start = now + delay;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration + 0.04);
  }
  return true;
}

/** Melodía de llamada entrante (más larga, se repite mientras suena). */
export function playRing() {
  playTone('campanilla', { volume: 0.22 });
  setTimeout(() => playTone('estrella', { volume: 0.2 }), 420);
  setTimeout(() => playTone('campanilla', { volume: 0.18 }), 900);
}
