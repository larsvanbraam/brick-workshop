import type { VehicleKind } from '@brick-workshop/vehicles/vehicle';
import type { VoiceRegister } from '@brick-workshop/audio/voice';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import type { Spot } from '../jobs/jobs.ts';

/**
 * Cut scenes: what one is made of, and the clock that runs it. A scene is a list of shots, each with a
 * camera that moves from one view to another, a line to say and whoever is in it (see `scenes.ts`).
 * The world is only there round the player, so a shot somewhere else moves them there first, in the
 * dark, and waits until it is drawn.
 */

/** A place in the world: studs, with the height in studs too (the city's ground is at 4.8). */
export type Point = readonly [x: number, y: number, z: number];

/** Where the camera is and what it looks at. */
export interface View {
  eye: Point;
  look: Point;
}

export interface Line {
  who: string;
  text: string;
  voice?: VoiceRegister;
  /** Seconds into the shot it is said. */
  at?: number;
}

export interface Actor {
  id: string;
  outfit: MinifigOutfit;
  /** Where they stand, or walk from and to over the shot. */
  from: Point;
  to?: Point;
  /** What they face, when they are not walking somewhere. */
  face?: Point;
  does?: 'stand' | 'wave' | 'cheer';
  /** Seconds into the shot they duck, out of sight of whatever they stand in. */
  ducks?: number;
}

/** A vehicle driven past by the scene itself. */
export interface Extra {
  /** One of the vehicles kept for jobs. */
  id: string;
  kind: VehicleKind;
  paint: number;
  from: Point;
  to: Point;
  /** Seconds into the shot it sets off. */
  at?: number;
}

/** A price tag on a stick, or the box somebody came in, whose lid shuts at `shuts` seconds. */
export type Prop =
  | { kind: 'tag'; at: Point; face: Point; text: string; size?: number }
  | { kind: 'box'; at: Point; face: Point; text: string; shuts: number };

/** What a cue may do to the world. */
export interface Effects {
  /** Where the player is. */
  here: Point;
  burst: (at: Point, colors: readonly number[], size?: number) => void;
  sound: (name: 'clang' | 'done' | 'all' | 'place') => void;
}

export interface Cue {
  at: number;
  /** Again every so many seconds. */
  every?: number;
  run: (effects: Effects) => void;
}

export interface Shot {
  seconds: number;
  /** Where the world is loaded round; where the player is, when left out. */
  at?: Spot;
  /** The camera's way, easing in and out. */
  from?: View;
  to?: View;
  /** Swings round the player instead: from and to these turns from straight behind, in radians. */
  orbit?: { from: number; to: number; far: number };
  /** Ends in the player's own view, from which the game goes on. */
  home?: boolean;
  /** Degrees the lens sees, top to bottom: 70 is what the player sees. */
  lens?: number;
  /** The time of day, as the clock has it. */
  time?: number;
  lines?: readonly Line[];
  actors?: readonly Actor[];
  extras?: readonly Extra[];
  props?: readonly Prop[];
  /** Has the metro cross its bridge, its front starting out at this x. */
  train?: number;
  cues?: readonly Cue[];
  /** Where this is, in the corner; or large, in the middle, with the credits under it. */
  place?: string;
  title?: { text: string; under: string; credits?: readonly string[] };
}

export interface Scene {
  id: string;
  shots: readonly Shot[];
  /** Seconds in which only Escape skips it: whoever was busy with something still has keys down. */
  grace?: number;
}

/** The longest a shot waits in the dark for what it shows, in seconds. */
export const LONGEST_WAIT = 5;
/** Seconds it takes to go dark, and the least it stays so when somewhere else comes next. */
export const FADE = 0.35;

const same = (a: Spot | undefined, b: Spot | undefined) =>
  a === b || (a !== undefined && b !== undefined && a.x === b.x && a.z === b.z);

/** A scene as it runs. */
export class Screening {
  readonly scene: Scene;
  index = 0;
  /** Seconds into the shot, and seconds waited for it in the dark; null once it runs. */
  time = 0;
  waited: number | null = null;
  over = false;
  /** Cut short: only the way back is left. */
  skipped = false;
  /** Seconds since it began. */
  private ran = 0;

  constructor(scene: Scene) {
    this.scene = scene;
    if (this.shot.at) this.waited = 0;
  }

  get shot() {
    return this.scene.shots[this.index]!;
  }

  /** Where the world has to be: a spot of the shot's, or with the player. */
  get at(): Spot | undefined {
    return this.skipped ? undefined : this.shot.at;
  }

  /** How far along the shot is, 0 to 1, easing in and out. */
  get along() {
    const t = Math.min(1, this.time / this.shot.seconds);
    return t * t * (3 - 2 * t);
  }

  get dark() {
    if (this.over) return false;
    if (this.waited !== null) return true;
    const next = this.scene.shots[this.index + 1];
    return (
      next !== undefined && !same(next.at, this.shot.at) && this.time > this.shot.seconds - FADE
    );
  }

  /** The line being said. */
  get line(): Line | null {
    if (this.waited !== null || this.skipped) return null;
    let now: Line | null = null;
    for (const line of this.shot.lines ?? []) if ((line.at ?? 0) <= this.time) now = line;
    return now;
  }

  /** Whether any key skips it yet. */
  get skippable() {
    return this.ran >= (this.scene.grace ?? 0);
  }

  /** Cuts it short: over at once if the player never left, else as soon as they have ground again. */
  skip() {
    if (this.over || this.skipped) return;
    const away = this.shot.at !== undefined;
    this.skipped = true;
    if (away) this.waited = 0;
    else this.over = true;
  }

  /** Runs it, `drawn` telling whether the surroundings of `at` are there. Gives the cues now due. */
  step(delta: number, drawn: boolean): readonly Cue[] {
    if (this.over) return [];
    this.ran += delta;
    if (this.waited !== null) {
      this.waited += delta;
      const least = this.skipped ? 0 : FADE;
      if (!(drawn && this.waited >= least) && this.waited < LONGEST_WAIT) return [];
      this.waited = null;
      if (this.skipped) this.over = true;
      return [];
    }
    const before = this.time;
    this.time += delta;
    const due = (this.shot.cues ?? []).filter(({ at, every }) => {
      if (this.time < at) return false;
      if (before < at || (before === 0 && at === 0)) return true;
      return (
        every !== undefined &&
        Math.floor((this.time - at) / every) > Math.floor((before - at) / every)
      );
    });
    if (this.time >= this.shot.seconds) this.next();
    return due;
  }

  private next() {
    const { at } = this.shot;
    if (this.index + 1 >= this.scene.shots.length) {
      this.over = true;
      return;
    }
    this.index++;
    this.time = 0;
    if (!same(this.shot.at, at)) this.waited = 0;
  }
}
