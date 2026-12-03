import { placeBrick } from '@brick-workshop/engine';
import type { Assembly, Brick, Rotation } from '@brick-workshop/engine';

/**
 * The days the desk dresses up for, on Utrecht's calendar: a tree and presents through December
 * to Boxing Day, eggs over Easter (Good Friday to Easter Monday), and a cake and balloons on my
 * birthday, 27 May. Each is a small build of its own, put together through `placeBrick`, that
 * stands on the desk's veneer right of the figure, where the succulent makes way for it. `?occasion=birthday` shows
 * one any day.
 */
export type Occasion = 'christmas' | 'easter' | 'birthday';
export const OCCASIONS: readonly Occasion[] = ['christmas', 'easter', 'birthday'];

/** Easter Sunday in a year, as [month from 0, day]: the anonymous Gregorian computus. */
export function easterSunday(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month - 1, day];
}

/** What the desk dresses up for on a day (month from 0), if anything. */
export function occasionOn(year: number, month: number, day: number): Occasion | null {
  if (month === 4 && day === 27) return 'birthday';
  if (month === 11 && day <= 26) return 'christmas';
  const [easterMonth, easterDay] = easterSunday(year);
  const fromEaster =
    (Date.UTC(year, month, day) - Date.UTC(year, easterMonth, easterDay)) / 86_400_000;
  if (fromEaster >= -2 && fromEaster <= 1) return 'easter';
  return null;
}

const BLACK = 0;
const RED = 4;
const GREEN = 2;
const YELLOW = 14;
const WHITE = 15;
const PINK = 29;
const LILAC = 85;
const AZURE = 322;
const BLUE = 1;
const TRANS_YELLOW = 46;

/** Where a build stands on the desk: grid x and z of its corner, on the veneer's top. */
export interface Placed {
  assembly: Assembly;
  x: number;
  z: number;
}

/** The veneer's top, in plates: what the builds stand on. */
export const DESK_TOP = 2;

/** Builds pieces one at a time through the engine, on a board of their own. */
function build(name: string, pieces: [string, number, number, number, number, Rotation?][]) {
  let assembly: Assembly = { name, bricks: [], buildArea: 16 };
  pieces.forEach(([partId, color, x, y, z, rotation = 0], index) => {
    const brick: Brick = { id: `${name}-${index + 1}`, partId, color, x, y, z, rotation };
    const result = placeBrick(assembly, brick);
    if (!result.ok)
      throw new Error(`${name}: ${partId} at ${x}, ${y}, ${z}: ${result.issues[0]?.message}`);
    assembly = result.assembly;
  });
  return assembly;
}

/** A present: a box with a lid in another colour and a bow on top. */
const present = (
  x: number,
  z: number,
  box: number,
  lid: number,
): [string, number, number, number, number][] => [
  ['3003', box, x, 0, z],
  ['3022', lid, x, 3, z],
  ['6141', lid, x, 4, z],
];

/** An egg: a round brick under a dome, in a pastel. */
const egg = (x: number, z: number, color: number): [string, number, number, number, number][] => [
  ['4032a', color, x, 0, z],
  ['3941', color, x, 1, z],
  ['4740', color, x, 4, z],
];

/**
 * The front right of the desk, right of the figure, where the builds stand: the succulent there
 * makes way for them. Their pieces are placed from this corner.
 */
const SPOT = { x: 40, z: 0 };

const BUILDS: Record<Occasion, () => Placed[]> = {
  christmas: () => [
    {
      assembly: build('christmas', [
        ['3471', GREEN, 5, 0, 4],
        ...present(3, 6, RED, YELLOW),
        ...present(1, 7, BLUE, WHITE),
        ...present(8, 0, YELLOW, RED),
      ]),
      ...SPOT,
    },
  ],
  easter: () => [
    {
      assembly: build('easter', [
        ...egg(5, 4, PINK),
        ...egg(8, 5, YELLOW),
        ...egg(6, 7, LILAC),
        ...egg(3, 6, AZURE),
        ...egg(0, 0, GREEN),
      ]),
      ...SPOT,
    },
    // And two hidden: between the keyboard and the PC, and behind the boxes.
    { assembly: build('easter-hidden', egg(0, 0, WHITE)), x: 30, z: 8 },
    { assembly: build('easter-boxes', egg(0, 0, PINK)), x: 47, z: 16 },
  ],
  birthday: () => [
    {
      assembly: build('birthday', [
        // A two-layer cake on a plate, with two candles.
        ['60474', WHITE, 5, 0, 4],
        ['3941', PINK, 6, 1, 5],
        ['4032a', WHITE, 6, 4, 5],
        ['3062b', WHITE, 6, 5, 5],
        ['3062b', WHITE, 7, 5, 6],
        ['4589', TRANS_YELLOW, 6, 8, 5],
        ['4589', TRANS_YELLOW, 7, 8, 6],
        ...present(3, 6, AZURE, PINK),
        ...present(1, 7, BLACK, YELLOW),
      ]),
      ...SPOT,
    },
  ],
};

const built = new Map<Occasion, Placed[]>();

/** The builds for an occasion, made once. */
export function occasionBuilds(occasion: Occasion): Placed[] {
  let builds = built.get(occasion);
  if (!builds) built.set(occasion, (builds = BUILDS[occasion]()));
  return builds;
}

/** Every part the occasions use, so the build bakes them. */
export function occasionParts(): string[] {
  return OCCASIONS.flatMap((occasion) =>
    occasionBuilds(occasion).flatMap(({ assembly }) =>
      assembly.bricks.map((brick) => brick.partId),
    ),
  );
}

/** Balloons for the birthday: where each is tied (grid x, z) and its colour. */
export const BALLOONS: readonly { x: number; z: number; color: string; height: number }[] = [
  { x: 45, z: 3, color: '#c91a09', height: 16 },
  { x: 48, z: 8, color: '#f2cd37', height: 18.5 },
  { x: 46, z: 8, color: '#0055bf', height: 15 },
  { x: 44, z: 8, color: '#e4adc8', height: 17.5 },
];

/** What the terminal says when the desk is dressed up. */
export const GREETINGS: Record<Occasion, string> = {
  christmas: 'Merry Christmas from the desk.',
  easter: 'Happy Easter. Someone hid eggs on the desk; two are well hidden.',
  birthday: "It's my birthday today. Have some cake.",
};
