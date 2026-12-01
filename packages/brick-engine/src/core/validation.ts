/** Validating assemblies: support, hanging and collisions, in full or one piece at a time. */
import { BUILD_AREA, MAX_BUILD_AREA, getBuildArea } from './assembly.ts';
import type { Assembly, Brick, Issue, PlacementResult } from './assembly.ts';
import {
  frameSites,
  getConnectionSites,
  getHingeTilt,
  getSideReceivers,
  getSideStuds,
  hasClipConnection,
  hasClipsOrBars,
  hasStudConnection,
  isHingePair,
  studKey,
} from './connections.ts';
import {
  bodyBox,
  bodyBoxes,
  boxesOverlap,
  getWorldBounds,
  hasBodies,
  sameFrame,
  strungBodies,
  tiltKey,
} from './geometry.ts';
import {
  hasEnvelopeContact,
  isArchInfill,
  isMatchingInsertFrame,
  isSupportedInsert,
} from './inserts.ts';
import { EPSILON } from './math.ts';
import {
  PARTS_BY_ID,
  RUNTIME_PARTS,
  footprint,
  getPart,
  isRuntimePart,
  partsVersion,
} from './parts.ts';
import { endsMeet, trackEnds } from './track-ends.ts';
import { isValid } from './validity.ts';

/**
 * For each piece that hangs rather than stands, the pieces holding it: those whose side studs a
 * mounted piece sits on, whose clips or bars a piece grips, or under a piece standing on one
 * of those. Mounted pieces nothing holds get an empty list. Pieces standing on the ground or on
 * studs of standing pieces are left out.
 */
export function getMountHosts(bricks: readonly Brick[]): Map<string, string[]> {
  const { hosts, unsupported } = hang(bricks);
  const result = new Map<string, string[]>([...hosts].map(([id, ids]) => [id, [...ids]]));
  for (const brick of unsupported) if (brick.facing || brick.tilt) result.set(brick.id, []);
  return result;
}

/** @deprecated Use getMountHosts, which also covers pieces held by clips. */
export const getSideMountHosts = getMountHosts;

type Size = ReturnType<typeof footprint>;

/**
 * What validating a valid assembly leaves behind, so that one more piece can be checked on its
 * own: every piece is grounded or hung, so these are the studs and spaces the next one meets.
 */
interface ValidationIndex {
  /**
   * The bricks array this index describes. An addition takes the index over and extends it in
   * place, which moves this to the new array; an index whose array is not the assembly's own
   * has been taken over and must be rebuilt.
   */
  bricks: readonly Brick[];
  ids: Set<string>;
  /** Top studs of upright pieces, keyed `${y}:${x}:${z}`. */
  groundedStuds: Set<string>;
  /** Upright pieces by the height of their top, for the envelope contacts of runtime parts. */
  groundedByTopHeight: Map<number, Brick[]>;
  runtimeBricks: number;
  /** Side studs keyed like getSideStuds, with the pieces that offer them. */
  sideStuds: Map<string, string[]>;
  /** The pass that hung each piece: 0 for upright pieces, 1 and up for mounted ones. */
  rounds: Map<string, number>;
  hosts: Map<string, Set<string>>;
  /** Side studs that mounted pieces sit on, with the pieces sitting on each. */
  mountedOn: Map<string, string[]>;
  /** Top studs of upright pieces, keyed like groundedStuds, with the pieces they belong to. */
  studOwners: Map<string, string[]>;
  bounds: Size[];
  /** Pieces by the 4 x 3 x 4 cells they reach into, as indices into `bricks`. */
  buckets: Map<string, number[]>;
  /** Each mounted piece's hosts, down to the upright piece the chain hangs from. */
  chains: Map<string, Set<string>>;
}

interface Validation {
  buildArea: number | undefined;
  partsVersion: number;
  issues: readonly Issue[];
  /** Only for valid assemblies; built on first use for those checked one piece at a time. */
  index: ValidationIndex | (() => ValidationIndex) | null;
}

/**
 * Validations by bricks array. Assemblies are treated as immutable: an array whose pieces are
 * changed in place after validating keeps its old result.
 */
