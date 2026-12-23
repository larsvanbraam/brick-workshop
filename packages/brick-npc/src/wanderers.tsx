import { useEffect, useMemo, useState } from 'react';
import { atRest } from '@brick-workshop/render/at-rest';
import { EdgeLod } from '@brick-workshop/render/edge-lod';
import { useFrame, useThree } from '@react-three/fiber';
import { Box3, Group, Quaternion, Vector3 } from 'three';
import type { Object3D } from 'three';
import { loadLDrawModels } from '@brick-workshop/render/ldraw';
import { ANIMAL_PARTS } from '@brick-workshop/render/animal-parts';
import { MINIFIG_BODY, MINIFIG_PARTS } from '@brick-workshop/render/minifig-parts';
import { assembleMinifig, poseMinifig } from '@brick-workshop/walk/minifig';
import type { MinifigOutfit, MinifigRig } from '@brick-workshop/walk/minifig';
import { keptOf } from '@brick-workshop/walk/frame-rate';
import { MINIFIG } from '@brick-workshop/walk/walk';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import { assembleAnimal, poseAnimal } from './animal';
import type { AnimalPart, AnimalRig, Gait } from './animal';
import {
  PUNCH_LANDS,
  WAVE_TIME,
  REELS,
  createWanderer,
  frighten,
  reel,
  stepWanderer,
} from './wander';
import type { Temper, WanderRules, Wanderer } from './wander';
import { TALK_LEAVE, TALK_RANGE } from './talk';
import { callFrom } from '@brick-workshop/audio/calls';
import { mixer } from '@brick-workshop/audio/mixer';
import { Chorus } from './chorus';
import type { AnimalCall } from './chorus';
import type { TalkLink } from './talk';

/** What a wanderer looks like: a minifigure in an outfit, or an animal from its parts. */
export type WandererLook =
  | { kind: 'minifig'; outfit: MinifigOutfit }
  | { kind: 'animal'; parts: readonly AnimalPart[]; gait: Gait };

/** Someone to walk about: where they live, how they look and behave, and their choices' seed. */
export interface WandererSpec {
  /** Stays the same while they are about: a new ID is someone new. */
  id: string;
  /**
   * Where they start and stay near, in scene x and z, and where the ground is: someone whose
   * home turns out to be inside a piece taller than a brick or two stays away.
   */
  x: number;
  z: number;
  y?: number;
  look: WandererLook;
  seed: number;
  temper?: Temper;
  /** Goes for the player on sight, whatever its temper. */
  hostile?: boolean;
  /** Stays where they are whatever goes off near them: they have business there. */
  steady?: boolean;
  /** Keeps this far away from the player, in studs, by running. */
  bolts?: number;
  /** Strolling pace, a fraction of the walker's walking speed. */
  pace?: number;
  /** Rules of their own (a pen for farm animals) in place of the shared ones. */
  rules?: WanderRules;
  /** Whether the player can talk to them: people can unless this says otherwise, animals not. */
  talks?: boolean;
  /** The kind of animal this is, if the player can pet it (see `TalkLink.pets`). */
  pet?: string;
  /** The animal's call: heard from where it stands now and then, and when it is petted. */
  call?: AnimalCall;
}

/** Something that knocks people to pieces: a car at speed, in scene units. */
export interface Hazard {
  x: number;
  y: number;
  z: number;
  radius: number;
  velocityX: number;
  velocityZ: number;
  /**
   * A blow the player meant, and how much of somebody it takes, of 1: they come after the player,
   * and fall apart only once nothing is left. Without it they fall apart at once.
   */
  harm?: number;
  /**
   * It comes in at the head: a hat takes the worst of it and is gone, and without one the head comes off
   * long before the rest of them would.
   */
  high?: boolean;
}

