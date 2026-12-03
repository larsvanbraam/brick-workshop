import { ANCHORS, DESK_BRICKS } from '../desk/scene-units.ts';
import type { DeskBox } from '../desk/scene-units.ts';
import { TOP_PROJECTS } from '../content.ts';

/**
 * The little motions of the things on the desk you can click. Each loose thing is drawn on its
 * own, so it can move as a whole about its base: hover and it stirs, click and it does its own
 * trick (the duck spins, the phone rings, the mug tips for a sip, the cactus boings), and now and
 * then one stirs on its own to show the desk is alive. The PC, monitor, cork board and window are
 * part of the room and stay put; the lamp and window answer with light instead.
 *
 * Poses are in scene units (a plate is 0.4) and radians, about the thing's base centre.
 */
export interface Pose {
  x: number;
  y: number;
  z: number;
  /** Tips the top toward the front (+z). */
  pitch: number;
  /** Turns it about its upright axis. */
  yaw: number;
  /** Leans the top to the left (-x). */
  roll: number;
  /** 1 is its own height; below 1 squashes it down, spreading it a little. */
  squash: number;
}

export const REST: Readonly<Pose> = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, squash: 1 };

const inBox = (box: DeskBox) =>
  DESK_BRICKS.flatMap((brick, index) =>
    brick.x >= box.x[0] &&
    brick.x < box.x[1] &&
    brick.y >= box.y[0] &&
    brick.y < box.y[1] &&
    brick.z >= box.z[0] &&
    brick.z < box.z[1]
      ? [index]
      : [],
  );

/** A bump from 0 up to 1 and back over `t` in 0..1, holding a while at the top. */
const bump = (t: number) =>
  t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * Math.min(1, t < 0.5 ? t / 0.35 : (1 - t) / 0.35) * 0.5);
/** A spring let go at t = 0: swings at `hz`, dying away at `decay`. */
const spring = (t: number, hz: number, decay: number) =>
  t < 0 ? 0 : Math.exp(-decay * t) * Math.sin(2 * Math.PI * hz * t);
/** Up and down over `seconds`, then a small bounce as it lands. */
export function hop(t: number, height: number, seconds: number) {
  if (t < 0 || t >= seconds) return 0;
  const p = t / seconds;
  return p < 0.75
    ? height * Math.sin((Math.PI * p) / 0.75)
    : height * 0.14 * Math.sin((Math.PI * (p - 0.75)) / 0.25);
}
/** Squashes as it lands from a hop of `seconds`, then springs back. */
const landing = (t: number, seconds: number, amount: number) =>
  1 - amount * Math.max(0, spring(t - seconds * 0.75, 3, 7));
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** How a thing moves: `hover` while pointed at (h eases 0..1), `click` for its trick. */
interface Style {
  hover: (time: number, h: number) => Partial<Pose>;
  /** `t` seconds into the trick, at `s` strength (1 when clicked, less as an idle nudge). */
  click: (t: number, s: number) => Partial<Pose>;
  seconds: number;
  /** A turn the trick leaves it at, added to its resting yaw each time it plays at full strength. */
  turn?: number;
}

const lift =
  (height: number): Style['hover'] =>
  (_, h) => ({ y: height * h });

