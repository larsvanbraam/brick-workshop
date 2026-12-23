import { useCallback, useEffect, useRef } from 'react';
import { PLATE_HEIGHT } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';
import { jolt } from '@brick-workshop/game/feel.ts';
import { LAYER, toScene, toWorld } from '@brick-workshop/game/frame.ts';
import { VEHICLES, forwardOf } from '@brick-workshop/vehicles/vehicle';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import { comeOff, comesApart, shedding } from '@brick-workshop/vehicles/shed';
import type { Shed } from '@brick-workshop/vehicles/shed';
import { CITY_LAYER, HOSPITALS, forecourt, nearestSquare } from '../../world/map/map.ts';
import { TOPPLES } from './Toppled.tsx';
import { salvage } from '../building/build.ts';
import type { City } from '../city/city.tsx';
import { BLAST, knockDamage } from './damage.ts';
import type { Place } from './damage.ts';
import { PLATE } from '../fights/armor.ts';
import { blastHurt, knocked, shielded, whole } from '../fights/health.ts';
import { calm } from '../police/heat.ts';
import { boom, clank, crunch, thwack } from '../fights/impact.ts';
import type { Report } from '../radio/useRadio.tsx';
import type { Police } from '../police/usePolice.ts';
import type { Run } from '../core/useRun.ts';

/** The slowest a car knocks anything over, and anyone apart, in studs a second. */
export const RAM = 6.5;

/** How near a car comes apart in its real pieces, not in boxes: within some fifty studs. */
const SEEN = 0.24;
/** What it takes out of whoever is in a car that comes apart. */
const THROWN = 0.3;

/** What can be knocked down: everything built, and nothing that grew or holds up the ground. */
export const BREAKABLE =
  /^(b|c|icon|lamp|palm|signal|hq|hospital|wild|metro|estate|farm|mill|built|shop|home|tower|stand|light|goal|terminal|control|hangar|airliner|crane|showroom|flag|castle|apron|airfield|wink|ad)[\d-]*$/;