/** Something to run from, in scene units: a shot, a bang, a car up on the pavement. */
export interface Scare {
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Seconds a fright lasts. */
const FRIGHT = 4.5;
/** Seconds someone knocked to pieces needs to put themselves back together. */
const REBUILD = 3.5;
/** Seconds somebody stays angry for after a blow. */
const GRUDGE = 16;
/** How near the player has to come to somebody hostile, in studs. */
const ON_SIGHT = 24;

/** How much of a blow to the head a hat leaves, and how much more one does without. */
const [HATTED, BARE] = [0.4, 2.5];
/** The longest somebody goes without a head, in seconds: they are never far. */
const HEADLESS = 11;

/** What somebody can lose and go looking for. */
export type Loss = 'hat' | 'head';

/** A hat or a head that came off: on its own now, and where it belongs. */
interface Stray {
  holder: Group;
  thing: Object3D;
  parent: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  velocity: Vector3;
  spin: Vector3;
  /** The height it comes to rest at. */
  floor: number;
  age: number;
}

/** Takes something off somebody and sends it on its way, in the scene `group` is in. */
function comesOff(thing: Object3D, group: Group, feet: number, push: { x: number; z: number }) {
  const parent = thing.parent!;
  const holder = new Group();
  parent.updateWorldMatrix(true, true);
  new Box3().setFromObject(thing).getCenter(holder.position);
  group.worldToLocal(holder.position);
  group.add(holder);
  const stray: Stray = {
    holder,
    thing,
    parent,
    position: thing.position.clone(),
    quaternion: thing.quaternion.clone(),
    scale: thing.scale.clone(),
    velocity: new Vector3(push.x * 0.5, 9 + Math.random() * 3, push.z * 0.5),
    spin: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(
      16,
    ),
    floor: feet + 0.55,
    age: 0,
  };
  holder.attach(thing);
  return stray;
}

function putBack({ holder, thing, parent, position, quaternion, scale }: Stray) {
  parent.add(thing);
  thing.position.copy(position);
  thing.quaternion.copy(quaternion);
  thing.scale.copy(scale);
  thing.updateMatrix();
  holder.removeFromParent();
}

/** Lets it fly, bounce and roll to a stop. */
function tumble({ holder, velocity, spin, floor }: Stray, delta: number) {
  velocity.y -= 30 * delta;
  holder.position.addScaledVector(velocity, delta);
  if (holder.position.y < floor) {
    holder.position.y = floor;
    velocity.y = velocity.y < -3 ? velocity.y * -0.45 : 0;
    const kept = keptOf(0.8, delta);
    velocity.x *= kept;
    velocity.z *= kept;
    spin.multiplyScalar(kept);
  }
  holder.rotation.x += spin.x * delta;
  holder.rotation.y += spin.y * delta;
  holder.rotation.z += spin.z * delta;
}

/** Further than this from the player, in studs, they stand still and are not drawn. */
const ACTIVE_RANGE = 90;

interface Person {
  npc: Wanderer;
  rig: { kind: 'minifig'; rig: MinifigRig & { root: Group } } | { kind: 'animal'; rig: AnimalRig };
  rules: WanderRules | undefined;
  /** The height it moved in at. */
  home: number;
  talks: boolean;
  hostile: boolean;
  steady: boolean;
  bolts: number;
  pet: boolean;
  call?: AnimalCall;
  /** Its outlines, drawn only from near by. */
  edges: EdgeLod;
  /** Seconds left in pieces after a knock. */
  apart: number;
  /** How much of them still holds, of 1, and the blows they have already felt. */
  left: number;
  felt: WeakSet<Hazard>;
  /** What they have lost and not found yet, and the head while it is off. */
  lost: Map<Loss, Stray>;
  head: MinifigRig['head'];
}

/** How long someone keeps facing the player after a line, in seconds. */
const LINGER = 0.8;
/** How high over the feet a speech bubble points, in studs: just over a minifigure's head. */
const BUBBLE_HEIGHT = MINIFIG.height + 0.6;

/** A small seeded 0 to 1 generator (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Minifigures and animals walking about the world on their own (see `wander.ts`), drawn from
 * their LDraw parts. They come and go with `specs`; each keeps walking where it is while it
 * stays listed. Nobody shows until the parts have loaded, and an animal whose parts the library
 * lacks stays away.
 */
export function Wanderers({
  world,
  specs,
  rules,
  player,
  talk,
  positions,
  hazards,
  scares,
  onScared,
  onKnocked,
  onHurt,
  onPunch,
  onLost,
  onFound,
}: {
  world: WalkWorld;
  specs: readonly WandererSpec[];
  rules: WanderRules;
  /** Where the player's minifigure stands, in scene units, if anywhere. */
  player: () => { x: number; y: number; z: number } | null;
  /** Who the player can talk to and who is speaking (see `TalkLink`). */
  talk?: TalkLink;
  /** Filled each frame with where everyone about stands, in scene units, by ID. */
  positions?: Map<string, { x: number; y: number; z: number }>;
  /** What knocks people to pieces, asked each frame. They put themselves back together. */
  hazards?: () => readonly Hazard[];
  /** What people run from, asked each frame. */
  scares?: () => readonly Scare[];
  /** Somebody takes fright who was not frightened already. */
  onScared?: (id: string, at: { x: number; y: number; z: number }) => void;
  onKnocked?: (id: string, at: { x: number; y: number; z: number }, by: Hazard) => void;
  /** Somebody takes a blow and stays on their feet. */
  onHurt?: (id: string, at: { x: number; y: number; z: number }, by: Hazard) => void;
  /** Somebody loses their hat, or their head. Whoever loses that has had enough, but is not in pieces. */
  onLost?: (id: string, at: { x: number; y: number; z: number }, what: Loss, by: Hazard) => void;
  onFound?: (id: string, at: { x: number; y: number; z: number }, what: Loss) => void;
  /** Someone angry lands a punch on the player. */
  onPunch?: (id: string, at: { x: number; y: number; z: number }) => void;
}) {
  const { camera, size, scene, invalidate } = useThree();
  const [head] = useState(() => new Vector3());
  const [models, setModels] = useState<Record<string, Group> | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadLDrawModels([...MINIFIG_PARTS, ...ANIMAL_PARTS])
      .then((loaded) => {
        if (!cancelled) setModels(loaded);
      })
      // Without the animals, extra faces and hats, only people walk, wearing the plain head bare.
      .catch(() => loadLDrawModels(MINIFIG_BODY))
      .then((loaded) => {
        if (!cancelled && loaded) setModels((current) => current ?? loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  const [group] = useState(() => new Group());
  const [people] = useState(() => new Map<string, Person>());
  const [chorus] = useState(() => new Chorus());
  /** The animal last heard being petted, so a pat calls once. */
  const [petted] = useState(() => ({ id: null as string | null }));
  useEffect(() => {
    if (!models) return;
    const wanted = new Set(specs.map((spec) => spec.id));
    for (const [id, person] of people)
      if (!wanted.has(id)) {
        group.remove(person.rig.rig.root);
        for (const { holder } of person.lost.values()) group.remove(holder);
        people.delete(id);
        positions?.delete(id);
        talk?.pets.delete(id);
        chorus.forget(id);
      }
    for (const spec of specs) {
      const about = people.get(spec.id);
      if (about) {
        // They may have changed their mind about the player.
        about.hostile = spec.hostile ?? false;
        continue;
      }
      const from = spec.y ?? 0;
      const y = world.standingHeight(spec.x, spec.z, from);
      // Home is inside something built (a house on that ground): they would stand on its roof.
      if (spec.y !== undefined && y - from > MINIFIG.height / 2) continue;
      const walker = { x: spec.x, y, z: spec.z, velocityY: 0, grounded: true };
      const { look } = spec;
      let rig: Person['rig'];
      if (look.kind === 'minifig')
        rig = { kind: 'minifig', rig: assembleMinifig(models, look.outfit) };
      else {
        const animal = assembleAnimal(models, look.parts, look.gait);
        if (!animal) continue;
        rig = { kind: 'animal', rig: animal };
      }
      rig.rig.root.visible = true;
      // Turned first, and then bent, whichever way they face.
      rig.rig.root.rotation.order = 'YXZ';
      group.add(rig.rig.root);
      atRest(rig.rig.root, scene);
      const traits = { temper: spec.temper, pace: spec.pace };
      people.set(spec.id, {
        npc: createWanderer(walker, seeded(spec.seed), traits),
        rig,
        rules: spec.rules,
        home: y,
        talks: spec.talks ?? (look.kind === 'minifig' || spec.pet !== undefined),
        hostile: spec.hostile ?? false,
        steady: spec.steady ?? false,
        bolts: spec.bolts ?? 0,
        pet: spec.pet !== undefined,
        call: spec.call,
        edges: new EdgeLod([rig.rig.root]),
        apart: 0,
        left: 1,
        felt: new WeakSet(),
        lost: new Map(),
        head: null,
      });
      if (spec.pet !== undefined) talk?.pets.set(spec.id, spec.pet);
    }
  }, [models, specs, people, group, scene, world, positions, talk, chorus]);
  useEffect(
    () => () => {
      group.clear();
      people.clear();
    },
    [group, people],
  );
  const near = useMemo(() => ({ x: 0, y: 0, z: 0 }), []);
  /** Where everyone is, for them to keep out of each other's way. */
  const [walkers] = useState<Person['npc']['walker'][]>(() => []);
  useFrame(({ clock }, delta) => {
    const at = player();
    if (at) Object.assign(near, at);
    walkers.length = 0;
    for (const { npc } of people.values()) walkers.push(npc.walker);
    let nearby: string | null = null;
    let nearest = TALK_RANGE;
    let speaking = false;
    const dangers = hazards?.() ?? [];
    const frights = scares?.() ?? [];
    for (const [id, person] of people) {
      const { npc } = person;
      const { walker } = npc;
      const { root } = person.rig.rig;
      const distance = Math.hypot(walker.x - near.x, walker.z - near.z);
      const active = !at || distance < ACTIVE_RANGE;
      root.visible = active;
      if (!active) continue;
      person.edges.update(distance);
      if (person.apart > 0) {
        person.apart -= delta;
        root.visible = person.apart <= 0;
        if (!root.visible) continue;
      }
      let broken: Hazard | null = null;
      const rejoin = (what: Loss) => {
        const stray = person.lost.get(what);
        if (!stray || person.rig.kind !== 'minifig') return;
        putBack(stray);
        person.lost.delete(what);
        if (what === 'head') person.rig.rig.head = person.head;
      };
      const lose = (what: Loss, thing: Object3D, by: Hazard) => {
        const push = { x: by.velocityX, z: by.velocityZ };
        const stray = comesOff(thing, group, walker.y, push);
        atRest(stray.holder, scene);
        person.lost.set(what, stray);
        onLost?.(id, { x: walker.x, y: walker.y, z: walker.z }, what, by);
      };
      if (person.rig.kind === 'minifig')
        for (const danger of dangers) {
          if (broken || person.felt.has(danger)) continue;
          if (Math.hypot(danger.x - walker.x, danger.z - walker.z) >= danger.radius) continue;
          if (Math.abs(danger.y - walker.y) >= MINIFIG.height) continue;
          person.felt.add(danger);
          const { rig } = person.rig;
          const high = danger.high === true && Boolean(rig.head);
          const hatted = high && Boolean(rig.hat) && !person.lost.has('hat');
          if (hatted) lose('hat', rig.hat!, danger);
          person.left -= (danger.harm ?? 1) * (hatted ? HATTED : high ? BARE : 1);
          if (person.left <= 0.001 && high && !hatted) {
            // Off it comes, and the rest of them goes looking for it.
            const { head } = rig;
            person.head = head;
            rig.head = null;
            person.left = 1;
            reel(npc, { x: danger.velocityX * 0.55, z: danger.velocityZ * 0.55 });
            npc.quest = { x: walker.x, z: walker.z, dazed: 2.6, blind: true };
            lose('head', head!, danger);
          } else if (person.left <= 0.001) broken = danger;
          else {
            npc.angry = GRUDGE;
            reel(npc, { x: danger.velocityX * 0.55, z: danger.velocityZ * 0.55 });
            onHurt?.(id, { x: walker.x, y: walker.y, z: walker.z }, danger);
          }
        }
      if (broken) {
        // That settles it: back together, there are no hard feelings.
        rejoin('head');
        rejoin('hat');
        npc.quest = null;
        person.apart = REBUILD;
        person.left = 1;
        npc.angry = 0;
        root.visible = false;
        onKnocked?.(id, { x: walker.x, y: walker.y, z: walker.z }, broken);
        continue;
      }
      if (person.hostile && at && distance < ON_SIGHT) npc.angry = GRUDGE;
      if (person.rig.kind === 'minifig' && !person.hostile && !person.steady)
        for (const fright of frights)
          if (
            Math.hypot(fright.x - walker.x, fright.z - walker.z) < fright.radius &&
            Math.abs(fright.y - walker.y) < 12 &&
            frighten(npc, fright, FRIGHT)
          )
            onScared?.(id, { x: walker.x, y: walker.y, z: walker.z });
      if (at && distance < person.bolts) frighten(npc, at, 0.6);
      for (const stray of person.lost.values()) {
        stray.age += delta;
        tumble(stray, delta);
      }
      // The head first: without it there is nothing to put a hat on.
      const missing: Loss | null = person.lost.has('head')
        ? 'head'
        : person.lost.has('hat') && npc.angry <= 0
          ? 'hat'
          : null;
      if (missing) {
        const stray = person.lost.get(missing)!;
        const { x, z } = stray.holder.position;
        const blind = missing === 'head';
        npc.quest = { x, z, dazed: npc.quest?.dazed ?? 0.4, blind };
        const there = Math.hypot(x - walker.x, z - walker.z) < 1 && npc.quest.dazed <= 0;
        if (there || stray.age > (blind ? HEADLESS : HEADLESS * 4)) {
          rejoin(missing);
          npc.quest = null;
          onFound?.(id, { x: walker.x, y: walker.y, z: walker.z }, missing);
        }
      } else npc.quest = null;
      // Left alone, they pull themselves together again.
      if (npc.angry <= 0) person.left = Math.min(1, person.left + delta * 0.1);
      const speaker = talk?.speaker === id;
      if (speaker && talk?.petMood === 'hate' && person.pet) npc.startled = 2.5;
      else if (speaker) npc.talking = LINGER;
      stepWanderer(world, npc, person.rules ?? rules, at, delta, walkers);
      if (npc.landed) onPunch?.(id, { x: walker.x, y: walker.y, z: walker.z });
      // Lifted out of reach (a piece arrived where it stood, and it landed on top): it leaves.
      if (walker.y > person.home + MINIFIG.height) {
        root.visible = false;
        continue;
      }
      root.position.set(walker.x, walker.y, walker.z);
      root.rotation.y = npc.yaw;
      // Bent back by a blow, and up again.
      const bent = npc.reeling > 0 ? Math.sin((npc.reeling / REELS) * Math.PI) * 0.45 : 0;
      if (person.rig.kind === 'minifig') root.rotation.x = bent;
      positions?.set(id, { x: walker.x, y: walker.y, z: walker.z });
      if (person.call) {
        const now = clock.elapsedTime;
        const mouth = { x: walker.x, y: walker.y + 0.6, z: walker.z };
        const { name, pitch, every } = person.call;
        if (speaker && petted.id !== id) {
          // Petted: it answers at once, happy or cross.
          petted.id = id;
          callFrom(mouth, name, { pitch });
          chorus.called(id, now, every);
        } else if (mixer().canHear(mouth) && chorus.due(id, now, every))
          callFrom(mouth, name, { pitch, level: 0.8 });
      }
      const motion = {
        stride: npc.stride,
        moved: npc.moved,
        grounded: walker.grounded,
        time: clock.elapsedTime,
      };
      if (person.rig.kind === 'animal') {
        poseAnimal(person.rig.rig, motion);
        // Bounces happily while being petted.
        if (speaker)
          person.rig.rig.body.position.y += Math.abs(Math.sin(clock.elapsedTime * 9)) * 0.12;
      } else {
        poseMinifig(person.rig.rig, {
          ...motion,
          waving: npc.mode === 'greet' && npc.greeting < WAVE_TIME,
          look: npc.look,
        });
        // Arms in the air, which is as far as they go.
        if (npc.mode === 'flee') {
          const { rig } = person.rig;
          const wave = Math.sin(clock.elapsedTime * 14) * 0.25;
          rig.rightArm?.rotation.set((2.7 + wave) * rig.forward, 0, 0);
          rig.leftArm?.rotation.set((2.7 - wave) * rig.forward, 0, 0);
        }
        // Feeling about for it.
        if (person.lost.has('head')) {
          const { rig } = person.rig;
          const feel = Math.sin(clock.elapsedTime * 7) * 0.3;
          rig.rightArm?.rotation.set((1.45 + feel) * rig.forward, 0, 0);
          rig.leftArm?.rotation.set((1.45 - feel) * rig.forward, 0, 0);
        }
        // Fists up, and the right one out when it swings.
        if (npc.mode === 'fight') {
          const { rig } = person.rig;
          const out = Math.max(0, 1 - Math.abs(npc.punch - PUNCH_LANDS) / PUNCH_LANDS);
          rig.rightArm?.rotation.set((1 + out * 0.75) * rig.forward, 0, 0);
          rig.leftArm?.rotation.set(1.1 * rig.forward, 0, 0);
        }
        // Nods along while speaking, and talks with a hand now and then.
        if (speaker) {
          const { rig } = person.rig;
          const time = clock.elapsedTime;
          rig.head?.rotation.set(
            (Math.sin(time * 11) * 0.06 + Math.sin(time * 4.3) * 0.04) * rig.forward,
            npc.look * -rig.forward,
            0,
          );
          rig.leftArm?.rotation.set((0.5 + Math.sin(time * 2.7) * 0.35) * rig.forward, 0, 0);
        }
      }
      if (!at || !person.talks || Math.abs(at.y - walker.y) > 3) continue;
      if (distance < nearest) {
        nearest = distance;
        nearby = id;
      }
      if (speaker && distance < TALK_LEAVE) {
        speaking = true;
        head.set(walker.x, walker.y + BUBBLE_HEIGHT, walker.z).project(camera);
        Object.assign(talk!.anchor, {
          x: ((head.x + 1) / 2) * size.width,
          y: ((1 - head.y) / 2) * size.height,
          // Behind the camera, the projection lands mirrored on screen.
          visible: head.z < 1,
        });
      }
    }
    if (!talk) return;
    if (talk.speaker !== petted.id) petted.id = null;
    talk.setNearby(nearby);
    // The speaker walked off, out of reach or out of the world: the conversation is over.
    if (talk.speaker && !speaking) talk.say(null);
    else if (speaking) invalidate();
  });
  return <primitive object={group} />;
}
