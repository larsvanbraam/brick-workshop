import {
  ARCH_INFILL_PARTS,
  INSERT_FRAME_PARTS,
  PLATE_HEIGHT,
  footprint,
  getMountHosts,
  isArchInfill,
  isMatchingInsertFrame,
  validateAssembly,
} from './core.ts';
import type { Assembly, Brick } from './core.ts';
import { sharedPhysicalAssessment } from './physics.ts';
import type { PhysicalOptions } from './physics.ts';

export interface InstructionOptions {
  /** Most pieces added in one step. */
  maxPiecesPerStep?: number;
  /** Most different part/color combinations in one step's parts callout. */
  maxKindsPerStep?: number;
  /** Farthest, in studs, a piece may sit from the rest of its step. */
  maxStepSpread?: number;
  /**
   * Most plates a piece may sit above or below the step's first piece, when it rests on
   * earlier steps. Pieces stacked on top of the step's own pieces are not limited by this.
   */
  maxStepRise?: number;
}

export interface InstructionPart {
  partId: string;
  color: number;
  quantity: number;
}

/**
 * An object the steps finish before moving on: a group of pieces standing apart, touching the
 * rest of the build only through the ground layer, such as a tree, a car, a figure or the
 * main building.
 */
export interface InstructionSection {
  /** Numbered from 0 in the order the steps start them. */
  id: number;
  /** Pieces in one copy. */
  pieceCount: number;
  /**
   * How many copies the steps build side by side, when more than one: the same parts in the
   * same arrangement, only moved. Each step then follows one copy: its piece limits are one
   * copy's, and its brickIds hold that copy's pieces first, then each other copy's matching
   * pieces in the same order. The parts callout is one copy's, unless the copies differ in
   * colour (`colorsVary`), when it lists every copy's pieces.
   */
  copies?: number;
  /** Set when the copies are the same shape in different colours, like flowers in a bed. */
  colorsVary?: true;
}

export interface InstructionStep {
  /** 1-based, as printed. */
  number: number;
  /** Bricks added in this step, in placing order. */
  brickIds: string[];
  /** The step's parts callout, most numerous first. */
  parts: InstructionPart[];
  /** The section whose pieces this step adds, when it adds a section's. */
  section?: InstructionSection;
}

export const DEFAULT_INSTRUCTION_OPTIONS: Readonly<Required<InstructionOptions>> = Object.freeze({
  maxPiecesPerStep: 6,
  maxKindsPerStep: 4,
  maxStepSpread: 4,
  maxStepRise: 3,
});

interface Node {
  brick: Brick;
  index: number;
  cx: number;
  cz: number;
  width: number;
  depth: number;
  /** Pieces that must be in place first: everything this piece rests on, and its frame. */
  blockers: number;
  /** The pieces counted in `blockers`. */
  below: number[];
  dependants: number[];
}

/**
 * For each piece, the pieces directly beneath it that it touches, plus the frame an insert
 * sits in. Placing every piece after these keeps each one pressable: nothing has to be slid
 * under a piece that is already there.
 */
