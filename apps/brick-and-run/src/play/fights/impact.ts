import { benchOn, burst, tone } from '@brick-workshop/audio/strike';
import type { Bench } from '@brick-workshop/audio/strike';

/**
 * What things sound like when they meet: fists on plastic, blades, shots, blasts, and cars running into
 * each other with a clatter of loose bricks.
 */

const thump = (on: Bench, from: number, to: number, level: number, length: number) =>
  tone(on, { from, to, level, length, slide: length * 0.7 });

/** Loose bricks landing on each other: a handful of hard little clicks, none of them together. */
function clatter(on: Bench, count: number, level: number) {
  for (let i = 0; i < count; i++) {
    const from = 1500 + Math.random() * 2600;
    tone(on, {
      wave: 'triangle',
      after: 0.02 + Math.random() * (0.1 + count * 0.022),
      from,
      to: from * 0.6,
      level: level * (0.35 + Math.random() * 0.65),
      length: 0.035,
    });
  }
}

/** Something hits somebody, or somebody hits the player. Harder blows are lower and longer. */
export function thwack(strength: number, blade = false) {
  const on = benchOn('effects');
  if (!on) return;
  const hard = Math.max(0.2, Math.min(1, strength));
  thump(on, 190 - hard * 50, 62, 0.4 + hard * 0.3, 0.1 + hard * 0.08);
  burst(on, { from: 2200, to: 700, level: 0.32 + hard * 0.25, length: 0.055 });
  if (blade) burst(on, { type: 'highpass', from: 5200, to: 3400, level: 0.12, length: 0.12 });
  clatter(on, 2 + Math.round(hard * 3), 0.05);
}

/** A blow on the armor instead: a dull ring. When it breaks, all of it goes at once. */
export function clank(broke: boolean) {
  const on = benchOn('effects');
  if (!on) return;
  for (const [from, level] of [
    [620, 0.2],
    [1430, 0.11],
    [2350, 0.06],
  ] as const)
    tone(on, { wave: 'triangle', from, to: from * 0.97, level, length: broke ? 0.45 : 0.16 });
  thump(on, 150, 60, 0.4, 0.12);
  if (!broke) return;
  burst(on, { from: 3000, to: 900, level: 0.45, length: 0.14 });
  clatter(on, 14, 0.09);
}

/** A swing through the air. */
export function whoosh() {
  const on = benchOn('effects');
  if (on) burst(on, { from: 500, to: 1700, level: 0.07, length: 0.16 });
}

/** A shot lands, for whoever fired it: a dry tick, brighter for a hat or a head and lower for the last of somebody. */
export function tick(mark: 'hit' | 'high' | 'down' | 'metal') {
  const on = benchOn('effects');
  if (!on) return;
  const [from, level, length] = {
    metal: [2500, 0.07, 0.03],
    hit: [1750, 0.16, 0.045],
    high: [2700, 0.2, 0.07],
    down: [900, 0.24, 0.12],
  }[mark] as [number, number, number];
  tone(on, { wave: 'triangle', from, to: from * 0.8, level, length });
  if (mark === 'high' || mark === 'down')
    tone(on, {
      wave: 'triangle',
      from: from * 1.5,
      to: from * 1.45,
      level: level * 0.7,
      length,
      after: 0.05,
    });
}

/** A head comes off its neck, or goes back on: the sound of one stud. */
export function pop(on: boolean) {
  const bench = benchOn('effects');
  if (!bench) return;
  tone(bench, { from: on ? 260 : 520, to: on ? 640 : 190, level: 0.42, length: 0.09, slide: 0.07 });
  burst(bench, { type: 'highpass', from: 3600, to: 2600, level: 0.14, length: 0.025 });
}

/** A shot: a plastic one, but a shot. */
export function crack(heavy: boolean) {
  const on = benchOn('effects');
  if (!on) return;
  thump(on, heavy ? 170 : 260, heavy ? 45 : 80, heavy ? 0.6 : 0.38, heavy ? 0.2 : 0.09);
  const level = heavy ? 0.5 : 0.34;
  burst(on, { type: 'lowpass', from: 7000, to: 600, level, length: heavy ? 0.2 : 0.1 });
  burst(on, { type: 'highpass', from: 3000, to: 2000, level: level * 0.4, length: 0.03 });
}

/** Two cars meet, or a car and a wall: a crunch, and what comes loose. `strength` from 0 to 1. */
export function crunch(strength: number) {
  const on = benchOn('effects');
  if (!on) return;
  const hard = Math.max(0.1, Math.min(1, strength));
  thump(on, 130, 38, 0.35 + hard * 0.4, 0.14 + hard * 0.18);
  const length = 0.12 + hard * 0.2;
  burst(on, { type: 'lowpass', from: 3200, to: 260, level: 0.2 + hard * 0.35, length });
  burst(on, { from: 1800, to: 900, level: hard * 0.2, length: 0.09, after: 0.045 });
  clatter(on, Math.round(3 + hard * 11), 0.045 + hard * 0.04);
}

/** The bang of something going up, quieter from further off, in studs. */
export function boom(away: number) {
  const on = benchOn('effects');
  if (!on) return;
  const level = 0.7 / (1 + away / 22);
  burst(on, { type: 'lowpass', from: 2600, to: 90, slide: 0.9, level, length: 1.1 });
  tone(on, { from: 110, to: 32, slide: 0.5, level: level * 0.9, length: 1.1 });
}
