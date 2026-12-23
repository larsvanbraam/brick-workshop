import { describe, expect, it } from 'vite-plus/test';
import {
  STOCK,
  TILL_MINUTES,
  VENUES,
  offersAt,
  priceOf,
  readEstate,
  trade,
  venueAt,
  venueById,
} from './trade.ts';
import type { Purse } from './trade.ts';
import { pickUp, weaponById } from '../fights/weapons.ts';

const purse = (more: Partial<Purse> = {}): Purse => ({
  studs: 200,
  carried: new Map(),
  armor: 0,
  owned: new Set(),
  tills: new Map(),
  ...more,
});

describe('shops', () => {
  it('sells everything but what is for finding', () => {
    const ids = STOCK.map(({ id }) => id);
    expect(ids).toContain('stutter');
    expect(ids).not.toContain('rocket');
    expect(ids).not.toContain('separator');
    expect(ids).not.toContain('fists');
  });

  it('says why not, and charges less for more shots', () => {
    const shop = venueById('shop0')!;
    const offers = offersAt(shop, purse());
    expect(offers.find(({ id }) => id === 'revolver')!.no).toBeUndefined();
    expect(offers.find(({ id }) => id === 'stutter')!.no).toBe('700 studs short');
    const revolver = weaponById('revolver')!;
    const carried = pickUp(pickUp(new Map(), revolver)!, weaponById('pan')!)!;
    expect(priceOf(revolver, carried)).toBe(60);
    const again = offersAt(shop, purse({ carried }));
    expect(again.find(({ id }) => id === 'pan')!.no).toBe('You have one');
  });
});

describe('armor', () => {
  const [offer] = offersAt(venueById('shop0')!, purse());
  it('is the first thing over the counter, and cheaper to replace before it breaks', () => {
    expect(offer).toMatchObject({ id: 'armor', price: 200 });
    expect(offer!.no).toBeUndefined();
    const worn = offersAt(venueById('shop0')!, purse({ armor: 0.5 }))[0]!;
    expect(worn.price).toBe(100);
    expect(offersAt(venueById('shop0')!, purse({ armor: 1 }))[0]!.no).toBe('You are wearing it');
    expect(offersAt(venueById('shop0')!, purse({ studs: 40 }))[0]!.no).toBe('160 studs short');
  });
});

describe('houses and businesses', () => {
  it('are for sale until they are bought', () => {
    const house = venueById('house0')!;
    expect(offersAt(house, purse())[0]!.no).toBe('200 studs short');
    expect(offersAt(house, purse({ studs: 400 }))[0]!.no).toBeUndefined();
    expect(offersAt(house, purse({ owned: new Set(['house0']) })).map(({ id }) => id)).toEqual([
      'morning',
      'evening',
      // And what they have on.
      'wear:palms',
      'wear:classic',
    ]);
  });

  it('fill their tills while owned, up to the brim', () => {
    const owned = new Set(['paint0']);
    const tills = trade(new Map(), owned, 60);
    expect(tills.get('paint0')).toBeCloseTo(venueById('paint0')!.pays!);
    expect(tills.has('paint1')).toBe(false);
    expect(trade(tills, owned, 1e6).get('paint0')).toBe(venueById('paint0')!.pays! * TILL_MINUTES);
  });

  it('pay for themselves within the hour, no sooner than a quarter of one', () => {
    for (const { price, pays } of VENUES)
      if (pays) {
        expect(price / pays).toBeGreaterThan(15);
        expect(price / pays).toBeLessThan(60);
      }
  });

  it('come back from a save game, whatever is in it', () => {
    const estate = {
      owned: ['house1', 'paint0'],
      tills: { paint0: 33 },
      garages: { house1: { kind: 'racecar' as const, paint: 5 } },
    };
    expect(readEstate(JSON.parse(JSON.stringify(estate)))).toEqual(estate);
    expect(readEstate(null).owned).toEqual([]);
    expect(
      readEstate({ owned: ['moon', 'house0', 4], garages: { house0: { kind: 'train' } } }),
    ).toEqual({ owned: ['house0'], tills: {}, garages: {} });
  });
});

it('has a marker for each, found by standing in it', () => {
  for (const venue of VENUES) expect(venueAt(venue.x + 1, venue.z)).toBe(venue);
  expect(venueAt(0, 0)).toBeNull();
});
