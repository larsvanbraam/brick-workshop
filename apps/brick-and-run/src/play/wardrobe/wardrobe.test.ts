import { describe, expect, it } from 'vite-plus/test';
import { MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { VENUES, WEAR, offersAt } from '../trade/trade.ts';
import { OUTFITS, SHUFFLE, lookOf, nameOf, readCloset, shuffled } from './outfits.ts';

const partsOf = ({ head, headgear, extras = [], torsoPart }: MinifigOutfit) => [
  head,
  ...(headgear ? [headgear.part] : []),
  ...(torsoPart ? [torsoPart] : []),
  ...extras.map(({ part }) => part),
];
const shop = VENUES.find(({ kind }) => kind === 'clothes')!;
const house = VENUES.find(({ kind }) => kind === 'house')!;
const purse = (studs: number, closet = readCloset(null), owned = new Set<string>()) => ({
  studs,
  closet,
  owned,
  carried: new Map(),
  armor: 0,
  tills: new Map(),
});

describe('the wardrobe', () => {
  it('is made of parts the library ships, and has something to say about each', () => {
    for (const { name, line, look } of OUTFITS) {
      for (const part of partsOf(look)) expect(MINIFIG_PARTS, name).toContain(part);
      expect(line.length, name).toBeGreaterThan(10);
    }
    expect(new Set(OUTFITS.map(({ id }) => id)).size).toBe(OUTFITS.length);
  });

  it('shuffles to something sound every time, and the same for the same number', () => {
    const seen = new Set<string>();
    for (let number = 1; number <= 300; number++) {
      const look = shuffled(number);
      for (const part of partsOf(look)) expect(MINIFIG_PARTS, `${number}`).toContain(part);
      expect(shuffled(number)).toEqual(look);
      seen.add(JSON.stringify(look));
    }
    expect(seen.size).toBeGreaterThan(290);
  });

  it('sells everything once, and has it hang at home after that', () => {
    const offers = offersAt(shop, purse(1000));
    expect(offers[0]).toMatchObject({ id: 'shuffle', price: SHUFFLE });
    expect(offers).toHaveLength(OUTFITS.length + 1);
    expect(offers.find(({ id }) => id === `${WEAR}palms`)!.no).toBe('You have it on');
    expect(offers.find(({ id }) => id === `${WEAR}king`)!.no).toContain('short');
    const closet = readCloset({ wears: 'king', owned: ['king', 'mix:42'] });
    const later = offersAt(shop, purse(0, closet));
    expect(later.find(({ id }) => id === `${WEAR}classic`)).toMatchObject({ price: 0, free: true });
    expect(later.at(-1)).toMatchObject({ id: `${WEAR}mix:42`, free: true });
    const home = offersAt(house, purse(0, closet, new Set([house.id]))).map(({ id }) => id);
    expect(home.slice(0, 2)).toEqual(['morning', 'evening']);
    expect(home.slice(2)).toEqual([
      `${WEAR}palms`,
      `${WEAR}classic`,
      `${WEAR}king`,
      `${WEAR}mix:42`,
    ]);
  });

  it('reads what was saved, and nothing that was not', () => {
    expect(readCloset(undefined).wears).toBe('palms');
    expect(readCloset({ wears: 'king', owned: [] }).wears).toBe('palms');
    // From before the palms were what one started in; and somebody who did choose the red shirt.
    expect(readCloset({ wears: 'classic', owned: ['classic'] }).wears).toBe('palms');
    expect(readCloset({ wears: 'classic', owned: ['palms', 'classic'] }).wears).toBe('classic');
    const closet = readCloset({ wears: 'mix:7', owned: ['mix:7', 'mix:x', 'emperor', 3] });
    expect([...closet.owned]).toEqual(['palms', 'classic', 'mix:7']);
    expect(nameOf(closet.wears)).toContain('7');
    expect(lookOf(closet.wears)).toEqual(shuffled(7));
  });
});
