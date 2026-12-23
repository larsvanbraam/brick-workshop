import { useCallback, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import { voiceFor } from '@brick-workshop/audio/voice';
import { chime } from '@brick-workshop/game/chime.ts';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { AddonHost, PeopleContext } from '@brick-workshop/game/extension.ts';
import type { MapPin } from '@brick-workshop/game/Minimap.tsx';
import { wanderRules } from '@brick-workshop/game/npcs.ts';
import type { Scare, WandererSpec } from '@brick-workshop/npc/wanderers';
import { VEHICLES, forwardOf } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { brickamiColumn } from '../world/column.ts';
import { CITY_LAYER, LANDMARKS, districtOf } from '../world/map.ts';
import { RAMPS } from '../world/ramps.ts';
import {
  JUNCTIONS,
  distancesTo,
  laneSpot,
  nearestJunction,
  nearestRoad,
  towards,
} from '../world/roads.ts';
import { brickamiStructuresIn } from '../world/structures.ts';
import { isUnder } from '../world/under.ts';
import { CREW, Corners, GANGS, TURF, TURFS, memberId, standsOf } from './gangs.ts';
import { wears } from './jobs.ts';
import type { Spot, Step } from './jobs.ts';
import type { Mark } from './Markers.tsx';
import type { Pilots } from './pilots.ts';
import { GRID, RACES, RaceRun, clock, ordinal, paceFor, progressOf, raceAt } from './races.ts';
import type { Race, Runner } from './races.ts';
import { nextPatrol, nextRescue, stranger } from './shifts.ts';
import type { Call, Shift } from './shifts.ts';
import { ALL_STUNTS_PAY, STUNT_PAY, Stunts } from './stunts.ts';

/**
 * What the city gets up to by itself, and what there is to do besides jobs: races, stunt jumps, shifts
 * in an ambulance or a patrol car, gangs on their corners, and now and then somebody in a hurry.
 */

const LAYER = 3 * PLATE_HEIGHT;
const RACERS = ['actor1', 'actor2', 'actor3'] as const;
/** Who goes after a getaway car, when there is nothing else for them to do. */
const PATROL = 'separator3';
const THIEF = 'thief:';
const GANG = 'gang:';
const CREW_ID = 'crew:';
const RIDER = 'rider:';
/** Seconds between one thing happening in the street and the next. */
const QUIET = { least: 70, most: 130 } as const;
const THIEF_PAY = 75;
const GETAWAY_PAY = 150;

/** The player's own people, in red. */
const CREW_LOOKS: readonly MinifigOutfit[] = [
  wears('3626bp02', 4, 1, '62696', 308),
  wears('3626bp03', 4, 1, '86035', 4),
];
const CREW_LINES = [
  'All quiet. Somebody tried to walk past earlier, but we let them.',
  'Your corner, boss. We have swept it. There were studs everywhere.',
] as const;
const SCREAMS = [
  'Not the face! It is printed!',
  'I am coming apart at the seams!',
  'Every brick for himself!',
  'I only bent down to pick up a hat!',
  'This never happens in the instructions!',
] as const;

/** What of all this is kept in a save game. */
export interface CityKept {
  held: string[];
  won: string[];
  best: Record<string, number>;
  jumps: Record<string, number>;
  rounds: Record<string, number>;
}
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : [];
const numbers = (value: unknown): Record<string, number> =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).filter(([, each]) => Number.isFinite(each)))
    : {};
export function readCity(value: unknown): CityKept {
  const kept = (value ?? {}) as Partial<Record<keyof CityKept, unknown>>;
  return {
    held: strings(kept.held),
    won: strings(kept.won),
    best: numbers(kept.best),
    jumps: numbers(kept.jumps),
    rounds: numbers(kept.rounds),
  };
}

interface Fuss {
  kind: 'thief' | 'getaway';
  id: string;
  /** Where a thief started, in world studs. */
  at: Spot;
  outfit?: MinifigOutfit;
  left: number;
  /** The player has had a hand in it. */
  helped: boolean;
}

