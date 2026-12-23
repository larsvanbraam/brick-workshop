import { useCallback, useEffect, useRef, useState } from 'react';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { AddonHost } from '@brick-workshop/game/extension.ts';
import type { Hazard } from '@brick-workshop/npc/wanderers';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { Walker } from '@brick-workshop/walk/walk';
import { brickamiStructuresIn } from '../../world/city/structures.ts';
import { Fireworks } from '../wrecks/Blasts.tsx';
import { Rubble } from '@brick-workshop/game/Debris.tsx';
import { useDirector } from '../cutscenes/Director.tsx';
import { Fallen } from '../wrecks/Toppled.tsx';
import { Buildings, POCKETS } from '../building/build.ts';
import { LooseParts } from '@brick-workshop/vehicles/loose-parts';
import { Damage } from '../wrecks/damage.ts';
import { readCloset } from '../wardrobe/outfits.ts';
import type { Closet } from '../wardrobe/outfits.ts';
import { ARMOR, whole } from '../fights/health.ts';
import { calm } from '../police/heat.ts';
import type { Heat } from '../police/heat.ts';
import { begin } from '../jobs/jobs.ts';
import type { Fare, Job, Progress, Spot } from '../jobs/jobs.ts';
import { Pilots } from '../traffic/pilots.ts';
import type { PilotEvents } from '../traffic/pilots.ts';
import { readEstate } from '../trade/trade.ts';
import { FISTS, everything, ready, unpackWeapons, weaponById } from '../fights/weapons.ts';
import type { Carried } from '../fights/weapons.ts';
import { Climate } from '../weather/weather.ts';
import { isKept } from './kept.ts';
import type { Officer } from '../jobs/people.ts';
import { stage } from '../jobs/stage.ts';

/** What is being done: one of the city's jobs, or a cab fare. */
export interface Active {
  job: Pick<Job, 'id' | 'name' | 'icon' | 'steps' | 'pay'>;
  progress: Progress;
}

export interface Card {
  title: string;
  text: string;
  tone: 'good' | 'bad';
}

export const fareJob = (fare: Fare): Active => {
  const job = { id: 'fare', name: 'Snappy Cabs', icon: '🚕', steps: fare.steps, pay: fare.pay };
  return { job, progress: begin(job) };
};

/** One frame: the player, where they are in world studs, and what they drive. */
export interface Now {
  walker: Walker;
  at: Spot;
  vehicle: Vehicle | null;
  speed: number;
  delta: number;
}

/** The latest of something that is made anew every render, for what is not. */
export function useLatest<T>(value: T) {
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  return latest;
}

/**
 * What all of the game's parts share: what the player has and does, the things in the scene they act on, and
 * the few ways to change it. `live` is ahead of React, for whatever runs every frame; the rest is for what
 * is drawn. Each part of the game is a hook of its own that is given this.
 */
