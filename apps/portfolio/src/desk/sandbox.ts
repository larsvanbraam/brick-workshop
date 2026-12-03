import { footprint, placeBrick, removeBrick } from '@brick-workshop/engine';
import type { Assembly, Brick, Issue, Rotation } from '@brick-workshop/engine';
import { ANCHORS, BOARD } from './scene-units.ts';

/**
 * The green plate behind the boxes, where a visitor builds. Every piece goes through the engine's
 * own `placeBrick`, the same check the workshop and Claude get, so the desk says no for the same
 * reasons they hear: nothing holding it up, something in the way, off the board.
 */

/** The pieces in the visitor's hand, in the order `[` and `]` (or the number keys) go through. */
export const SANDBOX_PIECES: readonly { partId: string; name: string }[] = [
  { partId: '3001', name: 'brick 2 × 4' },
  { partId: '3003', name: 'brick 2 × 2' },
  { partId: '3010', name: 'brick 1 × 4' },
  { partId: '3004', name: 'brick 1 × 2' },
  { partId: '3020', name: 'plate 2 × 4' },
  { partId: '3022', name: 'plate 2 × 2' },
  { partId: '3039', name: 'slope 2 × 2' },
  { partId: '3062b', name: 'round 1 × 1' },
];

/** The colours `C` goes through, as parts-library codes, with what to call them. */
export const SANDBOX_COLORS: readonly { code: number; name: string; hex: string }[] = [
  { code: 4, name: 'red', hex: '#c91a09' },
  { code: 14, name: 'yellow', hex: '#f2cd37' },
  { code: 1, name: 'blue', hex: '#0055bf' },
  { code: 2, name: 'green', hex: '#237841' },
  { code: 15, name: 'white', hex: '#ffffff' },
  { code: 25, name: 'orange', hex: '#fe8a18' },
  { code: 322, name: 'azure', hex: '#36aebf' },
  { code: 0, name: 'black', hex: '#1b2a34' },
];

/** More than enough for a little tower, and few enough that the page stays quick. */
export const MAX_VISITOR_BRICKS = 250;

const STORAGE_KEY = 'portfolio-sandbox-v1';
const ID_PREFIX = 'visitor-';

/** Why the engine said no, in a sentence for people; `code` is the engine's own. */
export interface Verdict {
  ok: boolean;
  code?: Issue['code'] | 'limit';
  /** For people. */
  reason?: string;
  /** What the engine said, word for word. */
  engine?: string;
}

const REASONS: Record<Issue['code'], string> = {
  unsupported: 'Nothing holds it up: there are no free studs under it.',
  collision: 'Something is already there.',
  invalid: "That's off the board.",
};

/** A cell's top: the highest piece over it, in plates, and which piece that is. */
interface Column {
  top: number;
  owner: string | null;
}

const cellIndex = (x: number, z: number) => z * BOARD + x;

/** The cells a piece's footprint covers, whole studs only. */
function cellsOf(brick: Brick) {
  const size = footprint(brick);
  const cells: [number, number][] = [];
  for (let x = Math.floor(brick.x); x < Math.ceil(brick.x + size.width); x++)
    for (let z = Math.floor(brick.z); z < Math.ceil(brick.z + size.depth); z++)
      if (x >= 0 && z >= 0 && x < BOARD && z < BOARD) cells.push([x, z]);
  return { cells, height: size.height };
}

/** The visitor's bricks as kept between visits: part, colour, place and turn. */
type Saved = [partId: string, color: number, x: number, y: number, z: number, rotation: Rotation];

export class Sandbox {
  assembly: Assembly;
  /** The visitor's own pieces, oldest first. */
  placed: Brick[] = [];
  /** Bumped on every change, for whoever draws it. */
  version = 0;
  private columns: Column[] = [];
  private nextId = 1;

  private readonly base: Assembly;
  private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null;

  constructor(
    base: Assembly,
    storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage(),
  ) {
    this.base = base;
    this.storage = storage;
    this.assembly = base;
    for (const brick of base.bricks) this.raise(brick);
    // Whatever was built last time, as far as it still fits.
    for (const [partId, color, x, y, z, rotation] of this.load()) {
      const brick = this.brick(partId, color, x, y, z, rotation);
      const result = placeBrick(this.assembly, brick);
      if (result.ok) this.accept(result.assembly, brick);
    }
  }

  /** The height of the stack over a cell, in plates; 0 off the board. */
  topAt(x: number, z: number) {
    if (x < 0 || z < 0 || x >= BOARD || z >= BOARD) return 0;
    return this.columns[cellIndex(x, z)]?.top ?? 0;
  }

