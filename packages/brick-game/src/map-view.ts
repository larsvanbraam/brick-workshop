/**
 * The open map's view: what is in its middle and how close it is. World x runs to the left of the
 * map and world z down it (see `Minimap`).
 */

export interface MapBounds {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface MapViewState {
  /** The world studs in the middle of the map. */
  x: number;
  z: number;
  /** Pixels a stud. */
  scale: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The closest look: two pixels to a stud. */
const CLOSEST = 2;
/** Studs across the map when it opens: a few blocks round the walker, on a world that is bigger. */
const OPENS_AT = 900;

/** The scale at which the whole world just fits. */
export const wholeScale = ({ x0, z0, x1, z1 }: MapBounds, { width, height }: Size) =>
  Math.min(width / (x1 - x0), height / (z1 - z0));

/**
 * Kept between the whole world and the closest look, with somewhere in the world in the middle. That
 * lets the sea round it in, but any spot can be brought to the middle however far out the map is.
 */
export function clampView(view: MapViewState, bounds: MapBounds, size: Size): MapViewState {
  const least = wholeScale(bounds, size);
  return {
    x: Math.max(bounds.x0, Math.min(bounds.x1, view.x)),
    z: Math.max(bounds.z0, Math.min(bounds.z1, view.z)),
    scale: Math.max(least, Math.min(Math.max(CLOSEST, least), view.scale)),
  };
}

/** Moved to where there is as little empty space round the world as can be. */
export function fitView(view: MapViewState, bounds: MapBounds, size: Size): MapViewState {
  const { scale } = clampView(view, bounds, size);
  const hold = (at: number, from: number, to: number, seen: number) =>
    // All of it in view: it goes in the middle.
    seen >= to - from ? (from + to) / 2 : Math.max(from + seen / 2, Math.min(to - seen / 2, at));
  return {
    x: hold(view.x, bounds.x0, bounds.x1, size.width / scale),
    z: hold(view.z, bounds.z0, bounds.z1, size.height / scale),
    scale,
  };
}

/** How the map opens: round the walker, or all of it for a world small enough to read whole. */
export const openView = (at: { x: number; z: number }, bounds: MapBounds, size: Size) =>
  fitView({ ...at, scale: size.width / OPENS_AT }, bounds, size);

/** Closer or further by a factor, with what is under a point of the map staying under it. */
export function zoomView(
  view: MapViewState,
  factor: number,
  at: { x: number; y: number },
  bounds: MapBounds,
  size: Size,
): MapViewState {
  const { scale } = clampView({ ...view, scale: view.scale * factor }, bounds, size);
  // All the way out it is all there, in the middle.
  if (scale < view.scale && scale <= wholeScale(bounds, size))
    return fitView({ ...view, scale }, bounds, size);
  const [dx, dy] = [at.x - size.width / 2, at.y - size.height / 2];
  return clampView(
    {
      x: view.x - dx / view.scale + dx / scale,
      z: view.z + dy / view.scale - dy / scale,
      scale,
    },
    bounds,
    size,
  );
}

/** Dragged by so many pixels: the map goes along with the finger. */
export const panView = (
  view: MapViewState,
  dx: number,
  dy: number,
  bounds: MapBounds,
  size: Size,
) => clampView({ ...view, x: view.x + dx / view.scale, z: view.z - dy / view.scale }, bounds, size);

/** Keeps names from being written over each other: says whether there is room for one, and takes it. */
export class Labels {
  private readonly taken: { x0: number; y0: number; x1: number; y1: number }[] = [];

  claim(x: number, y: number, width: number, height: number) {
    const box = { x0: x - width / 2, y0: y - height / 2, x1: x + width / 2, y1: y + height / 2 };
    const free = this.taken.every(
      (each) => each.x0 > box.x1 || each.x1 < box.x0 || each.y0 > box.y1 || each.y1 < box.y0,
    );
    if (free) this.taken.push(box);
    return free;
  }
}
