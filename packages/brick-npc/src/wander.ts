import { keptOf, paceOf } from '@brick-workshop/walk/frame-rate';
import { stepWalker } from '@brick-workshop/walk/walk';
import type { WalkWorld, Walker } from '@brick-workshop/walk/walk';

/**
 * A minifigure or an animal that walks about on its own: it strolls a while, stands a while,
 * turns back at ground it should not cross (water, a cliff, the edge of what is loaded), hops up
 * a step it bumps into and keeps near its home. When the player comes close it does what its
 * temper says: a friendly one stops to wave, a shy one runs off, a calm one carries on. It moves
 * with the walker's own physics, so it climbs, falls and collides like the player does.
 */

/**
 * What it does when the player comes close: `friendly` stops, faces them and waves, `shy` runs
 * away, `calm` takes no notice beyond keeping out of their way.
 */
export type Temper = 'friendly' | 'shy' | 'calm';

/** How a wanderer goes about: its temper and how fast it strolls. */
export interface WanderTraits {
  temper?: Temper;
  /** Strolling pace, a fraction of the walker's walking speed. */
  pace?: number;
}

export interface Wanderer {
  walker: Walker;
  /** Where it lives, in scene x and z: it strays at most `leash` from here. */
  home: { x: number; z: number };
  /** Which way it faces (the walker's yaw: 0 looks toward -z), and which way it means to go. */
  yaw: number;
  heading: number;
  mode: 'walk' | 'idle' | 'greet' | 'flee' | 'fight' | 'seek';
  temper: Temper;
  pace: number;
  /** Seconds left in this stroll or rest. */
  timer: number;
  /** How far along its stride it is, and how fast it goes, in studs in a sixtieth of a second: for the legs' swing. */
  stride: number;
  moved: number;
  /** Seconds it has pushed on without getting anywhere. */
  stuck: number;
  /** Where it turns its head, toward the player while greeting. */
  look: number;
  /** Seconds since it began greeting: it waves for the first few. */
  greeting: number;
  /**
   * Seconds left talking to the player: it stands, faces them and leaves its temper aside.
   * Whoever holds the conversation keeps topping it up.
   */
  talking: number;
  /** Seconds left running from the player whatever its temper: it did not like being touched. */
  startled: number;
  /** What it runs from while startled, if that is not the player: a bang, a fight, a car. */
  scare: { x: number; z: number } | null;
  /** Seconds left of being out for the player, who had it coming. */
  angry: number;
  /** Seconds left of reeling from a blow, which way it was knocked, and how hard, in studs a second. */
  reeling: number;
  knocked: { x: number; z: number };
  /** Seconds since its last punch began, and whether one lands this step. */
  punch: number;
  landed: boolean;
  /**
   * Something of its own it is after, and how long it stumbles about first, in seconds. `blind`, it lets
   * everything else be, a fight included: it has just lost its head.
   */
  quest: { x: number; z: number; dazed: number; blind: boolean } | null;
  /** A seeded 0 to 1 generator: its choices are its own. */
  next: () => number;
}

export interface WanderRules {
  /** How far from home it may stray, in studs. */
  leash: number;
  /** Whether it may walk from one spot to the next, in scene x and z: dry, level, loaded. */
  canWalk: (from: { x: number; z: number }, to: { x: number; z: number }) => boolean;
}

/** Strolling pace, a fraction of the walker's walking speed. */
export const WANDER_PACE = 0.4;
/** How close the player comes before a shy one runs, and how far it gets before it calms down. */
export const FLEE_RANGE = 7;
const FLEE_LEAVE = 12;
/** How much faster than its stroll a shy one runs. */
const FLEE_SPEEDUP = 3;
/** How close the player comes before it stops to wave, and how far before it walks on. */
export const GREET_RANGE = 5;
const GREET_LEAVE = 7;
/** How long it waves when the player comes up, in seconds. */
export const WAVE_TIME = 2;
/** How fast it turns to face where it is going, in radians a second. */
const TURN_RATE = 5;
/** How far ahead it checks the ground before stepping on. */
const LOOK_AHEAD = 1.5;
/** How close it walks up to someone else before turning aside, in studs. */
const PERSONAL_SPACE = 2;

