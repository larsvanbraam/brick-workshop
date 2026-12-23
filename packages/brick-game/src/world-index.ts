import { getConnectionSites, getWorldBounds, validateAssembly } from '@brick-workshop/engine';
import type { Brick } from '@brick-workshop/engine';

/** A number's low bits, taken round so that it is never negative. */
const wrap = (value: number, size: number) => ((value % size) + size) % size;
/**
 * A stud or receiver's place as one number, to a quarter of a stud and of a plate. A chunk has
 * thousands, and a string for each was most of the cost of filing it. The number repeats some 260,000
 * studs along and 2,000 plates up, far further than the world is ever loaded at once.
 */
const siteKey = (site: { x: number; y: number; z: number }) =>
  (wrap(Math.round(site.x * 4), 2 ** 20) * 2 ** 20 + wrap(Math.round(site.z * 4), 2 ** 20)) *
    2 ** 13 +
  wrap(Math.round(site.y * 4), 2 ** 13);
/** A stud column as one number, likewise. */
const columnKey = (x: number, z: number) => ((x & 0x7fff) << 15) | (z & 0x7fff);

type Bounds = ReturnType<typeof getWorldBounds>;

/** The most pieces one break may bring down with it: a flower or a slope, not a whole tree. */
export const MAX_CASCADE = 24;

/** The share of its footing a structure needs to stay up: a hole is fine, driving through is not. */
const FOOTING = 0.7;

export type CheckResult = { ok: true } | { ok: false; reason: string };
export type BreakResult = { ok: true; removed: string[] } | { ok: false; reason: string };

/**
 * Who stands at each site: one id as a plain string, the common case, and a set only when
 * several do. Most sites have a single owner, and a set for each is most of the cost of indexing
 * a chunk (allocation, then collection).
 */
type Owners = Map<number, string | Set<string>>;

function addTo(map: Owners, key: number, id: string) {
  const ids = map.get(key);
  if (ids === undefined) map.set(key, id);
  else if (typeof ids === 'string') {
    if (ids !== id) map.set(key, new Set([ids, id]));
  } else ids.add(id);
}
function removeFrom(map: Owners, key: number, id: string) {
  const ids = map.get(key);
  if (ids === undefined) return;
  if (typeof ids === 'string') {
    if (ids === id) map.delete(key);
    return;
  }
  ids.delete(id);
  if (ids.size === 1) map.set(key, ids.values().next().value!);
  else if (!ids.size) map.delete(key);
}
/** The structure a generated piece belongs to: its ID up to the piece's own number. */
export function structureOf(id: string) {
  const piece = id.split('@', 1)[0]!;
  const dash = piece.lastIndexOf('-');
  return dash < 0 ? piece : piece.slice(0, dash);
}

const overlaps = (a: Bounds, b: Bounds) =>
  a.minX < b.maxX &&
  b.minX < a.maxX &&
  a.minY < b.maxY &&
  b.minY < a.maxY &&
  a.minZ < b.maxZ &&
  b.minZ < a.maxZ;

/** The ids at a site, if any. */
function ownersOf(map: Owners, key: number): Iterable<string> {
  const ids = map.get(key);
  return ids === undefined ? [] : typeof ids === 'string' ? [ids] : ids;
}

/**
 * The world's pieces indexed for quick local checks: their top studs and bottom receivers by
 * place, and which pieces cover each stud column. Placing and breaking then look only at the
 * pieces nearby instead of validating the whole world.
 *
 * It relies on what the engine guarantees for a valid world of upright pieces: every piece is
 * held from below, by the board or by studs of pieces that are held themselves. So a new piece is
 * held when one of its receivers lands on a stud already there, and taking a piece off brings
 * down exactly the pieces left with no stud under any receiver, in turn. Overlaps are left to the
 * engine, run on the new piece and its neighbours alone.
 */
export class WorldIndex {
  readonly bricks = new Map<string, Brick>();
  private readonly tops: Owners = new Map();
  private readonly bottoms: Owners = new Map();
  private readonly columns: Owners = new Map();
  private readonly bounds = new Map<string, Bounds>();
  /** Studs of footing each structure stood on when it was first knocked (see `wreck`). */
  private readonly footings = new Map<string, number>();
  /**
   * The keys each piece is filed under, kept so taking it out only deletes them: working them out
   * again would cost as much as adding it, and whole chunks of pieces go at once.
   */
  private readonly filed = new Map<
    string,
    { tops: number[]; bottoms: number[]; columns: number[] }
  >();
  /** The board's size in studs: nothing may stand outside it. `Infinity` for no board. */
  readonly size: number;