export const STYLES: Record<string, Style> = {
  duck: {
    hover: (time, h) => ({ y: 0.08 * h, yaw: 0.28 * Math.sin(time * 7) * h }),
    click: (t, s) => ({
      y: hop(t, 1.3 * s, 0.75),
      yaw: 2 * Math.PI * ease(t / 0.6) * (s < 1 ? 0 : 1) + 0.5 * spring(t, 3, 5) * (s < 1 ? 1 : 0),
      squash: landing(t, 0.75, 0.3 * s),
    }),
    seconds: 1.1,
  },
  phone: {
    hover: (time, h) => ({ roll: 0.02 * Math.sin(time * 38) * h }),
    // Two rings, as a desk phone does: a rattle, a pause, a rattle.
    click: (t, s) => {
      const ringing = t < 0.4 || (t > 0.6 && t < 1) ? 1 : 0;
      return {
        y: 0.12 * s * ringing * Math.abs(Math.sin(t * 45)),
        roll: 0.1 * s * ringing * Math.sin(t * 60),
        yaw: 0.05 * s * ringing * Math.sin(t * 37),
      };
    },
    seconds: 1,
  },
  mug: {
    hover: lift(0.22),
    // Up off the desk, a tip toward you as if for a sip, and back down.
    click: (t, s) => {
      const b = bump(t / 1.1);
      return { y: 0.9 * s * b, pitch: 0.65 * s * b, z: 0.4 * s * b };
    },
    seconds: 1.1,
  },
  cube: {
    hover: (_, h) => ({ y: 0.1 * h, yaw: 0.18 * h }),
    click: (t, s) => ({
      y: hop(t, 0.9 * s, 0.6),
      // A full click turns it a quarter for good; a nudge only twists it and back.
      yaw: s < 1 ? 0.25 * Math.sin(Math.PI * Math.min(1, t / 0.6)) : (Math.PI / 2) * ease(t / 0.5),
      squash: landing(t, 0.6, 0.15 * s),
    }),
    seconds: 0.9,
    turn: Math.PI / 2,
  },
  cassettes: {
    hover: lift(0.2),
    // Flipped to the other side, over its long edge, high enough to clear the desk.
    click: (t, s) => ({
      y: hop(t, 1.5 * s, 0.8),
      // The flip waits until it is off the desk, and lands before it does.
      pitch:
        s < 1
          ? 0.3 * Math.sin(Math.PI * Math.min(1, t / 0.6))
          : 2 * Math.PI * ease((t - 0.1) / 0.5),
    }),
    seconds: 1,
  },
  floppies: {
    hover: lift(0.2),
    click: (t, s) => ({
      y: hop(t, 0.35 * s, 0.4),
      x: 0.25 * s * spring(t, 2.5, 4),
      yaw: 0.35 * s * spring(t, 2.5, 4),
    }),
    seconds: 1.2,
  },
  cactus: {
    hover: (time, h) => ({ roll: 0.07 * Math.sin(time * 3) * h }),
    // Boing: it springs back and forth from its pot.
    click: (t, s) => ({
      roll: 0.32 * s * spring(t, 2.2, 2.6),
      pitch: 0.12 * s * spring(t, 1.6, 2.6),
    }),
    seconds: 1.8,
  },
  keyboard: {
    hover: lift(0.12),
    // Shoved a little to the right, then settling back.
    click: (t, s) => ({
      x: 0.3 * s * spring(t, 3, 6),
      yaw: -0.05 * s * spring(t, 3, 6),
      y: 0.06 * s * bump(t / 0.3),
    }),
    seconds: 1,
  },
};

const BOX_STYLE: Style = {
  hover: lift(0.25),
  click: (t, s) => ({
    y: hop(t, 1.1 * s, 0.7),
    yaw: 0.12 * s * spring(t - 0.5, 3, 6),
    squash: landing(t, 0.7, 0.12 * s),
  }),
  seconds: 1.2,
};

/** The boxed sets, bottom first: a box carries the ones piled on it. */
export const BOX_IDS = TOP_PROJECTS.slice(0, ANCHORS.boxes.length).map(
  (project) => `box-${project.id}`,
);
/** Seconds between boxes in a stack's hop, the top one going first, like a jelly. */
const STACK_DELAY = 0.07;

export interface Mover {
  id: string;
  /** The desk pieces it carries, as indexes into DESK_BRICKS. */
  pieces: readonly number[];
  box: DeskBox;
}

/** Everything that moves, with its pieces. */
export const MOVERS: readonly Mover[] = [
  ...Object.keys(STYLES).map((id) => {
    const box = ANCHORS[id as keyof typeof ANCHORS] as DeskBox;
    return { id, box, pieces: inBox(box) };
  }),
  ...BOX_IDS.map((id, index) => ({
    id,
    box: ANCHORS.boxes[index],
    pieces: inBox(ANCHORS.boxes[index]),
  })),
];

/** Things that stir on their own now and then: small ones, where it reads as playful. */
const IDLE = ['duck', 'mug', 'cube', 'phone', 'cactus', 'cassettes'];
/** Seconds without any pointing before the desk starts stirring, and between stirs. */
const IDLE_AFTER = 7;
const IDLE_EVERY = [7, 12] as const;
const IDLE_STRENGTH = 0.45;

