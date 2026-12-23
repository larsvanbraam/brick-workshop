import { PLATE_HEIGHT } from '@brick-workshop/engine';

/**
 * Between the world and the scene. The world counts in studs, with z running down the map, and in
 * brick layers up; the scene centres a frame of so many studs on its origin, runs z the other way and
 * measures height in units of its own.
 */

/** A brick layer's height in the scene: three plates. */
export const LAYER = 3 * PLATE_HEIGHT;

export interface Spot {
  x: number;
  z: number;
}

/** A spot in world studs, as the scene has it. */
export const toScene = ({ x, z }: Spot, frame: number): Spot => ({
  x: x - frame / 2,
  z: frame / 2 - z,
});

/** A spot in the scene, in world studs. */
export const toWorld = ({ x, z }: Spot, frame: number): Spot => ({
  x: x + frame / 2,
  z: frame / 2 - z,
});

/** How high the top of a column is, or of the water on it, in scene units. */
export const topOf = ({ height, water }: { height: number; water: number }) =>
  Math.max(height, water) * LAYER;