function buildNodes(bricks: readonly Brick[]): Node[] {
  const nodes = bricks.map((brick, index): Node => {
    const size = footprint(brick);
    return {
      brick,
      index,
      cx: brick.x + size.width / 2,
      cz: brick.z + size.depth / 2,
      width: size.width,
      depth: size.depth,
      blockers: 0,
      below: [],
      dependants: [],
    };
  });
  // Bricks indexed by the height of their top and each whole stud cell they cover.
  const tops = new Map<string, number[]>();
  const cellsOf = (node: Node) => {
    const keys: string[] = [];
    for (let x = Math.floor(node.brick.x); x < Math.ceil(node.brick.x + node.width); x++)
      for (let z = Math.floor(node.brick.z); z < Math.ceil(node.brick.z + node.depth); z++)
        keys.push(`${x}:${z}`);
    return keys;
  };
  for (const node of nodes) {
    // Nothing rests on a mounted piece, so it is never under anything; what rests on a tilted
    // piece is among its mount hosts.
    if (node.brick.facing || node.brick.tilt) continue;
    const top = node.brick.y + footprint(node.brick).height;
    for (const cell of cellsOf(node)) {
      const key = `${top}:${cell}`;
      const list = tops.get(key);
      if (list) list.push(node.index);
      else tops.set(key, [node.index]);
    }
  }
  const frames = new Map<string, Node[]>();
  for (const node of nodes) {
    if (!Object.values(INSERT_FRAME_PARTS).includes(node.brick.partId)) continue;
    const list = frames.get(node.brick.partId);
    if (list) list.push(node);
    else frames.set(node.brick.partId, [node]);
  }
  /** Arch infills by the arch part they fill. */
  const infills = new Map<string, Node[]>();
  for (const node of nodes) {
    const archPartId = ARCH_INFILL_PARTS[node.brick.partId];
    if (!archPartId) continue;
    const list = infills.get(archPartId);
    if (list) list.push(node);
    else infills.set(archPartId, [node]);
  }
  const indexes = new Map(nodes.map((node) => [node.brick.id, node.index]));
  const hosts = getMountHosts(bricks);
  for (const node of nodes) {
    const below = new Set<number>();
    // A mounted piece goes on after the pieces whose side studs hold it.
    for (const id of hosts.get(node.brick.id) ?? []) below.add(indexes.get(id)!);
    if (!node.brick.facing && !node.brick.tilt)
      for (const cell of cellsOf(node))
        for (const other of tops.get(`${node.brick.y}:${cell}`) ?? []) {
          const lower = nodes[other];
          // Whole cells can touch at a half-stud offset without overlapping; check the real boxes.
          if (
            node.brick.x < lower.brick.x + lower.width &&
            lower.brick.x < node.brick.x + node.width &&
            node.brick.z < lower.brick.z + lower.depth &&
            lower.brick.z < node.brick.z + node.depth
          )
            below.add(other);
        }
    // An arch comes down over the infill that fills its opening.
    for (const infill of infills.get(node.brick.partId) ?? [])
      if (isArchInfill(infill.brick, node.brick)) below.add(infill.index);
    const framePartId = INSERT_FRAME_PARTS[node.brick.partId];
    if (framePartId) {
      const frame = frames
        .get(framePartId)
        ?.find((candidate) => isMatchingInsertFrame(node.brick, candidate.brick));
      if (frame) below.add(frame.index);
    }
    below.delete(node.index);
    node.blockers = below.size;
    node.below = [...below];
    for (const other of below) nodes[other].dependants.push(node.index);
  }
  return nodes;
}

const kindOf = (brick: Brick) => `${brick.partId}:${brick.color}`;

/** The fewest pieces a section has: smaller groups are laid with the ground around them. */
const MIN_SECTION_PIECES = 4;

/**
 * A section's pieces in an order that does not depend on where it stands, a key that is the
 * same for sections of the same parts in the same arrangement, only moved, and their colours.
 */
function sectionShape(nodes: readonly Node[], pieces: readonly number[]) {
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  let [minX, minY, minZ] = [Infinity, Infinity, Infinity];
  for (const index of pieces) {
    const { x, y, z } = nodes[index].brick;
    [minX, minY, minZ] = [Math.min(minX, x), Math.min(minY, y), Math.min(minZ, z)];
  }
  const entries = pieces.map((index) => {
    const { id: _, x, y, z, color, ...pose } = nodes[index].brick;
    const rest = Object.entries(pose)
      .filter(([, value]) => value !== undefined)
      .sort(([first], [second]) => first.localeCompare(second));
    return {
      index,
      color,
      text: JSON.stringify([round(x - minX), round(y - minY), round(z - minZ), rest]),
    };
  });
  entries.sort((first, second) =>
    first.text < second.text ? -1 : first.text > second.text ? 1 : 0,
  );
  return {
    key: entries.map(({ text }) => text).join('|'),
    order: entries.map(({ index }) => index),
    colors: entries.map(({ color }) => color).join(),
  };
}

/**
 * Whether a piece is part of the ground layer: a baseplate, plate or tile lying on the floor or
 * on one, which objects stand on rather than belong to.
 */
function isGroundLayer(node: Node) {
  const { brick } = node;
  if (brick.facing || brick.tilt || brick.strung) return false;
  const { height } = footprint(brick);
  return height <= 1 && brick.y + height <= 1.5;
}

/**
 * Splits the build into objects. Leaving out the ground layer, pieces joined by resting on or
 * hanging from each other make an object, a section when it has a few pieces. `section[i]` is
 * piece i's, or -1 for the ground layer and the odd loose piece.
 */
