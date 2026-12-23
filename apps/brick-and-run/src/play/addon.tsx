import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { PLATE_HEIGHT, getWorldBounds } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { voiceFor } from '@brick-workshop/audio/voice';
import type { Hazard, WandererSpec } from '@brick-workshop/npc/wanderers';
import { VEHICLES, distanceTo, forwardOf, isBoat } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle, VehicleKind } from '@brick-workshop/vehicles/vehicle';
import { Key, useUsingPad } from '@brick-workshop/game/input-hint.tsx';
import { CLASSIC_OUTFIT } from '@brick-workshop/walk/minifig';
import { chime } from '@brick-workshop/game/chime.ts';
import { jolt, rumble } from '@brick-workshop/game/feel.ts';
import { crack, crunch, thwack } from './impact.ts';
import { CHUNK, chunkKey } from '@brick-workshop/game/chunks.ts';
import type { Addon, AddonHost, PeopleContext } from '@brick-workshop/game/extension.ts';
import type { MapPin } from '@brick-workshop/game/Minimap.tsx';
import { wanderRules } from '@brick-workshop/game/npcs.ts';
import { isDaytime } from '@brick-workshop/game/sky.ts';
import { seaCurrent } from '../world/boats.ts';
import { brickamiColumn, inland } from '../world/column.ts';
import {
  CITY_LAYER,
  HUB,
  PAINT_SHOPS,
  HOSPITALS,
  STATIONS,
  HENCHMAN,
  METRO_STOPS,
  SEPARATOR,
  forecourt,
  nearestSquare,
} from '../world/map.ts';
import { isFancy, onLot } from '../world/dealer.ts';
import { MAX_HEAT, SEPARATE_SECONDS, calm, cause, heatLevel, stepHeat } from './heat.ts';
import type { Heat } from './heat.ts';
import {
  JOBS,
  LOST_BRICKS,
  advance,
  begin,
  TAIL,
  giverId,
  howTo,
  isCab,
  nextFare,
  setsOffAlarm,
} from './jobs.ts';
import type { Fare, Job, Lead, Outcome, Progress, Spot, Step } from './jobs.ts';
import { Apron } from './Apron.tsx';
import { Arsenal } from './Arsenal.tsx';
import { BLUEPRINTS, Buildings, MOST_KEPT, POCKETS, lotFor, salvage } from './build.ts';
import { brickamiStructuresIn } from '../world/structures.ts';
import { useCity } from './city.tsx';
import { useRadio } from './useRadio.tsx';
import { stranger } from './shifts.ts';
import { useDirector } from './Director.tsx';
import { INTRO, bow, ending } from './scenes.ts';
import { Ghost } from './Ghost.tsx';
import type { Planned } from './Ghost.tsx';
import { Blasts, Fireworks, boom } from './Blasts.tsx';
import { BLAST, Damage, knockDamage } from './damage.ts';
import type { Place } from './damage.ts';
import { PUNCH, blastHurt, knocked, mend, whole } from './health.ts';
import { Headlights } from './Headlights.tsx';
import { Debris, Rubble } from './Debris.tsx';
import { Fallen, TOPPLES, Toppled } from './Toppled.tsx';
import { Pilots, SIGHT } from './pilots.ts';
import type { PilotEvents } from './pilots.ts';
import { FINALE, MANOR, STORY, isStory, jobById, jobsOpen } from './story.ts';
import { JUNCTIONS, nearestJunction, wayTo } from '../world/roads.ts';
import {
  CLOSE_ENOUGH,
  Conductor,
  SCENIC,
  STOP_PAY,
  middleOfTrain,
  nearestStop,
  nextStop,
  platform,
  street,
  throughStairs,
  waitingAt,
} from './metro.ts';
import { PLATFORM, STOPS, isUnder } from '../world/under.ts';
import { Markers } from './Markers.tsx';
import type { Mark } from './Markers.tsx';
import { Skyhook } from './Skyhook.tsx';
import { Skyline } from './Skyline.tsx';
import { StreetLights } from './StreetLights.tsx';
import {
  FISTS,
  WEAPONS,
  cycle,
  everything,
  packWeapons,
  pickUp,
  ready,
  unpackWeapons,
  weaponById,
} from './weapons.ts';
import type { Carried, Weapon } from './weapons.ts';
import type { Struck, Vec } from './shots.ts';
import { VENUES, fitsGarage, offersAt, readEstate, trade, venueAt, venueById } from './trade.ts';
import type { GaragedCar, Offer, Venue } from './trade.ts';
import { TrafficLights } from './TrafficLights.tsx';
import { Windmill } from './Windmill.tsx';
import { Rain } from './Rain.tsx';
import { Climate } from './weather.ts';
import type { WeatherKind } from './weather.ts';
import { signalTime } from '../world/signals.ts';

/** What Brick & Run adds to the game: traffic, heat, jobs, cab fares, paint shops and lost bricks. */

const LAYER = 3 * PLATE_HEIGHT;
/** How near a Separator has to be to someone standing still, in studs: a car is easier to box in. */
const CAUGHT = { driving: 19, walking: 4.5 } as const;
const RESPRAY = 100;
const LOST_BRICK_PAY = 25;
const SPRAYABLE: ReadonlySet<VehicleKind> = new Set(['car', 'racecar', 'supercar']);
const PAINTS = [1, 2, 4, 5, 15, 27, 29, 226, 272, 320, 323, 378];

/** The slowest a car knocks anything over, and anyone apart, in studs a second. */
const RAM = 6.5;
/** What can be knocked down: everything built, and nothing that grew or holds up the ground. */
const BREAKABLE =
  /^(b|c|icon|lamp|palm|signal|hq|hospital|wild|metro|estate|farm|mill|built|shop|home|tower|stand|light|goal|terminal|control|hangar|airliner|crane|showroom|flag|castle|apron|airfield)[\d-]*$/;
/** What people say from the floor. */
const KNOCKED = [
  '“I am fine! I was due a rebuild.”',
  '“Has anyone seen my other arm? It is yellow.”',
  '“That is the third time this week.”',
  '“Watch it! I am a collectible!”',
] as const;

/** And from their feet, when it was no accident. */
const CROSS = [
  '“Oi! I just had that arm put on!”',
  '“Right. Hold my hat.”',
  '“I have fists too, you know! C-shaped ones!”',
] as const;

interface Kept {
  studs: number;
  done: string[];
  found: number[];
  /** What is carried (see `packWeapons`), and what is in hand. */
  weapons?: unknown;
  held?: unknown;
  /** What has been bought (see `readEstate`). */
  estate?: unknown;
  bricks?: unknown;
  buildings?: unknown;
  /** Races, jumps, corners and shifts (see `readCity`). */
  city?: unknown;
  /** The station the player picked last. */
  radio?: unknown;
}

const isKept = (value: unknown): value is Kept => {
  const kept = value as Kept | null;
  return (
    typeof kept === 'object' &&
    kept !== null &&
    Number.isFinite(kept.studs) &&
    Array.isArray(kept.done) &&
    kept.done.every((id) => typeof id === 'string') &&
    Array.isArray(kept.found) &&
    kept.found.every(Number.isInteger)
  );
};

/** What is being done: one of the city's jobs, or a cab fare. */
interface Active {
  job: Pick<Job, 'id' | 'name' | 'icon' | 'steps' | 'pay'>;
  progress: Progress;
}

interface Card {
  title: string;
  text: string;
  tone: 'good' | 'bad';
}

const fareJob = (fare: Fare): Active => {
  const job = { id: 'fare', name: 'Snappy Cabs', icon: '🚕', steps: fare.steps, pay: fare.pay };
  return { job, progress: begin(job) };
};

