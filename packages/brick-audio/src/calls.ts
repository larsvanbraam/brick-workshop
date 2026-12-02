/**
 * Animal calls, synthesised note by note like the voices: no sound files ship. Each call is a
 * recipe of a few notes: a buzz or a whistle gliding through some pitches, shaped by formant
 * filters (the animal's "mouth"), with a wobble (vibrato), a flutter of loudness (a bleat's
 * tremble, a grunt's rasp) and a share of breath noise. Clicks and hisses are noise alone.
 */
import { mixer } from './mixer.ts';
import type { Point } from './mixer.ts';

export interface CallNote {
  /** Seconds after the call begins. */
  at: number;
  /** Seconds it sounds. */
  length: number;
  /** What makes the sound: a buzz, a whistle, or breath alone. */
  source: OscillatorType | 'noise';
  /** Pitches in Hz it glides through, evenly over its length. One holds steady. */
  pitch: readonly number[];
  /** Formants in Hz: band filters on the buzz, the mouth's shape. Two values sweep. */
  formants?: readonly (number | readonly [number, number])[];
  /** How sharp the formants are; higher is more nasal. */
  q?: number;
  /** Vibrato: rate in Hz and depth as a share of the pitch. */
  wobble?: readonly [number, number];
  /** Tremolo: rate in Hz and depth 0 to 1, a bleat's tremble or a grunt's rasp. */
  flutter?: readonly [number, number];
  /** Breath noise mixed in, 0 to 1 of the note's level. */
  breath?: number;
  /** For a noise note: the band it sounds in, Hz. */
  band?: number;
  /** Loudness, 0 to 1. */
  level: number;
  /** Seconds to swell in and to die away. */
  attack?: number;
  release?: number;
}

export type CallName =
  | 'moo'
  | 'oink'
  | 'squeal'
  | 'baa'
  | 'meh'
  | 'cluck'
  | 'neigh'
  | 'whinny'
  | 'quack'
  | 'squeak'
  | 'bleat'
  | 'chitter'
  | 'honk'
  | 'grumph'
  | 'snip'
  | 'squawk'
  | 'hiss'
  | 'ribbit';

const repeat = (times: number, every: number, note: Omit<CallNote, 'at'>, from = 0) =>
  Array.from({ length: times }, (_, index): CallNote => ({ ...note, at: from + index * every }));