function findSections(nodes: readonly Node[]) {
  const ground = nodes.map(isGroundLayer);
  const parent = nodes.map((_, index) => index);
  const find = (index: number): number =>
    parent[index] === index ? index : (parent[index] = find(parent[index]));
  for (const node of nodes)
    if (!ground[node.index])
      for (const other of node.below) if (!ground[other]) parent[find(node.index)] = find(other);
  const sizes = new Map<number, number>();
  for (const node of nodes)
    if (!ground[node.index]) sizes.set(find(node.index), (sizes.get(find(node.index)) ?? 0) + 1);
  const sections: InstructionSection[] = [];
  const ids = new Map<number, number>();
  const section = nodes.map((node) => {
    if (ground[node.index]) return -1;
    const root = find(node.index);
    const pieceCount = sizes.get(root)!;
    if (pieceCount < MIN_SECTION_PIECES) return -1;
    let id = ids.get(root);
    if (id === undefined) {
      id = sections.length;
      ids.set(root, id);
      sections.push({ id, pieceCount });
    }
    return id;
  });
  return { section, sections };
}

/** Horizontal gap in studs between two footprints; 0 when they touch or overlap. */
function gap(first: Node, second: Node) {
  const dx = Math.max(0, Math.abs(first.cx - second.cx) - (first.width + second.width) / 2);
  const dz = Math.max(0, Math.abs(first.cz - second.cz) - (first.depth + second.depth) / 2);
  return Math.hypot(dx, dz);
}

/**
 * Whether `upper` can go on in the same step as the step pieces it rests on without hiding
 * them: it sits squarely on top of each one and no wider, like the next brick of a column.
 */
function isStackable(upper: Node, inStep: ReadonlySet<number>, nodes: readonly Node[]) {
  if (upper.brick.facing || upper.brick.tilt) return false;
  for (const index of upper.below) {
    if (!inStep.has(index)) continue;
    const lower = nodes[index];
    if (
      lower.brick.facing ||
      lower.brick.tilt ||
      lower.brick.y + footprint(lower.brick).height !== upper.brick.y ||
      upper.brick.x < lower.brick.x ||
      upper.brick.z < lower.brick.z ||
      upper.brick.x + upper.width > lower.brick.x + lower.width ||
      upper.brick.z + upper.depth > lower.brick.z + lower.depth
    )
      return false;
  }
  return true;
}

/**
 * Splits a valid assembly into building steps. Pieces go bottom-up with each one placed after
 * everything it rests on, the next step starts close to where the last one ended, and a step
 * gathers nearby pieces at about the same height, plus pieces stacked squarely on its own
 * pieces (the bricks of a column), so freestanding sections (a tree, a lamp post) are finished
 * before the build moves on.
 */
