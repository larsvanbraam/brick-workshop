import { useEffect, useRef } from 'react';
import { toWorld } from '@brick-workshop/game/frame.ts';
import { isFancy, onLot } from '../../world/builds/dealer.ts';
import { isCab, nextFare } from './jobs.ts';
import { stranger } from '../city/shifts.ts';
import type { Police } from '../police/usePolice.ts';
import { fareJob } from '../core/useRun.ts';
import type { Run, Now } from '../core/useRun.ts';

/** Getting into cars that are somebody else’s: traffic, cabs with a passenger, and the dealer’s. */
export function useBorrowing(run: Run, { trouble }: Police) {
  const { frame, probe, vehicles, driving, live, show, setJob } = run;
  // Borrowing a car somebody was using is trouble; a cab comes with its passengers.
  const wasDriving = useRef(driving);
  /** The dealer's car the player is in, as long as it is only a test drive. */
  const testDrive = useRef<string | null>(null);
  useEffect(() => {
    if (wasDriving.current === driving) return;
    wasDriving.current = driving;
    const vehicle = vehicles.find(({ id }) => id === driving) ?? null;
    const state = live.current;
    if (vehicle?.occupied) {
      vehicle.occupied = false;
      trouble(vehicle.beacon ? 'job' : 'borrow');
      show({
        title: vehicle.beacon ? 'You borrowed a patrol car' : 'Borrowed!',
        text: vehicle.beacon
          ? 'The Separators would like it back. And you, in several pieces.'
          : '“Hey! I was clutching that!”',
        tone: 'bad',
      });
    }
    testDrive.current = null;
    if (vehicle && isFancy(vehicle.id) && onLot(toWorld(vehicle, frame))) {
      testDrive.current = vehicle.id;
      show({
        title: 'Vroom & Board',
        text: '“Ah, a test drive! Mind the glass. And do not leave the lot.”',
        tone: 'good',
      });
    }
    if (!isCab(vehicle)) state.fares = 0;
    if (isCab(vehicle) && !state.active) {
      const walker = probe.current?.walker;
      if (walker) {
        state.fare = nextFare(toWorld(walker, frame), Math.random, 0, stranger(Math.random));
        setJob(fareJob(state.fare));
      }
    } else if (!isCab(vehicle) && state.active?.job.id === 'fare') setJob(null);
  }, [driving, vehicles, frame, probe, live, setJob, show, trouble]);
  /** Off the lot, it was not a test drive. */
  const step = (now: Now) => {
    const { at, vehicle } = now;
    if (testDrive.current && vehicle?.id === testDrive.current && !onLot(at)) {
      testDrive.current = null;
      trouble('borrow');
      show({
        title: 'That is some test drive',
        text: 'The dealer has told the Separators. He told them the price first, and then the colour.',
        tone: 'bad',
      });
    }
  };

  return { step };
}
