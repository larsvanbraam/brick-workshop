import { useCallback, useEffect, useRef } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { LAYER, toScene } from '@brick-workshop/game/frame.ts';
import { isPaintable } from '@brick-workshop/vehicles/models';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import { CITY_LAYER, PAINT_SHOPS } from '../../world/map/map.ts';
import { BLUEPRINTS } from '../building/build.ts';
import { PLATE } from '../fights/armor.ts';
import { ARMOR, whole } from '../fights/health.ts';
import { calm, heatLevel } from '../police/heat.ts';
import { nameOf, outfitById } from '../wardrobe/outfits.ts';
import { VENUES, WEAR, fitsGarage, offersAt, trade, venueAt, venueById } from './trade.ts';
import type { GaragedCar, Venue } from './trade.ts';
import { cycle, pickUp, ready, weaponById } from '../fights/weapons.ts';
import type { Building } from '../building/useBuilding.ts';
import type { Hands } from '../fights/useHands.ts';
import type { Metro } from '../metro/useMetro.ts';
import type { Run, Now } from '../core/useRun.ts';

const RESPRAY = 100;

const PAINTS = [1, 2, 4, 5, 15, 27, 29, 226, 272, 320, 323, 378];

/** Where studs go: counters and tills, houses with a drive, and paint shops. */
export function useTrade(run: Run, { carry }: Hands, { drawUp }: Building, { travel }: Metro) {
  const { dress, wear, host, frame, vehicles, setOwned, damage, live, pilots, earn, show, turnTo } =
    run;
  const purse = () => {
    const { studs: money, carried: now, owned: mine, tills, armor, closet } = live.current;
    return { studs: money, carried: now, owned: mine, tills, armor, closet };
  };
  /** Takes up the offer picked at the counter. */
  const accept = () => {
    const state = live.current;
    const venue = state.counter && venueById(state.counter.id);
    const offer = venue && offersAt(venue, purse())[state.counter!.index];
    if (!venue || !offer) return;
    if (offer.no) {
      chime('place');
      return;
    }
    if (offer.id === PLATE.id) {
      earn(-offer.price);
      wear(ARMOR);
      return chime('all');
    }
    if (venue.kind === 'shop') {
      const bought = weaponById(offer.id)!;
      const next = pickUp(state.carried, bought);
      if (!next) return;
      earn(-offer.price);
      carry(next, bought.id);
      chime('pick');
      return;
    }
    if (offer.id === 'shuffle' || offer.id.startsWith(WEAR)) {
      const { owned: mine } = state.closet;
      const mixed = offer.id === 'shuffle';
      const wears = mixed
        ? `mix:${1 + Math.floor(Math.random() * 99999)}`
        : offer.id.slice(WEAR.length);
      const first = !mine.has(wears);
      // One handful out of the drawer at a time.
      const kept = mixed ? [...mine].filter((id) => !id.startsWith('mix:')) : [...mine];
      earn(-offer.price);
      dress({ wears, owned: new Set([...kept, wears]) });
      chime(first ? 'all' : 'pick');
      if (first)
        show({
          title: nameOf(wears),
          text: outfitById(wears)?.line ?? 'Nobody else will ever turn up in the same thing.',
          tone: 'good',
        });
      return;
    }
    if (venue.kind === 'metro') {
      if (offer.id === 'up' || offer.id === 'down')
        return travel(venue.stop!, offer.id === 'up' ? 'street' : 'platform');
      if (heatLevel(state.heat))
        return show({
          title: 'Not now',
          text: 'The Separators are holding the doors.',
          tone: 'bad',
        });
      earn(-offer.price);
      chime('start');
      return travel(Number(offer.id.slice(4)), 'street');
    }
    if (offer.id === 'buy') {
      earn(-offer.price);
      state.owned = new Set(state.owned).add(venue.id);
      setOwned(state.owned);
      turnTo({ id: venue.id, index: 0 });
      chime('done');
      show({
        title: `${venue.name} is yours`,
        text:
          venue.kind === 'house'
            ? 'Mind the floor. Leave a car on the drive and it will be there tomorrow.'
            : 'The till fills while you are out. Come and empty it now and then.',
        tone: 'good',
      });
    } else if (offer.id === 'collect') {
      const taken = Math.floor(state.tills.get(venue.id) ?? 0);
      state.tills = new Map(state.tills).set(venue.id, 0);
      earn(taken);
      chime('all');
      show({ title: `${taken} studs`, text: 'Honest money, more or less.', tone: 'good' });
    } else {
      if (heatLevel(state.heat)) {
        show({ title: 'Not now', text: 'Nobody sleeps through that siren.', tone: 'bad' });
        return;
      }
      host.clock.set(offer.id === 'morning' ? 0.3 : 0.77);
      state.health = whole();
      chime('start');
      show({
        title: 'Slept like a brick',
        text: 'All your pieces are where you left them.',
        tone: 'good',
      });
    }
  };
  // A save game keeps where each vehicle stands, but not what is in a garage: that is told here.
  useEffect(() => {
    for (const [house, { kind, paint }] of Object.entries(live.current.garages)) {
      const mine = vehicles.find(({ id }) => id === house.replace('house', 'kept'));
      if (!mine) continue;
      mine.kind = kind;
      if (paint === undefined) delete mine.paint;
      else mine.paint = paint;
    }
  }, [vehicles, live]);
  /** Puts a house's car on its drive. */
  const garage = useCallback(
    (house: Venue, car: GaragedCar) => {
      const mine = vehicles.find(({ id }) => id === house.id.replace('house', 'kept'));
      if (!mine || !house.garage) return;
      mine.kind = car.kind;
      if (car.paint === undefined) delete mine.paint;
      else mine.paint = car.paint;
      pilots.park(mine, house.garage);
      damage.mend(mine.id);
    },
    [vehicles, pilots, damage],
  );
  /** Another offer, blueprint or weapon, whichever is being picked from. */
  const choose = (pick: { by: number } | { at: number }) => {
    const drawn = live.current.drawing;
    if (drawn !== null && !live.current.counter) {
      const { length } = BLUEPRINTS;
      const next = 'by' in pick ? (drawn + pick.by + length) % length : pick.at;
      if (next < length) drawUp(next);
      return;
    }
    const at = live.current.counter;
    const venue = at && venueById(at.id);
    if (venue) {
      const { length } = offersAt(venue, purse());
      const index = 'by' in pick ? (at.index + pick.by + length) % length : pick.at;
      if (index < length) turnTo({ id: venue.id, index });
      return;
    }
    const { carried: now, held: id } = live.current;
    const next = 'by' in pick ? cycle(now, id, pick.by) : ready(now)[pick.at]?.id;
    if (next && next !== id) carry(now, next);
  };
  /** Tills fill, and the marker stood in opens its counter. */
  const step = (now: Now) => {
    const { at, vehicle, speed, delta } = now;
    const state = live.current;
    state.tills = trade(state.tills, state.owned, delta);
    const venue = vehicle ? null : venueAt(at.x, at.z);
    if (venue?.id !== state.counter?.id) turnTo(venue && { id: venue.id, index: 0 });
    for (const house of VENUES) {
      const { garage: drive } = house;
      if (!drive || !state.owned.has(house.id)) continue;
      const mine = vehicles.find(({ id }) => id === house.id.replace('house', 'kept'))!;
      const car = state.garages[house.id];
      // Off the map still, on loading or after every vehicle was sent back to its spot.
      if (car && !mine.driven && mine.x < -400) garage(house, car);
      if (!vehicle || Math.abs(speed) > 1.5 || Math.hypot(drive.x - at.x, drive.z - at.z) > 5)
        continue;
      if (vehicle === mine) {
        if (damage.level(mine.id)) damage.mend(mine.id);
        continue;
      }
      if (!fitsGarage(vehicle.kind) || heatLevel(state.heat)) continue;
      const { kind, paint } = vehicle;
      state.garages = {
        ...state.garages,
        [house.id]: { kind, ...(paint === undefined ? {} : { paint }) },
      };
      const door = toScene(house, frame);
      host.moveTo(door.x, CITY_LAYER * LAYER + 0.5, door.z);
      pilots.wreck(vehicle);
      garage(house, state.garages[house.id]!);
      chime('all');
      show({
        title: 'Yours now',
        text: 'Finders, keepers. It will be here when you come back.',
        tone: 'good',
      });
      break;
    }
  };
  const resprayed = useRef<string | null>(null);
  /** Says once a visit why the shop does nothing. */
  const refused = useRef(false);
  const refuse = (text: string) => {
    if (refused.current) return;
    refused.current = true;
    show({ title: "Spray It Don't Say It", text, tone: 'bad' });
  };
  /**
   * Paint shops: roll in on anything with wheels, stop, and come out whole, in another colour where there
   * is bodywork to paint. `near` is how far off the Separators are.
   */
  const spray = (now: Now, near: number) => {
    const { at, vehicle, speed } = now;
    const state = live.current;
    if (Math.abs(speed) > 5) {
      resprayed.current = null;
      refused.current = false;
    }
    if (!vehicle || Math.abs(speed) >= 2 || VEHICLES[vehicle.kind].handling !== 'ground') return;
    if (resprayed.current === vehicle.id) return;
    const shop = PAINT_SHOPS.findIndex(
      ({ square: { x0, x1, z0, z1 } }) => at.x > x0 && at.x < x1 && at.z > z0 && at.z < z1,
    );
    if (shop < 0) return;
    const paints = isPaintable(vehicle.kind);
    const wanted = heatLevel(state.heat) > 0;
    // Nobody pays for a scratch.
    const hurt = damage.level(vehicle.id) >= 0.1;
    // Another colour throws them off; without one there is only the damage to see to.
    if (!hurt && !(wanted && paints)) return;
    const cost = state.owned.has(`paint${shop}`) ? 0 : RESPRAY;
    if (near < 22) return refuse('Not with them watching. Lose the Separators first.');
    if (state.studs < cost) return refuse(`${cost} studs, up front. Bricks do not grow on trees.`);
    resprayed.current = vehicle.id;
    earn(-cost);
    damage.mend(vehicle.id);
    if (paints) {
      const others = PAINTS.filter((paint) => paint !== vehicle.paint);
      vehicle.paint = others[Math.floor(Math.random() * others.length)]!;
      state.heat = calm();
      pilots.callOff();
    }
    chime('all');
    show({
      title: "Spray It Don't Say It",
      text: `${hurt ? 'Every piece back on' : 'Good as new'}${paints ? ', in a new colour' : ''}. ${cost ? `${cost} studs` : 'On the house'}, no questions.`,
      tone: 'good',
    });
  };

  return { accept, choose, step, spray };
}
export type Trade = ReturnType<typeof useTrade>;
