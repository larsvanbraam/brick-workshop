import { mixer } from '@brick-workshop/audio/mixer';

/**
 * What things sound like when they meet: fists on plastic, blades, shots, and cars running into each
 * other with a clatter of loose bricks. All of it made on the spot from noise and a few tones.
 */

interface Hiss {
  type: BiquadFilterType;
  from: number;
  to: number;
  level: number;
  length: number;
  after?: number;
}

function desk() {
  try {
    const audio = mixer().wake();
    const out = mixer().bus('effects');
    const noise = mixer().noise();
    return audio && out && noise ? { audio, out, noise, now: audio.currentTime } : null;
  } catch {
    // No sound where the browser has none to give.
    return null;
  }
}
type Desk = NonNullable<ReturnType<typeof desk>>;

function hiss(
  { audio, out, noise, now }: Desk,
  { type, from, to, level, length, after = 0 }: Hiss,
) {
  const at = now + after;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, Math.random() * 0.6, length + 0.02);
  source.onended = () => gain.disconnect();
}

function thump({ audio, out, now }: Desk, from: number, to: number, level: number, length: number) {
  const tone = audio.createOscillator();
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.exponentialRampToValueAtTime(to, now + length * 0.7);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(level, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  tone.connect(gain).connect(out);
  tone.start(now);
  tone.stop(now + length + 0.02);
  tone.onended = () => gain.disconnect();
}

/** Loose bricks landing on each other: a handful of hard little clicks, none of them together. */
function clatter({ audio, out, now }: Desk, count: number, level: number) {
  for (let i = 0; i < count; i++) {
    const at = now + 0.02 + Math.random() * (0.1 + count * 0.022);
    const click = audio.createOscillator();
    click.type = 'triangle';
    const pitch = 1500 + Math.random() * 2600;
    click.frequency.setValueAtTime(pitch, at);
    click.frequency.exponentialRampToValueAtTime(pitch * 0.6, at + 0.03);
    const gain = audio.createGain();
    const loud = level * (0.35 + Math.random() * 0.65);
    gain.gain.setValueAtTime(loud, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.035);
    click.connect(gain).connect(out);
    click.start(at);
    click.stop(at + 0.05);
    click.onended = () => gain.disconnect();
  }
}

/** Something hits somebody, or somebody hits the player. Harder blows are lower and longer. */
export function thwack(strength: number, blade = false) {
  const on = desk();
  if (!on) return;
  const hard = Math.max(0.2, Math.min(1, strength));
  thump(on, 190 - hard * 50, 62, 0.4 + hard * 0.3, 0.1 + hard * 0.08);
  hiss(on, { type: 'bandpass', from: 2200, to: 700, level: 0.32 + hard * 0.25, length: 0.055 });
  if (blade) hiss(on, { type: 'highpass', from: 5200, to: 3400, level: 0.12, length: 0.12 });
  clatter(on, 2 + Math.round(hard * 3), 0.05);
}

/** A swing through the air. */
export function whoosh() {
  const on = desk();
  if (on) hiss(on, { type: 'bandpass', from: 500, to: 1700, level: 0.07, length: 0.16 });
}

/** A shot: a plastic one, but a shot. */
export function crack(heavy: boolean) {
  const on = desk();
  if (!on) return;
  thump(on, heavy ? 170 : 260, heavy ? 45 : 80, heavy ? 0.6 : 0.38, heavy ? 0.2 : 0.09);
  const level = heavy ? 0.5 : 0.34;
  hiss(on, { type: 'lowpass', from: 7000, to: 600, level, length: heavy ? 0.2 : 0.1 });
  hiss(on, { type: 'highpass', from: 3000, to: 2000, level: level * 0.4, length: 0.03 });
}

/** Two cars meet, or a car and a wall: a crunch, and what comes loose. `strength` from 0 to 1. */
export function crunch(strength: number) {
  const on = desk();
  if (!on) return;
  const hard = Math.max(0.1, Math.min(1, strength));
  thump(on, 130, 38, 0.35 + hard * 0.4, 0.14 + hard * 0.18);
  hiss(on, {
    type: 'lowpass',
    from: 3200,
    to: 260,
    level: 0.2 + hard * 0.35,
    length: 0.12 + hard * 0.2,
  });
  hiss(on, {
    type: 'bandpass',
    from: 1800,
    to: 900,
    level: hard * 0.2,
    length: 0.09,
    after: 0.045,
  });
  clatter(on, Math.round(3 + hard * 11), 0.045 + hard * 0.04);
}
