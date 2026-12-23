import { chime } from '@brick-workshop/game/chime.ts';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { Spot } from '../jobs/jobs.ts';
import { nextPatrol, nextRescue } from './shifts.ts';
import type { Call, Shift } from './shifts.ts';
import type { Moment, Town } from './useTown.ts';

/** Shifts in an ambulance or a patrol car, one call after another. */
export function useShifts(town: Town) {
  const { show, setCall, kept, state } = town;
  const shiftOf = (vehicle: Vehicle | null): Shift | null =>
    vehicle?.kind === 'ambulance' ? 'rescue' : vehicle?.beacon ? 'patrol' : null;
  const nextCall = (shift: Shift, at: Spot) => {
    const round = state.count;
    setCall((shift === 'rescue' ? nextRescue : nextPatrol)(at, round, Math.random));
  };
  const stepShift = ({ at, vehicle, heat, job }: Moment, delta: number) => {
    const shift = shiftOf(vehicle);
    if (job === 'rescue' || job === 'patrol') {
      if (shift !== job) {
        setCall(null);
        const calls = state.count;
        show({
          title: 'End of shift',
          text: `${calls} ${calls === 1 ? 'call' : 'calls'} answered. Your best is ${kept.rounds[job] ?? 0}.`,
          tone: 'good',
        });
      }
      return;
    }
    if (!shift || job || heat || state.run) {
      state.shiftIn = 2;
      state.count = 0;
      return;
    }
    state.shiftIn -= delta;
    if (state.shiftIn > 0) return;
    chime('start');
    show(
      shift === 'rescue'
        ? {
            title: 'On call',
            text: 'You found the keys in it. There are no keys. Fetch who needs fetching.',
            tone: 'good',
          }
        : {
            title: 'Unit four, is that you?',
            text: 'It is now. Nobody at Dispatch has ever looked up.',
            tone: 'good',
          },
    );
    nextCall(shift, at);
  };

  /** A call answered. Says whether it was one of these, and what comes next. */
  const finish = (job: Pick<Call, 'id' | 'pay'>, at: Spot) => {
    if (job.id !== 'rescue' && job.id !== 'patrol') return false;
    state.count++;
    kept.rounds[job.id] = Math.max(kept.rounds[job.id] ?? 0, state.count);
    show({
      title: `${job.pay} studs`,
      text:
        job.id === 'rescue'
          ? 'All present and in roughly the right order. Next!'
          : 'Stopped, separated and sorted. Next!',
      tone: 'good',
    });
    nextCall(job.id, at);
    return true;
  };

  return { stepShift, finish };
}