export class DeskMotion {
  hovered: string | null = null;
  /** Each mover's pose as of the last `update`. */
  readonly poses = new Map<string, Pose>();
  /** Things that answer a click with light: a clicked id and when, for the lamp and window. */
  readonly flashes = new Map<string, number>();
  private readonly hovers = new Map<string, number>();
  private readonly tricks = new Map<string, { at: number; strength: number }>();
  private readonly turns = new Map<string, number>();
  private lastActive = 0;
  private nextIdle = IDLE_AFTER;
  private now = 0;

  hover(id: string | null, now: number) {
    this.hovered = id;
    this.lastActive = now;
  }

  pick(id: string, now: number) {
    this.lastActive = now;
    this.flashes.set(id, now);
    if (id.startsWith('box-')) {
      // The clicked box and the ones on it hop, the top one first.
      const from = BOX_IDS.indexOf(id);
      for (let index = from; index < BOX_IDS.length; index++)
        this.play(BOX_IDS[index], now + (BOX_IDS.length - 1 - index) * STACK_DELAY, 1);
    } else if (STYLES[id]) this.play(id, now, 1);
  }

  private play(id: string, at: number, strength: number) {
    const running = this.tricks.get(id);
    // A trick already under way finishes first, so a turn is never cut short.
    if (running && this.now - running.at < this.style(id).seconds) return;
    this.tricks.set(id, { at, strength });
  }

  private style(id: string) {
    return STYLES[id] ?? BOX_STYLE;
  }

  /**
   * Moves everything on to `now` (seconds). `idle` says the desk is in view with nothing else
   * going on, so something may stir. Returns whether any pose changed.
   */
  update(now: number, delta: number, idle: boolean, random = Math.random) {
    this.now = now;
    if (!idle || this.hovered) this.nextIdle = Math.max(this.nextIdle, now + IDLE_AFTER);
    if (idle && !this.hovered && now - this.lastActive > IDLE_AFTER && now >= this.nextIdle) {
      this.play(IDLE[Math.floor(random() * IDLE.length)], now, IDLE_STRENGTH);
      this.nextIdle = now + IDLE_EVERY[0] + random() * (IDLE_EVERY[1] - IDLE_EVERY[0]);
    }
    let changed = false;
    const follow = 1 - Math.exp(-delta * 12);
    // Pointing at a box lifts the ones piled on it too.
    const hoveredBox = this.hovered ? BOX_IDS.indexOf(this.hovered) : -1;
    for (const { id } of MOVERS) {
      const style = this.style(id);
      const boxIndex = BOX_IDS.indexOf(id);
      const pointed =
        this.hovered === id || (boxIndex >= 0 && hoveredBox >= 0 && boxIndex >= hoveredBox);
      let h = this.hovers.get(id) ?? 0;
      h += ((pointed ? 1 : 0) - h) * follow;
      if (Math.abs((pointed ? 1 : 0) - h) < 0.005) h = pointed ? 1 : 0;
      this.hovers.set(id, h);
      const pose: Pose = { ...REST, yaw: this.turns.get(id) ?? 0 };
      const add = (part: Partial<Pose>) => {
        for (const key of Object.keys(part) as (keyof Pose)[])
          pose[key] = key === 'squash' ? pose[key] * part[key]! : pose[key] + part[key]!;
      };
      if (h) add(style.hover(now, h));
      const trick = this.tricks.get(id);
      if (trick) {
        const t = now - trick.at;
        if (t >= style.seconds) {
          this.tricks.delete(id);
          if (style.turn && trick.strength >= 1) this.turns.set(id, pose.yaw + style.turn);
          pose.yaw = this.turns.get(id) ?? 0;
        } else if (t >= 0) add(style.click(t, trick.strength));
      }
      const last = this.poses.get(id);
      if (!last || (Object.keys(pose) as (keyof Pose)[]).some((key) => pose[key] !== last[key]))
        changed = true;
      this.poses.set(id, pose);
    }
    return changed;
  }

  /** Whether anything is off its resting pose: hovered, mid-trick or turned since. */
  moving() {
    return this.tricks.size > 0 || [...this.hovers.values()].some((h) => h > 0);
  }
}
