import type { VehicleKind } from '@brick-workshop/vehicles/vehicle';
import { STOPS } from '../../world/metro/under.ts';
import { TICKET, street } from '../metro/metro.ts';
import {
  HOUSE_YARDS,
  METRO_STOPS,
  PAINT_SHOPS,
  SHOP_YARDS,
  TAILOR_YARDS,
} from '../../world/map/map.ts';
import { ESTATE } from '../../world/places/estate.ts';
import type { Square } from '../../world/map/map.ts';
import { PLATE, armorPrice, needsArmor } from '../fights/armor.ts';
import { OUTFITS, SHUFFLE, nameOf, readCloset } from '../wardrobe/outfits.ts';
import type { Closet } from '../wardrobe/outfits.ts';
import { FISTS, WEAPONS, pickUp } from '../fights/weapons.ts';
import type { Carried, Weapon } from '../fights/weapons.ts';

/**
 * What studs are for: weapons over the counter, houses to come home to and businesses that pay. Each
 * is a marker to stand in, with one or more things on offer.
 */

export interface Venue {
  id: string;
  kind: 'shop' | 'clothes' | 'house' | 'business' | 'metro';
  name: string;
  icon: string;
  /** Where its marker is, in world studs. */
  x: number;
  z: number;
  price: number;
  /** A house: where its car stands. */
  garage?: { x: number; z: number };
  /** A business: studs it makes in a minute of play, and its forecourt. */
  pays?: number;
  square?: Square;
  /** The metro: which stop, and whether this is on its platform rather than in the street. */
  stop?: number;
  below?: boolean;
}

/** Minutes' takings a till holds before it is full. */
export const TILL_MINUTES = 12;

const HOUSES = [
  { name: 'The Shoebox', price: 400 },
  { name: 'Loft and Found', price: 1500 },
  { name: 'The Sandy Baseplate', price: 3500 },
] as const;
const PAYS = [40, 55, 75] as const;
const ASKING = [1000, 1400, 2000] as const;

export const VENUES: readonly Venue[] = [
  ...SHOP_YARDS.map((yard, i): Venue => ({
    id: `shop${i}`,
    kind: 'shop',
    name: 'Arms and Legs',
    icon: '🔨',
    x: yard.x0 + 9,
    z: yard.z1 - 5,
    price: 0,
  })),
  ...TAILOR_YARDS.map((yard, i): Venue => ({
    id: `tailor${i}`,
    kind: 'clothes',
    name: 'Suit Yourself',
    icon: '👔',
    x: yard.x0 + 10,
    z: yard.z1 - 5,
    price: 0,
  })),
  ...HOUSE_YARDS.map((yard, i): Venue => ({
    id: `house${i}`,
    kind: 'house',
    ...HOUSES[i]!,
    icon: '🏠',
    x: yard.x0 + 6,
    z: yard.z0 + 16,
    garage: { x: yard.x0 + 24, z: yard.z0 + 17 },
  })),
  {
    id: `house${HOUSE_YARDS.length}`,
    kind: 'house',
    name: 'Bricksby Manor',
    price: 25000,
    icon: '🏰',
    x: ESTATE.middle,
    z: ESTATE.front.z0 + 7,
    garage: { x: ESTATE.middle + 24, z: ESTATE.front.z0 + 7 },
  },
  ...METRO_STOPS.flatMap(({ name, square }, stop): Venue[] => {
    const metro = { kind: 'metro', name: `Metro: ${name}`, icon: '🚇', price: 0, stop } as const;
    const { x, z, out } = STOPS[stop]!;
    return [
      { ...metro, id: `metro${stop}`, ...street(square) },
      { ...metro, id: `under${stop}`, x: x + 9, z: z + out * 14, below: true },
    ];
  }),
  ...PAINT_SHOPS.map(({ name, square }, i): Venue => ({
    id: `paint${i}`,
    kind: 'business',
    name,
    icon: '🎨',
    x: square.x0 + 3,
    z: square.z0 + 3,
    price: ASKING[i]!,
    pays: PAYS[i]!,
    square,
  })),
];