export function planInstructionSteps(
  assembly: Assembly,
  options: InstructionOptions = {},
): InstructionStep[] {
  if (validateAssembly(assembly).length)
    throw new Error('Building instructions need a valid assembly.');
  const { maxPiecesPerStep, maxKindsPerStep, maxStepSpread, maxStepRise } = {
    ...DEFAULT_INSTRUCTION_OPTIONS,
    ...options,
  };
  if (![maxPiecesPerStep, maxKindsPerStep].every((value) => Number.isInteger(value) && value > 0))
    throw new Error('Step limits must be positive whole numbers.');
  if (!Number.isInteger(maxStepRise) || maxStepRise < 0)
    throw new Error('The step rise must be a whole number of plates.');
  const nodes = buildNodes(assembly.bricks);
  const { section, sections } = findSections(nodes);
  const ready = new Set(nodes.filter((node) => node.blockers === 0).map((node) => node.index));
  const steps: InstructionStep[] = [];
  /** The section being built: once started, a section is finished before anything else. */
  let open = -1;
  const sectionPieces = sections.map(() => [] as number[]);
  for (const node of nodes)
    if (section[node.index] !== -1) sectionPieces[section[node.index]].push(node.index);
  const done = new Set<number>();
  // Sections that are the same pieces in the same arrangement, moved, are built together: each
  // piece of the first is matched with the piece in the same place in each of the others.
  const shapes = sectionPieces.map((pieces) => sectionShape(nodes, pieces));
  const alike = new Map<string, number[]>();
  for (const [id, { key }] of shapes.entries()) {
    const list = alike.get(key);
    if (list) list.push(id);
    else alike.set(key, [id]);
  }
  const started = new Set<number>();
  /** Each piece of a section being built for several copies, with its match in each other copy. */
  const matches = new Map<number, number[]>();
  /** How many copies each section built for several makes, and whether their colours differ. */
  const copiesOf = new Map<number, { copies: number; colorsVary: boolean }>();
  // Start where a builder would: a corner of the board.
  let anchor = { x: 0, y: 0, z: 0 };
  while (ready.size) {
    // The open section's ready pieces; when it waits on the ground under it, the ground pieces
    // it waits on; every ready piece once it is done.
    let pool = [...ready];
    let feeding = false;
    if (open !== -1) {
      const inside = pool.filter((index) => section[index] === open);
      if (inside.length) pool = inside;
      else {
        const wanted = new Set<number>();
        const seen = new Set<number>();
        const queue = sectionPieces[open].filter((index) => !done.has(index));
        while (queue.length) {
          const index = queue.pop()!;
          for (const below of nodes[index].below) {
            if (done.has(below) || seen.has(below)) continue;
            seen.add(below);
            if (ready.has(below)) wanted.add(below);
            else queue.push(below);
          }
        }
        if (wanted.size) {
          pool = [...wanted];
          feeding = true;
        }
      }
    }
    let lowest = Infinity;
    for (const index of pool) lowest = Math.min(lowest, nodes[index].brick.y);
    // Nearest ready piece in 3D, with height in studs and a pull back towards the lowest layer.
    let seed = -1;
    let best = Infinity;
    for (const index of pool) {
      const { brick, cx, cz } = nodes[index];
      const score =
        Math.hypot(cx - anchor.x, cz - anchor.z, (brick.y - anchor.y) * PLATE_HEIGHT) +
        (brick.y - lowest) * PLATE_HEIGHT * 1.5;
      if (score < best || (score === best && index < seed)) {
        best = score;
        seed = index;
      }
    }
    const home = section[seed];
    if (!feeding) open = home;
    if (home !== -1 && !started.has(home)) {
      started.add(home);
      // Copies not yet begun whose ground is all laid can follow this one step by step.
      const twins = (alike.get(shapes[home].key) ?? []).filter(
        (id) =>
          !started.has(id) &&
          sectionPieces[id].every((index) =>
            nodes[index].below.every((below) => section[below] === id || done.has(below)),
          ),
      );
      for (const twin of twins) started.add(twin);
      copiesOf.set(home, {
        copies: 1 + twins.length,
        colorsVary: twins.some((twin) => shapes[twin].colors !== shapes[home].colors),
      });
      for (const [position, index] of shapes[home].order.entries())
        matches.set(
          index,
          twins.map((twin) => shapes[twin].order[position]),
        );
    }
    const { copies, colorsVary } = (home !== -1 && copiesOf.get(home)) || {
      copies: 1,
      colorsVary: false,
    };
    const members: Node[] = [];
    const inStep = new Set<number>();
    const kinds = new Set<string>();
    /** Pieces this step's pieces unlocked that cannot join it; they are ready next step. */
    const unlocked: number[] = [];
    /** The other copies' pieces this step places, copy by copy. */
    const copied: Node[][] = Array.from({ length: copies - 1 }, () => []);
    // A step adds pieces of one section only.
    const candidates = [...ready].filter(
      (index) =>
        index !== seed &&
        section[index] === home &&
        Math.abs(nodes[index].brick.y - nodes[seed].brick.y) <= maxStepRise,
    );
    const add = (node: Node) => {
      members.push(node);
      inStep.add(node.index);
      done.add(node.index);
      kinds.add(kindOf(node.brick));
      ready.delete(node.index);
      for (const dependant of node.dependants) {
        if (--nodes[dependant].blockers) continue;
        if (section[dependant] === home && isStackable(nodes[dependant], inStep, nodes))
          candidates.push(dependant);
        else unlocked.push(dependant);
      }
      for (const [copy, match] of (matches.get(node.index) ?? []).entries()) {
        const twin = nodes[match];
        copied[copy].push(twin);
        if (colorsVary) kinds.add(kindOf(twin.brick));
        done.add(match);
        ready.delete(match);
        for (const dependant of twin.dependants)
          if (!--nodes[dependant].blockers) unlocked.push(dependant);
      }
    };
    add(nodes[seed]);
    // Copies in different colours all show in the callout, so the step's limits cover them all.
    const pieceLimit = colorsVary
      ? Math.max(1, Math.floor(maxPiecesPerStep / copies))
      : maxPiecesPerStep;
    const newKinds = (index: number) =>
      new Set(
        [index, ...(colorsVary ? (matches.get(index) ?? []) : [])]
          .map((at) => kindOf(nodes[at].brick))
          .filter((kind) => !kinds.has(kind)),
      ).size;
    while (members.length < pieceLimit) {
      let pick = -1;
      let pickScore = Infinity;
      for (const index of candidates) {
        const node = nodes[index];
        const adding = newKinds(index);
        const known = adding === 0;
        if (!known && kinds.size + adding > maxKindsPerStep) continue;
        const distance = Math.min(...members.map((member) => gap(member, node)));
        if (distance > maxStepSpread) continue;
        // Repeating a part already in the callout costs less than introducing a new one, and
        // finishing the layer comes before building upwards.
        const score =
          distance + (known ? 0 : 1.5) + Math.abs(node.brick.y - nodes[seed].brick.y) * 0.5;
        if (score < pickScore || (score === pickScore && index < pick)) {
          pickScore = score;
          pick = index;
        }
      }
      if (pick === -1) break;
      candidates.splice(candidates.indexOf(pick), 1);
      add(nodes[pick]);
    }
    // Stacked pieces that did not fit are ready for the next step.
    for (const index of candidates)
      if (!inStep.has(index) && !nodes[index].blockers) ready.add(index);
    for (const index of unlocked) if (!done.has(index)) ready.add(index);
    const parts = new Map<string, InstructionPart>();
    for (const { brick } of colorsVary ? [...members, ...copied.flat()] : members) {
      const key = kindOf(brick);
      const entry = parts.get(key);
      if (entry) entry.quantity += 1;
      else parts.set(key, { partId: brick.partId, color: brick.color, quantity: 1 });
    }
    anchor = {
      x: members.reduce((sum, node) => sum + node.cx, 0) / members.length,
      y: members[0].brick.y,
      z: members.reduce((sum, node) => sum + node.cz, 0) / members.length,
    };
    steps.push({
      number: steps.length + 1,
      brickIds: [...members, ...copied.flat()].map((node) => node.brick.id),
      parts: [...parts.values()].sort((first, second) => second.quantity - first.quantity),
      ...(home === -1
        ? {}
        : {
            section:
              copies > 1
                ? {
                    ...sections[home],
                    copies,
                    ...(colorsVary ? { colorsVary: true as const } : {}),
                  }
                : sections[home],
          }),
    });
  }
  // Number the sections in the order the steps start them, one object per section.
  const numbered = new Map<number, InstructionSection>();
  for (const step of steps) {
    if (!step.section) continue;
    let entry = numbered.get(step.section.id);
    if (!entry) {
      entry = { ...step.section, id: numbered.size };
      numbered.set(step.section.id, entry);
    }
    step.section = entry;
  }
  const placed = steps.reduce((sum, step) => sum + step.brickIds.length, 0);
  if (placed !== nodes.length)
    throw new Error('Some pieces could not be ordered into steps; the assembly has a cycle.');
  return steps;
}

