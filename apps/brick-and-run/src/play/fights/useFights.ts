import { useCallback, useRef, useState } from 'react';
import { jolt } from '@brick-workshop/game/feel.ts';
import { LAYER } from '@brick-workshop/game/frame.ts';
import type { Hazard, Loss } from '@brick-workshop/npc/wanderers';
import { VEHICLES, distanceTo, forwardOf } from '@brick-workshop/vehicles/vehicle';
import { CITY_LAYER } from '../../world/map/map.ts';
import type { City } from '../city/city.tsx';
import { PUNCH } from './health.ts';
import { crunch, thwack, pop, tick } from './impact.ts';
import { mark } from './sight.ts';
import type { Mark } from './sight.ts';
import type { Struck, Vec } from './shots.ts';
import type { Weapon } from './weapons.ts';
import { GUARD, OFFICER } from '../jobs/people.ts';
import type { Police } from '../police/usePolice.ts';
import type { Run } from '../core/useRun.ts';
import { RAM } from '../wrecks/useWrecks.ts';
import type { Wrecks } from '../wrecks/useWrecks.ts';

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

/** Said by a head on the ground, or by whoever is without one. */
const HEADLESS = [
  '“Has anybody seen a head? Round, yellow, looks like me.”',
  '“Warmer… warmer… no, that is a lamppost.”',
  '“I can see my house from here! And my back.”',
  '“Do not move! …I meant me.”',
] as const;

/** How tall somebody is with a hat on, and how high their head starts, in studs. */
const [TALL, NECK] = [5.4, 3.65];

/** Blows and shots, whoever gives them: what they meet, and what that does. */
export function useFights(
  run: Run,
  cityRef: { current: City },
  { trouble }: Police,
  { hurt, hurtPlayer, detonate, breakWall }: Wrecks,
) {
  const {
    walk,
    probe,
    vehicles,
    setOfficers,
    setBeaten,
    positions,
    rubble,
    blasts,
    live,
    pilots,
    show,
  } = run;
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
      if (at.y > y && at.y < y + TALL && Math.hypot(x - at.x, z - at.z) < 0.95) {
        // Between the shoulders and the head there is little else.
        const high = at.y > y + NECK;
        if (!high || Math.hypot(x - at.x, z - at.z) < 0.85)
          return { kind: 'person', at: { x, y, z }, high };
      }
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
    /** Lets whoever fired know what became of it. */
    const told = (kind: Mark) => {
      if (used.kind !== 'swing' && mark(kind)) tick(kind);
    };
    if (struck.kind === 'person') {
      told('hit');
      cityRef.current.frighten(struck.at, 12);
      blasts.push({
        hazard: {
          ...struck.at,
          radius: 0.4,
          velocityX: way.x * (6 + used.push),
          velocityZ: way.z * (6 + used.push),
          harm: used.harm,
          ...(struck.high ? { high: true } : {}),
        },
        until: performance.now() + 120,
      });
      return;
    }
    if (struck.kind === 'vehicle') {
      const hit = vehicles.find(({ id }) => id === struck.id);
      if (!hit) return;
      hurt(hit, used.hurt, at, used.kind === 'shoot');
      pilots.strike(hit.id, at, push);
      rubble.burst({ ...at, y: at.y - 2 }, [hit.paint ?? 71, 71], { x: 0, z: 0 }, 0.4);
      crunch(0.12 + used.hurt);
      told('metal');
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
      if (by.harm !== undefined) {
        jolt(0.4);
        if (mark('down')) tick('down');
      }
      // Run over, that is, not shot.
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
    [rubble, trouble, show, positions, live, setOfficers, setBeaten, cityRef],
  );

  /** Off goes a hat, or a head. */
  const onLost = useCallback(
    (id: string, at: { x: number; y: number; z: number }, what: Loss, by: Hazard) => {
      pop(false);
      if (what === 'hat') {
        if (mark('high')) tick('high');
        return;
      }
      if (mark('down')) tick('down');
      jolt(0.25);
      rubble.burst(
        { ...at, y: at.y + 1 },
        [14, 14],
        { x: by.velocityX * 0.3, z: by.velocityZ * 0.3 },
        0.25,
      );
      // That is the end of it for an officer, and for whoever a job is about.
      if (id.startsWith(OFFICER)) {
        positions.delete(id);
        setOfficers((now) => now.filter((each) => each.id !== id));
        return trouble('bumpSeparator');
      }
      if (cityRef.current.onBlow(id, true)) return;
      if (id.startsWith(GUARD)) {
        live.current.beaten = new Set(live.current.beaten).add(id);
        setBeaten(live.current.beaten);
        return;
      }
      trouble('bump');
      const line = HEADLESS[Math.floor(Math.random() * HEADLESS.length)]!;
      show({ title: 'Lost their head', text: line, tone: 'bad' });
    },
    [rubble, positions, setOfficers, trouble, cityRef, live, setBeaten, show],
  );
  const onFound = useCallback(() => pop(true), []);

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
    [rubble, trouble, show, cityRef],
  );

  /** Someone angry lands one. In a car it is the car that takes it. */
  const onPunch = useCallback(
    (id: string, at: { x: number; y: number; z: number }) => {
      const walker = probe.current?.walker;
      if (!walker) return;
      const vehicle = vehicles.find(({ driven }) => driven);
      if (vehicle) return hurt(vehicle, 0.01, at);
      hurtPlayer(id.startsWith('gang') ? PUNCH / 2 : PUNCH, {
        x: (walker.x - at.x) * 2,
        z: (walker.z - at.z) * 2,
      });
    },
    [probe, vehicles, hurt, hurtPlayer],
  );

  return { strikes, targets, land, swingAt, hazards, onKnocked, onHurt, onLost, onFound, onPunch };
}
export type Fights = ReturnType<typeof useFights>;