export const venueById = (id: string) => VENUES.find((venue) => venue.id === id) ?? null;

/** How near its middle counts as standing in a marker. */
export const MARKER = 2.6;
export const venueAt = (x: number, z: number) =>
  VENUES.find((venue) => Math.hypot(venue.x - x, venue.z - z) < MARKER) ?? null;

const PRICES: Readonly<Record<string, number>> = {
  banana: 25,
  pan: 40,
  hammer: 80,
  sword: 80,
  revolver: 150,
  axe: 250,
  double: 300,
  boomerang: 300,
  dynamite: 500,
  stutter: 900,
  greatsword: 900,
};
/** The legendary two are not for sale: they are for finding. */
export const STOCK: readonly Weapon[] = WEAPONS.filter(
  (weapon) => weapon !== FISTS && weapon.rarity !== 'legendary',
).sort((a, b) => PRICES[a.id]! - PRICES[b.id]!);

/** What another load costs of one already carried, against the first. */
const REFILL = 0.4;
export const priceOf = (weapon: Weapon, carried: Carried) =>
  Math.round((PRICES[weapon.id]! * (carried.has(weapon.id) ? REFILL : 1)) / 5) * 5;

export interface Purse {
  studs: number;
  carried: Carried;
  owned: ReadonlySet<string>;
  /** How much of their armor is left, 0 when they wear none. */
  armor: number;
  /** What is in their wardrobe, and on them. */
  closet?: Closet;
  /** Studs waiting in each business's till. */
  tills: ReadonlyMap<string, number>;
}

export interface Offer {
  id: string;
  name: string;
  detail: string;
  price: number;
  /** Why it cannot be had, if it cannot. */
  no?: string;
  /** Worth saying that it costs nothing. */
  free?: boolean;
  /** There is no use for another, whatever it costs. */
  full?: boolean;
}

/** What an offer to put something on is called, before the outfit's own ID. */
export const WEAR = 'wear:';

/** Everything there is to wear, or what they have of it: that costs nothing any more. */
function wardrobe({ wears, owned }: Closet, all: boolean): Offer[] {
  const mixes = [...owned].filter((id) => id.startsWith('mix:'));
  return [
    ...OUTFITS.filter(({ id }) => all || owned.has(id)).map(({ id, name, detail, price }) => ({
      id: WEAR + id,
      name,
      detail,
      price: owned.has(id) ? 0 : price,
      ...(owned.has(id) ? { free: true } : {}),
    })),
    ...mixes.map((id) => ({
      id: WEAR + id,
      name: nameOf(id),
      detail: 'Yours, whatever it is',
      price: 0,
      free: true,
    })),
  ].map((offer) =>
    offer.id === WEAR + wears ? { ...offer, free: false, full: true, no: 'You have it on' } : offer,
  );
}

