import type { ReactNode } from 'react';
import type { PerspectiveCamera } from 'three';
import type { Brick } from '@brick-workshop/engine';
import type { VoiceTraits } from '@brick-workshop/audio/voice';
import type { Vehicle } from '@brick-workshop/vehicles/vehicle';
import type { Hazard, Loss, Scare, WandererSpec } from '@brick-workshop/npc/wanderers';
import type { MinifigOutfit } from '@brick-workshop/walk/minifig';
import type { WalkWorld } from '@brick-workshop/walk/walk';
import type { WalkProbe } from '@brick-workshop/walk/walk-view';
import type { Locale } from './locale.ts';
import type { DayClock, Weather } from './sky.ts';
import type { MapPin } from './Minimap.tsx';
import type { Terrain } from './world/terrain.ts';

/**
 * What a game adds to the core game: Brick Island's jobs and tide, say. A game's `GameConfig`
 * names a hook (`useAddon`); the game calls it once a frame's render with what the add-on may
 * reach (`AddonHost`) and puts what it returns (`Addon`) in the scene, over the screen, in the
 * status bar and in the save game.
 */

/** What the game lets an add-on reach. */
export interface AddonHost {
  seed: number;
  /** The scene's frame, in studs. */
  frame: number;
  terrain: Terrain;
  /** The walker's collision world; an add-on may push the walker (`drift`). */
  walk: WalkWorld;
  /** Filled with the live walker and its look. */
  probe: { current: WalkProbe | null };
  /** The time of day. */
  clock: DayClock;
  /** The game's vehicles, live. An add-on may give one a `pilot` that drives it. */
  vehicles: readonly Vehicle[];
  /** The vehicle the player drives, by ID. */
  driving: string | null;
  /** Puts the player down on foot somewhere, out of whatever they drive, in scene units. */
  moveTo: (x: number, y: number, z: number) => void;
  /**
   * Knocks pieces out of the world inside a box, in world studs and plates, with all that then
   * falls: only of structures `breakable` allows, by the start of their pieces' IDs. Gives back
   * the pieces. They are there again when the chunk next loads.
   */
  smash: (
    box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
    breakable: (structure: string) => boolean,
  ) => readonly Brick[];
  /** The pieces that reach into a box, in world studs and plates. */
  piecesIn: (box: { minX: number; maxX: number; minZ: number; maxZ: number }) => readonly Brick[];
  /**
   * Puts pieces into the world as they are, with IDs of their own. They last until their chunk is
   * next loaded, unless the add-on's `standing` gives them again.
   */
  place: (bricks: readonly Brick[]) => void;
  /** Whether a chunk, by its key, is on the screen in full: a while after it is there to walk on. */
  isDrawn: (chunk: string) => boolean;
  playing: boolean;
  locale: Locale;
  /** What the add-on kept in the save game being resumed (see `Addon.save`), if any. */
  saved: unknown;
  /** Has someone say a line: in a bubble over their head and out loud. */
  speak: (id: string, name: string, text: string, voice: VoiceTraits) => void;
  /** Says a line out loud and nothing more, for a cut scene that shows its own words; null hushes. */
  utter: (text: string | null, voice?: VoiceTraits) => void;
  /** How loud music plays as things stand, 0 to 1: the setting, softer in the menu and under a voice. */
  musicVolume: number;
  /** Whether someone is speaking now. */
  saying: boolean;
  /** Who the walker stands beside to talk to, by wanderer ID. */
  nearbyPerson: string | null;
}

/** Where the scene is when it asks an add-on for its people. */
export interface PeopleContext {
  terrain: Terrain;
  buildArea: number;
  /** The chunks round the walker whose people are about, as `chunkKey`s. */
  keys: ReadonlySet<string>;
  /** Whether a chunk is loaded. */
  isLoaded: (cx: number, cz: number) => boolean;
}