  constructor(bricks: Iterable<Brick>, size = Infinity) {
    this.size = size;
    for (const brick of bricks) this.add(brick);
  }

  add(brick: Brick) {
    const { id } = brick;
    if (this.bricks.has(id)) this.remove(id);
    this.bricks.set(id, brick);
    const bounds = getWorldBounds(brick);
    this.bounds.set(id, bounds);
    const filed = {
      tops: getConnectionSites(brick, 'top').map(siteKey),
      bottoms: getConnectionSites(brick, 'bottom').map(siteKey),
      columns: [...this.columnsOf(bounds)],
    };
    this.filed.set(id, filed);
    for (const key of filed.tops) addTo(this.tops, key, id);
    for (const key of filed.bottoms) addTo(this.bottoms, key, id);
    for (const key of filed.columns) addTo(this.columns, key, id);
  }

  remove(id: string) {
    const filed = this.filed.get(id);
    if (!filed) return;
    for (const key of filed.tops) removeFrom(this.tops, key, id);
    for (const key of filed.bottoms) removeFrom(this.bottoms, key, id);
    for (const key of filed.columns) removeFrom(this.columns, key, id);
    this.filed.delete(id);
    this.bounds.delete(id);
    this.bricks.delete(id);
  }

  private *columnsOf(bounds: Bounds) {
    for (let x = Math.floor(bounds.minX); x < Math.ceil(bounds.maxX); x++)
      for (let z = Math.floor(bounds.minZ); z < Math.ceil(bounds.maxZ); z++) yield columnKey(x, z);
  }

  /** The pieces whose bounds come within `margin` studs of these bounds, each once. */
  near(bounds: Bounds, margin = 0): Brick[] {
    const found = new Set<string>();
    const reach = { ...bounds };
    reach.minX -= margin;
    reach.maxX += margin;
    reach.minZ -= margin;
    reach.maxZ += margin;
    for (const column of this.columnsOf(reach))
      for (const id of ownersOf(this.columns, column)) found.add(id);
    return [...found].map((id) => this.bricks.get(id)!);
  }

  /** Whether a receiver of the piece sits on a stud of a piece still standing. */
  private held(brick: Brick, gone: ReadonlySet<string> = new Set()) {
    if (brick.y === 0) return true;
    return getConnectionSites(brick, 'bottom').some((site) => {
      for (const owner of ownersOf(this.tops, siteKey(site)))
        if (owner !== brick.id && !gone.has(owner)) return true;
      return false;
    });
  }

  /** Whether a new upright piece fits: on the board, clear of its neighbours and on studs. */
  check(brick: Brick): CheckResult {
    if (this.bricks.has(brick.id)) return { ok: false, reason: 'It does not fit there.' };
    const bounds = getWorldBounds(brick);
    const board = Number.isFinite(this.size);
    if (
      bounds.minY < -1e-6 ||
      (board &&
        (bounds.minX < -1e-6 ||
          bounds.minZ < -1e-6 ||
          bounds.maxX > this.size + 1e-6 ||
          bounds.maxZ > this.size + 1e-6))
    )
      return { ok: false, reason: 'It does not fit there.' };
    const neighbours = this.near(bounds, 1);
    // The engine judges the overlaps, on the piece and its neighbours moved onto a small board.
    let minX = bounds.minX;
    let minZ = bounds.minZ;
    let maxX = bounds.maxX;
    let maxZ = bounds.maxZ;
    for (const other of neighbours) {
      const box = this.bounds.get(other.id)!;
      minX = Math.min(minX, box.minX);
      minZ = Math.min(minZ, box.minZ);
      maxX = Math.max(maxX, box.maxX);
      maxZ = Math.max(maxZ, box.maxZ);
    }
    const shiftX = 1 - Math.floor(minX);
    const shiftZ = 1 - Math.floor(minZ);
    const area = Math.max(16, Math.ceil(Math.max(maxX + shiftX, maxZ + shiftZ)) + 1);
    if (area <= 128) {
      const moved = (piece: Brick) => ({ ...piece, x: piece.x + shiftX, z: piece.z + shiftZ });
      const issues = validateAssembly({
        name: 'neighbourhood',
        bricks: [...neighbours.map(moved), moved(brick)],
        buildArea: area,
      }).filter((issue) => issue.brickId === brick.id && issue.code !== 'unsupported');
      if (issues.some((issue) => issue.code === 'collision'))
        return { ok: false, reason: 'Something is in the way.' };
      if (issues.length) return { ok: false, reason: 'It does not fit there.' };
    }
    return this.held(brick) ? { ok: true } : { ok: false, reason: 'Nothing holds it there.' };
  }