export function useRunAddon(host: AddonHost): Addon {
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
  /** The marker stood in, and which of its offers is picked. */
  /** Bricks in the player's pockets, and the blueprint being built from, if they are building. */
  const [bricks, setBricks] = useState(() =>
    typeof kept?.bricks === 'number' && Number.isFinite(kept.bricks)
      ? Math.max(0, Math.min(POCKETS.most, Math.floor(kept.bricks)))
      : POCKETS.start,
  );
  const [drawing, setDrawing] = useState<number | null>(null);
  const planned = useRef<Planned | null>(null);
  const [buildings] = useState(() => new Buildings(kept?.buildings));
  const [counter, setCounter] = useState<{ id: string; index: number } | null>(null);
  const [hud, setHud] = useState({
    level: 0,
    held: 0,
    cooling: false,
    left: null as number | null,
    wear: 0,
    burning: false,
    health: 1,
    till: 0,
    no: '',
    meter: 0,
    line: '',
    away: '',
  });
  /** Where the car a job is about is, for the map, and which of a job's guards are in pieces. */
  /** Whether the player is down in the metro, and how often they have been taken somewhere. */
  const [below, setBelow] = useState(false);
  const [hops, setHops] = useState(0);
  const [dark, setDark] = useState(false);
  const [conductor] = useState(
    () => new Conductor(vehicles.find((vehicle) => vehicle.kind === 'metro')!),
  );
  const [quarry, setQuarry] = useState<Spot | null>(null);
  /** Separators out of their cars and after the player, where each got out, in scene units. */
  const [officers, setOfficers] = useState<readonly Officer[]>([]);
  const [beaten, setBeaten] = useState<ReadonlySet<string>>(() => new Set());
  const [card, setCard] = useState<Card | null>(null);
  /** Where everyone about stands, in scene units, as the scene last put them. */
  const [positions] = useState(() => new Map<string, { x: number; y: number; z: number }>());
  const [rubble] = useState(() => new Rubble());
  const [fallenOver] = useState(() => new Fallen());
  const [damage] = useState(() => new Damage());
  const [fireworks] = useState(() => new Fireworks());
  /** The weather, stepped with everything else and read by whatever draws it; not saved. */
  const [climate] = useState(() => new Climate());
  /** Blasts this moment, which knock people apart, and when each is spent. */
  const [blasts] = useState(() => [] as { hazard: Hazard; until: number }[]);
  /** Street lights knocked down, until the player has been away and they stand again. */
  const [broken] = useState(() => new Map<string, Spot>());
  const [asked] = useState(() => new Map<string, number>());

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
  useEffect(() => {
    const train = vehicles.find((vehicle) => vehicle.kind === 'metro');
    if (!train) return;
    train.pilot = (_, delta) => conductor.step(walk, delta);
    return () => {
      delete train.pilot;
    };
  }, [vehicles, conductor, walk]);

  // Minifigures sink. A few studs out the sea politely hands them back, harder the further they go.
  // Not off a jetty, though, nor back by a jump from one. Boats go where they like, within reason.
  useEffect(() => {
    let dry = false;
    walk.current = (x, z) => {
      const push = seaCurrent(x + frame / 2, frame / 2 - z);
      return push && [push[0], -push[1]];
    };
    walk.drift = (x, z) => {
      const [wx, wz] = [x + frame / 2, frame / 2 - z];
      const walker = probe.current?.walker;
      if (walker?.x === x && walker.z === z && !vehicles.some(({ driven }) => driven)) {
        if (walker.grounded) dry = walker.y > (walk.water?.(x, z) ?? -1) + 0.4;
        // Nor while they hold on to a boat, to climb back in.
        if (dry || vehicles.some((each) => isBoat(each.kind) && distanceTo(each, x, z) < 2.5))
          return null;
      }
      const out = -inland(seed, wx, wz) - 5;
      if (out <= 0 || brickamiColumn(seed, Math.floor(wx), Math.floor(wz)).biome !== 'sea')
        return null;
      // Back up the slope of the coast, whichever way that is from here.
      const [dx, dz] = [
        inland(seed, wx + 4, wz) - inland(seed, wx - 4, wz),
        inland(seed, wx, wz + 4) - inland(seed, wx, wz - 4),
      ];
      const steep = Math.hypot(dx, dz);
      const [tx, tz] = steep > 0.5 ? [dx, dz] : [HUB.x - wx, HUB.z - wz];
      const length = Math.hypot(tx, tz) || 1;
      const speed = Math.min(40, 6 * (out / 6) ** 2);
      return [(tx / length) * speed, (-tz / length) * speed];
    };
    return () => {
      walk.drift = walk.current = null;
    };
  }, [walk, seed, frame, probe, vehicles]);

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
  // In development, the console can stir things up: `brickAndRun.live.current.heat.points = 9`.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    Object.assign(window, {
      brickAndRun: {
        clock: host.clock,
        /** `weather('storm')` holds it, `weather(null)` lets it go; true skips the easing. */
        weather: (kind: WeatherKind | null, atOnce?: boolean) => climate.force(kind, atOnce),
        walk,
        pieces: host.piecesIn,
        live,
        pilots,
        vehicles,
        probe,
        damage,
        people: positions,
        find: (id: string) => findRef.current(weaponById(id)!),
        /** Studs in the pocket. */
        rich: (amount = 10_000) => earn(amount),
        buildings,
        /** What stands near a spot, by the start of its pieces' IDs. */
        near: (x: number, z: number, start: string) =>
          host
            .piecesIn({ minX: x - 14, maxX: x + 14, minZ: z - 14, maxZ: z + 14 })
            .filter(({ id }) => id.startsWith(start)).length,
        /** Bricks too. */
        bricks: (amount = 500) => pocket(amount),
        /** Every weapon, full. */
        arm: () => carry(everything()),
        wield: (id: string) => carry(live.current.carried, id),
        talk: (id: string) => talkRef.current(id),
        /** Races, jumps, corners, shifts and whatever is happening in the street. */
        city: () => cityRef.current.dev,
        /** The cut scene that is on. */
        cut,
        /** Shows a cut scene: `intro`, `ending`, or a story job's by its ID. */
        scene: (id: string) => {
          const job = STORY.find((each) => each.id === id);
          director.play(id === 'intro' ? INTRO : job ? bow(job) : ending(leftToDo(live.current)));
        },
      },
    });
  }, [pilots, vehicles, probe, damage, positions, host.clock]);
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
  const radio = useRadio({
    host,
    saved: kept?.radio,
    mute: director.cutscene !== null,
    facts: () => ({
      heat: heatLevel(live.current.heat),
      weather: climate.kind,
      daytime: isDaytime(host.clock.time),
    }),
  });
  const { report } = radio;
  const city = useCity({
    host,
    report,
    pilots,
    positions,
    saved: kept?.city,
    earn,
    show,
    setCall: (call) => setJob(call && { job: call, progress: begin(call) }),
  });
  const cityRef = useRef(city);
  useEffect(() => {
    cityRef.current = city;
  });
  const trouble = useCallback(
    (kind: Parameters<typeof cause>[1]) => {
      if (cut.current) return;
      const before = heatLevel(live.current.heat);
      live.current.heat = cause(live.current.heat, kind);
      if (heatLevel(live.current.heat) > before) chime('siren');
    },
    [cut],
  );

  /** Hurts a vehicle, and warns whoever is in it once it burns. */
  const hurt = useCallback(
    (vehicle: Vehicle, amount: number) => {
      if (cut.current) return;
      if (damage.hurt(vehicle.id, amount) && vehicle.driven)
        show({
          title: 'Get out!',
          text: 'It is on fire, and your legs do not bend at the knee. Start now.',
          tone: 'bad',
        });
    },
    [damage, show, cut],
  );

  /** How much of something at a spot reaches the player, 1 beside them. */
  const nearness = useCallback(
    ({ x, z }: { x: number; z: number }) => {
      const walker = probe.current?.walker;
      return walker ? 1 / (1 + Math.hypot(x - walker.x, z - walker.z) / 16) : 0;
    },
    [probe],
  );
  useEffect(() => {
    let quiet = 0;
    events.current.onRam = (prey, by) => {
      hurt(prey, 0.075);
      const at = { x: (prey.x + by.x) / 2, y: prey.y, z: (prey.z + by.z) / 2 };
      rubble.burst(at, [prey.paint ?? 71, 71, 0], { x: 0, z: 0 }, 0.5);
      crunch(0.4 * nearness(at));
    };
    events.current.onBump = (vehicle, at, closing, by, fault) => {
      // Whoever does the ramming comes off a little better.
      hurt(vehicle, knockDamage(closing));
      hurt(by, knockDamage(closing) * 0.7);
      const bits = [vehicle.paint ?? 71, 71, 47, 0, 36, vehicle.paint ?? 71, 72, 15];
      const count = Math.min(bits.length, 2 + Math.floor(closing / 3));
      rubble.burst({ ...at, y: vehicle.y }, bits.slice(0, count), { x: 0, z: 0 }, 0.6);
      const hard = Math.min(1, closing / 28);
      crunch(hard * nearness(at));
      if (by.driven || vehicle.driven) jolt(0.15 + hard * 0.65);
      const now = performance.now();
      if (vehicle.id.startsWith('actor')) {
        // Cars in a job are there to be rammed: a few good ones do it, and nobody calls it in.
        const wanted = live.current.active?.job.steps[live.current.active.progress.step];
        // Rivals in a race can take a knock.
        if (cityRef.current.busy()) return;
        if (fault && !(wanted?.kind === 'guard' && vehicle.id === 'actor0')) hurt(vehicle, 0.2);
        if (fault) cityRef.current.onHelp(vehicle.id);
        return;
      }
      if (!fault || now < quiet) return;
      quiet = now + 1200;
      trouble(vehicle.beacon ? 'bumpSeparator' : 'bump');
    };
  }, [trouble, rubble, hurt, nearness]);

  // Driving into things: what is hit flies off, and whatever it held up comes down after it.
  const { smash, moveTo } = host;
  /** Draws what was knocked down: lampposts and palms go over in one piece, walls go to pieces. */
  const pocket = useCallback((amount: number) => {
    const next = Math.max(0, Math.min(POCKETS.most, live.current.bricks + amount));
    live.current.bricks = next;
    setBricks(next);
  }, []);
  const comeDown = useCallback(
    (fallen: readonly Brick[], push: { x: number; z: number }, floor: number) => {
      const own = fallen.filter(({ id }) => id.startsWith('built'));
      pocket(salvage(fallen.length - own.length, own.length));
      if (own.length) {
        buildings.lose(own.map(({ id }) => id));
        pilots.built = [...buildings.walls()];
      }
      const whole = new Map<string, Brick[]>();
      const loose: Brick[] = [];
      for (const brick of fallen) {
        const id = brick.id.split('-', 1)[0]!;
        if (/^(lamp|tower|light|signal)\d/.test(id)) broken.set(id, { x: brick.x, z: brick.z });
        if (TOPPLES.test(id)) whole.set(id, [...(whole.get(id) ?? []), brick]);
        else loose.push(brick);
      }
      for (const bricks of whole.values()) fallenOver.topple(bricks, push, floor);
      rubble.scatter(loose, frame, push, floor);
      return loose.length;
    },
    [broken, fallenOver, rubble, frame, pocket, pilots, buildings],
  );
  useEffect(() => {
    let quiet = 0;
    let sore = 0;
    const onCrash = (vehicle: Vehicle, before: number) => {
      const pace = Math.abs(before);
      if (pace < RAM) return;
      const spec = VEHICLES[vehicle.kind];
      const ahead = forwardOf(vehicle.yaw);
      const way = Math.sign(before);
      const reach = spec.length / 2 + 1.2;
      const at = toWorld(
        { x: vehicle.x + ahead.x * way * reach, z: vehicle.z + ahead.z * way * reach },
        frame,
      );
      const half = spec.width / 2 + 0.4;
      const foot = vehicle.y / PLATE_HEIGHT;
      const fallen = smash(
        {
          minX: at.x - half,
          maxX: at.x + half,
          minZ: at.z - half,
          maxZ: at.z + half,
          minY: foot + 0.5,
          maxY: foot + spec.height / PLATE_HEIGHT,
        },
        (structure) => BREAKABLE.test(structure),
      );
      if (!fallen.length) {
        // Something that does not give: the car takes all of it, once.
        if (pace > 9 && performance.now() > sore) {
          hurt(vehicle, knockDamage(pace));
          crunch(pace / 30);
          jolt(pace / 34);
        }
        sore = performance.now() + 500;
        return;
      }
      const push = { x: ahead.x * before * 0.8, z: ahead.z * before * 0.8 };
      const loose = comeDown(fallen, push, vehicle.y);
      // Bricks slow a car down; they do not stop it.
      vehicle.speed = before * 0.62;
      hurt(vehicle, loose ? knockDamage(pace) * 0.6 : 0.03);
      const solid = Math.min(1, 0.2 + loose / 60);
      crunch(solid);
      jolt(solid * Math.min(1, pace / 26));
      const now = performance.now();
      if (now < quiet) return;
      quiet = now + 2500;
      trouble('bump');
      if (fallen.length > 250) report('fall');
      if (fallen.length > 250)
        show({
          title: 'Some disassembly required',
          text: `${fallen.length} pieces, everywhere. Somebody will be up all night.`,
          tone: 'bad',
        });
    };
    for (const vehicle of vehicles) vehicle.onCrash = onCrash;
    return () => {
      for (const vehicle of vehicles) delete vehicle.onCrash;
    };
  }, [vehicles, frame, smash, comeDown, hurt, show, trouble, report]);

  /** Hurts the player: pieces fly, and with nothing left it is off to the nearest hospital. */
  const hurtPlayer = useCallback(
    (amount: number, push: { x: number; z: number }) => {
      const walker = probe.current?.walker;
      const state = live.current;
      if (!walker || cut.current || amount <= 0 || state.health.left <= 0) return;
      state.health = knocked(state.health, amount);
      const gone = state.health.left <= 0;
      rubble.burst(
        walker,
        gone ? [14, 14, 14, 4, 4, 1, 1, 0] : [4, 14, 1].slice(0, 1 + Math.ceil(amount * 4)),
        push,
        gone ? 0.8 : 0.4,
      );
      thwack(gone ? 1 : 0.3 + amount * 2);
      jolt(gone ? 1 : 0.3 + amount * 2.5);
      if (!gone) return;
      report('hospital');
      const bill = Math.round(state.studs * 0.05);
      earn(-bill);
      setJob(null);
      cityRef.current.stop();
      state.heat = calm();
      pilots.callOff();
      const bed = forecourt(nearestSquare(HOSPITALS, toWorld(walker, frame)));
      moveTo(bed.x - frame / 2, CITY_LAYER * LAYER + 0.5, frame / 2 - bed.z);
      state.health = whole();
      show({
        title: 'Out of pieces',
        text: `Reassembly General found nearly all of you. The leg is a loan. ${bill} studs, please.`,
        tone: 'bad',
      });
    },
    [probe, rubble, earn, setJob, pilots, frame, moveTo, show, cut, report],
  );
  /** A bang: throws, hurts, knocks over and knocks down whatever is near. */
  const loudUntil = useRef(0);
  const detonate = (at: Place, walker: Place | null, but?: Vehicle, innocent = false) => {
    const listener = probe.current?.walker ?? at;
    const away = Math.hypot(listener.x - at.x, listener.z - at.z);
    if (walker && !vehicles.some(({ driven }) => driven)) {
      const out = 7 / Math.max(1, away);
      hurtPlayer(blastHurt(away), { x: (walker.x - at.x) * out, z: (walker.z - at.z) * out });
    }
    pilots.blast(at, BLAST);
    damage.blast(
      at,
      vehicles.filter((other) => other !== but && other.settled && !other.rail),
    );
    fireworks.explode(at);
    boom(away);
    jolt(1.1 / (1 + (away / 14) ** 2));
    cityRef.current.frighten(at, 46, 900);
    blasts.push({
      hazard: { ...at, radius: 11, velocityX: 0, velocityZ: 0 },
      until: performance.now() + 150,
    });
    breakWall(at, 6, 14, { x: 0, z: 0 });
    // A chain of them is one offence, and somebody else's is none.
    if (innocent || performance.now() < loudUntil.current) return;
    loudUntil.current = performance.now() + 2500;
    trouble('bumpSeparator');
  };
  /** Knocks bricks out round a spot, `half` studs either way and `high` plates up. */
  const breakWall = (at: Place, half: number, high: number, push: { x: number; z: number }) => {
    const centre = toWorld(at, frame);
    // Never the ground itself.
    const foot = Math.max(at.y / PLATE_HEIGHT - high / 2, CITY_LAYER * 3 + 0.5);
    const fallen = smash(
      {
        minX: centre.x - half,
        maxX: centre.x + half,
        minZ: centre.z - half,
        maxZ: centre.z + half,
        minY: foot,
        maxY: foot + high,
      },
      (structure) => BREAKABLE.test(structure),
    );
    if (fallen.length) comeDown(fallen, push, CITY_LAYER * LAYER);
    return fallen.length;
  };

  /** What is at a spot in the scene, for a shot or a blade to hit. */
  const strikes = (at: Vec): Struck | null => {
    for (const each of vehicles)
      if (
        each.settled &&
        !each.driven &&
        at.y > each.y &&
        at.y < each.y + VEHICLES[each.kind].height &&
        Math.abs(each.x - at.x) < 12 &&
        distanceTo(each, at.x, at.z) < 0.2
      )
        return { kind: 'vehicle', id: each.id };
    for (const { x, y, z } of positions.values())
      if (at.y > y && at.y < y + 4.6 && Math.hypot(x - at.x, z - at.z) < 0.95)
        return { kind: 'person', at: { x, y, z } };
    const r = 0.08;
    const solid = walk.query({
      minX: at.x - r,
      maxX: at.x + r,
      minY: at.y - r,
      maxY: at.y + r,
      minZ: at.z - r,
      maxZ: at.z + r,
    });
    return solid.length ? { kind: 'solid' } : null;
  };
  /** Whom a controller gets help aiming at: people, and patrol cars on a chase. */
  const targets = function* (): Generator<Vec> {
    for (const { x, y, z } of positions.values()) yield { x, y: y + 2.4, z };
    for (const each of vehicles)
      if (each.settled && each.siren && !each.driven) yield { x: each.x, y: each.y + 2, z: each.z };
  };
  /** How much of each patch of wall's patience is gone. */
  const [worn] = useState(() => new Map<string, number>());
  const rowdyUntil = useRef(0);
  /** A blow or a shot lands. */
  const land = (used: Weapon, struck: Struck, at: Vec, way: Vec) => {
    if (used.blast) return detonate(at, probe.current?.walker ?? null);
    const offence = () => {
      if (performance.now() < rowdyUntil.current) return;
      rowdyUntil.current = performance.now() + 2500;
      trouble('bump');
    };
    const push = { x: way.x * used.push, z: way.z * used.push };
    if (struck.kind === 'person') {
      cityRef.current.frighten(struck.at, 12);
      blasts.push({
        hazard: {
          ...struck.at,
          radius: 0.4,
          velocityX: way.x * (6 + used.push),
          velocityZ: way.z * (6 + used.push),
          harm: used.harm,
        },
        until: performance.now() + 120,
      });
      return;
    }
    if (struck.kind === 'vehicle') {
      const hit = vehicles.find(({ id }) => id === struck.id);
      if (!hit) return;
      hurt(hit, used.hurt);
      pilots.strike(hit.id, at, push);
      rubble.burst({ ...at, y: at.y - 2 }, [hit.paint ?? 71, 71], { x: 0, z: 0 }, 0.4);
      crunch(0.12 + used.hurt);
      return offence();
    }
    // Walls take a while to give; nothing happens to the ground.
    if (!used.wall || at.y < CITY_LAYER * LAYER + 0.4) return;
    const patch = `${Math.round(at.x / 3)},${Math.round(at.y / 3)},${Math.round(at.z / 3)}`;
    const wear = (worn.get(patch) ?? 0) + used.wall;
    worn.set(patch, wear);
    rubble.burst({ ...at, y: at.y - 2 }, [71], { x: -way.x * 3, z: -way.z * 3 }, 0.3);
    if (wear < 1) return;
    worn.delete(patch);
    const inside = { x: at.x + way.x * 0.5, y: at.y, z: at.z + way.z * 0.5 };
    if (!breakWall(inside, used.breaks, used.breaks * 5, { x: way.x * 9, z: way.z * 9 })) return;
    crunch(0.45);
    jolt(0.25);
    offence();
  };
  /** Everything a swing reaches in front of the player, not only the first. */
  const swingAt = (used: Weapon, from: Vec, way: Vec): boolean => {
    const ahead = Math.hypot(way.x, way.z) || 1;
    const [ax, az] = [way.x / ahead, way.z / ahead];
    let hit = false;
    for (const { x, y, z } of [...positions.values()]) {
      const [dx, dz] = [x - from.x, z - from.z];
      const far = Math.hypot(dx, dz);
      if (far > used.reach + 0.6 || Math.abs(y + 2.6 - from.y) > 3) continue;
      if (far > 1 && (dx * ax + dz * az) / far < 0.5) continue;
      hit = true;
      land(used, { kind: 'person', at: { x, y, z } }, { x, y: y + 2, z }, way);
    }
    const met = new Set<string>();
    for (let far = 0.8; far <= used.reach; far += 0.4) {
      const at = { x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far };
      const struck = strikes(at);
      if (!struck || struck.kind === 'person') continue;
      const key = struck.kind === 'vehicle' ? struck.id : 'solid';
      if (met.has(key)) continue;
      met.add(key);
      hit = true;
      land(used, struck, at, way);
      if (struck.kind === 'solid') break;
    }
    return hit;
  };
  const carry = useCallback((next: Carried, hold?: string) => {
    live.current.carried = next;
    setCarried(next);
    // An empty one goes back in the pocket.
    const id = hold ?? live.current.held;
    const still = ready(next).some((each) => each.id === id) ? id : FISTS.id;
    live.current.held = still;
    setHeld(still);
  }, []);
  const useShot = (used: Weapon) => {
    const left = live.current.carried.get(used.id) ?? 0;
    if (used.ammo) carry(new Map(live.current.carried).set(used.id, left - 1));
    if (used.kind === 'shoot') {
      const heavy = used.blast === true || used.harm > 0.5;
      crack(heavy);
      jolt(heavy ? 0.3 : 0.1, false);
      rumble(heavy ? 0.8 : 0.35, heavy ? 160 : 70);
    } else chime('pick');
    const walker = probe.current?.walker;
    if (walker && used.kind === 'shoot') cityRef.current.frighten(walker, 28);
  };
  const purse = () => {
    const { studs: money, carried: now, owned: mine, tills } = live.current;
    return { studs: money, carried: now, owned: mine, tills };
  };
  const turnTo = (next: { id: string; index: number } | null) => {
    live.current.counter = next;
    setCounter(next);
  };
  /** Takes the player to a stop: its platform, or the street over it. */
  const travel = (stop: number, to: 'street' | 'platform') => {
    const { name, square } = METRO_STOPS[stop]!;
    const at = to === 'street' ? street(square) : platform(stop);
    const layer = to === 'street' ? CITY_LAYER : PLATFORM;
    host.moveTo(at.x - frame / 2, layer * LAYER + 0.3, frame / 2 - at.z);
    const look = probe.current?.look;
    // Out of the stairs, facing the street; or the track, from the platform.
    if (look) look.yaw = to === 'platform' && STOPS[stop]!.out > 0 ? Math.PI : 0;
    arriving.current = {
      x: at.x - frame / 2,
      y: layer * LAYER + 0.3,
      z: frame / 2 - at.z,
      until: performance.now() + 8000,
    };
    setDark(true);
    turnTo(null);
    show({
      title: name,
      text:
        to === 'street'
          ? 'Please take your legs with you.'
          : 'Here comes the train. Get in and drive it: that is free.',
      tone: 'good',
    });
  };
  /** Where the player is held, in the dark, until the ground there has loaded. */
  const arriving = useRef<(Place & { until: number }) | null>(null);
  /** The train the player drives, on its way between the tunnels and the bridge, and where it was. */
  const crossing = useRef<{ speed: number; distance: number; from: number } | null>(null);
  const lastTrain = useRef<Spot | null>(null);
  /** The stop a train was last brought to a halt at, and paid for. */
  const served = useRef<number | null>(null);
  /** Takes up the offer picked at the counter. */
  const accept = () => {
    const state = live.current;
    const venue = state.counter && venueById(state.counter.id);
    const offer = venue && offersAt(venue, purse())[state.counter!.index];
    if (!venue || !offer) return;
    if (offer.no) {
      chime('place');
      return;
    }
    if (venue.kind === 'shop') {
      const bought = weaponById(offer.id)!;
      const next = pickUp(state.carried, bought);
      if (!next) return;
      earn(-offer.price);
      carry(next, bought.id);
      chime('pick');
      return;
    }
    if (venue.kind === 'metro') {
      if (offer.id === 'up' || offer.id === 'down')
        return travel(venue.stop!, offer.id === 'up' ? 'street' : 'platform');
      if (heatLevel(state.heat))
        return show({
          title: 'Not now',
          text: 'The Separators are holding the doors.',
          tone: 'bad',
        });
      earn(-offer.price);
      chime('start');
      return travel(Number(offer.id.slice(4)), 'street');
    }
    if (offer.id === 'buy') {
      earn(-offer.price);
      state.owned = new Set(state.owned).add(venue.id);
      setOwned(state.owned);
      turnTo({ id: venue.id, index: 0 });
      chime('done');
      show({
        title: `${venue.name} is yours`,
        text:
          venue.kind === 'house'
            ? 'Mind the floor. Leave a car on the drive and it will be there tomorrow.'
            : 'The till fills while you are out. Come and empty it now and then.',
        tone: 'good',
      });
    } else if (offer.id === 'collect') {
      const taken = Math.floor(state.tills.get(venue.id) ?? 0);
      state.tills = new Map(state.tills).set(venue.id, 0);
      earn(taken);
      chime('all');
      show({ title: `${taken} studs`, text: 'Honest money, more or less.', tone: 'good' });
    } else {
      if (heatLevel(state.heat)) {
        show({ title: 'Not now', text: 'Nobody sleeps through that siren.', tone: 'bad' });
        return;
      }
      host.clock.set(offer.id === 'morning' ? 0.3 : 0.77);
      state.health = whole();
      chime('start');
      show({
        title: 'Slept like a brick',
        text: 'All your pieces are where you left them.',
        tone: 'good',
      });
    }
  };
  // A save game keeps where each vehicle stands, but not what is in a garage: that is told here.
  useEffect(() => {
    for (const [house, { kind, paint }] of Object.entries(live.current.garages)) {
      const mine = vehicles.find(({ id }) => id === house.replace('house', 'kept'));
      if (!mine) continue;
      mine.kind = kind;
      if (paint === undefined) delete mine.paint;
      else mine.paint = paint;
    }
  }, [vehicles]);
  /** Puts a house's car on its drive. */
  const garage = useCallback(
    (house: Venue, car: GaragedCar) => {
      const mine = vehicles.find(({ id }) => id === house.id.replace('house', 'kept'));
      if (!mine || !house.garage) return;
      mine.kind = car.kind;
      if (car.paint === undefined) delete mine.paint;
      else mine.paint = car.paint;
      pilots.park(mine, house.garage);
      damage.mend(mine.id);
    },
    [vehicles, pilots, damage],
  );
  const drawUp = (next: number | null) => {
    live.current.drawing = next;
    setDrawing(next);
  };
  const standing = useCallback((chunk: string) => buildings.inChunk(chunk), [buildings]);
  useEffect(() => {
    pilots.built = [...buildings.walls()];
  }, [pilots, buildings]);
  /** Builds what is drawn up, if there is room and there are bricks for it. */
  const build = () => {
    const plan = planned.current;
    if (!plan || plan.lot.no || !plan.afford) return chime('place');
    const { x, z, width, depth } = plan.lot;
    // Where something was knocked down it will be back, and there is no room for both.
    const taken = brickamiStructuresIn(seed, x, z, x + width, z + depth).length > 0;
    const full = buildings.kept >= MOST_KEPT;
    const raised = buildings.pieces(buildings.add(plan.blueprint, plan.lot, !taken && !full));
    host.place(raised);
    pocket(-raised.length);
    pilots.built = [...buildings.walls()];
    if (taken || full)
      show({
        title: 'Not for keeps',
        text: taken
          ? 'Somebody will rebuild what stood here, and yours will have to go.'
          : `${MOST_KEPT} buildings is all the city will put up with. Knock one down first.`,
        tone: 'bad',
      });
    chime('all');
  };
  const choose = (pick: { by: number } | { at: number }) => {
    const drawn = live.current.drawing;
    if (drawn !== null && !live.current.counter) {
      const { length } = BLUEPRINTS;
      const next = 'by' in pick ? (drawn + pick.by + length) % length : pick.at;
      if (next < length) drawUp(next);
      return;
    }
    const at = live.current.counter;
    const venue = at && venueById(at.id);
    if (venue) {
      const { length } = offersAt(venue, purse());
      const index = 'by' in pick ? (at.index + pick.by + length) % length : pick.at;
      if (index < length) turnTo({ id: venue.id, index });
      return;
    }
    const { carried: now, held: id } = live.current;
    const next = 'by' in pick ? cycle(now, id, pick.by) : ready(now)[pick.at]?.id;
    if (next && next !== id) carry(now, next);
  };
  const find = (lying: Weapon) => {
    const { carried: now } = live.current;
    const next = pickUp(now, lying);
    if (!next) return false;
    const first = !now.has(lying.id);
    carry(next, first ? lying.id : undefined);
    chime(first ? 'all' : 'pick');
    if (first)
      show({
        title: lying.name,
        text:
          lying.legend ??
          `${lying.rarity[0]!.toUpperCase()}${lying.rarity.slice(1)}. Somebody is going to miss this.`,
        tone: 'good',
      });
    return true;
  };
  const outfit = useMemo(
    () => (weapon.parts.length ? { ...CLASSIC_OUTFIT, held: weapon.parts } : undefined),
    [weapon],
  );

  /** A vehicle goes up, and takes what it can with it. */
  const explode = (vehicle: Vehicle, walker: Place) => {
    const at = { x: vehicle.x, y: vehicle.y, z: vehicle.z };
    const mine = vehicle.driven;
    const coat = vehicle.paint ?? 71;
    const bits = Array.from({ length: 30 }, (_, i) => [coat, coat, 71, 0, 72, 47][i % 6]!);
    // The player first, so that the car is nobody's when it goes.
    if (mine) hurtPlayer(1, { x: 0, z: 0 });
    pilots.wreck(vehicle);
    detonate(at, mine ? null : walker, vehicle, vehicle.id.startsWith('actor'));
    rubble.burst(at, bits, { x: 0, z: 0 }, 0.9);
  };

  const hazards = useCallback((): readonly Hazard[] => {
    const now = performance.now();
    while (blasts.length && blasts[0]!.until < now) blasts.shift();
    const felt = blasts.map(({ hazard }) => hazard);
    const vehicle = vehicles.find(({ driven }) => driven);
    if (!vehicle || Math.abs(vehicle.speed) < RAM) return felt;
    const { length, width } = VEHICLES[vehicle.kind];
    const ahead = forwardOf(vehicle.yaw);
    const nose = (length / 2 - width / 3) * Math.sign(vehicle.speed);
    return [
      ...felt,
      {
        x: vehicle.x + ahead.x * nose,
        y: vehicle.y,
        z: vehicle.z + ahead.z * nose,
        radius: width / 2 + 0.6,
        velocityX: ahead.x * vehicle.speed,
        velocityZ: ahead.z * vehicle.speed,
      },
    ];
  }, [vehicles, blasts]);
  /** People come apart, complain, and put themselves back together. */
  const onKnocked = useCallback(
    (id: string, at: { x: number; y: number; z: number }, by: Hazard) => {
      // In pieces they are nowhere to be hit; the scene says where they are once back together.
      positions.delete(id);
      const push = { x: by.velocityX * 0.7, z: by.velocityZ * 0.7 };
      rubble.burst(at, [14, 14, 14, 4, 4, 1, 1, 70], push);
      thwack(1);
      if (by.harm !== undefined) jolt(0.4);
      else if (by.velocityX || by.velocityZ) jolt(0.22);
      if (id.startsWith(OFFICER)) {
        setOfficers((now) => now.filter((each) => each.id !== id));
        return trouble('bumpSeparator');
      }
      if (cityRef.current.onBlow(id, true)) return;
      if (id.startsWith(GUARD)) {
        live.current.beaten = new Set(live.current.beaten).add(id);
        setBeaten(live.current.beaten);
        return;
      }
      // A blast speaks for itself.
      if (!by.velocityX && !by.velocityZ) return;
      trouble('bump');
      const line = KNOCKED[Math.floor(Math.random() * KNOCKED.length)]!;
      show({ title: by.harm === undefined ? 'Oops' : 'Taken apart', text: line, tone: 'bad' });
    },
    [rubble, trouble, show, positions],
  );

  const crossUntil = useRef(0);
  /** Somebody takes a blow, and minds. */
  const onHurt = useCallback(
    (id: string, at: { x: number; y: number; z: number }, by: Hazard) => {
      rubble.burst(at, [14, 4], { x: by.velocityX * 0.5, z: by.velocityZ * 0.5 }, 0.35);
      thwack(0.35 + (by.harm ?? 0));
      jolt(0.14 + (by.harm ?? 0) * 0.3);
      if (cityRef.current.onBlow(id, false)) return;
      const now = performance.now();
      if (id.startsWith(GUARD) || id.startsWith(OFFICER) || now < crossUntil.current) return;
      crossUntil.current = now + 5000;
      trouble('bump');
      const line = CROSS[Math.floor(Math.random() * CROSS.length)]!;
      show({ title: 'Now you have done it', text: line, tone: 'bad' });
    },
    [rubble, trouble, show],
  );

  /** Someone angry lands one. In a car it is the car that takes it. */
  const onPunch = useCallback(
    (id: string, at: { x: number; y: number; z: number }) => {
      const walker = probe.current?.walker;
      if (!walker) return;
      const vehicle = vehicles.find(({ driven }) => driven);
      if (vehicle) return hurt(vehicle, 0.01);
      hurtPlayer(id.startsWith('gang') ? PUNCH / 2 : PUNCH, {
        x: (walker.x - at.x) * 2,
        z: (walker.z - at.z) * 2,
      });
    },
    [probe, vehicles, hurt, hurtPlayer],
  );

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
  }, [driving, vehicles, frame, probe, setJob, show, trouble]);

  const sheltered = useRef(false);
  /** Whether there is a roof over somebody's head. */
  const roofed = ({ x, y, z }: Place) =>
    walk.query({
      minX: x - 0.4,
      maxX: x + 0.4,
      minY: y + 6,
      maxY: y + 60,
      minZ: z - 0.4,
      maxZ: z + 0.4,
    }).length > 0;
  /** Seconds before another Separator gets out, and how many have, for their names. */
  const footwork = useRef({ wait: 0, count: 0 });
  /** Separators get out of a patrol car that has stopped by the player, and go home again. */
  const deploy = (walker: Place, vehicle: Vehicle | null, speed: number, delta: number) => {
    const { wanted } = pilots;
    const out = officers.filter(({ id, x, z }) => {
      const spot = positions.get(id) ?? { x, z };
      return wanted > 0 && Math.hypot(spot.x - walker.x, spot.z - walker.z) < 75;
    });
    footwork.current.wait -= delta;
    const slow = !vehicle || Math.abs(speed) < 4;
    if (wanted >= 2 && slow && footwork.current.wait <= 0 && out.length < Math.min(3, wanted)) {
      const car = pilots
        .separators()
        .find((each) => each.distance < 26 && Math.abs(each.vehicle.speed) < 7)?.vehicle;
      if (car) {
        footwork.current = { wait: 1.6, count: footwork.current.count + 1 };
        const ahead = forwardOf(car.yaw);
        // On whichever side of it the player is.
        const side = Math.sign(-ahead.z * (walker.x - car.x) + ahead.x * (walker.z - car.z)) || 1;
        out.push({
          id: `${OFFICER}${footwork.current.count}`,
          x: car.x - ahead.z * side * 4,
          z: car.z + ahead.x * side * 4,
          y: car.y,
        });
      }
    }
    if (out.length !== officers.length || out.some((each, i) => each !== officers[i]))
      setOfficers(out);
  };

  const step = (delta: number) => {
    const walker = probe.current?.walker;
    if (!walker || !playing) return;
    const state = live.current;
    const vehicle = vehicles.find(({ id }) => id === driving) ?? null;
    const speed = vehicle?.speed ?? 0;
    // Clear in a cut scene and down in the metro.
    const unseen = director.cutscene !== null || isUnder(frame / 2 - walker.z);
    climate.step(delta, host.clock.time, unseen);
    if (director.step(delta)) {
      // Traffic goes on, and nobody is after anyone.
      pilots.wanted = 0;
      const here = cut.current?.moved ? null : vehicle;
      return pilots.watch(
        { x: walker.x, y: walker.y, z: walker.z, speed: 0, vehicle: here },
        delta,
      );
    }
    pilots.watch({ x: walker.x, y: walker.y, z: walker.z, speed, vehicle }, delta);
    const at = toWorld(walker, frame);
    for (const id of damage.step(delta)) {
      const due = vehicles.find((each) => each.id === id);
      if (due?.settled) explode(due, walker);
    }

    const [closest] = pilots.separators();
    const near = closest?.distance ?? Infinity;
    // Whoever has got out of a patrol car, and the helicopter, which sees everything but through roofs.
    let grab = Infinity;
    for (const [id, spot] of positions)
      if (id.startsWith(OFFICER))
        grab = Math.min(grab, Math.hypot(spot.x - walker.x, spot.z - walker.z));
    const overhead = pilots.skyhook();
    if (overhead) sheltered.current = isUnder(at.z) || roofed(walker);
    const spotted =
      overhead !== null &&
      !sheltered.current &&
      Math.hypot(overhead.x - walker.x, overhead.z - walker.z) < 60;
    const result = stepHeat(state.heat, delta, {
      seen: near < SIGHT || grab < SIGHT || spotted,
      caught: vehicle
        ? near < CAUGHT.driving && Math.abs(speed) < 2.5
        : Math.min(near, grab) < CAUGHT.walking,
    });
    state.heat = result.heat;
    if (result.separated) {
      city.stop();
      report('separated');
      const fine = Math.round(state.studs * 0.1);
      earn(-fine);
      setJob(null);
      pilots.callOff();
      const yard = forecourt(nearestSquare(STATIONS, at));
      host.moveTo(yard.x - frame / 2, 4 * LAYER + 0.5, frame / 2 - yard.z);
      chime('clang');
      show({
        title: 'Separated!',
        text: `Separation Station put you back together, mostly. That is ${fine} studs for parts.`,
        tone: 'bad',
      });
    }
    pilots.wanted = heatLevel(state.heat);
    deploy(walker, vehicle, speed, delta);
    state.health = mend(state.health, delta);
    for (const [id, spot] of broken)
      if (Math.hypot(spot.x - at.x, spot.z - at.z) > 200) broken.delete(id);

    const job = state.active;
    if (job && !result.separated) {
      const next = advance(
        job.job,
        job.progress,
        {
          ...at,
          driving: vehicle !== null,
          heat: pilots.wanted,
          speed,
          lead: job.job.steps[job.progress.step]!.car ? leadOf(pilots, damage, frame) : null,
          beaten: state.beaten.size,
        },
        delta,
      );
      if (next.outcome === 'going') job.progress = next.progress;
      else if (next.outcome === 'step') {
        if (setsOffAlarm(job.job.id, job.progress.step)) trouble('job');
        const { says } = job.job.steps[job.progress.step]!;
        setJob({ ...job, progress: next.progress });
        chime('pick');
        if (says) show({ title: 'All aboard', text: says, tone: 'good' });
      } else if (next.outcome === 'done') finish(job, at);
      else {
        setJob(null);
        chime('place');
        show({ ...FAILED[next.outcome], tone: 'bad' });
      }
    }

    if (!result.separated)
      city.step(
        { walker, at, vehicle, heat: pilots.wanted, job: state.active?.job.id ?? null },
        delta,
      );

    // What is drawn up goes a step ahead of the player, wherever they look.
    if (vehicle && state.drawing !== null) drawUp(null);
    const blueprint = state.drawing === null ? undefined : BLUEPRINTS[state.drawing];
    const yaw = probe.current?.look.yaw ?? 0;
    planned.current = blueprint
      ? {
          blueprint,
          afford: state.bricks >= blueprint.pieces.length,
          lot: lotFor(
            blueprint,
            { ...at, y: walker.y / PLATE_HEIGHT },
            // The scene runs z the other way.
            { dx: -Math.sin(yaw), dz: Math.cos(yaw) },
            (box) => host.piecesIn(box).map((brick) => getWorldBounds(brick)),
          ),
        }
      : null;
    buildings.leave(at, 240);

    // Tills fill, and the marker stood in opens its counter.
    state.tills = trade(state.tills, state.owned, delta);
    const venue = vehicle ? null : venueAt(at.x, at.z);
    if (venue?.id !== state.counter?.id) turnTo(venue && { id: venue.id, index: 0 });
    for (const house of VENUES) {
      const { garage: drive } = house;
      if (!drive || !state.owned.has(house.id)) continue;
      const mine = vehicles.find(({ id }) => id === house.id.replace('house', 'kept'))!;
      const car = state.garages[house.id];
      // Off the map still, on loading or after every vehicle was sent back to its spot.
      if (car && !mine.driven && mine.x < -400) garage(house, car);
      if (!vehicle || Math.abs(speed) > 1.5 || Math.hypot(drive.x - at.x, drive.z - at.z) > 5)
        continue;
      if (vehicle === mine) {
        if (damage.level(mine.id)) damage.mend(mine.id);
        continue;
      }
      if (!fitsGarage(vehicle.kind) || heatLevel(state.heat)) continue;
      const { kind, paint } = vehicle;
      state.garages = {
        ...state.garages,
        [house.id]: { kind, ...(paint === undefined ? {} : { paint }) },
      };
      host.moveTo(house.x - frame / 2, CITY_LAYER * LAYER + 0.5, frame / 2 - house.z);
      pilots.wreck(vehicle);
      garage(house, state.garages[house.id]!);
      chime('all');
      show({
        title: 'Yours now',
        text: 'Finders, keepers. It will be here when you come back.',
        tone: 'good',
      });
      break;
    }

    // The metro: stairs lead down and up, trains come when called, and stopping one well pays.
    const under = isUnder(at.z);
    if (under !== below) setBelow(under);
    const held = arriving.current;
    if (held) {
      Object.assign(walker, { x: held.x, y: held.y, z: held.z, velocityY: 0 });
      const ground = walk.query({
        minX: held.x - 1,
        maxX: held.x + 1,
        minY: held.y - 1.5,
        maxY: held.y,
        minZ: held.z - 1,
        maxZ: held.z + 1,
      });
      const { x, z } = toWorld(held, frame);
      const drawn = host.isDrawn(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK)));
      if ((ground.length && drawn) || performance.now() > held.until) {
        arriving.current = null;
        setDark(false);
        setHops((count) => count + 1);
      }
    } else if (!vehicle) {
      const through = throughStairs(at);
      if (through) travel(through.stop, through.to);
    }
    const waiting = vehicle ? null : waitingAt(at);
    if (waiting === null) conductor.forget();
    else conductor.call(waiting);
    const { current: change } = crossing;
    if (vehicle?.kind === 'metro') {
      // Between the tunnels and the bridge the train is somewhere else from one moment to the next. It
      // waits there in the dark until there is something to see.
      const { train, path } = vehicle.rail!;
      const last = lastTrain.current;
      if (last && !change && Math.hypot(last.x - vehicle.x, last.z - vehicle.z) > 200) {
        crossing.current = {
          speed: train.speed,
          distance: train.distance,
          from: performance.now(),
        };
        setDark(true);
      } else if (change) {
        const ahead = Math.sign(change.speed) || 1;
        // What is nearest, and on both sides of the line.
        const loaded = [0, 26].every((studs) => {
          const rail = path.pointAt(change.distance + ahead * studs);
          const { x, z } = toWorld(rail, frame);
          return [-24, 0, 24].every((side) =>
            host.isDrawn(chunkKey(Math.floor(x / CHUNK), Math.floor((z + side) / CHUNK))),
          );
        });
        const waited = performance.now() - change.from;
        const over = (loaded && waited > 600) || waited > 4500;
        train.distance = change.distance;
        train.speed = over ? change.speed : 0;
        if (over) {
          crossing.current = null;
          setDark(false);
          setHops((count) => count + 1);
        }
      }
      // In the open it takes it easy: there is something to see, and it has to be there in time.
      if (!isUnder(at.z) && !crossing.current)
        train.speed = Math.max(-SCENIC, Math.min(SCENIC, train.speed));
      lastTrain.current = { x: vehicle.x, z: vehicle.z };
      const stop = nearestStop(middleOfTrain(vehicle));
      if (Math.abs(speed) > 3) {
        if (stop.off > 40) served.current = null;
      } else if (
        Math.abs(speed) < 0.3 &&
        stop.off < CLOSE_ENOUGH &&
        served.current !== stop.index
      ) {
        // Where the player got in does not count.
        if (served.current !== null || state.rides) {
          report('metro');
          earn(STOP_PAY);
          chime('done');
          show({
            title: METRO_STOPS[stop.index]!.name,
            text: `${STOP_PAY} studs. Nobody fell over, mostly because nobody can sit.`,
            tone: 'good',
          });
        }
        served.current = stop.index;
      }
      if (Math.abs(speed) > 3) state.rides = true;
    } else {
      lastTrain.current = null;
      if (change) {
        crossing.current = null;
        setDark(false);
      }
      state.rides = false;
      served.current = null;
    }

    // Off the lot, it was not a test drive.
    if (testDrive.current && vehicle?.id === testDrive.current && !onLot(at)) {
      testDrive.current = null;
      trouble('borrow');
      show({
        title: 'That is some test drive',
        text: 'The dealer has told the Separators. He told them the price first, and then the colour.',
        tone: 'bad',
      });
    }

    // Paint shops: roll in, stop, come out another colour.
    if (vehicle && Math.abs(speed) < 2 && SPRAYABLE.has(vehicle.kind))
      for (const [i, { square }] of PAINT_SHOPS.entries()) {
        const cost = state.owned.has(`paint${i}`) ? 0 : RESPRAY;
        const inside = at.x > square.x0 && at.x < square.x1 && at.z > square.z0 && at.z < square.z1;
        if (!inside || resprayed.current === vehicle.id) continue;
        if (!heatLevel(state.heat) && damage.level(vehicle.id) < 0.1) continue;
        if (near < 22 || state.studs < cost) continue;
        resprayed.current = vehicle.id;
        const others = PAINTS.filter((paint) => paint !== vehicle.paint);
        vehicle.paint = others[Math.floor(Math.random() * others.length)]!;
        earn(-cost);
        damage.mend(vehicle.id);
        state.heat = calm();
        pilots.callOff();
        chime('all');
        show({
          title: "Spray It Don't Say It",
          text: `New colour, dents clicked out. ${cost ? `${cost} studs` : 'On the house'}, no questions.`,
          tone: 'good',
        });
      }
    if (Math.abs(speed) > 5) resprayed.current = null;

    if (!vehicle)
      LOST_BRICKS.forEach((spot, index) => {
        if (state.found.has(index) || Math.hypot(spot.x - at.x, spot.z - at.z) > 1.6) return;
        state.found = new Set(state.found).add(index);
        setFound(state.found);
        earn(LOST_BRICK_PAY);
        chime('pick');
        show({
          title: 'OUCH!',
          text: `You found a lost brick with your foot. ${state.found.size} of ${LOST_BRICKS.length}.`,
          tone: 'good',
        });
      });

    // The map follows whoever is followed, in steps.
    const lead = state.active?.job.steps[state.active.progress.step]?.car
      ? leadOf(pilots, damage, frame)
      : null;
    if (lead && !lead.gone)
      setQuarry((now) => (now && Math.hypot(now.x - lead.x, now.z - lead.z) < 12 ? now : lead));

    const next = {
      level: heatLevel(state.heat),
      held: Math.round((state.heat.held / SEPARATE_SECONDS) * 10) / 10,
      cooling: heatLevel(state.heat) > 0 && state.heat.hidden > 1,
      left: state.active?.progress.left == null ? null : Math.ceil(state.active.progress.left),
      wear: vehicle ? Math.round(damage.level(vehicle.id) * 20) / 20 : 0,
      health: Math.ceil(state.health.left * 20) / 20,
      meter: Math.round((state.active?.progress.meter ?? 0) * 40) / 40,
      line: vehicle?.kind === 'metro' ? lineTo(vehicle) : '',
      away:
        lead && state.active?.job.steps[state.active.progress.step]?.kind === 'tail'
          ? tailing(Math.hypot(lead.x - at.x, lead.z - at.z))
          : '',
      no: planned.current
        ? planned.current.afford
          ? (planned.current.lot.no ?? '')
          : 'Smash something for more bricks'
        : '',
      till: Math.floor(state.tills.get(state.counter?.id ?? '') ?? 0),
      burning: vehicle ? damage.burning(vehicle.id) : false,
    };
    setHud((now) =>
      now.level === next.level &&
      now.held === next.held &&
      now.cooling === next.cooling &&
      now.left === next.left &&
      now.wear === next.wear &&
      now.burning === next.burning &&
      now.health === next.health &&
      now.till === next.till &&
      now.meter === next.meter &&
      now.line === next.line &&
      now.away === next.away &&
      now.no === next.no
        ? now
        : next,
    );
  };
  const resprayed = useRef<string | null>(null);

  const finish = (current: Active, at: Spot) => {
    earn(current.job.pay);
    chime('done');
    if (current.job.id === 'fare') {
      show({
        title: `Fare paid: ${current.job.pay} studs`,
        text: `Five studs out of five.${live.current.fares ? ` That is ${live.current.fares + 1} in a row, and they tip for that.` : ''}`,
        tone: 'good',
      });
      const fare = nextFare(at, Math.random, ++live.current.fares, stranger(Math.random));
      live.current.fare = fare;
      return setJob(fareJob(fare));
    }
    if (city.finish(current.job, at)) return;
    const job = jobById(current.job.id)!;
    live.current.done = new Set(live.current.done).add(job.id);
    setDone(live.current.done);
    setJob(null);
    if (isStory(job.id)) report(job.id === FINALE ? 'finale' : 'story');
    if (job.id === FINALE) {
      live.current.owned = new Set(live.current.owned).add(MANOR);
      setOwned(live.current.owned);
      chime('all');
      return director.play(ending(leftToDo(live.current)), () =>
        show({
          title: `${job.pay.toLocaleString()} studs and a manor`,
          text: 'Bricksby Manor is yours. Max left the key in the box, with himself.',
          tone: 'good',
        }),
      );
    }
    if (isStory(job.id)) return director.play(bow(job));
    show({
      title: `${job.name}: ${job.pay} studs`,
      text: `${job.giver.name}: ${job.thanks}`,
      tone: 'good',
    });
  };

  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  const onFrame = useCallback((delta: number) => stepRef.current(delta), []);

  const talkTo = (id: string) => {
    if (city.owns(id)) return city.talkTo(id);
    const job = jobsOpen(live.current.done).find((each) => giverId(each) === id);
    if (!job) return;
    const { giver } = job;
    const voice = voiceFor(job.id.length * 977 + job.pay, giver.voice);
    const say = (text: string) => speak(id, giver.name, text, voice);
    const state = live.current;
    if (state.active?.job.id === job.id)
      return say(`${job.steps[state.active.progress.step]!.text}. Off you pop.`);
    if (state.active || city.busy()) return say('You look busy. Come back when you are done.');
    if (state.done.has(job.id)) return say(job.thanks);
    // Whoever has heard it all before, and made a mess of it, is only told the last of it.
    const count = asked.get(id) ?? 0;
    say(job.ask[count]!);
    if (count + 1 < job.ask.length) return void asked.set(id, count + 1);
    asked.set(id, job.ask.length - 1);
    chime('start');
    setJob({ job, progress: begin(job) });
  };

  const talkRef = useRef(talkTo);
  useEffect(() => {
    talkRef.current = talkTo;
  });

  const findRef = useRef(find);
  useEffect(() => {
    findRef.current = find;
  });

  const doing = active ? active.job.steps[active.progress.step]! : null;
  /** The signs over what the job in hand is about, in scene units. */
  const marks = (): readonly Mark[] => {
    const now = live.current.active;
    const step = now?.job.steps[now.progress.step];
    if (!step) return city.marks();
    if (step.kind === 'fight')
      return [...positions]
        .filter(([id]) => id.startsWith(GUARD))
        .map(([, { x, y, z }]) => ({ x, y: y + 6.4, z, label: 'Max’s people', tone: 'foe' }));
    const lead = step.car ? pilots.part('actor0') : null;
    if (lead && !lead.gone) {
      const { x, y, z } = lead.vehicle;
      const signs: Mark[] = [
        {
          x,
          y: y + 7,
          z,
          label: step.sign ?? step.text,
          tone: step.kind === 'guard' ? 'friend' : 'goal',
        },
      ];
      // Whoever is after it, once they come out of hiding.
      for (const id of ['actor1', 'actor2', 'actor3']) {
        const foe = pilots.part(id);
        if (foe && !foe.gone && foe.hunting)
          signs.push({
            x: foe.vehicle.x,
            y: foe.vehicle.y + 6,
            z: foe.vehicle.z,
            label: 'Ram this one',
            tone: 'foe',
          });
      }
      return signs;
    }
    const height = brickamiColumn(seed, Math.floor(step.x), Math.floor(step.z)).height * LAYER;
    return [
      {
        x: step.x - frame / 2,
        y: height + 7,
        z: frame / 2 - step.z,
        label: step.sign ?? (step.by === 'wheels' ? 'Drive here' : 'Go here'),
        tone: 'goal',
      },
    ];
  };
  const goal = doing && (doing.kind === 'stop' ? { ...doing, ...quarry } : doing);
  const pins = useMemo<MapPin[]>(
    () => [
      ...jobsOpen(done)
        .filter((job) => !done.has(job.id) && job.id !== active?.job.id)
        .map((job) => ({
          x: job.giver.x,
          z: job.giver.z,
          kind: 'jobs',
          icon: job.icon,
          name: job.giver.name,
        })),
      ...VENUES.flatMap((venue): MapPin[] => {
        const mine = owned.has(venue.id);
        // The paint shops and the metro are on the map as it is.
        if (venue.kind === 'metro') return [];
        if (venue.kind === 'business' && !mine) return [];
        const icon = venue.kind === 'business' ? '💰' : mine ? '🔑' : venue.icon;
        const price = venue.price && !mine ? ` (${venue.price})` : '';
        return [{ x: venue.x, z: venue.z, kind: 'shops', icon, name: `${venue.name}${price}` }];
      }),
      ...(goal && active
        ? [
            quarry && doing?.kind !== 'stop'
              ? { ...quarry, icon: '🚗', target: true }
              : { x: goal.x, z: goal.z, icon: '📍', target: true },
          ]
        : []),
      ...city.pins,
    ],
    [done, active, goal, doing, quarry, owned, city.pins],
  );
  const venue = counter && venueById(counter.id);
  const offers = venue
    ? offersAt(venue, { studs, carried, owned, tills: new Map([[venue.id, hud.till]]) })
    : [];
  const people = useMemo(
    () => ({
      positions,
      specs: (context: PeopleContext) => [
        ...giverSpecs(jobsOpen(done), context),
        ...guardSpecs(active?.job.steps[active.progress.step], beaten, context),
        ...officerSpecs(officers, context),
        ...cityRef.current.specs(context, active?.job.steps ?? [], active?.progress.step ?? 0),
      ],
      hazards,
      scares: city.scares,
      onScared: (id: string) => cityRef.current.onScared(id),
      onKnocked,
      onHurt,
      onPunch,
    }),
    [
      positions,
      hazards,
      onKnocked,
      onHurt,
      onPunch,
      done,
      active,
      beaten,
      officers,
      city.scares,
      city.revision,
    ],
  );

  return {
    outfit,
    scene: (
      <>
        <Arsenal
          frame={frame}
          probe={probe}
          active={playing && driving === null && !director.cutscene}
          weapon={weapon}
          strikes={strikes}
          targets={targets}
          counter={counter ? accept : drawing === null ? null : build}
          onBuild={() => {
            if (!live.current.counter) drawUp(live.current.drawing === null ? 0 : null);
          }}
          onUse={useShot}
          onLand={land}
          onSwing={swingAt}
          onPick={choose}
          onFind={find}
        />
        <RunScene
          seed={seed}
          onFrame={onFrame}
          frame={frame}
          goal={doing?.car ? null : goal}
          vehicles={vehicles}
          marked={doing?.car ? 'actor0' : null}
          found={found}
          owned={owned}
          bare={director.cutscene !== null}
        />
        {director.scene}
        {city.scene}
        <Ghost plan={planned} frame={frame} />
        <Debris rubble={rubble} />
        <Apron frame={frame} probe={probe} vehicles={vehicles} walk={walk} />
        <Toppled fallen={fallenOver} frame={frame} />
        <TrafficLights frame={frame} probe={probe} time={signalTime} broken={broken} />
        {playing && !director.cutscene && <Markers marks={marks} />}
        <Skyhook pilots={pilots} probe={probe} covered={sheltered} />
        <Windmill frame={frame} probe={probe} broken={broken} />
        <Blasts fireworks={fireworks} damage={damage} vehicles={vehicles} />
        <Headlights vehicles={vehicles} clock={host.clock} weather={climate} />
        <Skyline seed={seed} frame={frame} clock={host.clock} weather={climate} />
        <Rain
          weather={climate}
          probe={probe}
          walk={walk}
          seed={seed}
          frame={frame}
          playing={playing}
        />
        <StreetLights
          seed={seed}
          frame={frame}
          clock={host.clock}
          probe={probe}
          broken={broken}
          fireworks={fireworks}
          weather={climate}
        />
      </>
    ),
    cutscene: director.cutscene,
    hushMusic: radio.on,
    driveHint: radio.hint,
    overlay:
      playing &&
      (director.overlay ?? (
        <>
          {(dark || hops > 0) && (
            <div key={dark ? 'dark' : hops} className={dark ? 'hop dark' : 'hop'} aria-hidden />
          )}
          {/* What to do, who is after you and what just happened, one under the other. */}
          <div className="run-top">
            {active && goal && (
              <JobCard
                // Anew for every step, so that each comes in where it is seen.
                key={`${active.job.id}${active.progress.step}`}
                driving={driving !== null}
                away={hud.away}
                icon={active.job.icon}
                name={active.job.name}
                step={goal}
                left={hud.left}
                heat={hud.level}
                meter={hud.meter}
              />
            )}
            {!active && city.overlay}
            {!active && !city.overlay && hud.line && (
              <div className="job-card plain" role="status">
                <span aria-hidden>🚇</span>
                <div>
                  <small>Brickami Metro</small>
                  <strong>{hud.line}</strong>
                </div>
              </div>
            )}
            {hud.level > 0 && (
              <div className={hud.cooling ? 'heat cooling' : 'heat'} role="status">
                <span aria-label={`Heat ${hud.level} of ${MAX_HEAT}`}>
                  {Array.from({ length: MAX_HEAT }, (_, i) => (
                    <i key={i} className={i < hud.level ? 'on' : undefined} />
                  ))}
                </span>
                <strong>
                  {hud.held > 0
                    ? 'Move! They are pulling!'
                    : hud.cooling
                      ? 'Lying low…'
                      : [
                          '',
                          'Separators!',
                          'On foot, too!',
                          'Roads are blocked!',
                          'Get under cover!',
                        ][hud.level]}
                </strong>
                {hud.held > 0 && <em style={{ width: `${hud.held * 100}%` }} />}
              </div>
            )}
            {radio.card}
            {card && (
              <div key={card.title + card.text} className={`run-card ${card.tone}`} role="status">
                <strong>{card.title}</strong>
                <span>{card.text}</span>
              </div>
            )}
          </div>
          {hud.health < 1 && (
            <div className={hud.health < 0.35 ? 'grip health low' : 'grip health'} role="status">
              <strong>Holding together</strong>
              <span>
                <i style={{ width: `${hud.health * 100}%` }} />
              </span>
            </div>
          )}
          {hud.wear > 0 && (
            <div className={hud.burning ? 'grip burning' : 'grip'} role="status">
              <strong>{hud.burning ? 'Get out!' : 'Clutch power'}</strong>
              <span>
                <i style={{ width: `${(1 - hud.wear) * 100}%` }} />
              </span>
            </div>
          )}
          {driving === null && venue && (
            <Counter venue={venue} offers={offers} index={counter.index} studs={studs} />
          )}
          {driving === null && !venue && drawing !== null && (
            <Drawing index={drawing} bricks={bricks} no={hud.no} />
          )}
          {driving === null && !venue && drawing === null && (
            <>
              {weapon.kind !== 'swing' && <div className="sight" aria-hidden />}
              <div className={`in-hand ${weapon.rarity}`} role="status">
                <strong>{weapon.name}</strong>
                <span>
                  {weapon.ammo ? `${carried.get(weapon.id) ?? 0} left · ` : ''}
                  <UseHint />{' '}
                  {weapon === FISTS
                    ? 'punch'
                    : { swing: 'swing', shoot: 'fire', throw: 'throw' }[weapon.kind]}{' '}
                  · <Key k="B" pad="LT" /> build
                  {carried.size > 0 && (
                    <>
                      {' '}
                      · <Key k="Q" pad="RB" /> next
                    </>
                  )}
                </span>
              </div>
            </>
          )}
        </>
      )),
    status: (
      <span className="studs">
        {studs.toLocaleString()} studs · {bricks} bricks
        <br />
        story {STORY.filter(({ id }) => done.has(id)).length}/{STORY.length} · jobs{' '}
        {JOBS.filter(({ id }) => done.has(id)).length}/{JOBS.length} · lost bricks {found.size}/
        {LOST_BRICKS.length} · weapons {carried.size}/{WEAPONS.length - 1}
        <br />
        {city.status}
      </span>
    ),
    pins,
    people,
    standing,
    indoors: below,
    weather: climate,
    save: () =>
      ({
        studs: live.current.studs,
        done: [...live.current.done],
        found: [...live.current.found],
        weapons: packWeapons(live.current.carried),
        held: live.current.held,
        bricks: live.current.bricks,
        buildings: buildings.save(),
        city: city.save(),
        radio: radio.save(),
        estate: {
          owned: [...live.current.owned],
          tills: Object.fromEntries(live.current.tills),
          garages: live.current.garages,
        },
      }) satisfies Kept,
    owns: (id) =>
      city.owns(id) || id.startsWith('job:') || id.startsWith(GUARD) || id.startsWith(OFFICER),
    talkTo,
    nameOf: (id) => city.nameOf(id) ?? jobById(id.replace('job:', ''))?.giver.name ?? null,
    action: () => null,
    changeHat: () => false,
  };
}

