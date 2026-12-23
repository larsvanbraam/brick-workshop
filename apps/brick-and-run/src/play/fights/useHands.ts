import { useCallback, useMemo } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { jolt, rumble } from '@brick-workshop/game/feel.ts';
import { BREASTPLATE, PLATE, needsArmor } from './armor.ts';
import { ARMOR } from './health.ts';
import { WEAR, offersAt, venueById } from '../trade/trade.ts';
import { lookOf } from '../wardrobe/outfits.ts';
import type { City } from '../city/city.tsx';
import { crack } from './impact.ts';
import { LOST_BRICKS } from '../jobs/jobs.ts';
import { FISTS, pickUp, ready } from './weapons.ts';
import type { Carried, Weapon } from './weapons.ts';
import type { Run, Now } from '../core/useRun.ts';

const LOST_BRICK_PAY = 25;
const NO_TILLS: ReadonlyMap<string, number> = new Map();

/** What the player carries: weapons picked up, used and put away, and lost bricks trodden on. */
export function useHands(run: Run, cityRef: { current: City }) {
  const { armored, wear, probe, setFound, setCarried, setHeld, weapon, live, earn, show } = run;
  const { closet, counter, studs, carried, owned } = run;
  const carry = useCallback(
    (next: Carried, hold?: string) => {
      live.current.carried = next;
      setCarried(next);
      // An empty one goes back in the pocket.
      const id = hold ?? live.current.held;
      const still = ready(next).some((each) => each.id === id) ? id : FISTS.id;
      live.current.held = still;
      setHeld(still);
    },
    [live, setCarried, setHeld],
  );
  const useShot = (used: Weapon) => {
    const left = live.current.carried.get(used.id) ?? 0;
    if (used.ammo) carry(new Map(live.current.carried).set(used.id, left - 1));
    if (used.kind === 'shoot') {
      const heavy = used.blast === true || used.harm > 0.5;
      crack(heavy);
      jolt(heavy ? 0.3 : 0.1, false);
      rumble(heavy ? 0.8 : 0.35, heavy ? 160 : 70);
    } else chime('pick');
    const walker = probe.current?.walker;
    if (walker && used.kind === 'shoot') cityRef.current.frighten(walker, 28);
  };
  const find = (lying: Weapon) => {
    if (lying === PLATE) {
      if (!needsArmor(live.current.armor)) return false;
      wear(ARMOR);
      chime('all');
      show({
        title: PLATE.name,
        text: 'A third of a brick thick. It will have to do.',
        tone: 'good',
      });
      return true;
    }
    const { carried: now } = live.current;
    const next = pickUp(now, lying);
    if (!next) return false;
    const first = !now.has(lying.id);
    carry(next, first ? lying.id : undefined);
    chime(first ? 'all' : 'pick');
    if (first)
      show({
        title: lying.name,
        text:
          lying.legend ??
          `${lying.rarity[0]!.toUpperCase()}${lying.rarity.slice(1)}. Somebody is going to miss this.`,
        tone: 'good',
      });
    return true;
  };
  /** What is picked at the counter is tried on, for as long as it is. */
  const venue = counter && venueById(counter.id);
  const picked = venue
    ? offersAt(venue, { studs, carried, owned, closet, armor: 0, tills: NO_TILLS })[counter.index]
        ?.id
    : undefined;
  const tried = picked?.startsWith(WEAR) ? picked.slice(WEAR.length) : null;
  const looking = tried !== null || venue?.kind === 'clothes';
  const look = tried ?? closet.wears;
  const outfit = useMemo(
    () => ({
      ...lookOf(look),
      // Hands empty to be looked at, and nothing over it.
      ...(weapon.parts.length && !looking ? { held: weapon.parts } : {}),
      ...(armored && !looking ? { armor: BREASTPLATE } : {}),
    }),
    [weapon, armored, look, looking],
  );
  /** Lost bricks are found on foot, by foot. */
  const tread = (now: Now) => {
    const { at, vehicle } = now;
    const state = live.current;
    if (!vehicle)
      LOST_BRICKS.forEach((spot, index) => {
        if (state.found.has(index) || Math.hypot(spot.x - at.x, spot.z - at.z) > 1.6) return;
        state.found = new Set(state.found).add(index);
        setFound(state.found);
        earn(LOST_BRICK_PAY);
        chime('pick');
        show({
          title: 'OUCH!',
          text: `You found a lost brick with your foot. ${state.found.size} of ${LOST_BRICKS.length}.`,
          tone: 'good',
        });
      });
  };

  return { carry, useShot, find, outfit, looking, tread };
}
export type Hands = ReturnType<typeof useHands>;
