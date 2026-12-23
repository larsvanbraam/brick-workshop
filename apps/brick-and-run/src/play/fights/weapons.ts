import type { HeldPart } from '@brick-workshop/walk/minifig';

/**
 * What the player can hit, shoot and throw things with. All of it is toy violence: people come
 * apart and put themselves back together, cars lose their grip and walls lose their bricks.
 */

export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

export interface Weapon {
  id: string;
  name: string;
  rarity: Rarity;
  /** Swung at arm's length, fired, or thrown. */
  kind: 'swing' | 'shoot' | 'throw';
  /** Its pieces as held, upright and pointing at -z, in LDraw units about the grip. */
  parts: readonly HeldPart[];
  /** Seconds between uses, and whether holding the button keeps it going. */
  every: number;
  auto?: boolean;
  /** Shots in one found, and the most that can be carried; without it never runs out. */
  ammo?: { found: number; most: number };
  /** Studs a swing reaches, or a shot flies before it is spent. */
  reach: number;
  /** Damage to a car, of 1, and the push it gets, in studs a second. */
  hurt: number;
  push: number;
  /** How much of a person one hit takes, of 1. */
  harm: number;
  /** How much of a wall's patience one hit takes: at 1 bricks fly, `breaks` studs either way. */
  wall: number;
  breaks: number;
  /** Shots: how many leave at once, how far they stray in radians, and their speed. */
  pellets?: number;
  stray?: number;
  speed?: number;
  /** Goes off with a bang where it lands. */
  blast?: boolean;
  /** Comes back. */
  returns?: boolean;
  /** What is said on finding it, for one with a story. */
  legend?: string;
}

const UPRIGHT = [1, 0, 0, 0, 1, 0, 0, 0, 1] as const;
/** Lays a piece down along the barrel: its top to the front. */
const ALONG = [1, 0, 0, 0, 0, -1, 0, 1, 0] as const;
/** Stands a piece up that lies along z: its front (-z) to the top. */
const STOOD = [1, 0, 0, 0, 0, 1, 0, -1, 0] as const;

const one = (part: string, color: number, at: HeldPart['at'] = [0, 0, 0]): readonly HeldPart[] => [
  { part, color, at, turn: UPRIGHT },
];

export const FISTS: Weapon = {
  id: 'fists',
  name: 'Bare Hands, Yellow',
  rarity: 'common',
  kind: 'swing',
  parts: [],
  every: 0.32,
  reach: 3,
  harm: 0.25,
  hurt: 0.03,
  push: 3,
  wall: 0.08,
  breaks: 0.8,
};