/** What is on offer at the marker stood in, the one picked and those either side of it. */
function Counter({
  venue,
  offers,
  index,
  studs,
}: {
  venue: Venue;
  offers: readonly Offer[];
  index: number;
  studs: number;
}) {
  const from = Math.max(0, Math.min(index - 2, offers.length - 5));
  const pad = useUsingPad();
  return (
    <div className="counter" role="status">
      <header>
        <strong>
          {venue.icon} {venue.name}
        </strong>
        <span>{studs.toLocaleString()} studs</span>
      </header>
      <ul>
        {offers.slice(from, from + 5).map((offer, i) => (
          <li
            key={offer.id}
            className={[from + i === index ? 'picked' : '', offer.no ? 'no' : ''].join(' ')}
          >
            <span>
              {offer.name}
              <small>{offer.no ?? offer.detail}</small>
            </span>
            {offer.price > 0 && !offer.full && <b>{offer.price}</b>}
            {offer.free && <b>free</b>}
          </li>
        ))}
      </ul>
      <footer>
        <kbd>{pad ? 'RT' : 'G'}</kbd> {pad ? '' : 'or click '}to take it
        {offers.length > 1 && (
          <>
            {' '}
            · <kbd>{pad ? 'LB' : 'Q'}</kbd> {pad ? <kbd>RB</kbd> : 'or wheel'} to choose
          </>
        )}
      </footer>
    </div>
  );
}