export function useRun(host: AddonHost) {
  const { seed, frame, terrain, walk, probe, vehicles, driving, playing, saved, speak } = host;
  const kept = isKept(saved) ? saved : null;
  const [studs, setStuds] = useState(kept?.studs ?? 0);
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(kept?.done));
  const [found, setFound] = useState<ReadonlySet<number>>(() => new Set(kept?.found));
  const [active, setActive] = useState<Active | null>(null);
  const [carried, setCarried] = useState<Carried>(() =>
    // In development, `?weapons` in the address starts with the lot.
    import.meta.env.DEV && new URLSearchParams(window.location.search).has('weapons')
      ? everything()
      : unpackWeapons(kept?.weapons),
  );
  const [held, setHeld] = useState(() => {
    const id = typeof kept?.held === 'string' ? kept.held : FISTS.id;
    return ready(unpackWeapons(kept?.weapons)).some((weapon) => weapon.id === id) ? id : FISTS.id;
  });
  const weapon = weaponById(held) ?? FISTS;
  const [estate] = useState(() => readEstate(kept?.estate));
  const [owned, setOwned] = useState<ReadonlySet<string>>(() => new Set(estate.owned));
  /** Bricks in the player's pockets, and the blueprint being built from, if they are building. */
  const [bricks, setBricks] = useState(() =>
    typeof kept?.bricks === 'number' && Number.isFinite(kept.bricks)
      ? Math.max(0, Math.min(POCKETS.most, Math.floor(kept.bricks)))
      : POCKETS.start,
  );
  const [drawing, setDrawing] = useState<number | null>(null);
  const [buildings] = useState(() => new Buildings(kept?.buildings));
  const [counter, setCounter] = useState<{ id: string; index: number } | null>(null);
  const [hops, setHops] = useState(0);
  /** On the way from one place to another: getting dark, or in the dark. */
  const [dark, setDark] = useState<boolean | 'dusk'>(false);
  /** Whether the player wears armor; how much of it is left is in `live`. */
  const armor = typeof kept?.armor === 'number' ? Math.max(0, Math.min(ARMOR, kept.armor)) : 0;
  const [armored, setArmored] = useState(armor > 0);
  /** Hidden safes that have been opened, and what is in the bag from a bank, until they get away with it. */
  const [cracked, setCracked] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        (Array.isArray(kept?.safes) ? kept.safes : []).filter((id) => typeof id === 'string'),
      ),
  );
  const [loot, setLoot] = useState(0);
  /** What the player has to wear, and wears. */
  const [closet, setCloset] = useState(() => readCloset(kept?.closet));
  const [quarry, setQuarry] = useState<Spot | null>(null);
  /** Separators out of their cars and after the player, where each got out, in scene units. */
  const [officers, setOfficers] = useState<readonly Officer[]>([]);
  const [beaten, setBeaten] = useState<ReadonlySet<string>>(() => new Set());
  const [card, setCard] = useState<Card | null>(null);
  /** Where everyone about stands, in scene units, as the scene last put them. */
  const [positions] = useState(() => new Map<string, { x: number; y: number; z: number }>());
  const [rubble] = useState(() => new Rubble());
  const [fallenOver] = useState(() => new Fallen());
  const [strays] = useState(() => new LooseParts());
  const [damage] = useState(() => new Damage());
  const [fireworks] = useState(() => new Fireworks());
  /** The weather, stepped with everything else and read by whatever draws it; not saved. */
  const [climate] = useState(() => new Climate());
  /** Blasts this moment, which knock people apart, and when each is spent. */
  const [blasts] = useState(() => [] as { hazard: Hazard; until: number }[]);
  /** Street lights knocked down, until the player has been away and they stand again. */
  const [broken] = useState(() => new Map<string, Spot>());

  /** The game's running state, ahead of React's: the scene steps it every frame. */
  const live = useRef({
    studs,
    done,
    found,
    active,
    carried,
    held,
    owned,
    tills: new Map(Object.entries(estate.tills)) as ReadonlyMap<string, number>,
    garages: estate.garages,
    counter,
    bricks,
    drawing,
    heat: calm() as Heat,
    health: whole(),
    armor,
    closet,
    cracked,
    loot: 0,
    fare: null as Fare | null,
    /** Fares paid since the player got into the cab. */
    fares: 0,
    /** Whether the train the player drives has moved since they got in. */
    rides: false,
    /** Which of the step's guards are in pieces. */
    beaten: new Set() as ReadonlySet<string>,
  });
  const { cut, ...director } = useDirector(host, rubble, () => setHops((count) => count + 1));
  const events = useRef({
    onBump: (..._bump: Parameters<PilotEvents['onBump']>) => {},
    onRam: (_prey: Vehicle, _by: Vehicle) => {},
  });
  const [pilots] = useState(
    () =>
      new Pilots({
        vehicles,
        frame,
        walk,
        terrain,
        people: () => positions.values(),
        events: {
          onBump: (...bump) => events.current.onBump(...bump),
          onFresh: ({ id }) => damage.mend(id),
          onRam: (prey, by) => events.current.onRam(prey, by),
        },
      }),
  );

  useEffect(() => {
    // The tallest thing within a rotor's reach.
    pilots.roofs = (x, z) =>
      Math.max(
        0,
        ...brickamiStructuresIn(seed, x - 14, z - 14, x + 14, z + 14).map(
          ({ bounds }) => bounds.top,
        ),
      ) * PLATE_HEIGHT;
  }, [pilots, seed]);
  useEffect(() => {
    pilots.attach();
    return () => pilots.dispose();
  }, [pilots]);

  const earn = useCallback((amount: number) => {
    live.current.studs = Math.max(0, live.current.studs + amount);
    setStuds(live.current.studs);
  }, []);
  const show = useCallback((next: Card) => setCard(next), []);
  useEffect(() => {
    if (!card) return;
    const timer = setTimeout(() => setCard(null), Math.max(4200, card.text.length * 65));
    return () => clearTimeout(timer);
  }, [card]);
  /** Puts armor on the player, or what is left of it. */
  const wear = useCallback((left: number) => {
    live.current.armor = left;
    setArmored(left > 0);
  }, []);
  const bag = useCallback((amount: number) => {
    live.current.loot = amount;
    setLoot(amount);
  }, []);
  const dress = useCallback((next: Closet) => {
    live.current.closet = next;
    setCloset(next);
  }, []);
  const setJob = useCallback(
    (next: Active | null) => {
      live.current.active = next;
      setActive(next);
      live.current.beaten = new Set();
      setBeaten(live.current.beaten);
      setQuarry(null);
      if (!next) return pilots.dismiss();
      const { steps } = next.job;
      const now = steps[next.progress.step]!;
      // Whoever the next step is about is already waiting there when the player drives up.
      const about = now.car ? now : steps[next.progress.step + 1];
      if (!pilots.part('actor0') || now.car) stage(pilots, vehicles, about, about !== now);
      if (now.call) show({ title: now.call[0], text: `“${now.call[1]}”`, tone: 'good' });
    },
    [pilots, vehicles, show],
  );
  const { smash, moveTo } = host;
  const pocket = useCallback((amount: number) => {
    const next = Math.max(0, Math.min(POCKETS.most, live.current.bricks + amount));
    live.current.bricks = next;
    setBricks(next);
  }, []);
  const turnTo = (next: { id: string; index: number } | null) => {
    live.current.counter = next;
    setCounter(next);
  };

  return {
    armored,
    wear,
    closet,
    dress,
    cracked,
    setCracked,
    loot,
    bag,
    host,
    seed,
    frame,
    terrain,
    walk,
    probe,
    vehicles,
    driving,
    playing,
    speak,
    kept,
    studs,
    done,
    setDone,
    found,
    setFound,
    active,
    carried,
    setCarried,
    held,
    setHeld,
    weapon,
    estate,
    owned,
    setOwned,
    bricks,
    drawing,
    setDrawing,
    buildings,
    counter,
    hops,
    setHops,
    dark,
    setDark,
    quarry,
    setQuarry,
    officers,
    setOfficers,
    beaten,
    setBeaten,
    card,
    positions,
    rubble,
    fallenOver,
    strays,
    damage,
    fireworks,
    climate,
    blasts,
    broken,
    live,
    cut,
    director,
    events,
    pilots,
    earn,
    show,
    setJob,
    pocket,
    turnTo,
    smash,
    moveTo,
  };
}
export type Run = ReturnType<typeof useRun>;
