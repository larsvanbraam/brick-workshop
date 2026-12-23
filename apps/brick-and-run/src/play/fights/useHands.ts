import { useCallback, useMemo } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { jolt, rumble } from '@brick-workshop/game/feel.ts';
import { CLASSIC_OUTFIT } from '@brick-workshop/walk/minifig';
import { BREASTPLATE, PLATE, needsArmor } from './armor.ts';
import { ARMOR } from './health.ts';
import type { City } from '../city/city.tsx';
import { crack } from './impact.ts';
import { LOST_BRICKS } from '../jobs/jobs.ts';
import { FISTS, pickUp, ready } from './weapons.ts';
import type { Carried, Weapon } from './weapons.ts';
import type { Run, Now } from '../core/useRun.ts';

const LOST_BRICK_PAY = 25;

/** What the player carries: weapons picked up, used and put away, and lost bricks trodden on. */
export function useHands(run: Run, cityRef: { current: City }) {
  const { armored, wear, probe, setFound, setCarried, setHeld, weapon, live, earn, show } = run;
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
  const outfit = useMemo(
    () =>
      weapon.parts.length || armored
        ? {
            ...CLASSIC_OUTFIT,
            ...(weapon.parts.length ? { held: weapon.parts } : {}),
            ...(armored ? { armor: BREASTPLATE } : {}),
          }
        : undefined,
    [weapon, armored],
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

  return { carry, useShot, find, outfit, tread };
}
export type Hands = ReturnType<typeof useHands>;