/** What is being built, what it takes, and why it cannot go there. */
function Drawing({ index, bricks, no }: { index: number; bricks: number; no: string }) {
  const pad = useUsingPad();
  return (
    <div className="counter" role="status">
      <header>
        <strong>🧱 Building</strong>
        <span>{bricks} bricks</span>
      </header>
      <ul>
        {BLUEPRINTS.map(({ id, name, detail, pieces }, i) => (
          <li
            key={id}
            className={[i === index ? 'picked' : '', pieces.length > bricks ? 'no' : ''].join(' ')}
          >
            <span>
              {name}
              <small>{(i === index && no) || detail}</small>
            </span>
            <b>{pieces.length}</b>
          </li>
        ))}
      </ul>
      <footer>
        <kbd>{pad ? 'RT' : 'G'}</kbd> {pad ? '' : 'or click '}to build ·{' '}
        <kbd>{pad ? 'RB' : 'Q'}</kbd> next · <kbd>{pad ? 'LT' : 'B'}</kbd> done
      </footer>
    </div>
  );
}

/** What to press to use what is in hand. */
function UseHint() {
  return useUsingPad() ? (
    <>
      <kbd>RT</kbd> to
    </>
  ) : (
    <>
      <kbd>G</kbd> or click to
    </>
  );
}

