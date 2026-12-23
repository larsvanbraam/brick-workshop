import { LAKE } from './wild.ts';

/** Where Brickami keeps its nonsense, and what there is to be said about it. */

export interface Wink {
  id: string;
  name: string;
  icon: string;
  x: number;
  z: number;
  /** How near one has to come to be told, in studs. */
  near: number;
  line: string;
}

export const WINKS = {
  faces: {
    name: 'The Four Foreheads',
    icon: '🗿',
    x: 1448,
    z: 363,
    near: 46,
    line: 'Four great minds, carved in stone: Mortimer, Whatshisname, the one with the hair, and Budget Cuts.',
  },
  duck: {
    name: 'Admiral Quack',
    icon: '🦆',
    x: 1151,
    z: 1578,
    near: 48,
    line: 'It drifted in one night. Nobody has dared to ask how big the bath is.',
  },
  monster: {
    name: 'Clickie (does not exist)',
    icon: '🦕',
    x: LAKE.x,
    z: LAKE.z,
    near: 60,
    line: 'There is no monster in Loch Click. It asked us to say so.',
  },
  henge: {
    name: 'Brickhenge',
    icon: '🪨',
    x: 1658,
    z: 915,
    near: 30,
    line: 'Nobody knows who built it, or why. There were four pieces left over.',
  },
  saucer: {
    name: 'Weather Balloon (ask nobody)',
    icon: '🛸',
    x: 1676,
    z: 1420,
    near: 30,
    line: 'It is a weather balloon. The little green weathermen are fine.',
  },
  foot: {
    name: 'Monument to the Barefoot',
    icon: '🦶',
    x: 283,
    z: 1040,
    near: 26,
    line: 'For all who got up in the night for a glass of water. They could be heard three streets away.',
  },
  statue: {
    name: 'General Assembly',
    icon: '🗽',
    x: 1379,
    z: 840,
    near: 24,
    line: 'He founded the city without looking at the instructions. The cone is not original. It is always back by Monday.',
  },
  banana: {
    name: 'Lunch, on Wall',
    icon: '🍌',
    x: 458,
    z: 640,
    near: 26,
    line: 'Mixed media. Six million studs, or two for a dozen at the market. Please do not eat the art again.',
  },
  door: {
    name: 'The Door to Nowhere',
    icon: '🚪',
    x: 445,
    z: 1578,
    near: 22,
    line: 'It is locked. Somebody on the other side is just as annoyed about it.',
  },
} as const satisfies Record<string, Omit<Wink, 'id'>>;