export interface CityDeps {
  host: AddonHost;
  pilots: Pilots;
  positions: ReadonlyMap<string, { x: number; y: number; z: number }>;
  saved: unknown;
  earn: (studs: number) => void;
  /** Something for the radio's newsroom (see `NEWS`). */
  report: (kind: string, about?: string) => void;
  show: (card: { title: string; text: string; tone: 'good' | 'bad' }) => void;
  /** Starts a job, or ends the one there is. */
  setCall: (call: Call | null) => void;
}

export interface Moment {
  /** The player, in scene units and in world studs. */
  walker: { x: number; y: number; z: number };
  at: Spot;
  vehicle: Vehicle | null;
  heat: number;
  /** The job in hand, by ID. */
  job: string | null;
}

interface View {
  icon: string;
  title: string;
  line: string;
  note: string;
  count: string;
}
const BLANK: View = { icon: '', title: '', line: '', note: '', count: '' };

/** How high the ground is at a spot, or the water on it, in scene units. */
const surface = (seed: number, { x, z }: Spot) => {
  const { height, water } = brickamiColumn(seed, Math.floor(x), Math.floor(z));
  return Math.max(height, water) * LAYER;
};
const scene = ({ x, z }: Spot, frame: number) => ({ x: x - frame / 2, z: frame / 2 - z });