/** What a player who has seen the ending can still get up to. */
function leftToDo({ done, found }: { done: ReadonlySet<string>; found: ReadonlySet<number> }) {
  const errands = JOBS.filter(({ id }) => !done.has(id)).length;
  const lost = LOST_BRICKS.length - found.size;
  const parts = [
    ...(errands
      ? [`${errands} ${errands > 1 ? 'people still want' : 'person still wants'} errands run`]
      : []),
    ...(lost
      ? [
          `${lost} lost ${lost > 1 ? 'bricks are' : 'brick is'} still out there, for whoever walks barefoot`,
        ]
      : []),
  ];
  return parts.length
    ? `Do not go sitting down. ${parts.join(', and ')}.`
    : 'You have done everything there is to do. You could always knock it down and start again.';
}

const toWorld = (at: Spot, frame: number): Spot => ({ x: at.x + frame / 2, z: frame / 2 - at.z });

/** Whoever has a job to give, standing where they wait. */
function giverSpecs(
  jobs: readonly Job[],
  { terrain, buildArea, keys, isLoaded }: PeopleContext,
): WandererSpec[] {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return jobs
    .filter(({ giver }) =>
      keys.has(chunkKey(Math.floor(giver.x / CHUNK), Math.floor(giver.z / CHUNK))),
    )
    .map((job) => ({
      id: giverId(job),
      x: job.giver.x - buildArea / 2,
      z: buildArea / 2 - job.giver.z,
      y:
        terrain.column(Math.floor(job.giver.x), Math.floor(job.giver.z)).height * LAYER - LAYER / 2,
      look: { kind: 'minifig', outfit: job.giver.outfit },
      seed: job.pay,
      temper: 'friendly',
      steady: true,
      pace: 0.25,
      rules: { leash: 1.5, canWalk },
    }));
}

