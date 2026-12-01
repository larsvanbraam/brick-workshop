/** The shapes of parts: rotations, facings, connection sites, clips, bars, hinges and tilts. */

export type Rotation = 0 | 90 | 180 | 270;

/** Level directions a side stud, or a piece mounted on one, can point. */
export type Facing = '-z' | '-x' | '+z' | '+x';

/** In quarter turns about the vertical: a part's own -z side ends up facing each one in turn. */
export const FACINGS: readonly Facing[] = Object.freeze(['-z', '-x', '+z', '+x']);

/** A stud on a side face: its base centre, and the way it points before the part turns. */
export interface SideStud {
  /** Studs from the part's min corner. */
  x: number;
  /** Plate units up from the part's bottom. */
  y: number;
  z: number;
  facing: Facing;
}

export interface ConnectionSite {
  x: number;
  z: number;
}

/** A point in an upright part: studs from its min corner across, plates up from its bottom. */
export type PartPoint = readonly [x: number, y: number, z: number];

/** A 3.2 mm bar a clip can grip anywhere along: the centre line from one end to the other. */
export interface Bar {
  from: PartPoint;
  to: PartPoint;
}

/** A clip: the middle of its grip and the axis of the bar it holds, before the part turns. */
export interface Clip {
  at: PartPoint;
  axis: 'x' | 'y' | 'z';
}

/**
 * One half of a hinge: the base stands on studs, and the top that turns on it pivots about a
 * level axis through `pivot`. A top fitted on a base shares its pivot and can tilt (`Brick.tilt`)
 * about that axis, taking the pieces stacked on it along.
 */
export interface Hinge {
  role: 'base' | 'top';
  pivot: PartPoint;
  axis: 'x' | 'z';
}

/** Angles a tilted piece can take, in degrees from upright: the hinges' click positions. */
export const TILT_ANGLES: readonly number[] = Object.freeze([22.5, 45, 67.5, 90]);

/**
 * Tipped about a level hinge line, so the piece's top leans toward one side, as a roof panel
 * does. The piece is placed upright as usual (x, y, z and rotation), then the whole of it turns
 * about the line by `angle` degrees, its top going `toward` that side. Pieces with the same tilt
 * share one tilted frame: they stack on each other's studs exactly as they would upright.
 */
export interface Tilt {
  /** The side the top leans to: the tilted plane's low side faces this way. */
  toward: Facing;
  /** Degrees from upright, one of TILT_ANGLES. */
  angle: number;
  /** The hinge line's height, in plates (on 0.25 steps). */
  y: number;
  /** Where the hinge line crosses the axis `toward` runs along, in studs (on 0.5 steps). */
  at: number;
}

export interface Part {
  id: string;
  name: string;
  width: number;
  depth: number;
  height: number;
  kind: 'brick' | 'plate' | 'tile';
  family?:
    | 'tall'
    | 'slope'
    | 'round'
    | 'arch'
    | 'baseplate'
    | 'cone'
    | 'door'
    | 'window'
    | 'detail'
    | 'foliage';
  shape?:
    | 'slope'
    | 'inverted-slope'
    | 'round'
    | 'arch'
    | 'baseplate'
    | 'cone'
    | 'door'
    | 'window'
    | 'detail'
    | 'foliage';
  ldrawCenter?: { x: number; z: number };
  ldrawBaseY?: number;
  /**
   * Can be fitted upside down (`Brick.upsideDown`): one moulding then serves as both
   * mirror-image halves, like the casement panes hung at either end of a window frame.
   */
  flippable?: true;
  clearance?: 'reserved';
  ldrawRotation: Rotation;
  connections: {
    topStuds: readonly ConnectionSite[];
    bottomReceivers: readonly ConnectionSite[];
  };
  /** Studs on the sides, which hold pieces mounted on their side (SNOT). */
  sideStuds?: readonly SideStud[];
  /** Bars clips can grip, such as an antenna's shaft or a handle. */
  bars?: readonly Bar[];
  /** Clips that grip bars. */
  clips?: readonly Clip[];
  /** Half of a hinge, which lets the pieces on its top tilt. */
  hinge?: Hinge;
  /**
   * Stands on whatever its base touches, without studs, the way a wheel stands on the road: a
   * piece resting on a held piece's top is held itself, and can hold what clips onto it.
   */
  rests?: true;
  /**
   * Can be turned off the quarter turns (`Brick.yaw`), as a train track section is to follow a
   * bend. Such a part has no studs, so its position is free of the stud grid.
   */
  yawable?: true;
  /** Where the rails of a track part end, in the part's own LDraw frame (see `trackEnds`). */
  trackEnds?: readonly TrackModelEnd[];
  /**
   * The solid bodies of a part that fills only a little of its box, as turned boxes in the part's
   * own LDraw frame, so a bend or a switch collides with what lies in it and not with the empty
   * ground in its corners. Without bodies the part fills its whole box.
   */
  bodies?: readonly ModelBody[];
  /**
   * Bends like a braided string: besides lying straight, it can be strung (`Brick.strung`) from
   * its first end stud to its last anywhere within its length, the cord running straight between.
   */
  flexible?: true;
  /**
   * How a door or pane hangs in its frame (INSERT_FRAME_PARTS): from its own hinge stud at one
   * end of the opening, on the frame's hinge pins, or by its corner pins in the pockets at
   * either end. Without it an insert fills the frame's own cells, as glass does.
   */
  hangs?: 'hinge-stud' | 'hinge-pins' | 'corner-pins';
  /**
   * A thin sheet, such as a sail or a flag, weighed as its cloth rather than its box: the cloth
   * lies across the width and depth (`flat`), or the depth and height (`upright`).
   */
  sheet?: 'flat' | 'upright';
}

/** An end of a track part's rails: LDU from the part's origin, and degrees from +x towards +z. */
export interface TrackModelEnd {
  x: number;
  z: number;
  angle: number;
}

/** A turned box of a part, LDU in its own frame: its length runs along `angle` from +x. */
export interface ModelBody {
  x: number;
  z: number;
  length: number;
  width: number;
  angle: number;
}