/** Whether the build as it stands after one step holds up by itself. */
export interface StepStability {
  /** The step's number, as printed. */
  number: number;
  /**
   * `stands` when it balances within the stud limit, `tips` when it cannot balance at all,
   * `pulls-apart` when it balances only by pulling some studs past their limit, and
   * `not-assessed` when the check could not say (past the solver's piece limit, say).
   */
  status: 'stands' | 'tips' | 'pulls-apart' | 'not-assessed';
  /** For `pulls-apart`, the joints that give way, as `lowerId>upperId`. */
  overloadedJoints: string[];
}

/**
 * Checks the build after each step under gravity, as a builder would leave it on the table:
 * a counterweight planned after the overhang it holds shows up as the steps between that tip
 * or pull apart. The first step is solved in full and each later one as a quick check, since a
 * step adds only a few pieces to the last.
 */
export function assessInstructionSteps(
  assembly: Assembly,
  steps: readonly InstructionStep[],
  options: PhysicalOptions = {},
): StepStability[] {
  const bricks = new Map(assembly.bricks.map((brick) => [brick.id, brick]));
  const placed: Brick[] = [];
  return steps.map((step, index) => {
    for (const id of step.brickIds) {
      const brick = bricks.get(id);
      if (!brick) throw new Error(`Step ${step.number} places ${id}, which is not in the build.`);
      placed.push(brick);
    }
    const report = sharedPhysicalAssessment(
      { ...assembly, bricks: [...placed] },
      index ? { ...options, quick: true } : options,
    );
    const status =
      report.gravity === 'unstable'
        ? 'tips'
        : report.connectionStrength === 'exceeds-supplied-limit'
          ? 'pulls-apart'
          : report.gravity === 'not-assessed'
            ? 'not-assessed'
            : 'stands';
    return {
      number: step.number,
      status,
      overloadedJoints: report.overloadedConnections.map(
        (joint) => `${joint.lowerId}>${joint.upperId}`,
      ),
    };
  });
}