const OFFICER = 'officer:';
interface Officer extends Place {
  id: string;
}
/** The Separators on foot: they go straight for the player. */
const officerSpecs = (
  officers: readonly Officer[],
  { terrain, buildArea, isLoaded }: PeopleContext,
): WandererSpec[] => {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return officers.map(({ id, x, y, z }, index) => ({
    id,
    x,
    y,
    z,
    look: { kind: 'minifig', outfit: SEPARATOR },
    seed: 900 + index,
    hostile: true,
    talks: false,
    temper: 'calm',
    pace: 0.5,
    rules: { leash: 60, canWalk },
  }));
};

const GUARD = 'guard:';
/** Everyone guarding what a step is about, but for those already taken apart. */
function guardSpecs(
  step: Step | undefined,
  beaten: ReadonlySet<string>,
  { terrain, buildArea, keys, isLoaded }: PeopleContext,
): WandererSpec[] {
  const { canWalk } = wanderRules(terrain, buildArea, isLoaded);
  return (step?.guards ?? []).flatMap(({ x, z }, index): WandererSpec[] => {
    const id = `${GUARD}${index}`;
    if (beaten.has(id) || !keys.has(chunkKey(Math.floor(x / CHUNK), Math.floor(z / CHUNK))))
      return [];
    return [
      {
        id,
        x: x - buildArea / 2,
        z: buildArea / 2 - z,
        y: terrain.column(Math.floor(x), Math.floor(z)).height * LAYER - LAYER / 2,
        look: { kind: 'minifig', outfit: HENCHMAN },
        seed: 400 + index,
        hostile: true,
        talks: false,
        temper: 'calm',
        pace: 0.4,
        rules: { leash: 6, canWalk },
      },
    ];
  });
}