  /** The visitor's piece on top of a cell, if the top one is theirs. */
  visitorAt(x: number, z: number) {
    const owner = this.columns[cellIndex(x, z)]?.owner;
    return owner?.startsWith(ID_PREFIX)
      ? this.placed.find((brick) => brick.id === owner)
      : undefined;
  }

  /**
   * The piece the visitor holds, centred on the cell they point at and resting on the highest
   * thing under its footprint: where it would land if they let go.
   */
  ghost(partId: string, color: number, x: number, z: number, rotation: Rotation): Brick {
    const probe = this.brick(partId, color, 0, 0, 0, rotation);
    const size = footprint(probe);
    const left = x - Math.floor((size.width - 1) / 2);
    const front = z - Math.floor((size.depth - 1) / 2);
    const at = { ...probe, x: left, z: front };
    const y = Math.max(0, ...cellsOf(at).cells.map(([cx, cz]) => this.topAt(cx, cz)));
    return { ...at, y };
  }

  /** What the engine says about putting a piece there, without putting it there. */
  check(brick: Brick): Verdict {
    if (this.placed.length >= MAX_VISITOR_BRICKS)
      return { ok: false, code: 'limit', reason: 'That is all the bricks in the box.' };
    const result = placeBrick(this.assembly, brick);
    if (result.ok) return { ok: true };
    return this.verdictOf(result.issues, brick.id);
  }

  place(brick: Brick): Verdict {
    if (this.placed.length >= MAX_VISITOR_BRICKS) return this.check(brick);
    const result = placeBrick(this.assembly, brick);
    if (!result.ok) return this.verdictOf(result.issues, brick.id);
    this.accept(result.assembly, brick);
    this.save();
    return { ok: true };
  }

  /** Takes a visitor's piece off, unless something of theirs stands on it. */
  remove(id: string): Verdict {
    const result = removeBrick(this.assembly, id);
    if (!result.ok)
      return {
        ok: false,
        code: result.issues[0]?.code,
        reason: 'Something is standing on it: take that off first.',
        engine: result.issues[0]?.message,
      };
    this.assembly = result.assembly;
    this.placed = this.placed.filter((brick) => brick.id !== id);
    this.rebuild();
    this.save();
    return { ok: true };
  }

  /** Back to the plate as it came. */
  clear() {
    this.assembly = this.base;
    this.placed = [];
    this.rebuild();
    this.save();
  }

  /** A new piece with the next free id. */
  brick(partId: string, color: number, x: number, y: number, z: number, rotation: Rotation): Brick {
    return { id: `${ID_PREFIX}${this.nextId}`, partId, color, x, y, z, rotation };
  }

  private verdictOf(issues: readonly Issue[], id: string): Verdict {
    const own = issues.find((issue) => issue.brickId === id) ?? issues[0];
    return { ok: false, code: own?.code, reason: own && REASONS[own.code], engine: own?.message };
  }

  private accept(assembly: Assembly, brick: Brick) {
    this.assembly = assembly;
    this.placed.push(brick);
    this.raise(brick);
    this.nextId = Math.max(this.nextId, Number(brick.id.slice(ID_PREFIX.length)) + 1);
    this.version++;
  }

  /** Lifts the columns a piece stands over to its top. Mounted and tilted pieces are left out. */
  private raise(brick: Brick) {
    if (brick.facing || brick.tilt || brick.strung) return;
    const { cells, height } = cellsOf(brick);
    const top = brick.y + height;
    for (const [x, z] of cells) {
      const index = cellIndex(x, z);
      const column = this.columns[index];
      if (!column || top >= column.top) this.columns[index] = { top, owner: brick.id };
    }
  }

  private rebuild() {
    this.columns = [];
    for (const brick of this.assembly.bricks) this.raise(brick);
    this.version++;
  }

  private load(): Saved[] {
    try {
      const saved = JSON.parse(this.storage?.getItem(STORAGE_KEY) ?? '[]') as unknown;
      return Array.isArray(saved) ? (saved as Saved[]).slice(0, MAX_VISITOR_BRICKS) : [];
    } catch {
      return [];
    }
  }

  private save() {
    try {
      this.storage?.setItem(
        STORAGE_KEY,
        JSON.stringify(
          this.placed.map((brick): Saved => [
            brick.partId,
            brick.color,
            brick.x,
            brick.y,
            brick.z,
            brick.rotation,
          ]),
        ),
      );
    } catch {
      // Not kept: the next visit starts from the bare plate.
    }
  }
}

function safeStorage() {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** The plate's middle stud, where the ghost starts out. */
export const SANDBOX_HOME = {
  x: Math.floor((ANCHORS.sandbox.x[0] + ANCHORS.sandbox.x[1]) / 2),
  z: Math.floor((ANCHORS.sandbox.z[0] + ANCHORS.sandbox.z[1]) / 2),
};
