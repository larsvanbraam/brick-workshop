import { chime } from '@brick-workshop/game/chime.ts';
import { brickamiColumn } from '../../world/map/column.ts';
import { CITY_LAYER, districtOf } from '../../world/map/map.ts';
import { JUNCTIONS, distancesTo, nearestJunction } from '../../world/roads/roads.ts';
import { brickamiStructuresIn } from '../../world/city/structures.ts';
import { isUnder } from '../../world/metro/under.ts';
import type { Spot } from '../jobs/jobs.ts';
import { stranger } from './shifts.ts';
import type { Moment, Town } from './useTown.ts';

/** Who goes after a getaway car, when there is nothing else for them to do. */
export const PATROL = 'separator3';

export const THIEF = 'thief:';

/** Seconds between one thing happening in the street and the next. */
const QUIET = { least: 70, most: 130 } as const;

const GETAWAY_PAY = 150;

/** Things that happen in the street by themselves: a pickpocket, or a getaway car with a patrol car after it. */
export function useFuss(town: Town) {
  const { pilots, positions, earn, show, seed, vehicles, changed, state } = town;
  /** Somewhere open on a pavement near the player, that is not under their nose. */
  const openGround = (at: Spot): Spot | null => {
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const far = 17 + Math.random() * 10;
      const [x, z] = [
        Math.floor(at.x + Math.cos(angle) * far),
        Math.floor(at.z + Math.sin(angle) * far),
      ];
      const { biome, water, height } = brickamiColumn(seed, x, z);
      if (water || biome !== 'pavement' || height !== CITY_LAYER) continue;
      if (brickamiStructuresIn(seed, x - 1, z - 1, x + 2, z + 2).length) continue;
      return { x: x + 0.5, z: z + 0.5 };
    }
    return null;
  };
  const endFuss = () => {
    if (state.fuss?.kind === 'getaway') pilots.dismiss();
    state.fuss = null;
    state.quiet = QUIET.least + Math.random() * (QUIET.most - QUIET.least);
    changed();
  };
  const begin = ({ at, vehicle }: Moment) => {
    state.quiet = 12;
    if (isUnder(at.z) || /wild|farm|swamp|estate|airport/.test(districtOf(at.x, at.z))) return;
    if (!vehicle && Math.random() < 0.65) {
      const spot = openGround(at);
      if (!spot) return;
      state.fuss = {
        kind: 'thief',
        id: `${THIEF}${Math.floor(performance.now())}`,
        at: spot,
        outfit: {
          ...stranger(Math.random),
          torso: 0,
          arms: 0,
          headgear: { part: '86035', color: 0 },
        },
        left: 40,
        helped: false,
      };
      changed();
      chime('siren');
      return show({
        title: 'Stop, thief!',
        text: '“They had my pocket! The whole pocket!”',
        tone: 'bad',
      });
    }
    const here = nearestJunction(at.x, at.z);
    const away = distancesTo(here);
    const from = JUNCTIONS.filter(({ id }) => away[id]! > 75 && away[id]! < 140);
    const start = from[Math.floor(Math.random() * from.length)];
    const car = vehicles.find(({ id }) => id === 'actor0');
    const patrol = vehicles.find(({ id }) => id === PATROL);
    if (!start || !car || !patrol || patrol.settled || patrol.driven) return;
    // Past the player, and off somewhere else.
    const on = JUNCTIONS.filter(({ id }) => away[id]! > 200 && away[id]! < 500);
    const goals = [
      here,
      ...Array.from({ length: 3 }, () => on[Math.floor(Math.random() * on.length)]?.id ?? here),
    ];
    car.kind = 'car';
    car.paint = 0;
    pilots.dismiss();
    pilots.cast(car.id, start, { goals, loops: true, pace: 17, rush: true, out: 26 });
    pilots.cast(PATROL, start, { goals, pace: 20, rush: true, out: 6, prey: car.id });
    state.fuss = { kind: 'getaway', id: car.id, at: start, left: 75, helped: false };
    chime('siren');
    changed();
  };
  const stepFuss = (now: Moment, delta: number) => {
    const { fuss } = state;
    const { walker, heat, job } = now;
    const busy = heat > 0 || job !== null || state.run !== null;
    if (!fuss) {
      if (busy || state.clearIn > 0) return;
      state.quiet -= delta;
      if (state.quiet <= 0) begin(now);
      return;
    }
    fuss.left -= delta;
    if (fuss.kind === 'getaway') {
      const part = pilots.part(fuss.id);
      // A job has cars of its own to put on the road.
      if (!part || busy) return void (job ? (state.fuss = null) : endFuss());
      if (part.gone) {
        if (fuss.helped) {
          earn(GETAWAY_PAY);
          chime('done');
          show({
            title: 'Citizen’s disassembly',
            text: `${GETAWAY_PAY} studs from the Separators, who will deny it.`,
            tone: 'good',
          });
        }
        return endFuss();
      }
      const { x, z } = part.vehicle;
      if (fuss.left < 0 && Math.hypot(x - walker.x, z - walker.z) > 90) endFuss();
      return;
    }
    const spot = positions.get(fuss.id);
    const far = spot && Math.hypot(spot.x - walker.x, spot.z - walker.z);
    if (fuss.left > 0 && (far === undefined || far < 80)) return;
    if (far !== undefined)
      show({ title: 'Got away', text: 'With somebody else’s pocket.', tone: 'bad' });
    endFuss();
  };

  return { stepFuss, endFuss };
}
export type FussState = ReturnType<typeof useFuss>;