/** How near it has to be to hit, how often it does, and how long its arm takes to get there. */
const PUNCH_REACH = 2.1;
const PUNCH_EVERY = 1.1;
export const PUNCH_LANDS = 0.16;
/** Further off than this it lets it go. */
const GIVES_UP = 38;

/** A wanderer standing at `walker`, at home there, facing a random way. */
export function createWanderer(
  walker: Walker,
  next: () => number,
  traits: WanderTraits = {},
): Wanderer {
  const yaw = next() * Math.PI * 2;
  return {
    walker,
    temper: traits.temper ?? 'friendly',
    pace: traits.pace ?? WANDER_PACE,
    home: { x: walker.x, z: walker.z },
    yaw,
    heading: yaw,
    mode: 'idle',
    timer: 0.5 + next() * 3,
    stride: 0,
    moved: 0,
    stuck: 0,
    look: 0,
    greeting: 0,
    talking: 0,
    startled: 0,
    scare: null,
    angry: 0,
    reeling: 0,
    knocked: { x: 0, z: 0 },
    punch: Infinity,
    landed: false,
    quest: null,
    next,
  };
}

/** The yaw that faces from one spot toward another. */
export function yawToward(from: { x: number; z: number }, to: { x: number; z: number }) {
  return Math.atan2(-(to.x - from.x), -(to.z - from.z));
}

/** The shortest turn from one angle to another, -π to π. */
function turn(from: number, to: number) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The spot `distance` ahead along a yaw. */
function ahead(walker: Walker, yaw: number, distance: number) {
  return { x: walker.x - Math.sin(yaw) * distance, z: walker.z - Math.cos(yaw) * distance };
}

/** A new way to stroll: anywhere, but back toward home once it has strayed far. */
function chooseHeading(npc: Wanderer, rules: WanderRules) {
  const { walker, home } = npc;
  const away = Math.hypot(walker.x - home.x, walker.z - home.z);
  const back = yawToward(walker, home);
  if (away > rules.leash * 0.6) return back + (npc.next() - 0.5) * 1.2;
  return npc.next() * Math.PI * 2;
}

/** Seconds a blow leaves somebody reeling, and the most it moves them, in studs a second. */
export const REELS = 0.34;
const SENT = 9;

/** A blow lands: it is knocked back a step, and does nothing else for a moment. */
export function reel(npc: Wanderer, push: { x: number; z: number }) {
  const force = Math.hypot(push.x, push.z);
  const share = force > SENT ? SENT / force : 1;
  npc.reeling = REELS;
  npc.knocked = { x: push.x * share, z: push.z * share };
  // Whatever swing it was in the middle of comes to nothing.
  npc.punch = Math.max(npc.punch, PUNCH_LANDS + 0.01);
  npc.landed = false;
}

/** Has somebody run from a spot for a while, unless they are out for a fight. Says whether it is news to them. */
export function frighten(npc: Wanderer, from: { x: number; z: number }, seconds: number) {
  if (npc.angry > 0) return false;
  const fresh = npc.startled <= 0;
  npc.startled = Math.max(npc.startled, seconds);
  npc.scare = { x: from.x, z: from.z };
  return fresh;
}

/**
 * Advances the wanderer by `delta` seconds: decides where to go and moves it there through the
 * world. `player` is where the player's minifigure stands, if anywhere; it keeps out of their way
 * and out of the way of `others` (the other wanderers).
 */
