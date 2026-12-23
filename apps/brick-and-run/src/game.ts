import type { GameConfig } from '@brick-workshop/game/game.ts';
import { PosterArt, PosterLogo } from './look/poster.tsx';
import { NEON_SKY, POSTER_GRADE, eveningPace } from './look/sky.ts';
import { useRunAddon } from './play/addon.tsx';
import { PASTURES } from './world/places/farm.ts';
import { LANDMARKS, MAP_FILTERS, VEHICLE_SPAWNS } from './world/map/map.ts';
import { MAP_BOUNDS, MAP_STEP, drawBrickami, locate } from './world/map/minimap.ts';
import { CITY_PARTS } from './world/parts.ts';
import { routeTo } from './world/roads/route.ts';
import { BRICKAMI_SOURCE } from './world/source.ts';

/**
 * Brick & Run: a send-up of open-world crime games in a city of bricks. Borrow cars, do odd jobs
 * for odder people and keep ahead of the Brick Separators, who only want to take you apart.
 */
export const BRICK_AND_RUN: GameConfig = {
  title: 'Brick & Run',
  tagline: 'Welcome to Brickami. Nobody locks their car. Nobody has hands for keys.',
  Logo: PosterLogo,
  TitleArt: PosterArt,
  source: BRICKAMI_SOURCE,
  sky: NEON_SKY,
  grade: POSTER_GRADE,
  // The golden hour, with the whole evening still to come.
  startTime: 0.69,
  dayPace: eveningPace,
  createWorker: () => new Worker(new URL('./world/worker.ts', import.meta.url), { type: 'module' }),
  // The city was turned the right way round after its first saves, which would now end up in the bay.
  savePrefix: 'brick-and-run-2',
  seed: 7,
  slug: 'brick-and-run',
  building: false,
  quiet: true,
  map: {
    bounds: MAP_BOUNDS,
    step: MAP_STEP,
    draw: drawBrickami,
    locate,
    way: '#ffd23f',
    landmarks: LANDMARKS,
    filters: MAP_FILTERS,
    route: routeTo,
  },
  saveSlots: true,
  vehicles: VEHICLE_SPAWNS,
  pastures: PASTURES,
  // Nobody outruns the Separators by simply taking off. With the debug window open one can.
  flying: false,
  vehiclePace: 1.5,
  parts: CITY_PARTS,
  chat: {
    en: [
      'I moved here for the weather. It is always on.',
      'My rent went up four plates.',
      'The Separators pulled my neighbour apart. He is fine. He is a shed now.',
      'I parked right there. Or was that a different right there?',
      'Never walk barefoot in this town.',
      'I work at the Stud Farm. It is mostly cows.',
      'I waited an hour on the Long Weight Causeway. The name did warn me.',
    ],
    nl: [
      'Ik ben hier voor het weer komen wonen. Het staat altijd aan.',
      'Mijn huur is vier plaatjes omhoog gegaan.',
      'De Scheiders hebben mijn buurman uit elkaar gehaald. Hij is nu een schuur.',
      'Ik werk op de boerderij. Het zijn vooral koeien.',
      'Loop hier nooit op blote voeten.',
    ],
  },
  controls: [
    {
      group: 'Driving',
      action: 'next radio station (Shift: the one before)',
      key: 'R',
      pad: 'D-pad ◂▸',
    },
    { group: 'Weapons', action: 'punch, swing, fire or throw', key: 'click / G', pad: 'RT' },
    { group: 'Weapons', action: 'take aim (hold)', key: 'right click', pad: 'LT' },
    { group: 'Weapons', action: 'next weapon', key: 'Q / wheel', pad: 'RB' },
    { group: 'Building', action: 'build, and done building', key: 'B', pad: 'D-pad ◂' },
    { group: 'Building', action: 'put it there', key: 'click / G', pad: 'RT' },
    { group: 'Weapons', action: 'pick one', key: '1–9', pad: 'LB / RB' },
  ],
  useAddon: useRunAddon,
};
