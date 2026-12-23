import { useCallback, useEffect, useRef, useState } from 'react';
import { benchOn, burst, tone } from '@brick-workshop/audio/strike';
import { chime } from '@brick-workshop/game/chime.ts';
import { jolt, rumble } from '@brick-workshop/game/feel.ts';
import { LAYER, toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { SAFES, beforeDoor, safeById } from '../../world/places/safes.ts';
import type { Safe } from '../../world/places/safes.ts';
import { heatLevel } from '../police/heat.ts';
import type { Police } from '../police/usePolice.ts';
import type { City } from '../city/city.tsx';
import type { Now, Run } from '../core/useRun.ts';
import { Dial } from './dial.ts';

/**
 * Safes: quietly, by the dial, or loudly, with anything that goes bang. What is in a hidden one is the
 * player's there and then. What is in a vault is only theirs once they have got away with it.
 */

/** How near its door one has to stand, and how near a bang has to be, in studs. */
const [REACH, BLOWN] = [2.3, 9];
/** Milliseconds before a bank has put its money back, and how far off one has to be then. */
const [REFILLS, AWAY] = [8 * 60_000, 150];
/** Safes further off than this are not there to walk into. */
const SOLID = 120;

/** A notch going by: brighter where the pin gives. */
function click(near: number) {
  const on = benchOn('effects');
  if (!on) return;
  tone(on, {
    wave: 'triangle',
    from: 900 + near * 1300,
    to: 500 + near * 700,
    level: 0.05 + near * 0.13,
    length: 0.02 + near * 0.025,
  });
}
/** A pin, or a bolt, falling where it should; or not. */
function clunk(good: boolean) {
  const on = benchOn('effects');
  if (!on) return;
  tone(on, { from: good ? 210 : 120, to: good ? 90 : 70, level: 0.42, length: 0.12 });
  burst(on, { from: good ? 2600 : 700, to: good ? 1500 : 400, level: 0.2, length: 0.05 });
}

export function useHeists(run: Run, { trouble }: Police, cityRef: { current: City }) {
  const { frame, walk, weapon, blasts, rubble, live, earn, show, bag, cracked, setCracked } = run;
  /** The safe the player stands at, and whether they are at its dial. */
  const [at, setAt] = useState<{ id: string; cracking: boolean } | null>(null);
  const atRef = useRef(at);
  const stand = useCallback((next: { id: string; cracking: boolean } | null) => {
    const { current } = atRef;
    if (current?.id === next?.id && current?.cracking === next?.cracking) return;
    atRef.current = next;
    setAt(next);
  }, []);
  const dial = useRef(new Dial());
  /** When each vault was emptied. */
  const [robbed] = useState(() => new Map<string, number>());
  /** Banks where somebody has been at the vault. */
  const [angry, setAngry] = useState<ReadonlySet<number>>(() => new Set());
  const [heard] = useState(() => new WeakSet<object>());
  const [solid] = useState(() => new Set<string>());
  useEffect(
    () => () => {
      for (const id of solid) walk.removeGroup(id);
      solid.clear();
    },
    [solid, walk],
  );
  const isOpen = useCallback(
    (id: string) => robbed.has(id) || live.current.cracked.has(id),
    [robbed, live],
  );

  const open = (safe: Safe, blown: boolean) => {
    if (isOpen(safe.id)) return;
    stand(null);
    const door = beforeDoor(safe);
    const { x, z } = toScene(door, frame);
    const spill = { x, y: safe.layer * LAYER + 0.8, z };
    rubble.burst(spill, [14, 14, 297, 14, 297, 14, 14, 297, 14, 14], { x: 0, z: 0 }, 0.3);
    chime('all');
    // Dynamite is not a precision instrument.
    const amount = Math.round((safe.holds * (blown ? 0.7 : 1)) / 5) * 5;
    if (safe.bank === undefined) {
      const next = new Set(live.current.cracked).add(safe.id);
      live.current.cracked = next;
      setCracked(next);
      earn(amount);
      return show({ title: `${amount} studs`, text: safe.line, tone: 'good' });
    }
    robbed.set(safe.id, performance.now());
    bag(live.current.loot + amount);
    setAngry((now) => new Set(now).add(safe.bank!));
    // A vault has an alarm; a bang has been heard all over town.
    for (let i = 0; i < (blown ? 3 : 2); i++) trouble('job');
    chime('siren');
    cityRef.current.frighten(spill, 40, 1500);
    show({
      title: `${amount.toLocaleString()} studs in the bag`,
      text: blown
        ? 'Some of it is confetti now. Lose the Separators and the rest is yours.'
        : 'Not a scratch on it. Lose the Separators and it is yours.',
      tone: 'good',
    });
  };

  /** The button, at a safe: takes hold of the dial, and stops it. */
  const press = () => {
    const { current } = atRef;
    const safe = current && safeById(current.id);
    if (!safe) return;
    if (!current.cracking) {
      dial.current = new Dial();
      stand({ id: safe.id, cracking: true });
      if (safe.bank !== undefined && !angry.has(safe.bank)) {
        setAngry((now) => new Set(now).add(safe.bank!));
        show({
          title: 'Stud & Savings',
          text: '“Excuse me. Customers go on the other side of the counter.”',
          tone: 'bad',
        });
      }
      return;
    }
    const what = dial.current.press();
    clunk(what !== 'slipped');
    jolt(what === 'slipped' ? 0.12 : 0.05, false);
    rumble(what === 'slipped' ? 0.5 : 0.25, 80);
    if (what === 'open') open(safe, false);
  };

  const step = ({ at: here, vehicle, walker, delta }: Now) => {
    const now = performance.now();
    for (const [id, since] of robbed) {
      const { x, z } = safeById(id)!;
      if (now - since > REFILLS && Math.hypot(x - here.x, z - here.z) > AWAY) robbed.delete(id);
    }
    if (angry.size && !live.current.loot)
      for (const bank of angry) {
        const { x, z } = SAFES[bank]!;
        if (Math.hypot(x - here.x, z - here.z) < 70) continue;
        setAngry((all) => new Set([...all].filter((each) => each !== bank)));
      }
    let found: Safe | null = null;
    for (const safe of SAFES) {
      const far = Math.hypot(safe.x - here.x, safe.z - here.z);
      const near = far < SOLID;
      if (near !== solid.has(safe.id)) {
        if (near) {
          const { x, z } = toScene(safe, frame);
          const { wide, deep, high } = safe.size;
          const [w, d] = safe.face % 2 ? [deep, wide] : [wide, deep];
          const foot = safe.layer * LAYER;
          walk.setBoxes(safe.id, [
            {
              minX: x - w / 2,
              maxX: x + w / 2,
              minY: foot,
              maxY: foot + high,
              minZ: z - d / 2,
              maxZ: z + d / 2,
            },
          ]);
          solid.add(safe.id);
        } else {
          walk.removeGroup(safe.id);
          solid.delete(safe.id);
        }
      }
      if (far > 8 || vehicle || isOpen(safe.id)) continue;
      const door = beforeDoor(safe);
      if (
        Math.hypot(door.x - here.x, door.z - here.z) < REACH &&
        Math.abs(walker.y - safe.layer * LAYER) < 2
      )
        found = safe;
    }
    for (const blast of blasts) {
      const { hazard } = blast;
      if (hazard.harm !== undefined || hazard.radius < 10 || heard.has(blast)) continue;
      heard.add(blast);
      const bang = toWorld(hazard, frame);
      for (const safe of SAFES)
        if (
          Math.hypot(safe.x - bang.x, safe.z - bang.z) < BLOWN &&
          Math.abs(hazard.y - safe.layer * LAYER) < 9
        )
          open(safe, true);
    }
    const { current } = atRef;
    // Taking a step away lets go of the dial.
    stand(found ? { id: found.id, cracking: current?.id === found.id && current.cracking } : null);
    if (atRef.current?.cracking && dial.current.step(delta)) {
      const { off, wide } = dial.current;
      const near = Math.max(0, 1 - off / (wide * 1.6));
      click(near);
      if (near > 0.4) rumble(near * 0.3, 30);
    }
    // Got away with it.
    if (live.current.loot > 0 && !heatLevel(live.current.heat)) {
      const { loot } = live.current;
      bag(0);
      earn(loot);
      chime('done');
      show({
        title: `${loot.toLocaleString()} studs, and nobody saw a thing`,
        text: 'Stud & Savings thanks you for your withdrawal.',
        tone: 'good',
      });
    }
  };

  /** Something that goes bang is for throwing, not for picking locks. */
  const loud = weapon.blast === true;
  return { at, dial, press: at && !loud ? press : null, loud, step, isOpen, angry, cracked, open };
}
export type Heists = ReturnType<typeof useHeists>;