export const CALLS: Record<CallName, readonly CallNote[]> = {
  // A long low hum that opens from "mm" to "oo" and sags at the end.
  moo: [
    {
      at: 0,
      length: 1.25,
      source: 'sawtooth',
      pitch: [105, 118, 112, 92],
      formants: [
        [280, 620],
        [900, 1100],
      ],
      q: 5,
      wobble: [5, 0.015],
      breath: 0.15,
      level: 0.9,
      attack: 0.12,
      release: 0.3,
    },
  ],
  // Two short nasal grunts with a rasp.
  oink: repeat(2, 0.22, {
    length: 0.16,
    source: 'square',
    pitch: [150, 120],
    formants: [500, 1300],
    q: 6,
    flutter: [38, 0.8],
    breath: 0.35,
    level: 0.7,
    attack: 0.01,
    release: 0.05,
  }),
  // A piglet: higher, rising, squealing.
  squeal: [
    {
      at: 0,
      length: 0.35,
      source: 'sawtooth',
      pitch: [520, 820, 700],
      formants: [1200, 2600],
      q: 7,
      flutter: [30, 0.35],
      breath: 0.2,
      level: 0.55,
      attack: 0.02,
      release: 0.08,
    },
  ],
  // A trembling "baa": the tremble is the bleat.
  baa: [
    {
      at: 0,
      length: 0.75,
      source: 'sawtooth',
      pitch: [330, 360, 300],
      formants: [[600, 780], 1250],
      q: 6,
      flutter: [8, 0.75],
      wobble: [8, 0.03],
      breath: 0.12,
      level: 0.7,
      attack: 0.04,
      release: 0.15,
    },
  ],
  // A goat: lower and rougher than a lamb.
  meh: [
    {
      at: 0,
      length: 0.6,
      source: 'sawtooth',
      pitch: [240, 260, 210],
      formants: [[520, 700], 1500],
      q: 5,
      flutter: [11, 0.85],
      breath: 0.25,
      level: 0.7,
      attack: 0.03,
      release: 0.12,
    },
  ],
  // Quick clucks, then a longer one.
  cluck: [
    ...repeat(3, 0.11, {
      length: 0.05,
      source: 'square',
      pitch: [480, 380],
      formants: [900, 2000],
      q: 5,
      breath: 0.4,
      level: 0.55,
      attack: 0.004,
      release: 0.03,
    }),
    {
      at: 0.38,
      length: 0.2,
      source: 'square',
      pitch: [430, 560, 400],
      formants: [1000, 2200],
      q: 6,
      breath: 0.3,
      level: 0.6,
      attack: 0.01,
      release: 0.06,
    },
  ],
  // A horse: a high, shaking whinny falling into a snort.
  neigh: [
    {
      at: 0,
      length: 1.1,
      source: 'sawtooth',
      pitch: [620, 700, 520, 380, 300],
      formants: [[900, 650], 1700],
      q: 5,
      wobble: [13, 0.06],
      flutter: [13, 0.4],
      breath: 0.25,
      level: 0.6,
      attack: 0.03,
      release: 0.2,
    },
    {
      at: 1.15,
      length: 0.18,
      source: 'noise',
      pitch: [0],
      band: 700,
      level: 0.5,
      attack: 0.01,
      release: 0.1,
    },
  ],
  // A foal: shorter and higher.
  whinny: [
    {
      at: 0,
      length: 0.7,
      source: 'sawtooth',
      pitch: [900, 980, 760, 560],
      formants: [[1200, 900], 2200],
      q: 5,
      wobble: [15, 0.06],
      flutter: [15, 0.35],
      breath: 0.2,
      level: 0.5,
      attack: 0.02,
      release: 0.15,
    },
  ],
  // Two nasal quacks: a narrow, high mouth.
  quack: repeat(2, 0.2, {
    length: 0.13,
    source: 'sawtooth',
    pitch: [600, 540],
    formants: [1100, 2600],
    q: 11,
    breath: 0.3,
    level: 0.65,
    attack: 0.006,
    release: 0.05,
  }),
  // Tiny whistles.
  squeak: repeat(2, 0.12, {
    length: 0.07,
    source: 'sine',
    pitch: [1900, 2500],
    level: 0.35,
    attack: 0.005,
    release: 0.03,
  }),
  // A fawn's thin bleat.
  bleat: [
    {
      at: 0,
      length: 0.4,
      source: 'triangle',
      pitch: [720, 820, 650],
      formants: [1000, 2400],
      q: 4,
      flutter: [10, 0.5],
      breath: 0.15,
      level: 0.5,
      attack: 0.02,
      release: 0.1,
    },
  ],
  // A squirrel's quick chatter.
  chitter: repeat(7, 0.045, {
    length: 0.03,
    source: 'triangle',
    pitch: [2600, 2100],
    breath: 0.3,
    level: 0.32,
    attack: 0.003,
    release: 0.015,
  }),
  // A penguin's brassy honk.
  honk: repeat(2, 0.3, {
    length: 0.24,
    source: 'sawtooth',
    pitch: [330, 380, 350],
    formants: [650, 1500],
    q: 5,
    wobble: [6, 0.02],
    breath: 0.15,
    level: 0.6,
    attack: 0.02,
    release: 0.06,
  }),
  // A camel's low grumble.
  grumph: [
    {
      at: 0,
      length: 0.6,
      source: 'sawtooth',
      pitch: [90, 105, 80],
      formants: [[350, 450], 900],
      q: 4,
      flutter: [24, 0.7],
      breath: 0.45,
      level: 0.8,
      attack: 0.05,
      release: 0.15,
    },
  ],
  // A crab's claws: two dry clicks.
  snip: repeat(2, 0.12, {
    length: 0.025,
    source: 'noise',
    pitch: [0],
    band: 4200,
    level: 0.5,
    attack: 0.001,
    release: 0.02,
  }),
  // A gull's harsh "kee-ow", twice.
  squawk: repeat(2, 0.38, {
    length: 0.3,
    source: 'sawtooth',
    pitch: [1050, 1250, 800],
    formants: [1400, 3000],
    q: 6,
    wobble: [9, 0.03],
    breath: 0.35,
    level: 0.5,
    attack: 0.01,
    release: 0.08,
  }),
  // A hedgehog's huff.
  hiss: [
    {
      at: 0,
      length: 0.45,
      source: 'noise',
      pitch: [0],
      band: 3200,
      flutter: [16, 0.5],
      level: 0.45,
      attack: 0.03,
      release: 0.2,
    },
  ],
  // A frog's croak: a fast rattle of a low buzz.
  ribbit: [
    {
      at: 0,
      length: 0.12,
      source: 'square',
      pitch: [320, 280],
      formants: [700, 1600],
      q: 6,
      flutter: [55, 0.9],
      level: 0.6,
      attack: 0.005,
      release: 0.03,
    },
    {
      at: 0.17,
      length: 0.16,
      source: 'square',
      pitch: [300, 250],
      formants: [650, 1500],
      q: 6,
      flutter: [50, 0.9],
      level: 0.6,
      attack: 0.005,
      release: 0.04,
    },
  ],
};