/** What is on offer at a marker, to somebody with this in their pockets. */
export function offersAt(venue: Venue, purse: Purse): Offer[] {
  const afford = (offer: Offer): Offer =>
    offer.no || purse.studs >= offer.price
      ? offer
      : { ...offer, no: `${offer.price - purse.studs} studs short` };
  if (venue.kind === 'shop') {
    const armor: Offer = {
      id: PLATE.id,
      name: purse.armor > 0 ? 'Fresh Plate Armor' : PLATE.name,
      detail: 'Takes the blows, until it breaks',
      price: armorPrice(purse.armor),
      ...(needsArmor(purse.armor) ? {} : { full: true, no: 'You are wearing it' }),
    };
    const weapons = STOCK.map((weapon) => {
      const again = purse.carried.has(weapon.id);
      const full = !pickUp(purse.carried, weapon);
      return afford({
        id: weapon.id,
        name: weapon.name,
        detail: weapon.ammo ? `${weapon.ammo.found} shots` : 'never runs out',
        price: priceOf(weapon, purse.carried),
        ...(full ? { full, no: weapon.ammo ? 'Your pockets are full' : 'You have one' } : {}),
        ...(again && !full ? { detail: `${weapon.ammo!.found} more shots` } : {}),
      });
    });
    return [afford(armor), ...weapons];
  }
  const closet = purse.closet ?? readCloset(null);
  if (venue.kind === 'clothes')
    return [
      afford({
        id: 'shuffle',
        name: 'Random Reassembly',
        detail: 'Whatever comes out of the drawer',
        price: SHUFFLE,
      }),
      ...wardrobe(closet, true).map(afford),
    ];
  if (venue.kind === 'metro')
    return [
      venue.below
        ? { id: 'up', name: 'Up to the street', detail: venue.name.slice(7), price: 0 }
        : {
            id: 'down',
            name: 'Drive the train yourself',
            detail: 'From the platform downstairs',
            price: 0,
            free: true,
          },
      // The next stop first, and so on round the loop.
      ...METRO_STOPS.map((_, i) => (venue.stop! + 1 + i) % METRO_STOPS.length)
        .filter((stop) => stop !== venue.stop)
        .map((stop, i) =>
          afford({
            id: `ride${stop}`,
            name: `Ticket to ${METRO_STOPS[stop]!.name}`,
            detail: i ? `${i + 1} stops` : 'Next stop',
            price: TICKET,
          }),
        ),
    ];
  if (!purse.owned.has(venue.id))
    return [
      afford({
        id: 'buy',
        name: `Buy ${venue.name}`,
        detail:
          venue.kind === 'house'
            ? 'A bed, and a garage that keeps a car'
            : `Makes ${venue.pays} studs a minute, and paints you for nothing`,
        price: venue.price,
      }),
    ];
  if (venue.kind === 'house')
    return [
      { id: 'morning', name: 'Sleep until morning', detail: 'Wakes you whole', price: 0 },
      { id: 'evening', name: 'Nap until dark', detail: 'Wakes you whole', price: 0 },
      ...wardrobe(closet, false),
    ];
  const till = Math.floor(purse.tills.get(venue.id) ?? 0);
  return [
    {
      id: 'collect',
      name: 'Empty the till',
      detail: `${till} studs in it`,
      price: 0,
      ...(till ? {} : { no: 'Nothing in it yet' }),
    },
  ];
}

/** The businesses' takings some seconds on. A full till takes no more, so it pays to drop by. */
export function trade(
  tills: ReadonlyMap<string, number>,
  owned: ReadonlySet<string>,
  seconds: number,
): Map<string, number> {
  const next = new Map(tills);
  for (const { id, pays } of VENUES)
    if (pays && owned.has(id))
      next.set(id, Math.min(pays * TILL_MINUTES, (next.get(id) ?? 0) + (pays * seconds) / 60));
  return next;
}

/** A car in a garage: enough of it to put it back. */
export interface GaragedCar {
  kind: VehicleKind;
  paint?: number;
}
const FITS: ReadonlySet<VehicleKind> = new Set([
  'car',
  'racecar',
  'supercar',
  'motorcycle',
  'bike',
]);
export const fitsGarage = (kind: VehicleKind) => FITS.has(kind);

export interface Estate {
  owned: string[];
  tills: Record<string, number>;
  garages: Record<string, GaragedCar>;
}

/** What a save game kept of all this, with anything that makes no sense left out. */
export function readEstate(value: unknown): Estate {
  const estate: Estate = { owned: [], tills: {}, garages: {} };
  if (typeof value !== 'object' || value === null) return estate;
  const { owned, tills, garages } = value as Partial<Record<keyof Estate, unknown>>;
  if (Array.isArray(owned))
    estate.owned = owned.filter(
      (id): id is string => typeof id === 'string' && !!venueById(id) && !id.startsWith('shop'),
    );
  for (const id of estate.owned) {
    const till = (tills as Record<string, unknown> | undefined)?.[id];
    if (typeof till === 'number' && till > 0) estate.tills[id] = till;
    const car = (garages as Record<string, Partial<GaragedCar>> | undefined)?.[id];
    if (car?.kind && fitsGarage(car.kind))
      estate.garages[id] = {
        kind: car.kind,
        ...(typeof car.paint === 'number' ? { paint: car.paint } : {}),
      };
  }
  return estate;
}
