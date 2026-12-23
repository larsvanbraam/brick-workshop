import { ROADS, ROAD_WIDTH } from '../map/map.ts';
import type { Road } from '../map/map.ts';

/**
 * Brickami's roads as geometry: the nearest road to any stud, for laying the ground, and the
 * network of junctions traffic and patrol cars drive.
 */

export interface Nearest {
  road: Road;
  distance: number;
  /** Signed distance across the road's middle. */
  across: number;
  /** Studs along the road from its start. */
  along: number;
  layer: number;
}

interface Segment {
  road: Road;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  la: number;
  lb: number;
  start: number;
}

const CELL = 16;
/** How far from a road's middle a stud still finds it. */
export const ROAD_REACH = 30;
const cells = new Map<string, Segment[]>();
for (const road of ROADS) {
  let start = 0;
  for (let i = 0; i + 1 < road.points.length; i++) {
    const [ax, az, la] = road.points[i]!;
    const [bx, bz, lb] = road.points[i + 1]!;
    const segment = { road, ax, az, bx, bz, la, lb, start };
    start += Math.hypot(bx - ax, bz - az);
    for (
      let cz = Math.floor((Math.min(az, bz) - ROAD_REACH) / CELL);
      cz <= Math.floor((Math.max(az, bz) + ROAD_REACH) / CELL);
      cz++
    )
      for (
        let cx = Math.floor((Math.min(ax, bx) - ROAD_REACH) / CELL);
        cx <= Math.floor((Math.max(ax, bx) + ROAD_REACH) / CELL);
        cx++
      ) {
        const key = `${cx},${cz}`;
        const list = cells.get(key);
        if (list) list.push(segment);
        else cells.set(key, [segment]);
      }
  }
}

/** The road nearest a stud's middle, if one is within reach. */
export function nearestRoad(x: number, z: number): Nearest | null {
  let best: Nearest | null = null;
  for (const segment of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
    const { ax, az, bx, bz, la, lb } = segment;
    const [vx, vz] = [bx - ax, bz - az];
    const length = Math.hypot(vx, vz) || 1;
    const [px, pz] = [x + 0.5 - ax, z + 0.5 - az];
    const t = Math.max(0, Math.min(1, (px * vx + pz * vz) / (length * length)));
    const distance = Math.hypot(px - vx * t, pz - vz * t);
    if (distance > ROAD_REACH || (best && distance >= best.distance)) continue;
    best = {
      road: segment.road,
      distance,
      across: (px * vz - pz * vx) / length,
      along: segment.start + t * length,
      layer: la + (lb - la) * t,
    };
  }
  return best;
}

export interface Junction {
  id: number;
  x: number;
  z: number;
  /** The junctions a road leads to from here. */
  next: number[];
}

function network(): Junction[] {
  const junctions: Junction[] = [];
  const byPlace = new Map<string, Junction>();
  const junctionAt = (x: number, z: number) => {
    const key = `${Math.round(x)},${Math.round(z)}`;
    let junction = byPlace.get(key);
    if (!junction) {
      junction = { id: junctions.length, x, z, next: [] };
      junctions.push(junction);
      byPlace.set(key, junction);
    }
    return junction;
  };
  for (const road of ROADS) {
    if (road.runway) continue;
    for (let i = 0; i + 1 < road.points.length; i++) {
      const a = junctionAt(road.points[i]![0], road.points[i]![1]);
      const b = junctionAt(road.points[i + 1]![0], road.points[i + 1]![1]);
      if (!a.next.includes(b.id)) a.next.push(b.id);
      if (!b.next.includes(a.id)) b.next.push(a.id);
    }
  }
  return junctions;
}

export const JUNCTIONS: readonly Junction[] = network();

/** How far to the right of the middle a lane's own middle runs. */
export const LANE = ROAD_WIDTH / 4;

export const roadLength = (a: number, b: number) =>
  Math.hypot(JUNCTIONS[a]!.x - JUNCTIONS[b]!.x, JUNCTIONS[a]!.z - JUNCTIONS[b]!.z);

/** A spot in the right-hand lane of the road from junction `a` to `b`, `along` studs from `a`. */
export function laneSpot(a: number, b: number, along: number) {
  const [from, to] = [JUNCTIONS[a]!, JUNCTIONS[b]!];
  const length = roadLength(a, b) || 1;
  const [dx, dz] = [(to.x - from.x) / length, (to.z - from.z) / length];
  // The scene runs z the other way to the world (see `worldZ`), so it is the map's mirror image:
  // what is on the driver's right there is (dz, -dx) here.
  return { x: from.x + dx * along + dz * LANE, z: from.z + dz * along - dx * LANE, dx, dz };
}

export function nearestJunction(x: number, z: number): number {
  let best = 0;
  let distance = Infinity;
  for (const junction of JUNCTIONS) {
    const d = Math.hypot(junction.x - x, junction.z - z);
    if (d < distance) [best, distance] = [junction.id, d];
  }
  return best;
}

const routes = new Map<number, Float64Array>();

/** Studs by road from every junction to this one (Dijkstra, remembered). */
export function distancesTo(goal: number): Float64Array {
  let found = routes.get(goal);
  if (found) return found;
  found = new Float64Array(JUNCTIONS.length).fill(Infinity);
  found[goal] = 0;
  const open = new Set(JUNCTIONS.map((junction) => junction.id));
  while (open.size) {
    let here = -1;
    for (const id of open) if (here < 0 || found[id]! < found[here]!) here = id;
    open.delete(here);
    if (found[here] === Infinity) break;
    for (const next of JUNCTIONS[here]!.next)
      found[next] = Math.min(found[next]!, found[here]! + roadLength(here, next));
  }
  routes.set(goal, found);
  return found;
}

/** The junction to head for from `at` on the shortest way to `goal`. */
export function towards(at: number, goal: number): number {
  const distances = distancesTo(goal);
  let best = at;
  let shortest = Infinity;
  for (const next of JUNCTIONS[at]!.next) {
    const length = roadLength(at, next) + distances[next]!;
    if (length < shortest) [best, shortest] = [next, length];
  }
  return best;
}

/** Every junction on the shortest way from one to another, both included. */
export function wayTo(from: number, goal: number): number[] {
  const way = [from];
  while (way.at(-1) !== goal && way.length < JUNCTIONS.length) way.push(towards(way.at(-1)!, goal));
  return way;
}
