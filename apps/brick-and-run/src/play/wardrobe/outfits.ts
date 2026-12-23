import { CLASSIC_OUTFIT } from '@brick-workshop/walk/minifig';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import * as print from './prints.ts';

/** What there is to wear in Brickami, and what it costs to be somebody else for a while. */

export interface Outfit {
  id: string;
  name: string;
  detail: string;
  price: number;
  /** Said on putting it on for the first time. */
  line: string;
  look: MinifigOutfit;
}

/** A head without a face on it, for painting one on. */
const BLANK = '3626c';
const plain = (torso: number, legs: number, rest: Partial<MinifigOutfit> = {}): MinifigOutfit => ({
  ...CLASSIC_OUTFIT,
  torso,
  arms: torso,
  hips: legs,
  legs,
  ...rest,
});

export const OUTFITS: readonly Outfit[] = [
  {
    id: 'palms',
    name: 'Vacation Mode',
    detail: 'Palms, denim, and a proper beard',
    price: 0,
    line: 'Out of office. Back whenever the sun goes down.',
    look: plain(323, 73, {
      head: BLANK,
      paint: {
        head: print.BEARDED,
        torso: print.PALM_SHIRT,
        arms: print.TATTOOED,
        legs: print.JEANS,
      },
    }),
  },
  {
    id: 'classic',
    name: 'Out of the Box',
    detail: 'Red shirt, blue trousers',
    price: 0,
    line: 'Factory settings.',
    look: CLASSIC_OUTFIT,
  },
  {
    id: 'vest',
    name: 'Barefoot in the Tower',
    detail: 'One vest, no shoes, bad evening',
    price: 350,
    line: 'You only came for the office party. Mind the bricks on the floor.',
    look: plain(15, 72, {
      head: BLANK,
      headgear: { part: '21268', color: 308 },
      paint: {
        head: print.SMUDGED,
        torso: print.VEST,
        arms: {
          id: 'bare',
          draw: (pen) => {
            pen.fillStyle = print.SKIN;
            pen.fillRect(0, 0, 100, 100);
          },
        },
        legs: print.BAREFOOT,
      },
    }),
  },
  {
    id: 'santa',
    name: 'Seasonal Worker',
    detail: 'Works one night a year',
    price: 400,
    line: 'He knows who left bricks on the stairs.',
    look: plain(4, 4, {
      head: BLANK,
      headgear: { part: '10164p01', color: 15 },
      extras: [{ part: '93223', color: 15, on: 'torso' }],
      paint: {
        head: print.JOLLY,
        torso: print.SANTA,
        arms: print.SANTA_ARMS,
        legs: print.BOOTS('santa-boots', '#c2181f', '#15120f', '#f8f6f0'),
      },
    }),
  },
  {
    id: 'agent',
    name: 'Double-O Stud',
    detail: 'Licence to click',
    price: 900,
    line: 'Bricks. Two by four bricks. Snapped, not stirred.',
    look: plain(0, 0, {
      head: BLANK,
      headgear: { part: '15500', color: 308 },
      paint: { head: print.SMOOTH, torso: print.TUXEDO },
    }),
  },
  {
    id: 'spider',
    name: 'Itsy Bitsy',
    detail: 'Climbs up the water spout',
    price: 750,
    line: 'With great clutch power comes great responsibility.',
    look: plain(4, 1, {
      head: BLANK,
      skin: 4,
      paint: {
        head: print.WEBBED_HEAD,
        torso: print.WEBBED,
        arms: print.WEBBED_ARMS,
        legs: print.WEBBED_LEGS,
      },
    }),
  },
  {
    id: 'knight',
    name: 'Sir Render',
    detail: 'Never has, never will',
    price: 800,
    line: 'It takes twenty minutes to get to the bathroom in this.',
    look: plain(71, 72, {
      headgear: { part: '89520', color: 80 },
      paint: {
        torso: print.TABARD,
        arms: print.MAIL,
        legs: print.BOOTS('greaves', '#8c9299', '#6c727a', '#4a3420'),
      },
    }),
  },
  {
    id: 'king',
    name: 'His Royal Plateness',
    detail: 'Crown, cape, opinions',
    price: 2500,
    line: 'You may kneel. Oh, right. You cannot.',
    look: plain(320, 320, {
      head: BLANK,
      headgear: { part: '71015', color: 297 },
      extras: [
        { part: '15501', color: 70, on: 'torso' },
        { part: '50231c01', color: 4, on: 'torso' },
      ],
      paint: {
        head: print.ROYAL,
        torso: print.ERMINE,
        legs: print.BOOTS('royal-boots', '#f6f2e6', '#7a1026', '#e0b03a'),
      },
    }),
  },
  {
    id: 'grin',
    name: 'Somebody Stop Him',
    detail: 'Yellow suit, green face, all teeth',
    price: 1200,
    line: 'It came with a small wooden box and no returns policy.',
    look: plain(14, 14, {
      head: BLANK,
      skin: 10,
      headgear: { part: '61506', color: 14 },
      paint: {
        head: print.GREEN_GRIN,
        torso: print.ZOOT,
        legs: print.BOOTS('spats', '#f3d51f', '#f3d51f'),
      },
    }),
  },
  {
    id: 'banana',
    name: 'Second Banana',
    detail: 'Potassium, mostly',
    price: 300,
    line: 'A-peeling, from some angles.',
    look: plain(14, 14, { headgear: { part: '25977p01', color: 14 } }),
  },
  {
    id: 'chicken',
    name: 'Poultry in Motion',
    detail: 'To get to the other side',
    price: 300,
    line: 'Everybody will ask. Nobody will like the answer.',
    look: plain(15, 25, { headgear: { part: '11262p01', color: 15 } }),
  },
  {
    id: 'shark',
    name: 'Loan Shark',
    detail: 'Five per cent a day',
    price: 450,
    line: 'You are going to need a smaller bank.',
    look: plain(72, 72, { headgear: { part: '24076p01', color: 72 } }),
  },
];