  /**
   * What a knock brings down: the pieces of `breakable` structures the box touches, then all that
   * is left with nothing under it, in turn, with no limit. A structure left with too little
   * footing (see `FOOTING`) comes down whole. The pieces are only found, not taken out.
   */
  wreck(box: Bounds, breakable: (structure: string) => boolean): Brick[] {
    const gone = new Set<string>();
    const touched = new Set<string>();
    const fall = (ids: Iterable<string>) => {
      const frontier: string[] = [];
      const drop = (id: string) => {
        if (gone.has(id) || !breakable(structureOf(id))) return;
        gone.add(id);
        touched.add(structureOf(id));
        frontier.push(id);
      };
      for (const id of ids) drop(id);
      while (frontier.length) {
        const removed = this.bricks.get(frontier.pop()!)!;
        for (const site of getConnectionSites(removed, 'top'))
          for (const above of ownersOf(this.bottoms, siteKey(site)))
            if (!gone.has(above) && !this.held(this.bricks.get(above)!, gone)) drop(above);
        // Glass and doors hang in their frame, on no studs: they go with it.
        const bounds = this.bounds.get(removed.id)!;
        for (const other of this.near(bounds))
          if (
            !gone.has(other.id) &&
            overlaps(this.bounds.get(other.id)!, bounds) &&
            !this.held(other, gone)
          )
            drop(other.id);
      }
    };
    fall(
      this.near(box)
        .filter(({ id }) => overlaps(this.bounds.get(id)!, box))
        .map(({ id }) => id),
    );
    if (!gone.size) return [];
    const standing = new Map<string, string[]>();
    for (const id of this.bricks.keys()) {
      const structure = structureOf(id);
      if (!touched.has(structure)) continue;
      const list = standing.get(structure);
      if (list) list.push(id);
      else standing.set(structure, [id]);
    }
    for (const [structure, ids] of standing) {
      const foot = Math.min(...ids.map((id) => this.bounds.get(id)!.minY));
      const area = (list: readonly string[]) =>
        list.reduce((sum, id) => {
          const { minX, maxX, minY, minZ, maxZ } = this.bounds.get(id)!;
          return minY === foot ? sum + (maxX - minX) * (maxZ - minZ) : sum;
        }, 0);
      // The footing it had before anyone drove into it.
      const whole = Math.max(this.footings.get(structure) ?? 0, area(ids));
      this.footings.set(structure, whole);
      if (area(ids.filter((id) => !gone.has(id))) < whole * FOOTING) fall(ids);
    }
    return [...gone].map((id) => this.bricks.get(id)!);
  }

  /**
   * What taking a piece off brings down: the piece, then every piece left with no stud under any
   * of its receivers, in turn. Refused when that would be more than a handful.
   */
  breakAt(id: string): BreakResult {
    if (!this.bricks.has(id)) return { ok: false, reason: 'It does not fit there.' };
    const gone = new Set([id]);
    const frontier = [id];
    while (frontier.length) {
      const removed = this.bricks.get(frontier.pop()!)!;
      for (const site of getConnectionSites(removed, 'top'))
        for (const above of ownersOf(this.bottoms, siteKey(site))) {
          if (gone.has(above)) continue;
          if (this.held(this.bricks.get(above)!, gone)) continue;
          gone.add(above);
          frontier.push(above);
          if (gone.size > MAX_CASCADE) return { ok: false, reason: 'Too much rests on it.' };
        }
    }
    return { ok: true, removed: [...gone] };
  }
}