const validations = new WeakMap<readonly Brick[], Validation>();

const INVALID_MESSAGE =
  'Use a unique ID, supported part/color, quarter-turn rotation, and a half-unit grid position inside the build area.';

const UNSUPPORTED_MESSAGE = 'No stud connection to a grounded brick below this piece.';

const UNMOUNTED_MESSAGE =
  'No side stud on a grounded piece pointing the way this mounted piece faces.';

const UNTILTED_MESSAGE =
  'Nothing holds this tilted piece: it needs a hinge base under a hinge top, or a stud of a held piece with the same tilt.';

function bucketKeys(brick: Brick, size: Size): string[] {
  const keys: string[] = [];
  for (
    let horizontal = Math.floor(brick.x / 4);
    horizontal < Math.ceil((brick.x + size.width) / 4);
    horizontal++
  )
    for (
      let vertical = Math.floor(brick.y / 3);
      vertical < Math.ceil((brick.y + size.height) / 3);
      vertical++
    )
      for (
        let depth = Math.floor(brick.z / 4);
        depth < Math.ceil((brick.z + size.depth) / 4);
        depth++
      )
        keys.push(`${horizontal}:${vertical}:${depth}`);
  return keys;
}

/** The buckets a piece reaches into: its whole turned body, if tilted. */
function cellsOf(brick: Brick, size: Size): string[] {
  if (!brick.tilt && !brick.strung && !brick.yaw && !hasBodies(brick))
    return bucketKeys(brick, size);
  const bounds = getWorldBounds(brick);
  return bucketKeys(
    { ...brick, x: bounds.minX, y: bounds.minY, z: bounds.minZ },
    {
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY,
      depth: bounds.maxZ - bounds.minZ,
    },
  );
}

/**
 * Whether a tilted piece turns about this hinge base's line. The base's cradle is cut away for
 * the top to swing in, so what the top carries may lean over it.
 */
function swingsOn(brick: Brick, base: Brick): boolean {
  if (!brick.tilt) return false;
  const line = getHingeTilt(base, brick.tilt.toward, brick.tilt.angle);
  return !!line && tiltKey(line) === tiltKey(brick.tilt);
}

/**
 * Whether two pieces' bodies overlap: on the grid when they share a frame, else as turned boxes.
 * A hinge's halves share the space round their pivot.
 */
function collides(brick: Brick, size: Size, other: Brick, otherSize: Size): boolean {
  if (brick.strung || other.strung) {
    // A cord drapes over the edge of what its end studs stand on and carry.
    const drapes = hasStudConnection(brick, other) || hasStudConnection(other, brick);
    return strungBodies(brick).some((first) =>
      strungBodies(other).some((second) => {
        if ('center' in first || 'center' in second)
          return (
            !drapes &&
            boxesOverlap(
              'center' in first ? first : bodyBox(first),
              'center' in second ? second : bodyBox(second),
            )
          );
        return collides(first, footprint(first), second, footprint(second));
      }),
    );
  }
  if (isHingePair(brick, other) || isHingePair(other, brick)) return false;
  if (swingsOn(brick, other) || swingsOn(other, brick)) return false;
  if (sameFrame(brick, other)) return overlaps(brick, size, other, otherSize);
  return bodyBoxes(brick).some((first) =>
    bodyBoxes(other).some((second) => boxesOverlap(first, second)),
  );
}

/** Track sections whose ends meet share the joint, where their turned bodies press together. */
function jointed(first: Brick, second: Brick): boolean {
  const ends = getPart(first.partId).trackEnds && trackEnds(first);
  return (
    !!ends &&
    !!getPart(second.partId).trackEnds &&
    trackEnds(second).some((end) => ends.some((other) => endsMeet(end, other)))
  );
}

/**
 * Whether two overlapping pieces may share their space, whatever holds them: a door or pane in
 * its frame, an infill under its arch, track sections meeting at a joint, and a clip closed
 * round the bar it grips. Validating in full and one piece at a time both go by this.
 */
