import { ANCHORS, DESK_BRICKS } from './scene-units.ts';
import type { Occasion } from './occasions.ts';

/**
 * The poster on the back wall: a grid of 1 x 1 bricks, 11 wide and 8 tall, that shows pixel
 * pictures. Clicking it (or `poster`) flips to the next, brick by brick in a wave; while the
 * mixtape plays it is a brick equaliser, its bars following the music.
 */
export const POSTER_COLUMNS = 11;
export const POSTER_ROWS = 8;

/** A picture: a colour a pixel, rows from the top, as parts-library colour codes. */
export type Pixels = readonly (readonly number[])[];

/** Colours the pictures are drawn in, by the letter that stands for each. */
const PALETTE: Record<string, number> = {
  '.': 0, // black
  b: 272, // dark blue
  u: 1, // blue
  a: 322, // azure
  l: 85, // medium lilac
  m: 26, // magenta
  p: 29, // pink
  y: 14, // yellow
  o: 25, // orange
  w: 15, // white
  s: 71, // light grey
  d: 72, // dark grey
  g: 2, // green
  r: 4, // red
  n: 70, // reddish brown
  h: 308, // dark brown
  c: 78, // light nougat
};

function picture(rows: readonly string[]): Pixels {
  if (rows.length !== POSTER_ROWS || rows.some((row) => row.length !== POSTER_COLUMNS))
    throw new Error(`A poster picture is ${POSTER_COLUMNS} x ${POSTER_ROWS}.`);
  return rows.map((row) => [...row].map((letter) => PALETTE[letter]));
}

/** The poster's pieces in the desk, and where each sits in the grid. */
export const POSTER_PIECES: readonly { index: number; column: number; row: number }[] =
  DESK_BRICKS.flatMap((brick, index) => {
    const { x, y } = ANCHORS.poster;
    const inside =
      brick.partId === '3005' &&
      brick.z === ANCHORS.poster.z[0] &&
      brick.x >= x[0] &&
      brick.x < x[1] &&
      brick.y >= y[0] &&
      brick.y < y[1];
    return inside ? [{ index, column: brick.x - x[0], row: (y[1] - 3 - brick.y) / 3 }] : [];
  });

/** The synthwave sunset the poster is built with: its pieces' own colours. */
const SUNSET: Pixels = (() => {
  const pixels = Array.from({ length: POSTER_ROWS }, () =>
    new Array<number>(POSTER_COLUMNS).fill(0),
  );
  for (const { index, column, row } of POSTER_PIECES)
    pixels[row][column] = DESK_BRICKS[index].color;
  return pixels;
})();

export interface Art {
  name: string;
  pixels: Pixels;
}

const ARTS: readonly Art[] = [
  { name: 'Synthwave sunset', pixels: SUNSET },
  {
    name: 'Space invader',
    pixels: picture([
      '..g.....g..',
      '...g...g...',
      '..ggggggg..',
      '.gg.ggg.gg.',
      'ggggggggggg',
      'g.ggggggg.g',
      'g.g.....g.g',
      '...gg.gg...',
    ]),
  },
  {
    name: 'The Dom tower at night',
    pixels: picture([
      'bbbbbsbbbwb',
      'bwbbbsbbbbb',
      'bbbbsysbbbb',
      'bbbbsssbbbb',
      'bbbsysysbbb',
      'bbbsssssbbb',
      'ddbsysysbdd',
      'dddsssssddd',
    ]),
  },
  {
    name: 'S.T.U.D., from Brick Shift',
    pixels: picture([
      '.....w.....',
      '.....r.....',
      '..ooooooo..',
      '.oowwowwoo.',
      '.oowuowuoo.',
      '.ooooooooo.',
      '.ooodddooo.',
      '..ooooooo..',
    ]),
  },
  {
    name: 'Self-portrait',
    pixels: picture([
      'aaahhhhhaaa',
      'aahhhhhhhaa',
      'aahccccchaa',
      'aa.cc.cc.aa',
      'aacccccccaa',
      'aancccccnaa',
      'aannnnnnnaa',
      'aa.......aa',
    ]),
  },
];

/** A picture for each occasion, shown first on its days. */
const OCCASION_ARTS: Record<Occasion, Art> = {
  christmas: {
    name: 'A Christmas tree',
    pixels: picture([
      'bbbbbybbbbb',
      'bbbbgggbbbb',
      'bbbggrggbbb',
      'bbbbgggbbbb',
      'bbbgyggggbb',
      'bbggggggrbb',
      'bgggggggggb',
      'bbbbnnnbbbb',
    ]),
  },
  easter: {
    name: 'An Easter egg',
    pixels: picture([
      'aaaapppaaaa',
      'aaapppppaaa',
      'aayyyyyyyaa',
      'aalwlwlwlaa',
      'aapppppppaa',
      'aayyyyyyyaa',
      'aaapppppaaa',
      'ggggggggggg',
    ]),
  },
  birthday: {
    name: 'A birthday cake',
    pixels: picture([
      '...y...y...',
      '...w...w...',
      '.ppppppppp.',
      '.pwpwpwpwp.',
      '.nnnnnnnnn.',
      '.ppppppppp.',
      '.nnnnnnnnn.',
      'sssssssssss',
    ]),
  },
};

/** The equaliser: a bar a column, `levels` from 0 to 1, green at the bottom to red at the top. */
export function equalizer(levels: readonly number[]): Pixels {
  return Array.from({ length: POSTER_ROWS }, (_, row) => {
    const height = POSTER_ROWS - row;
    const color = height > 6 ? PALETTE.r : height > 4 ? PALETTE.y : PALETTE.g;
    return Array.from({ length: POSTER_COLUMNS }, (_, column) =>
      Math.round((levels[column] ?? 0) * POSTER_ROWS) >= height ? color : PALETTE['.'],
    );
  });
}

/** Which picture is up, and since when: the scene flips to it when it changes. */
export class Poster {
  private arts: readonly Art[] = ARTS;
  private index = 0;
  /** Bumped on every flip, so the scene knows to start one. */
  version = 0;
  /** True while the scene is turning the bricks over; set by the scene. No flip starts then. */
  flipping = false;

  get art() {
    return this.arts[this.index];
  }

  /** Puts the occasion's picture first, and up. */
  setOccasion(occasion: Occasion | null) {
    this.arts = occasion ? [OCCASION_ARTS[occasion], ...ARTS] : ARTS;
    this.index = 0;
    this.version++;
  }

  /** Flips to the next picture and returns it, or returns null while a flip is still running. */
  next() {
    if (this.flipping) return null;
    this.flipping = true;
    this.index = (this.index + 1) % this.arts.length;
    this.version++;
    return this.art;
  }

  /** Where it is in the stack, as "2/6". */
  get position() {
    return `${this.index + 1}/${this.arts.length}`;
  }
}
