import { useCallback, useState } from 'react';
import type { AddonHost } from '@brick-workshop/game/extension.ts';
import { topOf } from '@brick-workshop/game/frame.ts';
import type { Scare } from '@brick-workshop/npc/wanderers';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import { brickamiColumn } from '../../world/map/column.ts';
import { Corners } from './gangs.ts';
import type { Spot } from '../jobs/jobs.ts';
import type { Pilots } from '../traffic/pilots.ts';
import { RaceRun } from './races.ts';
import type { Call } from './shifts.ts';
import { Stunts } from './stunts.ts';

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : [];

const numbers = (value: unknown): Record<string, number> =>
  typeof value === 'object' && value !== null
    ? Object.fromEntries(Object.entries(value).filter(([, each]) => Number.isFinite(each)))
    : {};

/** What of all this is kept in a save game. */
export interface CityKept {
  held: string[];
  won: string[];
  best: Record<string, number>;
  jumps: Record<string, number>;
  rounds: Record<string, number>;
}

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

export interface Fuss {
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

/** How high the ground is at a spot, or the water on it, in scene units. */
export const surface = (seed: number, { x, z }: Spot) =>
  topOf(brickamiColumn(seed, Math.floor(x), Math.floor(z)));

/** What everything in the city shares: what has been won so far, what is going on, and whom to tell. */
export function useTown(deps: CityDeps) {
  const { host, pilots, positions, saved, earn, report, show, setCall } = deps;
  const { frame, seed, vehicles, speak } = host;
  const [kept] = useState(() => readCity(saved));
  /** Bumped when somebody comes or goes, or anything on the map changes. */
  const [revision, setRevision] = useState(0);
  const changed = useCallback(() => setRevision((count) => count + 1), []);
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

  return {
    host,
    pilots,
    positions,
    earn,
    report,
    show,
    setCall,
    frame,
    seed,
    vehicles,
    speak,
    kept,
    revision,
    changed,
    state,
  };
}
export type Town = ReturnType<typeof useTown>;