function sharesSpace(first: Brick, second: Brick): boolean {
  return (
    isMatchingInsertFrame(first, second) ||
    isMatchingInsertFrame(second, first) ||
    isArchInfill(first, second) ||
    isArchInfill(second, first) ||
    jointed(first, second) ||
    (hasClipsOrBars(getPart(first.partId)) &&
      hasClipsOrBars(getPart(second.partId)) &&
      hasClipConnection(first, second))
  );
}

function overlaps(brick: Brick, size: Size, other: Brick, otherSize: Size): boolean {
  return (
    brick.x < other.x + otherSize.width - EPSILON &&
    brick.x + size.width - EPSILON > other.x &&
    brick.z < other.z + otherSize.depth - EPSILON &&
    brick.z + size.depth - EPSILON > other.z &&
    brick.y < other.y + otherSize.height &&
    brick.y + size.height > other.y
  );
}

function chainOf(index: ValidationIndex, id: string): Set<string> {
  let ids = index.chains.get(id);
  if (!ids) {
    ids = new Set(index.hosts.get(id));
    for (const host of index.hosts.get(id) ?? [])
      for (const below of chainOf(index, host)) ids.add(below);
    index.chains.set(id, ids);
  }
  return ids;
}

/** What holds every piece: the studs, side studs and clips each one is hung from. */
interface Hanging {
  /** Top studs of upright pieces, keyed `${y}:${x}:${z}`. */
  groundedStuds: Set<string>;
  groundedByTopHeight: Map<number, Brick[]>;
  runtimeBricks: number;
  sideStuds: Map<string, string[]>;
  /** The pass that hung each piece: 0 for pieces standing on the ground or on studs. */
  rounds: Map<string, number>;
  /** For pieces hung in later passes, the pieces holding them. */
  hosts: Map<string, Set<string>>;
  mountedOn: Map<string, string[]>;
  studOwners: Map<string, string[]>;
  /** Upright pieces nothing holds, lowest first, then mounted ones. */
  unsupported: Brick[];
}

/**
 * Hangs valid pieces from the ground up. Upright pieces stand on the ground or on studs of the
 * pieces under them, lowest first. Then, a pass at a time, the rest hang from pieces already
 * held: mounted pieces from side studs, pieces with clips or bars from a clip or bar of a held
 * piece, and upright pieces from the top studs of upright pieces hung that way.
 */
