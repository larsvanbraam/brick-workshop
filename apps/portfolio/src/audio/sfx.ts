/**
 * The desk's sound effects: plastic clicks, a lamp switch, a CRT warming up, paper and cardboard,
 * all synthesised with Web Audio, so there are no sound files to load. Sound is off until the
 * visitor turns it on, and the choice is remembered.
 */
export type Sfx = 'click' | 'place' | 'reject' | 'lamp' | 'crt' | 'key' | 'page' | 'open';

export interface PlayOptions {
  /** Shifts the pitch in semitones, so repeats do not sound identical. */
  detune?: number;
  /** Scales the volume, 0 to 1. */
  gain?: number;
}

const STORAGE_KEY = 'portfolio-sound-v1';

/** The quietest gap between two clicks, in seconds: the desk builds at up to 60 bricks a second. */
const CLICK_GAP = 0.025;

/** Everything goes through one master gain, kept low so the effects sit under the music. */
const MASTER = 0.35;

/** Reads the stored choice; anything but an explicit `on` means off. */
export function parsePreference(raw: string | null | undefined): boolean {
  return raw === 'on';
}

/** Lets a sound through if it is at least `gap` seconds after the last one that played. */
export class Throttle {
  private last = -Infinity;
  private readonly gap: number;

  constructor(gap: number) {
    this.gap = gap;
  }

  /** True, and records the time, when a sound may play at `now` (seconds). */
  allow(now: number): boolean {
    if (now - this.last < this.gap) return false;
    this.last = now;
    return true;
  }
}

const ratio = (semitones: number) => 2 ** (semitones / 12);

export class SoundBoard {
  private on: boolean;
  private audio: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly listeners = new Set<(enabled: boolean) => void>();
  private readonly clicks = new Throttle(CLICK_GAP);

  constructor() {
    this.on = parsePreference(this.read());
  }

  /** Off by default; the choice is remembered in localStorage. */
  get enabled(): boolean {
    return this.on;
  }

  /** The shared context, or null if sound never started. */
  get context(): AudioContext | null {
    return this.audio;
  }

  /** Call it from a click or key press when turning sound on, or the browser keeps it silent. */
  setEnabled(on: boolean) {
    if (on === this.on && (!on || this.audio)) return;
    this.on = on;
    this.write(on);
    if (on) {
      this.start();
    } else if (this.audio) {
      // Suspending also pauses the tape deck sharing the context, which is what "off" should mean.
      void this.audio.suspend().catch(() => {});
    }
    for (const listener of [...this.listeners]) listener(on);
  }

  subscribe(listener: (enabled: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Plays a sound if sound is on and the context is running; otherwise does nothing. */
  play(sound: Sfx, options: PlayOptions = {}) {
    const { audio, master, noise } = this;
    if (!this.on || !audio || !master || !noise || audio.state !== 'running') return;
    const at = audio.currentTime;
    const detune = options.detune ?? 0;
    const level = Math.min(1, Math.max(0, options.gain ?? 1));
    const voice = { audio, master, noise, at, level, pitch: ratio(detune) };
    switch (sound) {
      case 'click':
        if (this.clicks.allow(at)) snap(voice, ratio((Math.random() - 0.5) * 2), 1);
        break;
      case 'place':
        snap(voice, ratio(Math.random() - 0.5), 1.2);
        snap({ ...voice, at: at + 0.03 }, 0.75 * ratio(Math.random() - 0.5), 1);
        break;
      case 'reject':
        bonk(voice);
        break;
      case 'lamp':
        snap(voice, 0.6, 1.3);
        break;
      case 'crt':
        warmUp(voice);
        break;
      case 'key':
        tick(voice);
        break;
      case 'page':
        swish(voice, 0, 1);
        break;
      case 'open':
        thud(voice);
        swish(voice, 0.05, 0.8);
        break;
    }
  }

  private start() {
    if (typeof AudioContext === 'undefined') return;
    try {
      if (!this.audio) {
        const audio = new AudioContext();
        const master = audio.createGain();
        master.gain.value = MASTER;
        master.connect(audio.destination);
        // One short buffer of noise, reused by every sound that needs some.
        const noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.4), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let at = 0; at < data.length; at++) data[at] = Math.random() * 2 - 1;
        this.audio = audio;
        this.master = master;
        this.noise = noise;
      }
      void this.audio.resume().catch(() => {});
    } catch {
      // No audio on this device: every sound stays a silent no-op.
      this.audio = null;
      this.master = null;
      this.noise = null;
    }
  }

