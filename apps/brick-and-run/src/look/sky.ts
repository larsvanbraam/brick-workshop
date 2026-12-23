import type { Grade } from '@brick-workshop/render/grade';
import type { SkyPalette } from '@brick-workshop/game/sky.ts';

/**
 * Brickami's sky, off the game's poster: sunny days, golden afternoons that end in pink, and violet
 * nights.
 */
export const NEON_SKY: SkyPalette = {
  zenith: { day: '#1f93f2', night: '#070726', glow: '#5a14a0' },
  horizon: { day: '#c9ecfb', night: '#2a1b62', glow: '#ff8a3d' },
  glow: { zenith: 0.8, horizon: 0.95 },
  reach: 0.5,
  light: { low: '#ff7a4a', high: '#fff2d6', moon: '#c4b4ff' },
  fill: { day: '#eef6ff', night: '#7f86f2', glow: '#ff9fb8', tint: 0.4 },
  ground: { day: '#a08f7c', night: '#33305f' },
  band: '#ff4f94',
  golden: {
    zenith: '#4a86d8',
    horizon: '#ffa02e',
    fill: '#ffc070',
    band: '#ffb878',
    light: '#ff9a35',
  },
  arcadeSun: true,
};

/**
 * The poster's print on everything: strong colours, purple in the shadows and warm where it is light.
 * With the sun high it is a bright day at the beach instead.
 */
const POSTER: Grade = {
  saturation: 1.22,
  contrast: 1.16,
  shadows: '#3420c0',
  highlights: '#ffb35c',
  split: 0.1,
  light: 1.08,
};
const SUNNY: Grade = {
  saturation: 1.14,
  contrast: 1.04,
  shadows: '#3a7bd0',
  highlights: '#ffd27a',
  split: 0.04,
  light: 1.3,
};
export const POSTER_GRADE = { dark: POSTER, sunny: SUNNY };

/** The evening takes its time, and the dead of night makes up for it: a day is as long as anywhere. */
export const eveningPace = (time: number) => {
  if (time >= 0.68 && time < 0.77) return 0.36;
  return time >= 0.84 || time < 0.2 ? 2 : 1;
};