/** What everybody starts out with, the first of them on. */
const OWN = OUTFITS.filter(({ price }) => price === 0).map(({ id }) => id);
const USUAL = OUTFITS[0]!;

export const outfitById = (id: string) => OUTFITS.find((outfit) => outfit.id === id) ?? null;

/** What a go at the shuffle costs. */
export const SHUFFLE = 25;

const HEADS = [
  '3626cp01',
  '3626bp02',
  '3626bp03',
  '3626bp04',
  '3626bp05',
  '3626bp08',
  '3626bp09',
] as const;
const FACES = [
  print.BEARDED,
  print.SMUDGED,
  print.SMOOTH,
  print.JOLLY,
  print.ROYAL,
  print.GREEN_GRIN,
  print.WEBBED_HEAD,
] as const;
const HATS = ['3901', '92081', '40233', '62810', '62696', '3625', '85974', '92083', '87990', '3624', '3878', '3833', '3629', '86035', '90541', '10164p01', '15500', '21268', '71015', '89520', '61506', '25977p01', '11262p01', '24076p01'] as const; // prettier-ignore
const HAIR = [0, 70, 308, 19, 14, 484, 25, 71] as const;
const CLOTH = [1, 2, 4, 5, 14, 15, 0, 25, 27, 72, 85, 320, 322, 378, 484] as const;
const SHIRTS = [
  print.PALM_SHIRT,
  print.WEBBED,
  print.VEST,
  print.TUXEDO,
  print.SANTA,
  print.TABARD,
  print.ERMINE,
  print.ZOOT,
  print.BANDED,
  print.HOODIE,
] as const;
const SLEEVES = [print.TATTOOED, print.WEBBED_ARMS, print.SANTA_ARMS, print.MAIL] as const;
const TROUSERS = [print.JEANS, print.BAREFOOT, print.WEBBED_LEGS] as const;

/** Whatever comes out of the drawer in the dark: the same number is the same mess every time. */
export function shuffled(number: number): MinifigOutfit {
  let seed = (Math.abs(Math.floor(number)) % 2147483646) + 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  next();
  const pick = <T>(from: readonly T[]) => from[Math.floor(next() * from.length)]!;
  const maybe = <T>(chance: number, from: readonly T[]) =>
    next() < chance ? pick(from) : undefined;
  const face = maybe(0.45, FACES);
  const [torso, legs] = [pick(CLOTH), pick(CLOTH)];
  const hat = maybe(0.88, HATS);
  const paint = {
    head: face,
    torso: maybe(0.65, SHIRTS),
    arms: maybe(0.35, SLEEVES),
    legs: maybe(0.45, TROUSERS),
  };
  return {
    head: face ? BLANK : pick(HEADS),
    skin: 14,
    torso,
    arms: next() < 0.6 ? torso : pick(CLOTH),
    hips: legs,
    legs,
    ...(hat ? { headgear: { part: hat, color: pick(HAIR) } } : {}),
    ...(next() < 0.18
      ? { extras: [{ part: '50231c01', color: pick(CLOTH), on: 'torso' as const }] }
      : {}),
    paint: Object.fromEntries(Object.entries(paint).filter(([, print]) => print)),
  };
}

/** What a player wears and has to wear: an outfit by its ID, or `mix:` and the number it was dealt by. */
export interface Closet {
  wears: string;
  owned: ReadonlySet<string>;
}
export const lookOf = (wears: string): MinifigOutfit =>
  wears.startsWith('mix:')
    ? shuffled(Number(wears.slice(4)))
    : (outfitById(wears)?.look ?? USUAL.look);
export const nameOf = (wears: string) =>
  wears.startsWith('mix:')
    ? `Random Reassembly no. ${wears.slice(4)}`
    : (outfitById(wears)?.name ?? USUAL.name);

/** Reads what a save game kept, whatever may have become of it. */
export function readCloset(value: unknown): Closet {
  const kept = (value ?? {}) as { wears?: unknown; owned?: unknown };
  const sound = (id: unknown): id is string =>
    typeof id === 'string' && (outfitById(id) !== null || /^mix:\d{1,9}$/.test(id));
  const had = Array.isArray(kept.owned) ? kept.owned.filter(sound) : [];
  const owned = new Set([...OWN, ...had]);
  // Whoever only ever had the red shirt never chose it: it was all there was at the time.
  const chose = had.length !== 1 || had[0] !== 'classic';
  return {
    owned,
    wears: chose && sound(kept.wears) && owned.has(kept.wears) ? kept.wears : USUAL.id,
  };
}