/** Puts the cars a step is about on the road; `early`, they wait there for it to begin. */
function stage(
  pilots: Pilots,
  vehicles: readonly Vehicle[],
  step: Step | undefined,
  early: boolean,
) {
  const car = step?.car;
  if (!step || !car) return pilots.dismiss();
  // Already there, from the step before: off it goes.
  if (
    !early &&
    pilots.part('actor0') &&
    !pilots.part('actor0')!.gone &&
    staged.get(pilots) === step
  )
    return pilots.direct('actor0', { waiting: false });
  staged.set(pilots, step);
  pilots.dismiss();
  const lead = vehicles.find(({ id }) => id === 'actor0');
  if (!lead) return;
  lead.kind = car.kind ?? 'car';
  lead.paint = car.paint;
  pilots.cast('actor0', car, {
    goals: (step.route ?? [step]).map(({ x, z }) => nearestJunction(x, z)),
    loops: step.route !== undefined,
    pace:
      { tail: 14, stop: car.kind === 'racecar' ? 21 : 18, guard: 15 }[step.kind as string] ?? 12,
    rush: step.kind !== 'tail',
    waiting: early,
    ...(step.kind === 'tail' ? {} : { waits: step.kind === 'stop' ? 110 : 62 }),
  });
  const way = wayTo(nearestJunction(car.x, car.z), nearestJunction(step.x, step.z));
  step.ambush?.forEach((share, i) => {
    const after = vehicles.find(({ id }) => id === `actor${i + 1}`);
    if (!after) return;
    pilots.cast(after.id, JUNCTIONS[way[Math.floor(way.length * share)]!]!, {
      goals: [nearestJunction(car.x, car.z)],
      pace: 21,
      rush: true,
      waiting: true,
      prey: 'actor0',
    });
  });
}
/** The step whose cars are out, by whose they are. */
const staged = new WeakMap<Pilots, Step>();