export function stepWanderer(
  world: WalkWorld,
  npc: Wanderer,
  rules: WanderRules,
  player: { x: number; y: number; z: number } | null,
  delta: number,
  others: readonly { x: number; z: number }[] = [],
) {
  const { walker } = npc;
  if (npc.reeling > 0) {
    const left = npc.reeling / REELS;
    npc.reeling = Math.max(0, npc.reeling - delta);
    npc.landed = false;
    // Off its feet for a step, but still stopped by whatever is behind it.
    const { x, z } = npc.knocked;
    const pace = Math.hypot(x, z) * left;
    const yaw = yawToward({ x: 0, z: 0 }, { x, z });
    const go = { forward: Math.min(1, pace / 6), strafe: 0, yaw, run: false, jump: false };
    stepWalker(world, walker, go, delta);
    npc.moved = 0;
    return npc;
  }
  npc.angry = Math.max(0, npc.angry - delta);
  const before = npc.punch;
  npc.punch += delta;
  npc.landed = false;
  const gap = player ? Math.hypot(player.x - walker.x, player.z - walker.z) : Infinity;
  if (gap > GIVES_UP) npc.angry = 0;
  if (npc.quest?.blind) npc.angry = npc.startled = npc.talking = 0;
  const fighting = npc.angry > 0 && player !== null;
  // Nobody chats in the middle of a fight, or running from one.
  if (fighting || (npc.startled > 0 && npc.scare)) npc.talking = 0;
  const talking = npc.talking > 0 && player !== null;
  npc.talking = Math.max(0, npc.talking - delta);
  const scare = npc.startled > 0 ? (npc.scare ?? player) : null;
  const startled = scare !== null;
  npc.startled = Math.max(0, npc.startled - delta);
  if (!npc.startled) npc.scare = null;
  // What the player's coming near sets off, if its temper reacts at all.
  const reaction = npc.temper === 'friendly' ? 'greet' : npc.temper === 'shy' ? 'flee' : null;
  if (fighting) {
    npc.mode = 'fight';
  } else if (npc.quest && !startled && !talking) {
    npc.mode = 'seek';
  } else if (npc.mode === 'fight' || npc.mode === 'seek') {
    npc.mode = 'idle';
    npc.timer = 1 + npc.next() * 2;
  } else if (startled) {
    npc.mode = 'flee';
  } else if (!reaction && npc.mode === 'flee') {
    npc.mode = 'idle';
    npc.timer = 1 + npc.next() * 2;
  } else if (talking) {
    // Stands and listens; a friendly one carries on facing the player afterwards, without
    // waving again, and the rest go back to strolling a moment after.
    npc.mode = npc.temper === 'friendly' ? 'greet' : 'idle';
    npc.greeting = Math.max(npc.greeting, WAVE_TIME);
    npc.timer = Math.max(npc.timer, 1.5);
  } else if (reaction) {
    const reacting = npc.mode === reaction;
    const range =
      reaction === 'greet'
        ? reacting
          ? GREET_LEAVE
          : GREET_RANGE
        : reacting
          ? FLEE_LEAVE
          : FLEE_RANGE;
    const near =
      player &&
      Math.abs(player.y - walker.y) < 3 &&
      Math.hypot(player.x - walker.x, player.z - walker.z) < range;
    if (near && !reacting) {
      npc.mode = reaction;
      npc.greeting = 0;
    } else if (!near && reacting) {
      npc.mode = 'idle';
      npc.timer = 1 + npc.next() * 2;
    }
  }

  let forward = 0;
  let jump = false;
  if (talking) {
    npc.heading = yawToward(walker, player!);
  } else if (npc.mode === 'fight') {
    npc.heading = yawToward(walker, player!);
    const level = Math.abs(player!.y - walker.y) < 3;
    if (gap > PUNCH_REACH * 0.8) {
      // Straight at them, over the road and all.
      forward = 1;
      jump = npc.stuck > 0.35;
    }
    if (gap < PUNCH_REACH && level && npc.punch > PUNCH_EVERY) npc.punch = 0;
    npc.landed =
      before < PUNCH_LANDS && npc.punch >= PUNCH_LANDS && gap < PUNCH_REACH + 0.6 && level;
  } else if (npc.mode === 'seek') {
    const quest = npc.quest!;
    quest.dazed -= delta;
    // Round and about at first, and then straight for it.
    if (quest.dazed > 0) npc.heading += Math.sin(quest.dazed * 5) * 3.4 * delta;
    else npc.heading = yawToward(walker, quest);
    forward = quest.dazed > 0 ? 0.35 : 0.6;
    jump = npc.stuck > 0.35;
  } else if (npc.mode === 'greet') {
    npc.heading = yawToward(walker, player!);
    npc.greeting += delta;
  } else if (npc.mode === 'flee') {
    // Straight away from what scares it, swerving round what it may not cross.
    const away = yawToward(scare ?? player!, walker);
    if (Math.abs(turn(npc.heading, away)) > 1.2) npc.heading = away;
    const target = ahead(walker, npc.heading, LOOK_AHEAD);
    if (!rules.canWalk(walker, target)) npc.heading += (npc.next() < 0.5 ? -1 : 1) * 0.9;
    else if (Math.abs(turn(npc.yaw, npc.heading)) < 0.9) {
      forward = Math.min(1, npc.pace * FLEE_SPEEDUP);
      jump = npc.stuck > 0.35;
    }
  } else {
    npc.timer -= delta;
    if (npc.timer <= 0) {
      if (npc.mode === 'idle') {
        npc.mode = 'walk';
        npc.heading = chooseHeading(npc, rules);
        npc.timer = 2 + npc.next() * 5;
      } else {
        npc.mode = 'idle';
        npc.timer = 1.5 + npc.next() * 4;
      }
      npc.stuck = 0;
    }
    if (npc.mode === 'walk') {
      const home = npc.home;
      const target = ahead(walker, npc.heading, LOOK_AHEAD);
      // Too far from home and going further: one a chase took away may walk back.
      const away = Math.hypot(target.x - home.x, target.z - home.z);
      const strayed = away > rules.leash && away > Math.hypot(walker.x - home.x, walker.z - home.z);
      // Someone in the way: closer to where it is heading than it is itself.
      const crowded = [...others, ...(player ? [player] : [])].some(
        (other) =>
          other !== walker &&
          Math.hypot(other.x - target.x, other.z - target.z) < PERSONAL_SPACE &&
          Math.hypot(other.x - target.x, other.z - target.z) <
            Math.hypot(walker.x - target.x, walker.z - target.z),
      );
      if (strayed || crowded || !rules.canWalk(walker, target)) {
        // Turns away from what is ahead, toward home if it has strayed, and stands a moment.
        npc.heading = strayed
          ? yawToward(walker, home)
          : npc.heading + Math.PI * (0.5 + npc.next());
        npc.stuck = 0;
      } else if (Math.abs(turn(npc.yaw, npc.heading)) < 0.6) {
        // Sets off once it roughly faces the way it means to go.
        forward = npc.pace;
        jump = npc.stuck > 0.35;
      }
    }
  }

  // Turns smoothly toward its heading.
  const difference = turn(npc.yaw, npc.heading);
  const step = TURN_RATE * (npc.mode === 'flee' || npc.mode === 'fight' ? 2 : 1) * delta;
  npc.yaw += Math.abs(difference) < step ? difference : Math.sign(difference) * step;
  // Looks at the player while greeting, as far as its neck turns.
  const lookTarget =
    npc.mode === 'greet' || talking ? Math.max(-0.7, Math.min(0.7, turn(npc.yaw, npc.heading))) : 0;
  npc.look += (lookTarget - npc.look) * Math.min(1, delta * 6);

  const fromX = walker.x;
  const fromZ = walker.z;
  stepWalker(world, walker, { forward, strafe: 0, yaw: npc.yaw, run: false, jump }, delta);
  const moved = Math.hypot(walker.x - fromX, walker.z - fromZ);
  npc.moved = paceOf(moved, Math.min(delta, 1 / 20));
  npc.stride = npc.moved > 0.001 ? npc.stride + moved * 1.6 : npc.stride * keptOf(0.8, delta);
  if (forward > 0) {
    // Hops up once when blocked; still blocked after that, it gives up on this way.
    const expected = forward * 6 * Math.min(delta, 1 / 20);
    npc.stuck = moved < expected * 0.3 ? npc.stuck + delta : 0;
    if (npc.stuck > 1) {
      npc.heading += Math.PI * (0.5 + npc.next());
      npc.stuck = 0;
    }
  }
  return npc;
}