export const WEAPONS: readonly Weapon[] = [
  FISTS,
  {
    id: 'pan',
    name: 'Non-Stick Argument',
    rarity: 'common',
    kind: 'swing',
    // By the end of its handle, the pan up.
    parts: [{ part: '4529', color: 72, at: [0, -26, 0], turn: STOOD }],
    every: 0.45,
    reach: 3.8,
    harm: 0.4,
    hurt: 0.08,
    push: 8,
    wall: 0.2,
    breaks: 1,
  },
  {
    id: 'hammer',
    name: 'Percussive Maintenance',
    rarity: 'common',
    kind: 'swing',
    parts: one('604547', 71),
    every: 0.55,
    reach: 3.8,
    harm: 0.5,
    hurt: 0.14,
    push: 6,
    wall: 1,
    breaks: 1.4,
  },
  {
    id: 'sword',
    name: 'Letter Opener',
    rarity: 'common',
    kind: 'swing',
    parts: one('3847', 71),
    every: 0.38,
    reach: 4.4,
    harm: 0.5,
    hurt: 0.08,
    push: 4,
    wall: 0.3,
    breaks: 1,
  },
  {
    id: 'revolver',
    name: 'Six Stud Shooter',
    rarity: 'common',
    kind: 'shoot',
    parts: one('30132', 72),
    every: 0.4,
    ammo: { found: 18, most: 60 },
    reach: 80,
    speed: 95,
    stray: 0.01,
    harm: 0.5,
    hurt: 0.1,
    push: 3,
    wall: 0.34,
    breaks: 0.9,
  },
  {
    id: 'banana',
    name: 'Second Banana',
    rarity: 'common',
    kind: 'throw',
    parts: one('33085', 14),
    every: 0.6,
    ammo: { found: 4, most: 12 },
    reach: 60,
    speed: 30,
    harm: 0.1,
    hurt: 0.02,
    // Nobody keeps their grip on a banana.
    push: 18,
    wall: 0,
    breaks: 0,
  },
  {
    id: 'axe',
    name: 'Splitting Headache',
    rarity: 'uncommon',
    kind: 'swing',
    parts: one('3848', 71),
    every: 0.6,
    reach: 4.6,
    harm: 0.75,
    hurt: 0.22,
    push: 7,
    wall: 1,
    breaks: 1.8,
  },
  {
    id: 'double',
    name: 'Double Trouble',
    rarity: 'uncommon',
    kind: 'shoot',
    parts: one('95199', 0),
    every: 0.8,
    ammo: { found: 10, most: 30 },
    reach: 38,
    speed: 85,
    pellets: 7,
    stray: 0.07,
    harm: 0.25,
    hurt: 0.06,
    push: 4,
    wall: 0.2,
    breaks: 1.4,
  },
  {
    id: 'boomerang',
    name: 'Many Happy Returns',
    rarity: 'uncommon',
    kind: 'throw',
    parts: one('25892', 25),
    every: 1.5,
    reach: 70,
    speed: 38,
    harm: 0.4,
    hurt: 0.1,
    push: 6,
    wall: 0.4,
    breaks: 1,
    returns: true,
  },
  {
    id: 'dynamite',
    name: 'Fast-Acting Glue Remover',
    rarity: 'rare',
    kind: 'throw',
    parts: one('64728', 4),
    every: 1,
    ammo: { found: 3, most: 9 },
    reach: 60,
    speed: 26,
    harm: 0,
    hurt: 0,
    push: 0,
    wall: 0,
    breaks: 0,
    blast: true,
  },
  {
    id: 'stutter',
    name: 'The Stuttering Stud',
    rarity: 'rare',
    kind: 'shoot',
    parts: one('55707b', 0),
    every: 0.09,
    auto: true,
    ammo: { found: 120, most: 360 },
    reach: 80,
    speed: 100,
    stray: 0.028,
    harm: 0.2,
    hurt: 0.05,
    push: 2,
    wall: 0.12,
    breaks: 1.2,
  },
  {
    id: 'greatsword',
    name: 'Strongly Worded Letter Opener',
    rarity: 'rare',
    kind: 'swing',
    parts: one('59', 80),
    every: 0.7,
    reach: 6,
    harm: 1,
    hurt: 0.35,
    push: 12,
    wall: 1,
    breaks: 2.4,
  },
  {
    id: 'excalibrick',
    name: 'Excalibrick',
    rarity: 'legendary',
    kind: 'swing',
    // A blade of gold, and for a pommel the brick it is named after.
    parts: [
      { part: '59', color: 297, at: [0, 0, 0], turn: UPRIGHT },
      { part: '3005', color: 4, at: [0, 12, 0], turn: UPRIGHT },
    ],
    every: 0.45,
    reach: 7,
    harm: 1,
    hurt: 0.5,
    push: 16,
    wall: 1,
    breaks: 3.2,
    legend:
      'Whoso pulleth this brick from this brick is rightwise ruler of all Brickami. It was not even glued.',
  },
  {
    id: 'rocket',
    name: 'The Roof Raiser',
    rarity: 'legendary',
    kind: 'shoot',
    parts: [
      ...[-52, -28, -4].map((z, i): HeldPart => ({
        part: '3062b',
        color: i === 1 ? 15 : 288,
        at: [0, -10, z],
        turn: ALONG,
      })),
      { part: '4589', color: 4, at: [0, -10, -76], turn: ALONG },
      { part: '3062b', color: 72, at: [0, -4, 0], turn: UPRIGHT },
    ],
    every: 1.3,
    ammo: { found: 4, most: 12 },
    reach: 130,
    speed: 48,
    harm: 0,
    hurt: 0,
    push: 0,
    wall: 0,
    breaks: 0,
    blast: true,
  },
  {
    id: 'separator',
    name: 'The Great Separator',
    rarity: 'legendary',
    kind: 'swing',
    // Two storeys of orange plastic, by the end of its handle.
    parts: [{ part: '96874', color: 25, at: [0, -140, -8], turn: STOOD }],
    every: 0.9,
    reach: 8.5,
    harm: 1,
    hurt: 0.7,
    push: 22,
    wall: 1,
    breaks: 5,
  },
];

export const weaponById = (id: string) => WEAPONS.find((weapon) => weapon.id === id) ?? null;

/** What is carried: shots left by weapon, `Infinity` for one that never runs out. */
export type Carried = ReadonlyMap<string, number>;

/** Picks one up. Null when there is no use for another. */
export function pickUp(carried: Carried, weapon: Weapon): Carried | null {
  const now = carried.get(weapon.id);
  if (!weapon.ammo)
    return now === undefined ? new Map(carried).set(weapon.id, Number.POSITIVE_INFINITY) : null;
  if ((now ?? 0) >= weapon.ammo.most) return null;
  return new Map(carried).set(
    weapon.id,
    Math.min(weapon.ammo.most, (now ?? 0) + weapon.ammo.found),
  );
}

/** Every weapon there is, with all the shots it can hold: for trying them out. */
export const everything = (): Carried =>
  new Map(
    WEAPONS.filter((weapon) => weapon !== FISTS).map((weapon) => [
      weapon.id,
      weapon.ammo?.most ?? Number.POSITIVE_INFINITY,
    ]),
  );

/** What can be held now, in order: fists always, and whatever still has shots. */
export const ready = (carried: Carried) =>
  WEAPONS.filter((weapon) => weapon === FISTS || (carried.get(weapon.id) ?? 0) > 0);

/** The next one along, either way round. */
export function cycle(carried: Carried, held: string, by: number): string {
  const options = ready(carried);
  const at = options.findIndex(({ id }) => id === held);
  return options[(Math.max(0, at) + by + options.length) % options.length]!.id;
}

/** What a save game keeps: JSON has no infinity, so -1 stands for it. */
export const packWeapons = (carried: Carried) =>
  Object.fromEntries([...carried].map(([id, left]) => [id, Number.isFinite(left) ? left : -1]));

export function unpackWeapons(value: unknown): Carried {
  const carried = new Map<string, number>();
  if (typeof value !== 'object' || value === null) return carried;
  for (const [id, left] of Object.entries(value)) {
    const weapon = weaponById(id);
    if (!weapon || weapon === FISTS || typeof left !== 'number' || !Number.isFinite(left)) continue;
    if (!weapon.ammo) carried.set(id, Number.POSITIVE_INFINITY);
    else if (left > 0) carried.set(id, Math.min(weapon.ammo.most, Math.floor(left)));
  }
  return carried;
}