export function useCity({ host, pilots, positions, saved, earn, report, show, setCall }: CityDeps) {
  const { frame, seed, vehicles } = host;
  const [kept] = useState(() => readCity(saved));
  /** Bumped when somebody comes or goes, or anything on the map changes. */
  const [revision, setRevision] = useState(0);
  const changed = useCallback(() => setRevision((count) => count + 1), []);
  const [view, setView] = useState<View>(BLANK);
  const [goal, setGoal] = useState<Race['gates'][number] | null>(null);
  const [racing, setRacing] = useState<Race | null>(null);
  const [state] = useState(() => ({
    corners: new Corners(kept.held),
    stunts: new Stunts(),
    run: null as RaceRun | null,
    /** Seconds stood at a start, and the start that has to be left before it counts again. */
    stood: 0,
    past: null as string | null,
    counted: 9,
    /** Seconds until the others in a race that is over drive off. */
    clearIn: 0,
    shiftIn: 0,
    fuss: null as Fuss | null,
    quiet: 45,
    count: 0,
    screamed: 0,
    scares: [] as { scare: Scare; until: number }[],
  }));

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
      Object.assign(vehicle, scene(race.start, frame), {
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
      return { x: x + frame / 2, z: frame / 2 - z, next: part.at, done: part.arrived };
    });
    if (!run.on && vehicle && race.by !== 'wings') {
      vehicle.speed = 0;
      if (race.by === 'wheels') Object.assign(vehicle, scene(race.start, frame));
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

  const stepCorners = ({ at, vehicle }: Moment, delta: number) => {
    const { corners } = state;
    const news = corners.step(delta, vehicle ? null : at);
    if (!news) return;
    const gang = GANGS[news.turf.gang];
    if (news.kind === 'pay') {
      earn(news.studs!);
      chime('all');
      return show({
        title: `${news.studs} studs`,
        text: `Takings from ${news.turf.name}.`,
        tone: 'good',
      });
    }
    if (news.kind === 'warn') {
      const voice = voiceFor(news.turf.x, gang.voice);
      const line = gang.warnings[news.turf.x % gang.warnings.length]!;
      return host.speak(memberId(news.turf.id, 0), gang.name, line, voice);
    }
    changed();
    show({
      title: gang.name,
      text: 'You were asked to walk on. Now they are going to help you.',
      tone: 'bad',
    });
  };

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

  const step = (now: Moment, delta: number) => {
    if (state.clearIn > 0) {
      state.clearIn -= delta;
      if (now.job) state.clearIn = 0;
      else if (state.clearIn <= 0) pilots.dismiss();
    }
    stepStunts(now);
    if (state.run) stepRace(state.run, now, delta);
    else stepStarts(now, delta);
    stepShift(now, delta);
    stepCorners(now, delta);
    stepFuss(now, delta);
    // A car where people walk sends them running before it gets there.
    const { vehicle, at } = now;
    if (vehicle?.grounded && Math.abs(vehicle.speed) > 9) {
      const off = nearestRoad(at.x, at.z)?.distance ?? Infinity;
      const ahead = forwardOf(vehicle.yaw);
      const reach = Math.sign(vehicle.speed) * 9;
      if (off > 7)
        frighten(
          { x: vehicle.x + ahead.x * reach, y: vehicle.y, z: vehicle.z + ahead.z * reach },
          13,
          50,
        );
    }
  };

  /** Something to run from, in scene units. */
  const frighten = (at: { x: number; y: number; z: number }, radius: number, lasts = 400) =>
    void state.scares.push({
      scare: { x: at.x, y: at.y, z: at.z, radius },
      until: performance.now() + lasts,
    });
  const scares = useCallback((): readonly Scare[] => {
    const now = performance.now();
    state.scares = state.scares.filter(({ until }) => until > now);
    return state.scares.map(({ scare }) => scare);
  }, [state]);
  const { speak } = host;
  const onScared = (id: string) => {
    const now = performance.now();
    if (now < state.screamed) return;
    state.screamed = now + 9000;
    const line = SCREAMS[Math.floor(Math.random() * SCREAMS.length)]!;
    speak(
      id,
      'Passer-by',
      line,
      voiceFor(id.length * 31 + Math.floor(now), Math.random() < 0.5 ? 'high' : 'low'),
    );
  };

  /** One of the city's own is hit, or comes apart. Says whether that is the end of it: no trouble. */
  const onBlow = (id: string, apart: boolean) => {
    const { corners, fuss } = state;
    if (id.startsWith(THIEF)) {
      if (!apart || fuss?.id !== id) return true;
      report('thief');
      earn(THIEF_PAY);
      chime('done');
      show({
        title: 'Caught!',
        text: `“My pocket! And it still has the lint.” ${THIEF_PAY} studs.`,
        tone: 'good',
      });
      endFuss();
      return true;
    }
    if (!id.startsWith(GANG)) return false;
    const turned = corners.provoke(id.split(':')[1]!);
    const won = apart ? corners.knock(id) : null;
    if (won) {
      const all = TURFS.every((turf) => corners.held.has(turf.id));
      report('corner', won.name);
      earn(TURF.prize + (all ? TURF.all : 0));
      chime('all');
      show({
        title: `${won.name} is yours`,
        text: all
          ? `Every corner in Brickami. ${TURF.prize + TURF.all} studs, and nobody left to argue with.`
          : `${TURF.prize} studs, and a cut of the takings whenever you come by.`,
        tone: 'good',
      });
    }
    if (turned || apart) changed();
    return true;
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

  /** Everyone who is out because of all this. */
  const specs = (
    { terrain, buildArea, keys, isLoaded }: PeopleContext,
    steps: readonly Step[],
    from: number,
  ): WandererSpec[] => {
    const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
    const near = ({ x, z }: Spot) =>
      keys.has(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
    const stand = (id: string, { x, z }: Spot, outfit: MinifigOutfit, index: number) => ({
      id,
      ...scene({ x, z }, buildArea),
      y: terrain.column(Math.floor(x), Math.floor(z)).height * LAYER - LAYER / 2,
      look: { kind: 'minifig' as const, outfit },
      seed: 700 + index * 13,
      pace: 0.3,
      steady: true,
    });
    const { corners, fuss } = state;
    const found: WandererSpec[] = [];
    for (const turf of TURFS) {
      if (!near(turf)) continue;
      const spots = standsOf(turf);
      if (corners.held.has(turf.id)) {
        CREW_LOOKS.forEach((outfit, i) =>
          found.push({
            ...stand(`${CREW_ID}${turf.id}:${i}`, spots[i * 2]!, outfit, i),
            temper: 'friendly',
            rules: { leash: 3, canWalk },
          }),
        );
        continue;
      }
      const { outfits } = GANGS[turf.gang];
      for (let i = 0; i < CREW; i++) {
        const id = memberId(turf.id, i);
        if (corners.beaten.has(id)) continue;
        found.push({
          ...stand(id, spots[i]!, outfits[i % outfits.length]!, i),
          hostile: corners.cross === turf.id,
          temper: 'calm',
          rules: { leash: 5, canWalk },
          // Only for the one line they have.
          talks: i === 0,
        });
      }
    }
    steps.forEach(({ rider }, i) => {
      if (rider && i >= from && near(rider))
        found.push({
          ...stand(`${RIDER}${i}:${Math.round(rider.x)}`, rider, rider.outfit, i),
          temper: 'friendly',
          talks: false,
          rules: { leash: 1, canWalk },
        });
    });
    if (fuss?.outfit && near(fuss.at))
      found.push({
        ...stand(fuss.id, fuss.at, fuss.outfit, 5),
        temper: 'calm',
        pace: 0.36,
        talks: false,
        bolts: 34,
        rules: { leash: 400, canWalk },
      });
    return found;
  };

  const marks = (): readonly Mark[] => {
    const { run, fuss } = state;
    if (run) {
      const gate = run.race.gates[run.next];
      if (!gate) return [];
      const ground = surface(seed, gate);
      return [
        {
          ...scene(gate, frame),
          y: gate.y ?? ground + 8,
          label: run.next + 1 === run.race.gates.length ? 'Finish' : `Gate ${run.next + 1}`,
          tone: 'goal',
        },
      ];
    }
    if (fuss?.kind === 'thief') {
      const spot = positions.get(fuss.id);
      return spot ? [{ ...spot, y: spot.y + 6.4, label: 'Pickpocket', tone: 'foe' }] : [];
    }
    const lead = fuss && pilots.part(fuss.id);
    if (!lead || lead.gone || !lead.vehicle.settled) return [];
    const { x, y, z } = lead.vehicle;
    return [{ x, y: y + 6, z, label: 'Getaway car', tone: 'foe' }];
  };

  const pins = useMemo<MapPin[]>(() => {
    const { corners } = state;
    return [
      ...RACES.map(({ start, icon, name }) => ({ ...start, icon, name, kind: 'races' })),
      ...TURFS.map(({ x, z, gang, name, id }) => ({
        x,
        z,
        kind: 'gangs',
        icon: corners.held.has(id) ? '🚩' : GANGS[gang].icon,
        name: corners.held.has(id) ? `${name} (yours)` : `${name}: ${GANGS[gang].name}`,
      })),
      ...RAMPS.filter(({ id }) => !kept.jumps[id]).map(({ x, z, name }) => ({
        x,
        z,
        kind: 'jumps',
        icon: '📐',
        name,
      })),
      ...(goal
        ? [{ x: goal.x, z: goal.z, icon: '🏁', target: true, direct: racing?.by !== 'wheels' }]
        : []),
    ];
    // `revision` stands for what is in `state` and `kept`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, kept, goal, racing, revision]);

  return {
    revision,
    step,
    finish,
    specs,
    marks,
    pins,
    scares,
    onScared,
    frighten,
    onBlow,
    /** The player has rammed the car everyone is after. */
    onHelp: (id: string) => {
      if (state.fuss?.id === id) state.fuss.helped = true;
    },
    racing: racing !== null,
    /** Whether something is going on that a job's cars, or its talk, would be in the way of. */
    busy: () => state.run !== null,
    /** Whoever the player is, they are in no state to go on. */
    stop: () => {
      if (state.run) leave(state.run.race);
      state.corners.calm();
      changed();
    },
    owns: (id: string) =>
      id.startsWith(CREW_ID) || id.startsWith(GANG) || id.startsWith(THIEF) || id.startsWith(RIDER),
    talkTo: (id: string) => {
      if (id.startsWith(CREW_ID)) {
        const index = Number(id.at(-1));
        speak(
          id,
          'One of yours',
          CREW_LINES[index % CREW_LINES.length]!,
          voiceFor(index * 77 + 5, index ? 'low' : 'high'),
        );
      } else if (id.startsWith(GANG)) {
        const turf = TURFS.find((each) => each.id === id.split(':')[1]);
        if (!turf) return;
        const gang = GANGS[turf.gang];
        speak(id, gang.name, gang.warnings[1]!, voiceFor(turf.x, gang.voice));
      }
    },
    nameOf: (id: string) =>
      id.startsWith(CREW_ID)
        ? 'One of yours'
        : id.startsWith(GANG)
          ? GANGS[TURFS.find((turf) => turf.id === id.split(':')[1])?.gang ?? 'tiles'].name
          : null,
    save: (): CityKept => ({ ...kept, held: [...state.corners.held] }),
    status: `races ${kept.won.length}/${RACES.length} · jumps ${Object.keys(kept.jumps).length}/${RAMPS.length} · corners ${state.corners.held.size}/${TURFS.length}`,
    scene: <CityScene frame={frame} seed={seed} racing={racing} goal={goal} />,
    overlay: view.title ? (
      <>
        <div className="job-card plain" role="status">
          <span aria-hidden>{view.icon}</span>
          <div>
            <small>{view.title}</small>
            <strong>{view.line}</strong>
            <em>{view.note}</em>
          </div>
        </div>
        {view.count && (
          <div key={view.count} className="countdown" role="status">
            {view.count}
          </div>
        )}
      </>
    ) : null,
    /** For the console: what is going on, and a way to stir it. */
    dev: {
      state,
      kept,
      enter: (id: string, vehicle: Vehicle) =>
        enter(
          RACES.find((race) => race.id === id)!,
          vehicle,
        ),
    },
  };
}

/** What the news calls the place a ramp is: the nearest there is a name for. */
const districtName = (at: Spot) =>
  LANDMARKS.reduce((best, each) => {
    const far = ({ x, z }: Spot) => Math.hypot(x - at.x, z - at.z);
    return far(each) < far(best) ? each : best;
  })
    .name.replace(/^Metro: /, '')
    .replace(/ \(.*\)$/, '');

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

/** The races' starts, the corners' rings, and the gate to go through next. */
function CityScene({
  frame,
  seed,
  racing,
  goal,
}: {
  frame: number;
  seed: number;
  racing: Race | null;
  goal: Race['gates'][number] | null;
}) {
  const starts = useRef<Group>(null);
  const gate = useRef<Mesh>(null);
  useFrame(({ clock: { elapsedTime } }) => {
    if (starts.current)
      for (const start of starts.current.children) start.rotation.y = elapsedTime * 0.5;
    if (gate.current && !goal?.y) gate.current.rotation.y = elapsedTime;
  });
  const fixed = useMemo(() => {
    const place = ({ x, z }: Spot, up: number) => {
      const height = surface(seed, { x, z });
      return [x - frame / 2, height + up, frame / 2 - z] as const;
    };
    return (
      <group ref={starts}>
        {RACES.map((race) => (
          <mesh key={race.id} position={place(race.start, 1.4)} raycast={() => null}>
            <cylinderGeometry args={[5, 5, 2.8, 12, 1, true]} />
            <meshBasicMaterial
              color={race.par ? '#7fd4ff' : '#ffffff'}
              transparent
              opacity={0.4}
              depthWrite={false}
              side={2}
            />
          </mesh>
        ))}
      </group>
    );
  }, [frame, seed]);
  if (racing && goal) {
    const ground = surface(seed, goal);
    const [x, z] = [goal.x - frame / 2, frame / 2 - goal.z];
    const { gates } = racing;
    const index = gates.indexOf(goal);
    const from = gates[index - 1] ?? racing.start;
    return goal.y ? (
      <mesh
        ref={gate}
        position={[x, goal.y, z]}
        rotation-y={Math.atan2(goal.x - from.x, -(goal.z - from.z))}
        raycast={() => null}
      >
        <torusGeometry args={[11, 0.9, 8, 32]} />
        <meshBasicMaterial color="#ffd83d" fog={false} />
      </mesh>
    ) : (
      <mesh ref={gate} position={[x, ground, z]} raycast={() => null}>
        <cylinderGeometry args={[8, 8, 60, 10, 1, true]} />
        <meshBasicMaterial color="#ffd83d" transparent opacity={0.3} depthWrite={false} side={2} />
      </mesh>
    );
  }
  return fixed;
}