function hang(valid: readonly Brick[]): Hanging {
  const groundedStuds = new Set<string>();
  const studOwners = new Map<string, string[]>();
  const runtimeBrickIds = new Set(
    valid.filter((brick) => isRuntimePart(brick.partId)).map((brick) => brick.id),
  );
  const groundedByTopHeight = new Map<number, Brick[]>();
  const sideStuds = new Map<string, string[]>();
  const rounds = new Map<string, number>();
  const hosts = new Map<string, Set<string>>();
  const mountedOn = new Map<string, string[]>();
  /** Held pieces with clips or bars, which can hold others. */
  const gripping: Brick[] = [];
  /** Top studs of held tilted pieces, keyed by frame and stud. */
  const frameStudOwners = new Map<string, string[]>();
  /** Held upright hinge bases, which can carry a hinge top. */
  const hingeBases: Brick[] = [];
  const hingeHosts = (brick: Brick) =>
    getPart(brick.partId).hinge?.role === 'top'
      ? hingeBases.filter((base) => isHingePair(brick, base))
      : [];
  // A hinge top hangs from its base in a later pass, even level, so that what it carries is
  // carried by the base.
  const own = (owners: Map<string, string[]>, key: string, id: string) => {
    const ids = owners.get(key);
    if (ids) ids.push(id);
    else owners.set(key, [id]);
  };
  const hold = (brick: Brick, round: number) => {
    rounds.set(brick.id, round);
    if (brick.tilt) {
      const frame = tiltKey(brick.tilt);
      for (const site of frameSites(brick, 'top')) {
        const key = `${frame}|${studKey(site)}`;
        own(frameStudOwners, key, brick.id);
      }
    } else if (!brick.facing) {
      if (getPart(brick.partId).hinge?.role === 'base') hingeBases.push(brick);
      for (const site of getConnectionSites(brick, 'top')) {
        const key = studKey(site);
        groundedStuds.add(key);
        own(studOwners, key, brick.id);
      }
      const topHeight = brick.y + footprint(brick).height;
      const groundedAtHeight = groundedByTopHeight.get(topHeight) ?? [];
      groundedAtHeight.push(brick);
      groundedByTopHeight.set(topHeight, groundedAtHeight);
    }
    for (const key of getSideStuds(brick)) own(sideStuds, key, brick.id);
    if (hasClipsOrBars(getPart(brick.partId))) gripping.push(brick);
  };
  const unheld: Brick[] = [];
  for (const brick of valid
    .filter((brick) => !brick.facing && !brick.tilt)
    .toSorted((first, second) => first.y - second.y)) {
    const hasStudSupport = getConnectionSites(brick, 'bottom').some((site) =>
      groundedStuds.has(studKey(site)),
    );
    const hasUnknownEnvelopeSupport =
      (runtimeBrickIds.has(brick.id) || runtimeBrickIds.size > 0) &&
      (groundedByTopHeight.get(brick.y) ?? []).some(
        (support) =>
          (runtimeBrickIds.has(brick.id) || runtimeBrickIds.has(support.id)) &&
          hasEnvelopeContact(brick, support),
      );
    const restsOnSupport =
      getPart(brick.partId).rests &&
      (groundedByTopHeight.get(brick.y) ?? []).some((support) =>
        hasEnvelopeContact(brick, support),
      );
    if (
      brick.y === 0 ||
      isSupportedInsert(brick, valid) ||
      hasStudSupport ||
      hasUnknownEnvelopeSupport ||
      restsOnSupport
    )
      hold(brick, 0);
    else unheld.push(brick);
  }
  let pending = [...unheld, ...valid.filter((brick) => brick.facing || brick.tilt)];
  for (let progress = true, round = 1; progress && pending.length; round += 1) {
    progress = false;
    pending = pending.filter((brick) => {
      const ids = new Set<string>();
      const receivers = getSideReceivers(brick);
      for (const key of receivers) for (const id of sideStuds.get(key) ?? []) ids.add(id);
      if (!brick.facing)
        for (const site of getConnectionSites(brick, 'bottom'))
          for (const id of studOwners.get(studKey(site)) ?? []) ids.add(id);
      if (brick.tilt) {
        const frame = tiltKey(brick.tilt);
        for (const site of frameSites(brick, 'bottom'))
          for (const id of frameStudOwners.get(`${frame}|${studKey(site)}`) ?? []) ids.add(id);
      }
      for (const base of hingeHosts(brick)) ids.add(base.id);
      if (hasClipsOrBars(getPart(brick.partId)))
        for (const other of gripping) if (hasClipConnection(brick, other)) ids.add(other.id);
      if (!ids.size) return true;
      hosts.set(brick.id, ids);
      for (const key of receivers) {
        const sitting = mountedOn.get(key);
        if (sitting) sitting.push(brick.id);
        else mountedOn.set(key, [brick.id]);
      }
      hold(brick, round);
      progress = true;
      return false;
    });
  }
  return {
    groundedStuds,
    groundedByTopHeight,
    runtimeBricks: runtimeBrickIds.size,
    sideStuds,
    rounds,
    hosts,
    mountedOn,
    studOwners,
    unsupported: pending,
  };
}

