import { chime } from '@brick-workshop/game/chime.ts';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import { LANDMARKS } from '../../world/map/map.ts';
import { RAMPS } from '../../world/roads/ramps.ts';
import type { Spot } from '../jobs/jobs.ts';
import { ALL_STUNTS_PAY, STUNT_PAY } from './stunts.ts';
import type { Moment, Town } from './useTown.ts';

/** What the news calls the place a ramp is: the nearest there is a name for. */
const districtName = (at: Spot) =>
  LANDMARKS.reduce((best, each) => {
    const far = ({ x, z }: Spot) => Math.hypot(x - at.x, z - at.z);
    return far(each) < far(best) ? each : best;
  })
    .name.replace(/^Metro: /, '')
    .replace(/ \(.*\)$/, '');

/** Stunt jumps: how far each went, and what the news calls the place. */
export function useStunts(town: Town) {
  const { earn, report, show, kept, changed, state } = town;
  const stepStunts = ({ at, vehicle }: Moment) => {
    const wheels = vehicle && VEHICLES[vehicle.kind].handling === 'ground';
    const landing = state.stunts.step(wheels ? { ...at, grounded: vehicle.grounded } : null);
    if (!landing) return;
    const { ramp, studs, good } = landing;
    const before = kept.jumps[ramp.id] ?? 0;
    if (!good) {
      if (!before)
        show({
          title: `${studs} studs`,
          text: `${ramp.name} takes ${ramp.need}. Further back, and more foot.`,
          tone: 'bad',
        });
      return;
    }
    kept.jumps[ramp.id] = Math.max(before, studs);
    if (before) {
      if (studs > before)
        show({ title: `${studs} studs!`, text: `Your best off ${ramp.name}.`, tone: 'good' });
      return;
    }
    const count = Object.keys(kept.jumps).length;
    const all = count === RAMPS.length;
    report('jump', districtName(ramp));
    earn(STUNT_PAY + (all ? ALL_STUNTS_PAY : 0));
    chime(all ? 'done' : 'all');
    changed();
    show({
      title: `${ramp.name}: ${studs} studs`,
      text: all
        ? `That is every jump there is. ${ALL_STUNTS_PAY + STUNT_PAY} studs, and a sore undercarriage.`
        : `${STUNT_PAY} studs. Jump ${count} of ${RAMPS.length}.`,
      tone: 'good',
    });
  };

  return { stepStunts };
}
