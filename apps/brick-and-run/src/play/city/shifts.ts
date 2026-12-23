import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { HOSPITALS, forecourt, nearestSquare } from '../../world/map/map.ts';
import { JUNCTIONS, distancesTo, nearestJunction } from '../../world/roads/roads.ts';
import { kerbside, wears } from '../jobs/jobs.ts';
import type { Job, Spot, Step } from '../jobs/jobs.ts';

/**
 * Work that comes with a vehicle: an ambulance has patients to fetch, a patrol car has crooks to
 * stop. One call after another, each a little harder and better paid, until the player gets out.
 */

export type Shift = 'rescue' | 'patrol';
export type Call = Pick<Job, 'id' | 'name' | 'icon' | 'steps' | 'pay'>;

const FACES = ['3626bp02', '3626bp03', '3626bp08', '3626cp01', '3626bp05'] as const;
const HAIR = ['62696', '3901', '3625', '92081', '85974'] as const;
const SHIRTS = [5, 2, 27, 322, 25, 15, 1, 4] as const;
/** Somebody waiting at the kerb. */
export function stranger(dice: () => number): MinifigOutfit {
  const pick = <T>(list: readonly T[]) => list[Math.floor(dice() * list.length)]!;
  return wears(pick(FACES), pick(SHIRTS), pick([1, 72, 0, 70]), pick(HAIR), pick([0, 70, 14, 308]));
}

const COMPLAINTS = [
  '“I came apart in the bath.”',
  '“It is my arm. It is over there.”',
  '“I sat down, and now I am a chair.”',
  '“I can only feel four of my studs.”',
  '“Somebody put my head on backwards. It prints on both sides.”',
  '“My legs are fine. They are just not attached.”',
  '“I trod on one. Barefoot.”',
] as const;

/** Seconds a stretch of road takes somebody in a hurry, with some to spare. */
const allow = (from: Spot, to: Spot, spare: number) =>
  Math.round(spare + Math.hypot(to.x - from.x, to.z - from.z) / 10);

/** The ambulance's next round: one patient at first, three at the most, then back to the hospital. */
export function nextRescue(here: Spot, round: number, dice: () => number): Call {
  const count = Math.min(3, 1 + Math.floor(round / 2));
  const spare = Math.max(9, 20 - round);
  let from = here;
  const steps: Step[] = [];
  for (let i = 0; i < count; i++) {
    const { stand, ...at } = kerbside(60, i ? 190 : 260, from, dice);
    steps.push({
      ...at,
      text: count > 1 ? `Fetch patient ${i + 1} of ${count}` : 'Fetch the patient',
      sign: 'Patient',
      by: 'wheels',
      halt: true,
      rider: { ...stand, outfit: stranger(dice) },
      says: COMPLAINTS[Math.floor(dice() * COMPLAINTS.length)]!,
      seconds: allow(from, at, spare),
    });
    from = at;
  }
  const ward = forecourt(nearestSquare(HOSPITALS, from));
  steps.push({
    x: ward.x,
    z: ward.z,
    text: 'To Reassembly General, with all their pieces',
    sign: 'Reassembly General',
    by: 'wheels',
    seconds: allow(from, ward, spare + 6),
  });
  return {
    id: 'rescue',
    name: `Reassembly General, call ${round + 1}`,
    icon: '🚑',
    steps,
    pay: 60 + count * 50 + round * 15,
  };
}

const CROOKS = [
  ['a getaway car', 'They took the till. The whole till. It was built in'],
  ['a sticker thief', 'Peels them off, and puts them on crooked'],
  ['a brick launderer', 'They come out clean, which is the crime'],
  ['a serial mixer', 'Puts the old greys in with the new greys'],
  ['a knock-off dealer', 'Nothing he sells clicks'],
] as const;
const GETAWAYS = [0, 72, 308, 28, 84] as const;

/** A patrol car's next call: somebody on the run, to be stopped before they are gone. */
export function nextPatrol(here: Spot, round: number, dice: () => number): Call {
  const at = nearestJunction(here.x, here.z);
  const away = distancesTo(at);
  const between = (near: number, far: number) => {
    const some = JUNCTIONS.filter(({ id }) => away[id]! > near && away[id]! < far);
    return some[Math.floor(dice() * some.length)] ?? JUNCTIONS[at]!;
  };
  const from = between(90, 260);
  const route = Array.from({ length: 5 }, () => between(150, 700)).map(({ x, z }) => ({ x, z }));
  const [who, why] = CROOKS[Math.floor(dice() * CROOKS.length)]!;
  return {
    id: 'patrol',
    name: `Separators, call ${round + 1}`,
    icon: '🚨',
    steps: [
      {
        x: from.x,
        z: from.z,
        kind: 'stop',
        text: `Stop ${who}`,
        sign: 'On the run',
        car: {
          x: from.x,
          z: from.z,
          paint: GETAWAYS[Math.floor(dice() * GETAWAYS.length)]!,
          kind: round > 2 && round % 2 ? 'racecar' : 'car',
        },
        route,
        call: ['Dispatch', `${why}.`],
        seconds: Math.max(70, 130 - round * 6),
      },
    ],
    pay: 120 + round * 25,
  };
}