function computeValidation(assembly: Assembly): Validation & { index: ValidationIndex | null } {
  const result = (issues: Issue[], index: ValidationIndex | null = null) => ({
    buildArea: assembly.buildArea,
    partsVersion,
    issues,
    index,
  });
  if (
    assembly.buildArea !== undefined &&
    (!Number.isInteger(assembly.buildArea) ||
      assembly.buildArea < BUILD_AREA ||
      assembly.buildArea > MAX_BUILD_AREA)
  )
    return result([
      {
        brickId: '',
        code: 'invalid',
        message: `Build area must be a whole number from ${BUILD_AREA} to ${MAX_BUILD_AREA} studs.`,
      },
    ]);
  const buildArea = getBuildArea(assembly);
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const valid: Brick[] = [];
  for (const brick of assembly.bricks) {
    if (!isValid(brick, buildArea) || seen.has(brick.id)) {
      issues.push({
        brickId: brick.id,
        code: 'invalid',
        message: INVALID_MESSAGE,
      });
    } else {
      valid.push(brick);
    }
    seen.add(brick.id);
  }
  const hung = hang(valid);
  for (const brick of hung.unsupported)
    issues.push({
      brickId: brick.id,
      code: 'unsupported',
      message: brick.facing
        ? UNMOUNTED_MESSAGE
        : brick.tilt
          ? UNTILTED_MESSAGE
          : UNSUPPORTED_MESSAGE,
    });
  const { groundedStuds, groundedByTopHeight, sideStuds, rounds, hosts, mountedOn, studOwners } =
    hung;
  // A mounted piece reaches into the recess or stud space of the pieces that hold it, down to
  // the upright brick the whole chain hangs from.
  const bounds = valid.map((brick) => footprint(brick));
  const buckets = new Map<string, number[]>();
  const cells = valid.map((brick, index) => {
    const keys = cellsOf(brick, bounds[index]);
    for (const key of keys) {
      const occupants = buckets.get(key);
      if (occupants) occupants.push(index);
      else buckets.set(key, [index]);
    }
    return keys;
  });
  const index: ValidationIndex = {
    bricks: valid,
    ids: seen,
    groundedStuds,
    groundedByTopHeight,
    runtimeBricks: hung.runtimeBricks,
    sideStuds,
    rounds,
    hosts,
    mountedOn,
    studOwners,
    bounds,
    buckets,
    chains: new Map(),
  };
  const holds = (piece: Brick, host: Brick) =>
    !!piece.facing && chainOf(index, piece.id).has(host.id);
  for (let brickIndex = 0; brickIndex < valid.length; brickIndex += 1) {
    const brick = valid[brickIndex];
    const size = bounds[brickIndex];
    const candidates = new Set<number>();
    for (const key of cells[brickIndex])
      for (const otherIndex of buckets.get(key)!)
        if (otherIndex > brickIndex) candidates.add(otherIndex);
    for (const otherIndex of [...candidates].sort((first, second) => first - second)) {
      const other = valid[otherIndex];
      if (
        collides(brick, size, other, bounds[otherIndex]) &&
        !sharesSpace(brick, other) &&
        !holds(brick, other) &&
        !holds(other, brick)
      ) {
        issues.push({
          brickId: brick.id,
          code: 'collision',
          message: `Overlaps piece ${other.id}.`,
        });
        issues.push({
          brickId: other.id,
          code: 'collision',
          message: `Overlaps piece ${brick.id}.`,
        });
      }
    }
  }
  if (issues.length) return result(issues);
  // With no issues every piece is valid, so the index describes the assembly's own array.
  index.bricks = assembly.bricks;
  return result(issues, index);
}

function getValidation(assembly: Assembly): Validation {
  const cached = validations.get(assembly.bricks);
  if (
    cached &&
    cached.buildArea === assembly.buildArea &&
    // Registering a part can make pieces that use it valid.
    cached.partsVersion === partsVersion
  )
    return cached;
  const validation = computeValidation(assembly);
  validations.set(assembly.bricks, validation);
  return validation;
}

function resolveIndex(validation: Validation, assembly: Assembly): ValidationIndex | null {
  let index = typeof validation.index === 'function' ? validation.index() : validation.index;
  // A later addition took this index over; going back to this assembly rebuilds it once.
  if (index && index.bricks !== assembly.bricks) index = computeValidation(assembly).index;
  validation.index = index;
  return index;
}

export function validateAssembly(assembly: Assembly): Issue[] {
  return getValidation(assembly).issues.map((issue) => ({ ...issue }));
}