/** How long a call lasts, in seconds. */
export function callLength(name: CallName) {
  return Math.max(...CALLS[name].map((note) => note.at + note.length + (note.release ?? 0)));
}

/**
 * Plays a call into `output` from `start` on the audio clock. `pitch` scales every pitch and
 * formant a little, so animals of one kind don't sound identical.
 */
export function playCall(
  context: BaseAudioContext,
  output: AudioNode,
  name: CallName,
  {
    start = context.currentTime,
    pitch = 1,
    level = 1,
    noise,
  }: CallOptions & { noise: AudioBuffer },
) {
  const sources: AudioScheduledSourceNode[] = [];
  for (const note of CALLS[name]) {
    const at = start + note.at;
    const end = at + note.length;
    const attack = note.attack ?? 0.02;
    const release = note.release ?? 0.05;
    const peak = note.level * level;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(peak, at + attack);
    envelope.gain.setValueAtTime(peak, Math.max(at + attack, end - 0.005));
    envelope.gain.exponentialRampToValueAtTime(0.0005, end + release);
    let out: AudioNode = envelope;
    if (note.flutter) {
      // Loudness shaken at the flutter's rate: 1 - depth to 1.
      const [rate, depth] = note.flutter;
      const tremble = context.createGain();
      tremble.gain.value = 1 - depth / 2;
      const lfo = context.createOscillator();
      lfo.frequency.value = rate;
      const amount = context.createGain();
      amount.gain.value = depth / 2;
      lfo.connect(amount).connect(tremble.gain);
      lfo.start(at);
      lfo.stop(end + release);
      sources.push(lfo);
      envelope.connect(tremble);
      out = tremble;
    }
    out.connect(output);

    const breathNoise = () => {
      const source = context.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      source.start(at, Math.random() * 0.5);
      source.stop(end + release);
      sources.push(source);
      return source;
    };

    if (note.source === 'noise') {
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = (note.band ?? 2000) * pitch;
      band.Q.value = 1.2;
      breathNoise().connect(band).connect(envelope);
      continue;
    }

    const tone = context.createOscillator();
    tone.type = note.source;
    const steps = note.pitch.map((hz) => hz * pitch);
    tone.frequency.setValueAtTime(steps[0], at);
    steps
      .slice(1)
      .forEach((hz, index) =>
        tone.frequency.linearRampToValueAtTime(
          hz,
          at + (note.length * (index + 1)) / (steps.length - 1),
        ),
      );
    if (note.wobble) {
      const [rate, depth] = note.wobble;
      const lfo = context.createOscillator();
      lfo.frequency.value = rate;
      const amount = context.createGain();
      amount.gain.value = steps[0] * depth;
      lfo.connect(amount).connect(tone.frequency);
      lfo.start(at);
      lfo.stop(end + release);
      sources.push(lfo);
    }
    tone.start(at);
    tone.stop(end + release);
    sources.push(tone);

    if (note.formants?.length) {
      const q = note.q ?? 5;
      note.formants.forEach((formant, index) => {
        const [from, to] = typeof formant === 'number' ? [formant, formant] : formant;
        const filter = context.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = q;
        filter.frequency.setValueAtTime(from * pitch, at);
        filter.frequency.linearRampToValueAtTime(to * pitch, end);
        const gain = context.createGain();
        // The first formant carries the body; higher ones colour it. Narrow bands lose level,
        // so they get it back.
        gain.gain.value = (index === 0 ? 1 : 0.5) * Math.sqrt(q) * 0.9;
        tone.connect(filter).connect(gain).connect(envelope);
      });
    } else tone.connect(envelope);

    if (note.breath) {
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      const first = note.formants?.[0];
      band.frequency.value = (typeof first === 'number' ? first : (first?.[0] ?? 1500)) * pitch;
      band.Q.value = 0.8;
      const gain = context.createGain();
      gain.gain.value = note.breath;
      breathNoise().connect(band).connect(gain).connect(envelope);
    }
  }
  return sources;
}

export interface CallOptions {
  /** On the audio clock; now when left out. */
  start?: number;
  /** Scales every pitch, around 1. */
  pitch?: number;
  /** Scales the loudness, around 1. */
  level?: number;
}

/**
 * Plays a call from a point in the scene through the page's mixer: heard from the listener,
 * louder near and to the side it lies. Does nothing out of earshot or before audio has started.
 */
export function callFrom(at: Point, name: CallName, options: Omit<CallOptions, 'start'> = {}) {
  const audio = mixer();
  const context = audio.running;
  const noise = audio.noise();
  if (!context || !noise || !audio.canHear(at)) return false;
  const placed = audio.place(at);
  if (!placed) return false;
  playCall(context, placed.input, name, { ...options, noise });
  setTimeout(placed.release, (callLength(name) + 0.3) * 1000);
  return true;
}