/**
 * A cut scene the add-on is showing. The world goes on, but the player's hands are off everything
 * and what the game itself shows over the screen is gone.
 */
export interface Cutscene {
  /** Sets the camera, each frame after walking and driving have. */
  camera: (camera: PerspectiveCamera, delta: number) => void;
  /** Whether the player's minifigure is in the picture; as the player has it when left out. */
  figure?: boolean;
  /** Where the player really is, in scene units, for the save game: the scene may have them elsewhere. */
  back: { x: number; y: number; z: number };
}

/** What an add-on gives back, each render. */
export interface Addon {
  /** What the player's minifigure wears, if it is not the classic one. */
  outfit?: MinifigOutfit;
  /** Drawn inside the canvas, in the scene. */
  scene: ReactNode;
  /** Drawn over the game: cards, notes and speech bubbles. */
  overlay: ReactNode;
  /** What there is to do in the game and how much of it is done, for a page of the menu. */
  progress?: readonly { name: string; done: number; of: number }[];
  /** An extra line in the status bar. */
  status: ReactNode;
  /** Pins for the map. */
  pins?: readonly MapPin[];
  /** People the add-on brings to life, and where they stand (written by the scene). */
  people?: {
    positions: Map<string, { x: number; y: number; z: number }>;
    specs: (context: PeopleContext) => WandererSpec[];
    /** What knocks people to pieces this frame, and what then happens (see `Wanderers`). */
    hazards?: () => readonly Hazard[];
    /** What people run from this frame, and who has just taken fright. */
    scares?: () => readonly Scare[];
    onScared?: (id: string, at: { x: number; y: number; z: number }) => void;
    onKnocked?: (id: string, at: { x: number; y: number; z: number }, by: Hazard) => void;
    onHurt?: (id: string, at: { x: number; y: number; z: number }, by: Hazard) => void;
    /** Somebody loses their hat or their head, and later finds it. */
    onLost?: (id: string, at: { x: number; y: number; z: number }, what: Loss, by: Hazard) => void;
    onFound?: (id: string, at: { x: number; y: number; z: number }, what: Loss) => void;
    onPunch?: (id: string, at: { x: number; y: number; z: number }) => void;
  };
  /**
   * Pieces the add-on keeps standing in a chunk, by its key: put in whenever it loads, near or far.
   * Their IDs have no `@` in them, so that they belong to the chunk they stand in (see `chunkOf`).
   */
  standing?: (chunk: string) => readonly Brick[];
  /** Whether the player is under a roof the sky has no say in: no sun, and dark in the distance. */
  indoors?: boolean;
  /**
   * The weather in the sky, if the game has any: read every frame, so it changes in place. Without
   * it the sky is always clear.
   */
  weather?: { readonly current: Weather };
  /** The cut scene being shown, if one is. */
  cutscene?: Cutscene | null;
  /** Whether the game's own music makes way, for music the add-on plays. */
  hushMusic?: boolean;
  /** One more thing to press while driving, in the bar with the others. */
  driveHint?: ReactNode;
  /** What to keep in the save game. */
  save: () => unknown;
  /** Whether a wanderer is the add-on's, so talking to them is up to it. */
  owns: (id: string) => boolean;
  /** The walker talks to one of the add-on's people. */
  talkTo: (id: string) => void;
  /** The name of one of the add-on's people, for the hint beside them. */
  nameOf: (id: string) => string | null;
  /** What the press beside someone does instead of talking, if the add-on has a use for it. */
  action: (id: string) => string | null;
  /** The hat key. Says whether it did anything. */
  changeHat: () => boolean;
}

const NONE: Addon = {
  scene: null,
  overlay: null,
  status: null,
  save: () => undefined,
  owns: () => false,
  talkTo: () => {},
  nameOf: () => null,
  action: () => null,
  changeHat: () => false,
};

/** The add-on of a game without one. */
export const useNoAddon = (): Addon => NONE;
