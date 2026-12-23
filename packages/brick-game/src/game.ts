import type { ComponentType } from 'react';
import type { Spot } from './frame.ts';
import type { SkyPalette } from './sky.ts';
import type { RailPath, RailSpec } from '@brick-workshop/vehicles/rail';
import type { Grade } from '@brick-workshop/render/grade';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import type { VehicleKind } from '@brick-workshop/vehicles/vehicle';
import type { Pasture } from './animals.ts';
import type { Addon, AddonHost } from './extension.ts';
import type { Locale } from './locale.ts';
import type { WorldSource } from './world/terrain.ts';

/** Which way a parked vehicle faces, by the compass: north is -z. */
export type Heading = 'north' | 'east' | 'south' | 'west';

/** A vehicle waiting at its spot, in world studs, for the player to find and drive. */
export interface VehicleSpawn {
  id: string;
  kind: VehicleKind;
  x: number;
  z: number;
  heading: Heading;
  /** Brick layers up it stands, where there is a roof over it that it would otherwise land on. */
  layer?: number;
  /** An LDraw colour for its bodywork, in place of the model's own. */
  paint?: number;
  /** Who drives it while an add-on's pilot does. */
  occupant?: MinifigOutfit;
  /** A patrol car's flashing lights. */
  beacon?: boolean;
  /**
   * A train rides rails instead of parking: the rails in world studs (x east, z south, y in
   * plates, as `traceTrack` gives them), the train and how far along them its front stands. Its
   * `x`, `z` and `heading` are then only a guess, which the rails replace.
   */
  rail?: { path: RailPath; spec: RailSpec; distance: number };
}

/** A place worth finding, marked on the map with an icon and its name. */
export interface Landmark {
  name: string;
  x: number;
  z: number;
  icon: string;
  /** Which of the map's filters shows it, by ID; always shown without one. */
  kind?: string;
}

/** A kind of pin the player can hide from the map. */
export interface MapFilter {
  id: string;
  name: string;
  icon: string;
  /** Hidden until asked for. */
  off?: boolean;
}

/** A game's map: its picture, drawn from above, and the places worth finding on it. */
export interface GameMap {
  /** The box of world studs the picture covers. */
  bounds: { x0: number; z0: number; x1: number; z1: number };
  /** Studs per pixel. */
  step: number;
  /** The picture as RGBA pixels, `(x1 - x0) / step` by `(z1 - z0) / step`. */
  draw: (seed: number) => Uint8ClampedArray;
  /**
   * Where on the map somebody is shown, for a world with places that are not on it. Where the map goes by
   * at another pace there, `span` is how many studs the corner map shows across, and `turn` how much
   * further to the left they face on the map than they do.
   */
  locate?: (x: number, z: number) => { x: number; z: number; span?: number; turn?: number };
  /** The colour of the line to where the player is going; purple if left out. */
  way?: string;
  landmarks: readonly Landmark[];
  /** The kinds of pin that can be hidden. */
  filters?: readonly MapFilter[];
  /**
   * The way from one spot to another, for the line on the map: the corners it goes round, both ends
   * included. Null where there is none.
   */
  route?: (from: Spot, to: Spot) => readonly Spot[] | null;
}

/** A key the game adds to the controls page. */
export interface ExtraControl {
  group: string;
  action: string;
  key: string;
  pad: string;
}

/**
 * Which game this is. Brick World and Brick Island share every system (streaming, building,
 * walking, the menu); they differ in their world and their name. Brick World shapes endless land
 * from any seed; Brick Island is one hand-drawn island, the same for everyone. What a game adds
 * on top (Brick Island's jobs and tide) comes in through `useAddon`.
 */
export interface GameConfig {
  /** The name on the menu and in the status bar. */
  title: string;
  /** The line under the name on the title screen. */
  tagline: string;
  /** What shapes the world. */
  source: WorldSource;
  /**
   * Starts the worker that builds chunks. It lives with the game that has the world: the worker
   * builds its terrain from the same `source` (see `serveChunks`).
   */
  createWorker: () => Worker;
  /** Saves are kept under this prefix, so the two games never read each other's. */
  savePrefix: string;
  /** For a game of one world: its seed, with no worlds to switch between. */
  seed?: number;
  /** File names for exports and saves start with this. */
  slug: string;
  /** Whether the player builds: the hotbar, the brick box, placing and taking off pieces. */
  building: boolean;
  /** A time of day to stay at (0.5 is noon), for a game without day and night. */
  fixedTime?: number;
  /** The colours of its days and nights; natural ones if left out. */
  sky?: SkyPalette;
  /**
   * How the finished picture is coloured in the dark and while the sun is low, and with the sun high;
   * left as it is without one.
   */
  grade?: { dark: Grade; sunny: Grade };
  /** The time of day a new game starts at; a bright morning if left out. */
  startTime?: number;
  /** How much quicker or slower than usual time goes by at a time of day. */
  dayPace?: (time: number) => number;
  /** Its own logo, in place of its name in coloured bricks. */
  Logo?: ComponentType;
  /** A picture behind the title screen, in place of the world; `title-screen.leaving` clears it away. */
  TitleArt?: ComponentType;
  /** A map of the world in the corner, with its landmarks (`N` opens it full). */
  map?: GameMap;
  /**
   * Whether the game keeps save games: slots that each remember where the player was, so a
   * game picks up where it was left. Brick World keeps worlds instead, each with its building.
   */
  saveSlots: boolean;
  /** The vehicles parked round the world for the player to drive, and where. */
  vehicles: readonly VehicleSpawn[];
  /**
   * Whether the walker can take off and fly; true if left out. In a game where it cannot, it still
   * can while the debug window is open.
   */
  flying?: boolean;
  /** Parts the world is built from, loaded before play so none has to be on the way. */
  parts?: readonly string[];
  /** How much quicker than usual everything on wheels is; 1 if left out. */
  vehiclePace?: number;
  /** Pastures where farm animals graze. */
  pastures?: readonly Pasture[];
  /** What the people say beyond the usual: lines about the game's own place. */
  chat?: Record<Locale, readonly string[]>;
  /**
   * Keeps the screen clear while playing: no figures about the world, hints that go again once they have
   * been read, and no buttons while the mouse is held by the game.
   */
  quiet?: boolean;
  /** Keys the game adds to the controls page, for what its add-on does. */
  controls?: readonly ExtraControl[];
  /** The hook that gives the game its own systems; see `Addon`. */
  useAddon?: (host: AddonHost) => Addon;
}

let current: GameConfig | null = null;

/** The game being played. Set once at start-up (see `startGame`), before anything reads it. */
export const game = () => {
  if (!current) throw new Error('No game is set: start one with startGame.');
  return current;
};

export function setGame(config: GameConfig) {
  current = config;
}
