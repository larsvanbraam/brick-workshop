import { mixer } from './mixer.ts';
import type { Bus } from './mixer.ts';

/**
 * Short sounds made on the spot: a burst of filtered noise, or a tone that slides. Nearly everything
 * that clicks, thumps, hisses or clatters is a few of these.
 */

/** Where a sound is played, and the noise it is made from. */
export interface Bench {
  context: BaseAudioContext;
  output: AudioNode;
  noise: AudioBuffer;
}

/** A bench on one of the mixer's channels, waking it; null where the browser has no sound to give. */
export function benchOn(bus: Bus): Bench | null {
  try {
    const context = mixer().wake();
    const output = mixer().bus(bus);
    const noise = mixer().noise();
    return context && output && noise ? { context, output, noise } : null;
  } catch {
    return null;
  }
}

interface Shape {
  /** Seconds from now that it starts. */
  after?: number;
  /** Where it starts and slides to, in hertz, and how long the slide takes: all of it, when left out. */
  from: number;
  to?: number;
  slide?: number;
  /** How loud it is at its loudest, and seconds until then: at once, when left out. */
  level: number;
  attack?: number;
  length: number;
}

const QUIET = 0.0001;

function envelope({ context, output }: Bench, { level, attack = 0, length }: Shape, at: number) {
  const gain = context.createGain();
  const peak = Math.max(QUIET * 2, level);
  if (attack) {
    gain.gain.setValueAtTime(QUIET, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  } else gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(QUIET, at + length);
  gain.connect(output);
  return gain;
}

function glide(pitch: AudioParam, { from, to, slide, length }: Shape, at: number) {
  pitch.setValueAtTime(from, at);
  if (to) pitch.exponentialRampToValueAtTime(to, at + (slide ?? length));
}

/** Noise through a filter. */
export function burst(
  bench: Bench,
  shape: Shape & { type?: BiquadFilterType; q?: number; offset?: number },
) {
  const { context, noise } = bench;
  const { after = 0, type = 'bandpass', q = 1, length, offset = 0.5 } = shape;
  const at = context.currentTime + after;
  const source = context.createBufferSource();
  source.buffer = noise;
  // The noise lasts a second: longer ones go round.
  source.loop = length > 0.4;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  glide(filter.frequency, shape, at);
  const gain = envelope(bench, shape, at);
  source.connect(filter).connect(gain);
  // From anywhere in the noise, so that no two are the same.
  source.start(at, Math.random() * offset, length + 0.02);
  source.onended = () => gain.disconnect();
}

/** A tone. */
export function tone(bench: Bench, shape: Shape & { wave?: OscillatorType }) {
  const { context } = bench;
  const at = context.currentTime + (shape.after ?? 0);
  const oscillator = context.createOscillator();
  oscillator.type = shape.wave ?? 'sine';
  glide(oscillator.frequency, shape, at);
  const gain = envelope(bench, shape, at);
  oscillator.connect(gain);
  oscillator.start(at);
  oscillator.stop(at + shape.length + 0.02);
  oscillator.onended = () => gain.disconnect();
}
