import { useRef, useState } from 'react';
import { chime } from '@brick-workshop/game/chime.ts';
import { toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { VEHICLES } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { JUNCTIONS, laneSpot, nearestJunction, towards } from '../../world/roads/roads.ts';
import { GRID, RaceRun, clock, ordinal, paceFor, progressOf, raceAt } from './races.ts';
import type { Race, Runner } from './races.ts';
import type { Moment, Town } from './useTown.ts';

/**
 * What the city gets up to by itself, and what there is to do besides jobs: races, stunt jumps, shifts
 * in an ambulance or a patrol car, gangs on their corners, and now and then somebody in a hurry.
 */

const RACERS = ['actor1', 'actor2', 'actor3'] as const;

interface View {
  icon: string;
  title: string;
  line: string;
  note: string;
  count: string;
}

const BLANK: View = { icon: '', title: '', line: '', note: '', count: '' };

/** Whether a vehicle is what a race is for. */
function suits(race: Race, { kind }: Vehicle) {
  const { handling } = VEHICLES[kind];
  if (race.by === 'wheels') return handling === 'ground';
  return race.by === 'wings' ? handling === 'airplane' : handling === 'boat';
}

/** The first road of a race over the roads: from its start toward its first gate. */
function gridOf(race: Race): [number, number] {
  const from = nearestJunction(race.start.x, race.start.z);
  const first = race.gates[0]!;
  return [from, towards(from, nearestJunction(first.x, first.z))];
}

/** Races: standing at a start, the race itself, and what came of it. */
export function useRaces(town: Town) {
  const { pilots, earn, report, show, frame, vehicles, kept, changed, state } = town;
  const [view, setView] = useState<View>(BLANK);
  const [goal, setGoal] = useState<Race['gates'][number] | null>(null);
  const [racing, setRacing] = useState<Race | null>(null);

  const enter = (race: Race, vehicle: Vehicle) => {
    pilots.dismiss();
    state.fuss = null;
    const run = new RaceRun(race);
    state.run = run;
    state.counted = 9;
    state.clearIn = 0;
    if (race.by === 'wheels') {
      const [from, to] = gridOf(race);
      const { dx, dz } = laneSpot(from, to, 0);
      Object.assign(vehicle, toScene(race.start, frame), {
        yaw: Math.atan2(-dx, dz),
        speed: 0,
        steer: 0,
      });
      const goals = race.gates.map(({ x, z }) => nearestJunction(x, z));
      race.field.forEach(({ kind, paint, pace }, i) => {
        const car = vehicles.find(({ id }) => id === RACERS[i]);
        if (!car) return;
        car.kind = kind;
        car.paint = paint;
        pilots.cast(car.id, JUNCTIONS[from]!, {
          goals,
          pace,
          rush: true,
          waiting: true,
          out: GRID.first + GRID.gap * (race.field.length - 1 - i),
        });
      });
    }
    setRacing(race);
    setGoal(race.gates[0]!);
    changed();
  };
  const leave = (race: Race) => {
    state.run = null;
    state.past = race.id;
    state.clearIn = 6;
    setRacing(null);
    setGoal(null);
    changed();
  };

  const stepRace = (run: RaceRun, { walker, at, vehicle }: Moment, delta: number) => {
    const { race } = run;
    const riding = vehicle && suits(race, vehicle);
    const others = race.field.map((_, i): Runner => {
      const part = pilots.part(RACERS[i]!);
      if (!part) return { ...race.start, next: 0, done: false };
      const { x, z } = part.vehicle;
      return { ...toWorld({ x, z }, frame), next: part.at, done: part.arrived };
    });
    if (!run.on && vehicle && race.by !== 'wings') {
      vehicle.speed = 0;
      if (race.by === 'wheels') Object.assign(vehicle, toScene(race.start, frame));
    }
    const now = run.step(delta, riding ? { ...at, y: walker.y } : null, others);
    if (now === 'left') {
      leave(race);
      chime('place');
      return show({
        title: 'Did not finish',
        text: 'You have to stay in it. That is most of it.',
        tone: 'bad',
      });
    }
    const seconds = Math.ceil(run.count);
    if (seconds > 0 && seconds < state.counted && seconds <= 3) {
      state.counted = seconds;
      chime('place');
    }
    if (now === 'start') {
      chime('start');
      for (const id of RACERS) pilots.direct(id, { waiting: false });
    }
    if (now === 'gate') {
      chime('pick');
      setGoal(race.gates[run.next]!);
    }
    if (run.on) {
      const mine = progressOf(race, { ...at, next: run.next, done: false });
      const far = others.map((other) => progressOf(race, other));
      race.field.forEach(({ pace }, i) => {
        const lead = far[i]! - mine;
        // Nobody drives through the one in front.
        const held = far.some((other, j) => j !== i && other > far[i]! && other - far[i]! < 11);
        pilots.direct(RACERS[i]!, { pace: paceFor(pace, lead) - (held ? 3 : 0) });
      });
    }
    if (typeof now === 'object') {
      const before = kept.best[race.id];
      const record = now.won && (before === undefined || now.time < before);
      if (record) kept.best[race.id] = Math.round(now.time * 10) / 10;
      const first = now.won && !kept.won.includes(race.id);
      if (first) kept.won.push(race.id);
      // The purse is for winning it; after that it is for doing it again.
      const pay = now.won && !first ? Math.round(now.pay * 0.4) : now.pay;
      earn(pay);
      if (now.won) report('race', race.name);
      chime(now.won ? 'done' : 'pick');
      leave(race);
      const time = clock(now.time);
      return show({
        title: race.par
          ? now.won
            ? `${time}!`
            : `${time}. So close`
          : `${ordinal(now.place)}, in ${time}`,
        text: now.won
          ? `${pay} studs.${record && before !== undefined ? ' A new record, too.' : ' They want to see your engine. You do not have one.'}`
          : race.par
            ? `${clock(race.par)} is what it takes. The clouds were in your way.`
            : `${pay ? `${pay} studs for turning up.` : 'Nothing for last.'} They will be here if you want another go.`,
        tone: now.won ? 'good' : 'bad',
      });
    }
    tell({
      icon: race.icon,
      title: race.name,
      line: run.on
        ? race.par
          ? `${clock(run.time)} · beat ${clock(race.par)}`
          : `${ordinal(run.place)} of ${race.field.length + 1}`
        : 'Get ready',
      note: riding ? `Gate ${run.next + 1} of ${race.gates.length}` : 'Get back in!',
      count: run.on ? (run.time < 1 ? 'Go!' : '') : seconds <= 3 ? String(seconds) : '',
    });
  };

  const shown = useRef(BLANK);
  const tell = (next: View) => {
    const now = shown.current;
    if ((Object.keys(next) as (keyof View)[]).every((key) => next[key] === now[key])) return;
    shown.current = next;
    setView(next);
  };

  /** At a race's start: what it is, and in it for whoever stays. */
  const stepStarts = ({ at, vehicle, heat, job }: Moment, delta: number) => {
    const race = raceAt(at.x, at.z);
    if (!race) {
      state.past = null;
      state.stood = 0;
      return tell(BLANK);
    }
    if (state.past === race.id) return tell(BLANK);
    const fits = vehicle !== null && suits(race, vehicle);
    const still = fits && Math.abs(vehicle.speed) < 1.5;
    const no = heat
      ? 'Not with the Separators in tow'
      : job
        ? 'Finish what you are doing first'
        : !fits
          ? {
              wheels: 'Come back in a car',
              boat: 'Come back in a boat',
              wings: 'You need a plane',
            }[race.by]
          : null;
    state.stood = still && !no ? state.stood + delta : 0;
    if (state.stood > 1.3) {
      state.stood = 0;
      return enter(race, vehicle!);
    }
    const best = kept.best[race.id];
    tell({
      icon: race.icon,
      title: race.name,
      line: no ?? (still ? 'Hold it there…' : 'Stop here to race'),
      note: `${race.tip}. ${race.pay} studs${best ? `. Your best: ${clock(best)}` : ''}`,
      count: '',
    });
  };

  return { view, goal, racing, enter, leave, stepRace, stepStarts };
}