/**
 * Validates the assembly with one more piece, which gives the same issues as validating it in
 * full. A new piece can't unground others, so only it is checked: its own fields, its support
 * and what it overlaps. The result is remembered for the new assembly, and the index for the
 * next addition is built from this one when it is first needed.
 *
 * Returns null when the assembly itself is invalid, or when the piece offers side studs that a
 * mounted piece already sits on, which can change how others hang: validate in full then.
 */
export function validateAddition(
  assembly: Assembly,
  brick: Brick,
): { assembly: Assembly; issues: Issue[] } | null {
  const base = getValidation(assembly);
  const index = base.issues.length ? null : resolveIndex(base, assembly);
  if (!index) return null;
  // A clip or bar can hang the piece, or let it overlap what it grips: check those in full.
  const part = PARTS_BY_ID.get(brick.partId) ?? RUNTIME_PARTS.get(brick.partId);
  if (part && hasClipsOrBars(part)) return null;
  // Tilted and strung pieces hang from frames and cords, and hinges from each other: those are
  // checked in full. Upright and yawed pieces are checked on their own, even among them.
  if (brick.tilt || brick.strung || part?.hinge) return null;
  const bricks = [...assembly.bricks, brick];
  const next: Assembly = { ...assembly, bricks };
  const issues: Issue[] = [];
  let derive: (() => ValidationIndex) | null = null;
  if (!isValid(brick, getBuildArea(assembly)) || index.ids.has(brick.id)) {
    issues.push({
      brickId: brick.id,
      code: 'invalid',
      message: INVALID_MESSAGE,
    });
  } else {
    const offered = getSideStuds(brick);
    // Mounted pieces already sitting on a side stud this piece offers gain it as a host. That
    // leaves how everything else hangs unchanged only when they hang in the first pass after
    // the uprights, and this piece is one of those: on the ground or on their studs.
    const gaining = [...new Set(offered.flatMap((key) => index.mountedOn.get(key) ?? []))];
    if (
      gaining.length &&
      (brick.facing ||
        gaining.some((id) => index.rounds.get(id) !== 1) ||
        (brick.y !== 0 &&
          !getConnectionSites(brick, 'bottom').some((site) =>
            index.studOwners.get(studKey(site))?.some((id) => index.rounds.get(id) === 0),
          )))
    )
      return null;
    // Those pieces, and any hanging from them, may reach into this one's recess or studs.
    const reachesInto = (other: Brick) =>
      !!other.facing && gaining.some((id) => id === other.id || chainOf(index, other.id).has(id));
    let round = 0;
    let hosts: Set<string> | null = null;
    let receivers: string[] = [];
    if (!brick.facing) {
      const runtime = isRuntimePart(brick.partId);
      const supported =
        brick.y === 0 ||
        isSupportedInsert(brick, bricks) ||
        getConnectionSites(brick, 'bottom').some((site) =>
          index.groundedStuds.has(studKey(site)),
        ) ||
        ((runtime || index.runtimeBricks > 0) &&
          (index.groundedByTopHeight.get(brick.y) ?? []).some(
            (support) =>
              (runtime || isRuntimePart(support.partId)) && hasEnvelopeContact(brick, support),
          )) ||
        // A resting part, such as a wheel or a horse, stands on whatever its base touches.
        (!!part?.rests &&
          (index.groundedByTopHeight.get(brick.y) ?? []).some((support) =>
            hasEnvelopeContact(brick, support),
          ));
      if (!supported)
        issues.push({
          brickId: brick.id,
          code: 'unsupported',
          message: UNSUPPORTED_MESSAGE,
        });
    } else {
      receivers = getSideReceivers(brick);
      const providers = receivers.flatMap((key) => index.sideStuds.get(key) ?? []);
      if (providers.length) {
        // The full pass hangs it in the first round that offers one of its studs, after the
        // pieces already hung that round: it comes last.
        round = Math.max(1, Math.min(...providers.map((id) => index.rounds.get(id)!)));
        hosts = new Set(providers.filter((id) => index.rounds.get(id)! <= round));
      } else
        issues.push({
          brickId: brick.id,
          code: 'unsupported',
          message: UNMOUNTED_MESSAGE,
        });
    }
    let chain: Set<string> | null = null;
    if (hosts) {
      chain = new Set(hosts);
      for (const host of hosts) for (const below of chainOf(index, host)) chain.add(below);
    }
    const size = footprint(brick);
    const cells = cellsOf(brick, size);
    const candidates = new Set<number>();
    for (const key of cells)
      for (const otherIndex of index.buckets.get(key) ?? []) candidates.add(otherIndex);
    for (const otherIndex of [...candidates].sort((first, second) => first - second)) {
      const other = index.bricks[otherIndex];
      if (
        collides(other, index.bounds[otherIndex], brick, size) &&
        !sharesSpace(other, brick) &&
        !chain?.has(other.id) &&
        !reachesInto(other)
      ) {
        issues.push({
          brickId: other.id,
          code: 'collision',
          message: `Overlaps piece ${brick.id}.`,
        });
        issues.push({
          brickId: brick.id,
          code: 'collision',
          message: `Overlaps piece ${other.id}.`,
        });
      }
    }
    if (!issues.length)
      // Take the base's index over and extend it in place, so adding pieces one at a time stays
      // linear. If another addition to the same base took it first, rebuild the base's.
      derive = () => {
        const own = index.bricks === assembly.bricks ? index : computeValidation(assembly).index!;
        if (!brick.facing) {
          for (const site of getConnectionSites(brick, 'top')) {
            const key = studKey(site);
            own.groundedStuds.add(key);
            const owners = own.studOwners.get(key);
            if (owners) owners.push(brick.id);
            else own.studOwners.set(key, [brick.id]);
          }
          const topHeight = brick.y + size.height;
          const atHeight = own.groundedByTopHeight.get(topHeight);
          if (atHeight) atHeight.push(brick);
          else own.groundedByTopHeight.set(topHeight, [brick]);
        }
        for (const key of offered) {
          const offering = own.sideStuds.get(key);
          if (offering) offering.push(brick.id);
          else own.sideStuds.set(key, [brick.id]);
        }
        const position = own.bounds.length;
        for (const key of cells) {
          const occupants = own.buckets.get(key);
          if (occupants) occupants.push(position);
          else own.buckets.set(key, [position]);
        }
        own.bounds.push(size);
        own.ids.add(brick.id);
        own.rounds.set(brick.id, round);
        if (hosts) own.hosts.set(brick.id, hosts);
        for (const key of receivers) {
          const sitting = own.mountedOn.get(key);
          if (sitting) sitting.push(brick.id);
          else own.mountedOn.set(key, [brick.id]);
        }
        if (gaining.length) {
          for (const id of gaining) own.hosts.get(id)!.add(brick.id);
          // Their chains, and those of everything hanging from them, now reach this piece.
          own.chains = new Map();
        }
        if (isRuntimePart(brick.partId)) own.runtimeBricks += 1;
        own.bricks = bricks;
        return own;
      };
  }
  validations.set(bricks, {
    buildArea: assembly.buildArea,
    partsVersion,
    issues,
    index: derive,
  });
  return { assembly: next, issues: issues.map((issue) => ({ ...issue })) };
}

export function placeBrick(assembly: Assembly, brick: Brick): PlacementResult {
  const added = validateAddition(assembly, brick);
  const next = added?.assembly ?? {
    ...assembly,
    bricks: [...assembly.bricks, brick],
  };
  const issues = added?.issues ?? validateAssembly(next);
  return issues.length ? { ok: false, issues } : { ok: true, assembly: next };
}

export function removeBrick(assembly: Assembly, brickId: string): PlacementResult {
  if (!assembly.bricks.some((brick) => brick.id === brickId)) {
    return {
      ok: false,
      issues: [{ brickId, code: 'invalid', message: 'Piece not found.' }],
    };
  }
  const next = {
    ...assembly,
    bricks: assembly.bricks.filter((brick) => brick.id !== brickId),
  };
  const issues = validateAssembly(next);
  return issues.length ? { ok: false, issues } : { ok: true, assembly: next };
}