/** Things that break: cars, walls and lampposts, and the player. */
export function useWrecks(
  run: Run,
  cityRef: { current: City },
  { trouble }: Police,
  report: Report,
) {
  const {
    frame,
    probe,
    vehicles,
    buildings,
    rubble,
    fallenOver,
    strays,
    damage,
    fireworks,
    blasts,
    broken,
    live,
    cut,
    events,
    pilots,
    earn,
    bag,
    show,
    setJob,
    pocket,
    smash,
    wear,
    moveTo,
  } = run;
  /** How much of something at a spot reaches the player, 1 beside them. */
  const nearness = useCallback(
    ({ x, z }: { x: number; z: number }) => {
      const walker = probe.current?.walker;
      return walker ? 1 / (1 + Math.hypot(x - walker.x, z - walker.z) / 16) : 0;
    },
    [probe],
  );
  /** Sends pieces of a vehicle flying: those it has lost since `before`, or all that is left of it. */
  const scatter = useCallback(
    (vehicle: Vehicle, before: Shed | undefined, now: Shed | null) => {
      const { pieces, wheels } = comeOff(vehicle, before, now);
      const ahead = forwardOf(vehicle.yaw + (vehicle.slide ?? 0));
      const push = { x: ahead.x * vehicle.speed, z: ahead.z * vehicle.speed };
      // The real ones where they can be seen for what they are; afloat they stay on the water.
      (nearness(vehicle) > SEEN ? strays : rubble).fly(pieces, push, vehicle, vehicle.y);
      strays.roll(wheels, push, vehicle.y);
      return pieces.length;
    },
    [rubble, strays, nearness],
  );
  /** Takes off a vehicle whatever its wear says it has lost by now, from where it was hit. */
  const shed = useCallback(
    (vehicle: Vehicle, at: { x: number; z: number }) => {
      const now = shedding(vehicle, damage.level(vehicle.id), at);
      if (!now) return false;
      const before = vehicle.shed;
      vehicle.shed = now;
      scatter(vehicle, before, now);
      return true;
    },
    [damage, scatter],
  );
  /**
   * Hurts a vehicle at a spot. A knock loosens it until it comes apart; `fire` sets it alight in the end,
   * as does anything done to what flies. Says whether it lost pieces.
   */
  const hurt = useCallback(
    (vehicle: Vehicle, amount: number, at: { x: number; z: number }, fire = false) => {
      if (cut.current || amount <= 0) return false;
      if (!fire && comesApart(vehicle.kind)) damage.knock(vehicle.id, amount);
      else if (damage.hurt(vehicle.id, amount) && vehicle.driven)
        show({
          title: 'Get out!',
          text: 'It is on fire, and your legs do not bend at the knee. Start now.',
          tone: 'bad',
        });
      return shed(vehicle, at);
    },
    [damage, show, cut, shed],
  );

  useEffect(() => {
    let quiet = 0;
    events.current.onRam = (prey, by) => {
      const at = { x: (prey.x + by.x) / 2, y: prey.y, z: (prey.z + by.z) / 2 };
      hurt(prey, 0.075, at);
      rubble.burst(at, [prey.paint ?? 71, 71, 0], { x: 0, z: 0 }, 0.5);
      crunch(0.4 * nearness(at));
    };
    events.current.onBump = (vehicle, at, closing, by, fault) => {
      // Whoever does the ramming comes off a little better.
      const lost = hurt(vehicle, knockDamage(closing), at);
      hurt(by, knockDamage(closing) * 0.7, at);
      // Its own pieces if any came off, or else a few crumbs.
      const bits = [vehicle.paint ?? 71, 71, 0, 72];
      const count = lost ? 0 : Math.min(bits.length, 1 + Math.floor(closing / 6));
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
        if (fault && !(wanted?.kind === 'guard' && vehicle.id === 'actor0')) hurt(vehicle, 0.2, at);
        if (fault) cityRef.current.onHelp(vehicle.id);
        return;
      }
      // People here shrug a dent off. The Separators do not, nor on behalf of an ambulance.
      const official = vehicle.beacon || vehicle.kind === 'ambulance';
      if (!fault || !official || now < quiet) return;
      quiet = now + 1200;
      trouble('bumpSeparator');
    };
  }, [trouble, rubble, hurt, nearness, events, live, cityRef]);

  // Driving into things: what is hit flies off, and whatever it held up comes down after it.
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
        if (/^(lamp|tower|light|signal|ad)\d/.test(id)) broken.set(id, { x: brick.x, z: brick.z });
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
      const nose = { x: vehicle.x + ahead.x * way * reach, z: vehicle.z + ahead.z * way * reach };
      const at = toWorld(nose, frame);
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
          hurt(vehicle, knockDamage(pace), nose);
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
      hurt(vehicle, loose ? knockDamage(pace) * 0.6 : 0.03, nose);
      const solid = Math.min(1, 0.2 + loose / 60);
      crunch(solid);
      jolt(solid * Math.min(1, pace / 26));
      const now = performance.now();
      if (now < quiet) return;
      quiet = now + 2500;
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
  }, [vehicles, frame, smash, comeDown, hurt, show, report]);

  /** Hurts the player: pieces fly, and with nothing left it is off to the nearest hospital. */
  const hurtPlayer = useCallback(
    (force: number, push: { x: number; z: number }, anyway = false) => {
      const walker = probe.current?.walker;
      const state = live.current;
      if (!walker || cut.current || force <= 0 || state.health.left <= 0) return;
      const plate = shielded(anyway ? 0 : state.armor, force);
      const amount = plate.through;
      state.health = knocked(state.health, amount);
      if (amount < force) {
        wear(plate.armor);
        clank(plate.broke);
        jolt(plate.broke ? 0.7 : 0.25 + force);
        rubble.burst(walker, plate.broke ? [71, 71, 72, 71, 72, 71, 71, 72] : [71], push, 0.45);
        if (plate.broke)
          show({
            title: PLATE.name,
            text: 'It broke. Mind the bits: they are barefoot-grade.',
            tone: 'bad',
          });
        if (!amount) return;
      }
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
      const { loot } = state;
      if (loot) bag(0);
      const bill = Math.round(state.studs * 0.05);
      earn(-bill);
      setJob(null);
      cityRef.current.stop();
      state.heat = calm();
      pilots.callOff();
      const ward = nearestSquare(HOSPITALS, toWorld(walker, frame));
      const bed = toScene(forecourt(ward), frame);
      moveTo(bed.x, CITY_LAYER * LAYER + 0.5, bed.z);
      state.health = whole();
      show({
        title: 'Out of pieces',
        text: `Reassembly General found nearly all of you. The leg is a loan. ${bill} studs, please.${loot ? ' The bag was empty when you came in. Honest.' : ''}`,
        tone: 'bad',
      });
    },
    [
      probe,
      rubble,
      earn,
      bag,
      setJob,
      pilots,
      frame,
      moveTo,
      show,
      cut,
      report,
      live,
      wear,
      cityRef,
    ],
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
    const others = vehicles.filter((other) => other !== but && other.settled && !other.rail);
    damage.blast(at, others);
    for (const other of others) shed(other, at);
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

  /** A vehicle goes up, and takes what it can with it. */
  const explode = (vehicle: Vehicle, walker: Place) => {
    const at = { x: vehicle.x, y: vehicle.y, z: vehicle.z };
    const mine = vehicle.driven;
    // What is left of it, as it stood.
    const left = { ...vehicle, speed: 0 };
    // The player first, so that the car is nobody's when it goes.
    // No breastplate helps against sitting in it.
    if (mine) hurtPlayer(1, { x: 0, z: 0 }, true);
    pilots.wreck(vehicle);
    detonate(at, mine ? null : walker, vehicle, vehicle.id.startsWith('actor'));
    if (comesApart(left.kind)) return scatter(left, left.shed, null);
    const coat = left.paint ?? 71;
    const bits = Array.from({ length: 30 }, (_, i) => [coat, coat, 71, 0, 72, 47][i % 6]!);
    rubble.burst(at, bits, { x: 0, z: 0 }, 0.9);
  };

  /** A vehicle comes apart under whoever is in it, who is left standing in the pile. */
  const comeApart = (vehicle: Vehicle) => {
    const left = { ...vehicle };
    const { driven: mine, occupied } = vehicle;
    scatter(left, left.shed, null);
    const near = nearness(left);
    crunch(Math.max(0.15, near));
    if (mine || near > 0.6) jolt(mine ? 1 : 0.4);
    pilots.wreck(vehicle);
    damage.mend(vehicle.id);
    if (!mine) {
      // They go to pieces over it, and are back together before the insurance is.
      if (occupied) rubble.burst(left, [14, 14, 4, 1, 0], { x: 0, z: 0 }, 0.5);
      return;
    }
    moveTo(left.x, left.y + 0.4, left.z);
    // It hurts, but never the last bit: there has to be somebody to be embarrassed.
    const { armor, health } = live.current;
    hurtPlayer(Math.min(THROWN, armor + health.left - 0.05), { x: 0, z: 0 });
    show({
      title: 'Back to the box',
      text: `That was a ${VEHICLES[left.kind].name.toLowerCase()}. The instructions are sold separately.`,
      tone: 'bad',
    });
  };

  /** What gives way this frame, and what has been put right since the last. */
  const step = (delta: number, walker: Place) => {
    const due = (id: string) => vehicles.find((each) => each.id === id && each.settled);
    for (const id of damage.fallen()) {
      const vehicle = due(id);
      if (vehicle) comeApart(vehicle);
    }
    for (const id of damage.step(delta)) {
      const vehicle = due(id);
      if (vehicle) explode(vehicle, walker);
    }
    for (const vehicle of vehicles)
      if (vehicle.shed && !damage.level(vehicle.id)) delete vehicle.shed;
  };

  return { hurt, hurtPlayer, detonate, breakWall, comeDown, step };
}
export type Wrecks = ReturnType<typeof useWrecks>;