  private read(): string | null {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private write(on: boolean) {
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      // Private mode or blocked storage: the choice just lasts until the page closes.
    }
  }
}

interface Voice {
  audio: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  /** When on the audio clock the sound starts. */
  at: number;
  level: number;
  /** A pitch multiplier from the caller's `detune`. */
  pitch: number;
}

/** A gain that jumps to `peak` and dies away exponentially: the shape of every tap and click. */
function envelope(voice: Voice, at: number, peak: number, length: number): GainNode {
  const gain = voice.audio.createGain();
  gain.gain.setValueAtTime(Math.max(peak * voice.level, 0.0002), at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(voice.master);
  return gain;
}

/** A slice of the shared noise through a filter, started at a random spot so repeats differ. */
function burst(
  voice: Voice,
  at: number,
  length: number,
  type: BiquadFilterType,
  frequency: number,
  peak: number,
  q = 1,
) {
  const source = voice.audio.createBufferSource();
  source.buffer = voice.noise;
  const filter = voice.audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency * voice.pitch;
  filter.Q.value = q;
  source.connect(filter).connect(envelope(voice, at, peak, length));
  const room = voice.noise.duration - length - 0.01;
  source.start(at, Math.random() * Math.max(room, 0), length + 0.01);
}

function tone(
  voice: Voice,
  at: number,
  type: OscillatorType,
  from: number,
  to: number,
  length: number,
  peak: number,
) {
  const oscillator = voice.audio.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from * voice.pitch, at);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to * voice.pitch, at + length);
  oscillator.connect(envelope(voice, at, peak, length));
  oscillator.start(at);
  oscillator.stop(at + length + 0.02);
}

/** A brick snapping onto studs: a short band of noise and a tiny high tick. `shift` bends both. */
function snap(voice: Voice, shift: number, strength: number) {
  const { at } = voice;
  const v = { ...voice, pitch: voice.pitch * shift };
  burst(v, at, 0.04, 'bandpass', 1800, 0.5 * strength, 0.8);
  tone(v, at, 'triangle', 2600, 2400, 0.025, 0.18 * strength);
}

/** A soft low bonk for something that does not fit. */
function bonk(voice: Voice) {
  tone(voice, voice.at, 'sine', 220, 140, 0.12, 0.6);
}

/** A CRT switching on: a low thump, then a quiet whine that fades in and out. */
function warmUp(voice: Voice) {
  const { at } = voice;
  tone(voice, at, 'sine', 90, 50, 0.18, 0.7);
  const whine = voice.audio.createOscillator();
  whine.type = 'sine';
  whine.frequency.value = 8000 * voice.pitch;
  const gain = voice.audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.03 * voice.level, at + 0.15);
  gain.gain.linearRampToValueAtTime(0, at + 0.6);
  whine.connect(gain).connect(voice.master);
  whine.start(at);
  whine.stop(at + 0.62);
}

/** A keyboard key: barely there, a short tick of noise that differs each press. */
function tick(voice: Voice) {
  const shift = ratio((Math.random() - 0.5) * 3);
  burst({ ...voice, pitch: voice.pitch * shift }, voice.at, 0.02, 'bandpass', 3000, 0.12, 1.2);
}

/** A paper flip: noise swept through a band, rising a little as the page moves. */
function swish(voice: Voice, delay: number, strength: number) {
  const at = voice.at + delay;
  const source = voice.audio.createBufferSource();
  source.buffer = voice.noise;
  const filter = voice.audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(1500 * voice.pitch, at);
  filter.frequency.linearRampToValueAtTime(3200 * voice.pitch, at + 0.15);
  const gain = voice.audio.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.35 * strength * voice.level, at + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.15);
  source.connect(filter).connect(gain).connect(voice.master);
  source.start(at, Math.random() * 0.2, 0.16);
}

/** A cardboard thump: low-passed noise that fades over 200ms. */
function thud(voice: Voice) {
  burst(voice, voice.at, 0.2, 'lowpass', 400, 0.8, 0.7);
}

/** The page's one instance, so every sound shares one context and one preference. */
export const sound = new SoundBoard();