/** The car the step is about, as it is now. */
function leadOf(pilots: Pilots, damage: Damage, frame: number): Lead | null {
  const part = pilots.part('actor0');
  if (!part) return null;
  const { vehicle, arrived, gone } = part;
  return { ...toWorld(vehicle, frame), wear: damage.level(vehicle.id), arrived, gone };
}

const FAILED: Record<Exclude<Outcome, 'going' | 'step' | 'done'>, Omit<Card, 'tone'>> = {
  late: { title: 'Too slow!', text: 'Somebody rebuilt it without you.' },
  seen: { title: 'Spotted!', text: 'He waved. That is never a good sign.' },
  lost: { title: 'Lost them', text: 'One car looks a lot like another when it snaps together.' },
  wrecked: { title: 'In pieces', text: 'That was the one thing it was not supposed to be in.' },
};

/** What to do about how far behind somebody is. */
const tailing = (studs: number) =>
  studs < TAIL.near + 4
    ? 'Too close! Drop back'
    : studs > TAIL.far - 14
      ? 'Losing them! Catch up'
      : '';

/** What a train's driver has to know: which stop is next, and how far. */
function lineTo(train: Vehicle) {
  const middle = middleOfTrain(train);
  const { index, off } = nearestStop(middle);
  if (off < CLOSE_ENOUGH) return METRO_STOPS[index]!.name;
  const next = nextStop(middle);
  const studs = Math.round(next.studs / 10) * 10;
  return `Next stop: ${METRO_STOPS[next.index]!.name}, ${studs} studs`;
}

/** Steps the game each frame, and draws where to go and the bricks still lost. */
function RunScene({
  seed,
  onFrame,
  frame,
  goal,
  vehicles,
  marked,
  found,
  owned,
  bare,
}: {
  seed: number;
  onFrame: (delta: number) => void;
  frame: number;
  goal: Step | null;
  vehicles: readonly Vehicle[];
  /** The vehicle a job is about, by ID. */
  marked: string | null;
  found: ReadonlySet<number>;
  owned: ReadonlySet<string>;
  /** Without its markers, for a cut scene. */
  bare: boolean;
}) {
  const { invalidate, scene, gl } = useThree();
  // For measuring in development: what is in the scene, and what a frame of it costs.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { brickAndRunScene: { scene, gl } });
  }, [scene, gl]);
  const beacon = useRef<Mesh>(null);
  const arrow = useRef<Mesh>(null);
  const bricks = useRef<Group>(null);
  // Before the vehicles move, so they go by where the player is now.
  useFrame(({ clock, camera }, delta) => {
    onFrame(Math.min(delta, 0.1));
    const time = clock.elapsedTime;
    if (beacon.current) beacon.current.rotation.y = time;
    const car = marked === null ? undefined : vehicles.find(({ id }) => id === marked);
    if (arrow.current) {
      arrow.current.visible = car?.settled ?? false;
      if (car) {
        // Never smaller than can be made out, however far ahead it is.
        const far = Math.hypot(car.x - camera.position.x, car.z - camera.position.z);
        const size = Math.max(1, far / 26);
        arrow.current.scale.setScalar(size);
        arrow.current.position.set(
          car.x,
          car.y + 5.6 + size * 1.4 + Math.sin(time * 4) * 0.4,
          car.z,
        );
      }
      arrow.current.rotation.y = time * 2;
    }
    if (bricks.current) for (const brick of bricks.current.children) brick.rotation.y = time * 1.4;
    invalidate();
  }, -1);
  // On the ground, which up the mountain is a long way up.
  const place = ({ x, z }: Spot) =>
    [
      x - frame / 2,
      brickamiColumn(seed, Math.floor(x), Math.floor(z)).height * LAYER,
      frame / 2 - z,
    ] as const;
  const markers = useMemo(
    () =>
      VENUES.map(({ id, kind, x, z, below }) => (
        <mesh
          key={id}
          position={[x - frame / 2, (below ? PLATFORM : CITY_LAYER) * LAYER + 0.7, frame / 2 - z]}
          raycast={() => null}
        >
          <cylinderGeometry args={[2, 2, 1.4, 20, 1, true]} />
          <meshBasicMaterial
            color={
              kind === 'metro'
                ? '#4da3ff'
                : kind === 'shop'
                  ? '#ff8a2b'
                  : owned.has(id)
                    ? '#8fe0c8'
                    : '#ffd83d'
            }
            transparent
            opacity={0.5}
            depthWrite={false}
            side={2}
          />
        </mesh>
      )),
    [frame, owned],
  );
  // The game renders each time a chunk arrives; these change only when one is found.
  const lost = useMemo(
    () => (
      <group ref={bricks}>
        {LOST_BRICKS.map((spot, index) => {
          if (found.has(index)) return null;
          const [x, y, z] = [spot.x - frame / 2, 4 * LAYER, frame / 2 - spot.z] as const;
          return (
            <group key={index} position={[x, y + 0.3, z]}>
              <mesh raycast={() => null}>
                <boxGeometry args={[1.6, 0.96, 0.8]} />
                <meshStandardMaterial color="#e8402a" emissive="#7a1408" />
              </mesh>
              {[-0.4, 0.4].map((stud) => (
                <mesh key={stud} position={[stud, 0.56, 0]} raycast={() => null}>
                  <cylinderGeometry args={[0.24, 0.24, 0.16, 12]} />
                  <meshStandardMaterial color="#e8402a" emissive="#7a1408" />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>
    ),
    [frame, found],
  );
  return (
    <>
      {goal && !bare && (
        <mesh ref={beacon} position={place(goal)} raycast={() => null}>
          <cylinderGeometry args={[5, 5, 60, 8, 1, true]} />
          <meshBasicMaterial
            color="#ff8a5c"
            transparent
            opacity={0.28}
            depthWrite={false}
            side={2}
          />
        </mesh>
      )}
      {/* Over the car a job is about, and seen through whatever is in between. */}
      <mesh ref={arrow} visible={false} rotation-x={Math.PI} raycast={() => null}>
        <coneGeometry args={[0.9, 1.8, 4]} />
        <meshBasicMaterial color="#ff8a5c" depthTest={false} transparent fog={false} />
      </mesh>
      {lost}
      <group visible={!bare}>{markers}</group>
    </>
  );
}

function JobCard({
  icon,
  name,
  step,
  left,
  heat,
  meter,
  driving,
  away,
}: {
  icon: string;
  name: string;
  step: Step;
  left: number | null;
  heat: number;
  meter: number;
  driving: boolean;
  /** How a tail is going, by how far off it is. */
  away: string;
}) {
  const label = step.kind && METERS[step.kind];
  return (
    <div className="job-card" role="status">
      <span aria-hidden>{icon}</span>
      <div>
        <small>{name}</small>
        <strong>{step.clean && heat > 0 ? 'Shake off the Separators first' : step.text}</strong>
        <em className={away ? 'warn' : undefined}>{away || howTo(step, { driving, heat })}</em>
        {label && (
          <div className={step.kind === 'tail' && meter > 0.5 ? 'meter low' : 'meter'}>
            <small>{label}</small>
            <span>
              <i style={{ width: `${(step.kind === 'guard' ? 1 - meter : meter) * 100}%` }} />
            </span>
          </div>
        )}
      </div>
      {left !== null && <time className={left <= 10 ? 'late' : undefined}>{left}</time>}
    </div>
  );
}

/** What the bar on a job's card stands for, by the kind of step. */
const METERS: Record<NonNullable<Step['kind']>, string> = {
  tail: 'Suspicion',
  stop: 'Damage',
  guard: 'Holding together',
  hold: 'Nearly there',
  fight: 'In pieces',
};
