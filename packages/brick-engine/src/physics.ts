import solver from 'javascript-lp-solver';
import type { SolverAPI } from 'javascript-lp-solver';
import {
  INSERT_FRAME_PARTS,
  footprint,
  getClipGrips,
  getConnectionSites,
  getPart,
  getMountHosts,
  getSideReceivers,
  getSideStuds,
  getWorldBounds,
  isMatchingInsertFrame,
  isRuntimePart,
  validateAssembly,
} from './core.ts';
import type { Assembly, Brick } from './core.ts';
import { CATALOG_PART_MASSES } from './part-masses.ts';

export interface PartMass {
  massGrams: number;
  kind: 'measured' | 'estimated' | 'catalog';
  source: string;
  catalog?: {
    provider: 'bricklink';
    partId: string;
    url: string;
    retrievedAt: string;
    mappingNote: string;
  };
  centerOfMassStuds?: { x: number; z: number };
}

export interface PhysicalData {
  version: 1;
  parts: Record<string, PartMass>;
  studConnection?: {
    maxTensionPerStudNewtons: number;
    safetyFactor: number;
    source: string;
  };
  /** How hard a clip holds against turning on its bar. */
  clipConnection?: {
    maxTorqueNewtonMillimeters: number;
    safetyFactor: number;
    source: string;
  };
}

export interface PhysicalOptions {
  data?: PhysicalData;
  estimateMissingMasses?: boolean;
  useCatalogMasses?: boolean;
  /**
   * Check stud tension against DEFAULT_STUD_CONNECTION when the data supplies no limit of its
   * own. On unless set to false.
   */
  useDefaultStudConnection?: boolean;
  /** Runs the static solve past the solver's piece limit (getPhysicsLimits), however long it takes. */
  fullCheck?: boolean;
  /**
   * Answers sooner after an edit, for checks that only need to know whether a build stands: a
   * balance is first sought by solving again only around what changed since the last full solve,
   * and the full solve runs when none is found there. Whether the build stands is decided exactly
   * as without it, but the forces reported may be one balance rather than the least-tension one.
   */
  quick?: boolean;
}

/**
 * A rough per-stud pull-apart strength, used when no measured limit is supplied. Published
 * figures are scarce: about 3-5 N to pull two bricks apart is commonly quoted, roughly 1 N a
 * stud for a 2 x 2, halved again for worn bricks and sustained load.
 */
export const DEFAULT_STUD_CONNECTION: Readonly<NonNullable<PhysicalData['studConnection']>> =
  Object.freeze({
    maxTensionPerStudNewtons: 1,
    safetyFactor: 2,
    source:
      'Unmeasured default: about 1 N a stud from commonly quoted 3-5 N brick pull-apart forces, halved for wear and sustained load.',
  });

/**
 * A rough clip grip against turning on its bar, used when no measured limit is supplied. No
 * published figure was found; a clip holds a 2 x 2 flag (about a third of a gram, some 10 mm
 * off the bar) many times over, and 5 N mm is a cautious guess well above that.
 */
export const DEFAULT_CLIP_CONNECTION: Readonly<NonNullable<PhysicalData['clipConnection']>> =
  Object.freeze({
    maxTorqueNewtonMillimeters: 5,
    safetyFactor: 2,
    source:
      'Unmeasured default: a cautious guess at the turning a clip holds on a bar, halved for wear and sustained load.',
  });

export interface PhysicalAssessment {
  status: 'empty' | 'invalid-geometry' | 'infeasible' | 'unknown';
  connectionModel: 'curated' | 'unknown';
  gravity: 'not-assessed' | 'balanced' | 'requires-clutch' | 'unstable';
  connectionStrength: 'unknown' | 'within-supplied-limit' | 'exceeds-supplied-limit';
  /** Where the per-stud limit came from: the physical data, the default, or nowhere. */
  connectionBasis: 'none' | 'supplied' | 'default';
  /** The per-stud tension allowed after the safety factor, when a limit applies. */
  studTensionLimitNewtons: number | null;
  /** The turning a clip may take on its bar after the safety factor, when a limit applies. */
  clipTorqueLimitNewtonMillimeters: number | null;
  /**
   * Each group of connected pieces standing on the floor: its center of mass (x and z in studs,
   * y in plates), the outline of its floor contact, and whether that center falls outside it.
   * Stud joints can resist any turning with enough tension, so without a stud limit a group
   * tipping over its floor outline is the only way a build fails to balance.
   */
  groundedGroups: {
    pieceCount: number;
    centerOfMass: { x: number; y: number; z: number };
    support: { x: number; z: number }[];
    tips: boolean;
    /**
     * The shortest distance, in studs, from the center of mass to the edge of the floor
     * outline; negative when it falls outside.
     */
    marginStuds: number;
    /** How far, in degrees, the floor could tilt before the group tips; negative when it tips. */
    tiltDegrees: number;
  }[];
  /**
   * How close the build is to failing: the floor tilt that tips the first group, and the
   * tension the most-loaded stud must hold at the least. `marginal` is set when the tilt is
   * under MARGINAL_TILT_DEGREES or that stud is past MARGINAL_STUD_UTILIZATION of its limit.
   */
  margins: {
    tiltDegrees: number | null;
    /**
     * Tension enough for the most-loaded stud, in the balance found: past
     * MARGINAL_STUD_UTILIZATION of the limit it is solved down to the least that stud needs,
     * below that it may be more than needed. Null when no balance was solved.
     */
    peakStudTensionNewtons: number | null;
    /** The peak as a share of the per-stud limit, when a limit applies. */
    studUtilization: number | null;
    marginal: boolean;
  };
  /**
   * With a limit exceeded, the joints that give way, worst first: stud joints and pieces on side
   * studs pulled apart (lowerId is the host of a side-mounted piece), and clips turned on their
   * bars (with the turning, and no tension).
   */
  overloadedConnections: {
    kind: 'stud' | 'side-stud' | 'clip';
    lowerId: string;
    upperId: string;
    studCount: number;
    tensionNewtons: number;
    torqueNewtonMillimeters?: number;
  }[];
  massBasis: 'missing' | 'measured' | 'estimated' | 'catalog' | 'mixed';
  totalMassGrams: number | null;
  centerOfMassStuds: { x: number; z: number } | null;
  missingMassPartIds: string[];
  masses: { brickId: string; partId: string; mass: PartMass }[];
  minimumStudTensionNewtons: number | null;
  connections: {
    lowerId: string;
    upperId: string;
    studCount: number;
    compressionNewtons: number;
    tensionNewtons: number;
  }[];
  assemblyOrder: string[];
  assumptions: string[];
  reasons: string[];
}

export interface BuildabilityReport {
  status: 'failed' | 'not-certified';
  certified: false;
  label: string;
  checks: {
    id: string;
    label: string;
    status: 'passed' | 'estimated' | 'reported' | 'failed' | 'unknown';
    detail: string;
  }[];
  blockers: string[];
}

export function getBuildabilityReport(assessment: PhysicalAssessment): BuildabilityReport {
  const hasBuild = assessment.status !== 'empty';
  const geometryValid = hasBuild && assessment.status !== 'invalid-geometry';
  const connectionModelKnown = assessment.connectionModel === 'curated';
  const completeMasses =
    geometryValid && assessment.massBasis !== 'missing' && assessment.masses.length > 0;
  const measuredMasses = completeMasses && assessment.massBasis === 'measured';
  const catalogMasses = assessment.masses.some(({ mass }) => mass.kind === 'catalog');
  const estimatedMasses = assessment.masses.some(({ mass }) => mass.kind === 'estimated');
  const suppliedCenters =
    completeMasses && assessment.masses.every(({ mass }) => mass.centerOfMassStuds !== undefined);
  const gravityAssessed =
    assessment.gravity === 'balanced' || assessment.gravity === 'requires-clutch';
  const checks: BuildabilityReport['checks'] = [
    {
      id: 'geometry',
      label: 'Geometry',
      status: !hasBuild
        ? 'unknown'
        : !geometryValid
          ? 'failed'
          : connectionModelKnown
            ? 'passed'
            : 'unknown',
      detail: connectionModelKnown
        ? 'Curated bounds, collisions and grounded stud connections only.'
        : 'Envelope bounds and contacts only; runtime connector geometry is unknown.',
    },
    {
      id: 'mass',
      label: 'Part masses',
      status: !completeMasses
        ? 'unknown'
        : measuredMasses
          ? 'passed'
          : estimatedMasses
            ? 'estimated'
            : catalogMasses
              ? 'reported'
              : 'unknown',
      detail: measuredMasses
        ? 'Declared measured masses supplied; provenance is not independently authenticated.'
        : catalogMasses
          ? 'Includes catalogue-reported nominal weights, not independently measured exact-piece masses.'
          : 'Actual measured masses are required; envelope proxies are not measured part weights.',
    },
    {
      id: 'centers',
      label: 'Centers of mass',
      status: !completeMasses ? 'unknown' : suppliedCenters ? 'passed' : 'estimated',
      detail: suppliedCenters
        ? 'Local centers supplied by the data owner; measurement evidence is not independently verified.'
        : 'Body-center assumptions are not verified centers of mass.',
    },
    {
      id: 'gravity',
      label: 'Gravity equilibrium',
      status:
        assessment.gravity === 'unstable'
          ? 'failed'
          : !gravityAssessed
            ? 'unknown'
            : measuredMasses && suppliedCenters
              ? 'passed'
              : 'estimated',
      detail:
        assessment.gravity === 'requires-clutch'
          ? 'Equilibrium requires stud tension; connection capacity must be checked separately.'
          : 'Static force and moment equilibrium under the declared rigid-body assumptions only.',
    },
    {
      id: 'connections',
      label: 'Stud tensile limits',
      status:
        assessment.connectionStrength === 'exceeds-supplied-limit'
          ? 'failed'
          : assessment.connectionStrength === 'within-supplied-limit'
            ? assessment.connectionBasis === 'default'
              ? 'estimated'
              : 'passed'
            : 'unknown',
      detail:
        assessment.connectionBasis === 'default'
          ? 'Checked against an unmeasured default per-stud pull-apart limit; shear, wear and real clutch behavior are not verified.'
          : 'Only the supplied uniform tensile cap and safety factor are checked; shear, wear and real clutch behavior are not verified.',
    },
    {
      id: 'body-strength',
      label: 'Body strength',
      status: 'unknown',
      detail:
        'Bending, shear, compression strength, deformation and real contact patches have not been verified.',
    },
    {
      id: 'construction',
      label: 'Construction sequence',
      status: 'unknown',
      detail:
        'Intermediate stability, temporary supports, insertion forces and hand/tool clearance have not been verified.',
    },
    {
      id: 'robustness',
      label: 'Disturbance resistance',
      status: 'unknown',
      detail:
        'The tipping and stud margins are estimates (see margins); tolerances, material variation, impacts and intended handling conditions have not been verified.',
    },
    {
      id: 'evidence',
      label: 'Independent evidence',
      status: 'unknown',
      detail:
        'Mass, center-of-mass and connection measurements have not been independently authenticated.',
    },
    {
      id: 'physical-validation',
      label: 'Physical validation',
      status: 'unknown',
      detail:
        'No assembled-model inspection or physical load-test evidence is available. An absolute guarantee under every real-world condition cannot be established by this engine.',
    },
  ];
  return {
    status: checks.some((check) => check.status === 'failed') ? 'failed' : 'not-certified',
    certified: false,
    label: !hasBuild
      ? 'No build to assess'
      : checks.some((check) => check.status === 'failed')
        ? 'Required checks failed'
        : 'Buildability not certified',
    checks,
    blockers: checks.filter((check) => check.status !== 'passed').map((check) => check.label),
  };
}

/**
 * A linear program in javascript-lp-solver's shape: minimize the `optimize` attribute summed over
 * the variables, which are all at least zero, subject to each constraint on the sum of their
 * coefficients.
 */
export interface LinearProgram {
  optimize: string;
  opType: 'min';
  constraints: Record<string, { equal?: number; max?: number }>;
  variables: Record<string, Record<string, number>>;
}

/** A solver's answer: feasibility, boundedness, the optimum as `result`, and each variable. */
export interface LinearSolution {
  feasible: boolean;
  bounded: boolean;
  result: number;
  [variable: string]: number | boolean;
}

export type LinearSolver = (program: LinearProgram) => LinearSolution;

const simplexSolver: LinearSolver = (program) =>
  (solver as unknown as SolverAPI).Solve(program, 1e-10) as unknown as LinearSolution;
let linearSolver = simplexSolver;
/** Solvers made by createHighsSolver, which take the larger limits. */
const highsSolvers = new WeakSet<LinearSolver>();

/**
 * Swaps the static solver, such as for createHighsSolver; null restores the built-in pure
 * JavaScript simplex. Every answer is still checked against its forces and moments. Returns the
 * solver it replaced, so a caller can put it back.
 */
export function setLinearSolver(next: LinearSolver | null): LinearSolver {
  const previous = linearSolver;
  linearSolver = next ?? simplexSolver;
  return previous;
}

/**
 * The largest build the static solve runs on unasked, for the solver in use: HiGHS solves a
 * few thousand pieces in seconds, where the built-in simplex can take minutes on one thousand.
 * Past either limit only tipping is decided unless a full check is asked for.
 */
export function getPhysicsLimits(): { maxPieces: number; maxContactVariables: number } {
  return highsSolvers.has(linearSolver)
    ? {
        maxPieces: MAX_HIGHS_PHYSICS_PIECES,
        maxContactVariables: MAX_HIGHS_PHYSICS_CONTACT_VARIABLES,
      }
    : { maxPieces: MAX_PHYSICS_PIECES, maxContactVariables: MAX_PHYSICS_CONTACT_VARIABLES };
}

/** The part of a loaded HiGHS module (the `highs` package) the solver uses. */
export interface HighsModule {
  solve(
    problem: string,
    options?: Record<string, unknown>,
  ): {
    Status: string;
    ObjectiveValue?: number;
    /** Each column's values by name; `Primal` holds its value in the solution. */
    Columns?: object;
  };
}

/**
 * A static solver backed by HiGHS, many times faster than the built-in simplex on large builds.
 * The engine does not load HiGHS itself: pass a module from `await highsLoader()`.
 */
export function createHighsSolver(highs: HighsModule): LinearSolver {
  const highsSolver: LinearSolver = (program) => {
    const names = Object.keys(program.variables);
    const column = new Map(names.map((name, index) => [name, `c${index}`]));
    const term = (coefficient: number, name: string) =>
      `${coefficient < 0 ? '-' : '+'} ${Math.abs(coefficient)} ${column.get(name)}`;
    const rows = new Map(Object.keys(program.constraints).map((name) => [name, [] as string[]]));
    const objective: string[] = [];
    for (const name of names)
      for (const [attribute, coefficient] of Object.entries(program.variables[name])) {
        if (!coefficient) continue;
        if (attribute === program.optimize) objective.push(term(coefficient, name));
        rows.get(attribute)?.push(term(coefficient, name));
      }
    const lines = [
      'Minimize',
      ` obj: ${objective.join(' ') || `0 ${column.get(names[0]) ?? 'c0'}`}`,
      'Subject To',
    ];
    let index = 0;
    for (const [name, terms] of rows) {
      const bound = program.constraints[name];
      if (!terms.length) {
        // A row with nothing in it holds only if its bound allows zero.
        if (bound.equal !== undefined ? bound.equal !== 0 : bound.max! < 0)
          return { feasible: false, bounded: true, result: 0 };
        continue;
      }
      lines.push(
        ` r${index++}: ${terms.join(' ')} ${bound.equal !== undefined ? '=' : '<='} ${bound.equal ?? bound.max}`,
      );
    }
    lines.push('End');
    const answer = highs.solve(lines.join('\n'), { output_flag: false });
    if (answer.Status === 'Infeasible' || answer.Status === 'Primal infeasible or unbounded')
      return { feasible: false, bounded: true, result: 0 };
    if (answer.Status === 'Unbounded') return { feasible: true, bounded: false, result: -Infinity };
    if (answer.Status !== 'Optimal') throw new Error(`HiGHS returned ${answer.Status}.`);
    const solution: LinearSolution = {
      feasible: true,
      bounded: true,
      result: answer.ObjectiveValue ?? 0,
    };
    const columns = (answer.Columns ?? {}) as Record<string, { Primal?: number } | undefined>;
    for (const name of names) solution[name] = columns[column.get(name)!]?.Primal ?? 0;
    return solution;
  };
  highsSolvers.add(highsSolver);
  return highsSolver;
}

const GRAVITY = 9.80665;
/** The static solve's limits with the built-in simplex. */
export const MAX_PHYSICS_PIECES = 1000;
export const MAX_PHYSICS_CONTACT_VARIABLES = 30000;
/** The limits with HiGHS: about 2 s for a 3,400-piece build, 40 s for 11,000 pieces. */
export const MAX_HIGHS_PHYSICS_PIECES = 4000;
export const MAX_HIGHS_PHYSICS_CONTACT_VARIABLES = 150000;
const TOLERANCE = 1e-7;
/** A build that tips with the floor tilted less than this is reported as marginal. */
export const MARGINAL_TILT_DEGREES = 5;
/** A build whose most-loaded stud needs more than this share of its limit is marginal. */
export const MARGINAL_STUD_UTILIZATION = 0.8;
/** Studs across to plates up: a stud pitch is 8 mm and a plate 3.2 mm. */
const PLATES_PER_STUD = 2.5;
const ASSUMPTIONS = [
  'Upright rigid bodies under gravity on a flat, non-adhesive floor; no external loads.',
  'Overlapping flat faces transmit compression; matching studs alone transmit tension.',
  'Shaped parts bear only where they have studs or receivers (a slope on its rear row, an arch on its legs); door and window frames, baseplates and anything on the floor bear on their whole footprint.',
  'Pieces mounted on side studs or held by clips, and panes or doors hung in frames, are rigidly clamped to their hosts. A side-stud joint is checked for what its load pulls its studs out of the host, pivoting on its bottom edge, and a clip for the turning on its bar; their shear, twist and hinge friction are not checked.',
  'Compression, bending, shear, friction, wear and insertion forces are not strength-verified.',
  'Absent supplied centers of mass, slopes are taken as a rear block plus a wedge and other bodies as even across their footprint; color/material differences are not modeled.',
  'Bottom-up order has ideal vertical insertion clearance only; hand/tool access is not verified.',
  'Assembly order does not verify intermediate construction stability or temporary supports; assessInstructionSteps checks it step by step.',
  'Margins are reported as the floor tilt that tips a group and the share of its limit the most-loaded stud needs; sideways pushes, impacts and vibration are not modeled.',
];

export function importPhysicalData(input: unknown): PhysicalData {
  const data = structuredClone(input) as PhysicalData;
  if (
    !data ||
    data.version !== 1 ||
    !data.parts ||
    typeof data.parts !== 'object' ||
    Array.isArray(data.parts)
  )
    throw new Error('Physical data requires version 1 and a parts object.');
  const positive = (value: number) =>
    Number.isFinite(value) && value >= 0.000001 && value <= 1_000_000;
  const source = (value: string) => typeof value === 'string' && value.trim().length > 0;
  for (const [partId, mass] of Object.entries(data.parts)) {
    const part = getPart(partId);
    if (
      !mass ||
      !positive(mass.massGrams) ||
      !['measured', 'estimated', 'catalog'].includes(mass.kind) ||
      !source(mass.source)
    )
      throw new Error(`Invalid mass or provenance for ${partId}.`);
    if (mass.kind === 'catalog' || mass.catalog !== undefined) {
      const catalog = mass.catalog;
      if (
        !catalog ||
        catalog.provider !== 'bricklink' ||
        catalog.partId !== CATALOG_PART_MASSES[partId]?.catalog?.partId ||
        !source(catalog.mappingNote) ||
        typeof catalog.retrievedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(catalog.retrievedAt) ||
        !Number.isFinite(Date.parse(catalog.retrievedAt)) ||
        new Date(catalog.retrievedAt).toISOString().slice(0, 10) !== catalog.retrievedAt
      )
        throw new Error(`Catalogue mass requires valid provenance for ${partId}.`);
      const url = new URL(catalog.url);
      if (
        url.origin !== 'https://www.bricklink.com' ||
        url.pathname !== '/v2/catalog/catalogitem.page' ||
        url.username ||
        url.password ||
        url.hash ||
        [...url.searchParams.keys()].join() !== 'P' ||
        url.searchParams.get('P') !== catalog.partId
      )
        throw new Error(`Invalid catalogue source URL for ${partId}.`);
    }
    const center = mass.centerOfMassStuds;
    if (
      center &&
      (!Number.isFinite(center.x) ||
        !Number.isFinite(center.z) ||
        center.x < 0 ||
        center.x > part.width ||
        center.z < 0 ||
        center.z > part.depth)
    )
      throw new Error(`Invalid center of mass for ${partId}.`);
  }
  const connection = data.studConnection;
  if (
    connection &&
    (!positive(connection.maxTensionPerStudNewtons) ||
      !Number.isFinite(connection.safetyFactor) ||
      connection.safetyFactor < 1 ||
      !source(connection.source))
  )
    throw new Error('Connection limits require positive force, safety factor >= 1 and provenance.');
  const clip = data.clipConnection;
  if (
    clip &&
    (!positive(clip.maxTorqueNewtonMillimeters) ||
      !Number.isFinite(clip.safetyFactor) ||
      clip.safetyFactor < 1 ||
      !source(clip.source))
  )
    throw new Error('Clip limits require positive torque, safety factor >= 1 and provenance.');
  return data;
}

/**
 * How much of its envelope a flat leaf spray fills: its leaves cover about half the box it
 * spans, and they are about half a plate thick.
 */
const FLAT_FOLIAGE_FILL = 0.25;
/**
 * Sails and flags: thin sheets whose box, stood up on a mast, would weigh like a solid wall.
 * Their proxy is the sheet itself, about 0.3 mm thick and filling some 60% of its flat outline.
 */
const SHEET_MM = 0.3;
const SHEET_FILL = 0.6;

function estimatedMass(brick: Brick): PartMass {
  const size = footprint(brick);
  const part = getPart(brick.partId);
  if (part.sheet) {
    // A flag stands upright, its cloth in the depth and height; a sail lies flat.
    const [across, along] =
      part.sheet === 'flat'
        ? [part.width * 8, part.depth * 8]
        : [part.depth * 8, part.height * 3.2];
    return {
      massGrams: (across * along * SHEET_MM * 1.05 * SHEET_FILL) / 1000,
      kind: 'estimated',
      source:
        'Thin sheet proxy: the outline of a sail or flag, 0.3 mm thick and filling about 60% of it, at an assumed density of 1.05 g/cm3; NOT an actual part weight.',
    };
  }
  const leafy = part.family === 'foliage' && part.height === 1;
  const solid = (size.width * 8 * size.depth * 8 * size.height * 3.2 * 1.05) / 1000;
  return {
    massGrams: leafy ? solid * FLAT_FOLIAGE_FILL : solid,
    kind: 'estimated',
    source: leafy
      ? 'Flat foliage proxy: a quarter of the rectangular ABS envelope (8 mm stud pitch, 3.2 mm plate height, assumed density 1.05 g/cm3), as its leaves cover about half the box and are about half a plate thick; NOT an actual part weight.'
      : 'Solid rectangular ABS envelope proxy: 8 mm stud pitch, 3.2 mm plate height, assumed density 1.05 g/cm3. Ignores cavities and studs; NOT an actual part weight.',
  };
}

/**
 * Where a part's weight acts in its own studs. Slopes, upright or inverted, are a one-stud
 * block at the high rear end (z = depth) with a wedge tapering away to the front, so their
 * mass sits toward the rear. Everything else is assumed even across its body.
 */
/** A stud is 8 mm across and a plate 3.2 mm high. */
const STUD_MM = 8;
const PLATE_MM = 3.2;
/** Which way each facing points, in x and z. */
const FACING_NORMALS: Readonly<Record<string, readonly [number, number]>> = {
  '-z': [0, -1],
  '+z': [0, 1],
  '-x': [-1, 0],
  '+x': [1, 0],
};

/** A piece hung off its host by side studs or clips, and the turning its load puts on it. */
interface Hang {
  piece: string;
  host: string;
  kind: 'side-stud' | 'clip';
  /** Side studs it sits on. */
  studs: number;
  /** Clips that grip. */
  grips: number;
  /**
   * For side studs, the sum of each stud's height above the joint's bottom edge, in mm: the
   * least the most-loaded stud must pull is the turning divided by this.
   */
  leverSum: number;
  /** In N mm: about the bottom edge for side studs (positive pulls away), the bar for clips. */
  turn: number;
}

/**
 * The joints hanging pieces off side studs and clips, with what everything each one carries
 * turns about it. A piece on side studs reaching out from its host pulls its upper studs out,
 * pivoting on its bottom edge; a piece whose weight sits off a horizontal bar turns its clips.
 * Several hosts share a piece's load equally, as in the gravity solve.
 */
function hangingJoints(
  bodies: readonly { brick: Brick; weight: number; center: { x: number; z: number } }[],
  carriers: ReadonlyMap<string, readonly string[]>,
): Hang[] {
  const byId = new Map(bodies.map((body) => [body.brick.id, body.brick]));
  const joints = new Map<
    string,
    (Hang & { lever: (at: { x: number; z: number }) => number }) | null
  >();
  const jointOf = (piece: string, host: string) => {
    const key = `${host}>${piece}`;
    if (joints.has(key)) return joints.get(key)!;
    const pieceBrick = byId.get(piece);
    const hostBrick = byId.get(host);
    let joint: (Hang & { lever: (at: { x: number; z: number }) => number }) | null = null;
    if (pieceBrick && hostBrick) {
      const offered = new Set(getSideStuds(hostBrick));
      const seated = getSideReceivers(pieceBrick)
        .filter((site) => offered.has(site))
        .map((site) => site.split(':'));
      const normal = seated.length ? FACING_NORMALS[seated[0][0]] : undefined;
      if (normal) {
        // Side stud sites are in LDraw units: 20 to a stud across, 8 to a plate and y down.
        const [x, , z] = seated[0].slice(1).map(Number);
        const heights = seated.map((site) => -Number(site[2]) / 8);
        // The joint's bottom edge is half a stud (1 1/4 plates) below its lowest stud.
        const bottom = Math.min(...heights) - 1.25;
        joint = {
          piece,
          host,
          kind: 'side-stud',
          studs: seated.length,
          grips: 0,
          leverSum: heights.reduce((sum, height) => sum + (height - bottom) * PLATE_MM, 0),
          turn: 0,
          lever: (at) => ((at.x - x / 20) * normal[0] + (at.z - z / 20) * normal[1]) * STUD_MM,
        };
      } else {
        const grips = [
          ...getClipGrips(pieceBrick, hostBrick),
          ...getClipGrips(hostBrick, pieceBrick),
        ];
        if (grips.length) {
          const { at, axis } = grips[0];
          // A vertical bar takes no turning from gravity; a horizontal one the weight's reach
          // out from it, across it.
          joint = {
            piece,
            host,
            kind: 'clip',
            studs: 0,
            grips: grips.length,
            leverSum: 0,
            turn: 0,
            lever: (point) =>
              ((point.z - at[2] / 20) * axis[0] - (point.x - at[0] / 20) * axis[2]) * STUD_MM,
          };
        }
      }
    }
    joints.set(key, joint);
    return joint;
  };
  const hang = (
    id: string,
    weight: number,
    center: { x: number; z: number },
    share: number,
    seen: Set<string>,
  ) => {
    if (seen.has(id)) return;
    seen.add(id);
    const hosts = carriers.get(id) ?? [];
    for (const host of hosts) {
      const portion = share / hosts.length;
      const joint = jointOf(id, host);
      if (joint) joint.turn += weight * portion * joint.lever(center);
      if (carriers.has(host)) hang(host, weight, center, portion, seen);
    }
  };
  for (const body of bodies)
    if (carriers.has(body.brick.id)) hang(body.brick.id, body.weight, body.center, 1, new Set());
  return [...joints.values()].filter((joint) => joint !== null);
}

function localCenter(partId: string) {
  const part = getPart(partId);
  const run = part.depth - 1;
  if ((part.shape === 'slope' || part.shape === 'inverted-slope') && run > 0) {
    const fromRear = (0.5 + (run / 2) * (1 + run / 3)) / (1 + run / 2);
    return { x: part.width / 2, z: part.depth - fromRear };
  }
  return { x: part.width / 2, z: part.depth / 2 };
}

function worldCenter(brick: Brick, mass: PartMass) {
  if (brick.facing || brick.tilt || brick.strung || brick.yaw) {
    // A mounted, tilted, strung or yawed piece's weight acts at the middle of its turned body.
    const bounds = getWorldBounds(brick);
    return { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
  }
  const part = getPart(brick.partId);
  const center = mass.centerOfMassStuds ?? localCenter(brick.partId);
  let { x, z } = center;
  if (brick.rotation === 90) [x, z] = [center.z, part.width - center.x];
  if (brick.rotation === 180) [x, z] = [part.width - center.x, part.depth - center.z];
  if (brick.rotation === 270) [x, z] = [part.depth - center.z, center.x];
  return { x: brick.x + x, z: brick.z + z };
}

interface Rectangle {
  left: number;
  right: number;
  near: number;
  far: number;
}

const EPSILON = 1e-9;

function floorRectangle(brick: Brick): Rectangle {
  const size = footprint(brick);
  return { left: brick.x, right: brick.x + size.width, near: brick.z, far: brick.z + size.depth };
}

/** Shapes whose top is only flat where its studs are: a slope's rear row, a cone's tip. */
const STUDDED_TOPS = new Set(['slope', 'round', 'cone', 'detail', 'foliage']);
/** Shapes whose underside is cut away except at its receivers: an arch's legs. */
const OPEN_UNDERSIDES = new Set(['inverted-slope', 'arch', 'detail', 'foliage']);

/**
 * Where a piece can bear load on its top or underside. Plain bricks, plates and tiles are flat
 * across their whole body, as are door and window frames below and baseplates. Other shaped
 * parts are only flat where they have studs or receivers, and those one-stud cells are merged
 * into as few rectangles as a row-then-column sweep gives. An underside with no receivers at
 * all bears on its whole body.
 */
function bearingRectangles(brick: Brick, surface: 'top' | 'bottom'): Rectangle[] {
  const shape = getPart(brick.partId).shape;
  if (!shape || !(surface === 'top' ? STUDDED_TOPS : OPEN_UNDERSIDES).has(shape))
    return [floorRectangle(brick)];
  const rows = new Map<number, number[]>();
  for (const site of getConnectionSites(brick, surface))
    rows.set(site.z, [...(rows.get(site.z) ?? []), site.x]);
  const runs: Rectangle[] = [];
  for (const [z, xs] of [...rows].sort(([first], [second]) => first - second)) {
    xs.sort((first, second) => first - second);
    let start = xs[0];
    for (const [index, x] of xs.entries()) {
      const next = xs[index + 1];
      if (next !== undefined && Math.abs(next - x - 1) < EPSILON) continue;
      runs.push({ left: start - 0.5, right: x + 0.5, near: z - 0.5, far: z + 0.5 });
      start = next;
    }
  }
  // Track, which has no studs, carries the wheels standing on it across its whole body.
  if (!runs.length)
    return surface === 'bottom' || getPart(brick.partId).yawable ? [floorRectangle(brick)] : [];
  const merged: Rectangle[] = [];
  for (const run of runs) {
    const above = merged.find(
      (rectangle) =>
        Math.abs(rectangle.left - run.left) < EPSILON &&
        Math.abs(rectangle.right - run.right) < EPSILON &&
        Math.abs(rectangle.far - run.near) < EPSILON,
    );
    if (above) above.far = run.far;
    else merged.push({ ...run });
  }
  return merged;
}

type Point = { x: number; z: number };

/**
 * Whether a point lies within a convex hull from convexHull, edges included. A hull of one or
 * two points is a single spot or edge, which only points on it are within.
 */
function inside(hull: readonly Point[], point: Point) {
  const cross = (origin: Point, first: Point, second: Point) =>
    (first.x - origin.x) * (second.z - origin.z) - (first.z - origin.z) * (second.x - origin.x);
  if (hull.length === 1) return Math.hypot(hull[0].x - point.x, hull[0].z - point.z) < 1e-6;
  if (hull.length === 2) {
    const [start, end] = hull;
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    const along =
      ((point.x - start.x) * (end.x - start.x) + (point.z - start.z) * (end.z - start.z)) /
      length ** 2;
    return (
      Math.abs(cross(start, end, point)) / length < 1e-6 && along >= -1e-6 && along <= 1 + 1e-6
    );
  }
  return hull.every(
    (corner, index) => cross(corner, hull[(index + 1) % hull.length], point) >= -1e-6,
  );
}

/**
 * How far a point lies inside a convex hull from convexHull: its distance to the nearest edge,
 * negative outside (by the edge it is farthest past). A spot or single edge has no inside.
 */
function hullMargin(hull: readonly Point[], point: Point) {
  if (hull.length < 3) {
    if (inside(hull, point)) return 0;
    if (hull.length === 1) return -Math.hypot(hull[0].x - point.x, hull[0].z - point.z);
    const [start, end] = hull;
    const length = Math.hypot(end.x - start.x, end.z - start.z);
    const along = Math.max(
      0,
      Math.min(
        1,
        ((point.x - start.x) * (end.x - start.x) + (point.z - start.z) * (end.z - start.z)) /
          length ** 2,
      ),
    );
    return -Math.hypot(
      start.x + along * (end.x - start.x) - point.x,
      start.z + along * (end.z - start.z) - point.z,
    );
  }
  return Math.min(
    ...hull.map((corner, index) => {
      const next = hull[(index + 1) % hull.length];
      const length = Math.hypot(next.x - corner.x, next.z - corner.z);
      return (
        ((next.x - corner.x) * (point.z - corner.z) - (next.z - corner.z) * (point.x - corner.x)) /
        length
      );
    }),
  );
}

/** The corners of the convex hull of some points, without points along its edges. */
function convexHull(points: readonly { x: number; z: number }[]) {
  const sorted = [
    ...new Map(points.map((point) => [`${point.x}:${point.z}`, point])).values(),
  ].sort((first, second) => first.x - second.x || first.z - second.z);
  if (sorted.length < 3) return sorted;
  const turn = (
    origin: { x: number; z: number },
    first: { x: number; z: number },
    second: { x: number; z: number },
  ) => (first.x - origin.x) * (second.z - origin.z) - (first.z - origin.z) * (second.x - origin.x);
  const chain = (ordered: { x: number; z: number }[]) => {
    const hull: { x: number; z: number }[] = [];
    for (const point of ordered) {
      while (hull.length >= 2 && turn(hull.at(-2)!, hull.at(-1)!, point) <= EPSILON) hull.pop();
      hull.push(point);
    }
    return hull.slice(0, -1);
  };
  const hull = [...chain(sorted), ...chain([...sorted].reverse())];
  // Points all on one line leave just its two ends.
  return hull.length ? hull : [sorted[0], sorted.at(-1)!];
}

/** A 128-bit fingerprint of some text, with its length: four 32-bit multiply-xor hashes. */
function fingerprint(text: string) {
  const seeds = [0x9e3779b9, 0x85ebca6b, 0xc2b2ae35, 0x27d4eb2f];
  const hashes = seeds.map((seed) => seed ^ text.length);
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    for (let lane = 0; lane < 4; lane++)
      hashes[lane] = Math.imul(hashes[lane] ^ code, lane % 2 ? 1597334677 : 2654435761);
  }
  return `${text.length}:${hashes
    .map((hash, lane) => {
      const other = hashes[(lane + 1) % 4];
      return (
        (Math.imul(hash ^ (hash >>> 16), 2246822507) ^
          Math.imul(other ^ (other >>> 13), 3266489909)) >>>
        0
      );
    })
    .join(':')}`;
}

/** Loads of up to this many pieces are solved together in one program. */
const SMALL_BLOCK_PIECES = 64;
/** How much program text the solved programs kept for each solver may add up to. */
const SOLVED_BUDGET = 64_000_000;
/**
 * Solved linear programs by solver and by a fingerprint of the program itself, so an edit only
 * solves the parts of a build it changed: the rest come back as they were, whatever array they
 * arrive in. Oldest first, so the oldest is dropped when one is full.
 */
const solvedPrograms = new WeakMap<
  LinearSolver,
  { size: number; programs: Map<string, { size: number; solution: LinearSolution | null }> }
>();

/** A program's verified solution, solving it only if this solver has not already. */
function solveOnce(
  solver: LinearSolver,
  model: { constraints: object; variables: object },
  run: () => LinearSolution | null,
) {
  let solved = solvedPrograms.get(solver);
  if (!solved) solvedPrograms.set(solver, (solved = { size: 0, programs: new Map() }));
  const text = JSON.stringify([model.constraints, model.variables]);
  const key = fingerprint(text);
  const known = solved.programs.get(key);
  if (known) {
    // Kept as the most recent.
    solved.programs.delete(key);
    solved.programs.set(key, known);
    return known.solution;
  }
  const solution = run();
  solved.programs.set(key, { size: text.length, solution });
  solved.size += text.length;
  for (const [oldest, entry] of solved.programs) {
    if (solved.size <= SOLVED_BUDGET || oldest === key) break;
    solved.programs.delete(oldest);
    solved.size -= entry.size;
  }
  return solution;
}

/** A program's solution if this solver has already solved it, without solving it. */
function cachedSolution(solver: LinearSolver, model: { constraints: object; variables: object }) {
  return (
    solvedPrograms
      .get(solver)
      ?.programs.get(fingerprint(JSON.stringify([model.constraints, model.variables])))?.solution ??
    undefined
  );
}

/** How many forces each solver remembers from its full solves before starting over. */
const REMEMBERED_FORCES = 2_000_000;
/**
 * The forces of each solver's latest full solves, by the joint and point they act at (the brick
 * IDs either side and the point in studs), for quick checks to start from.
 */
const rememberedForces = new WeakMap<LinearSolver, Map<string, number>>();

/**
 * The latest assessment of each bricks array, for the options it ran with. Like validations,
 * assemblies and physical data are treated as immutable.
 */
const assessments = new WeakMap<
  readonly Brick[],
  {
    buildArea: number | undefined;
    data: PhysicalData | undefined;
    estimateMissingMasses: boolean | undefined;
    useCatalogMasses: boolean | undefined;
    useDefaultStudConnection: boolean | undefined;
    fullCheck: boolean | undefined;
    quick: boolean | undefined;
    /** The solver's piece limit when it was assessed: a capped answer holds only for that. */
    maxPieces: number;
    report: PhysicalAssessment;
  }
>();

export function assessPhysicalFeasibility(
  assembly: Assembly,
  options: PhysicalOptions = {},
): PhysicalAssessment {
  return structuredClone(sharedPhysicalAssessment(assembly, options));
}

/**
 * Records an assessment made elsewhere, such as in a worker, as this assembly's under these
 * options, so the next check of the same assembly, including an edit policy's, uses it as is.
 * The report must come from assessing this very assembly with these options.
 */
export function primePhysicalAssessment(
  assembly: Assembly,
  options: PhysicalOptions,
  report: PhysicalAssessment,
): void {
  if (report.status === 'invalid-geometry') return;
  assessments.set(assembly.bricks, {
    buildArea: assembly.buildArea,
    data: options.data,
    estimateMissingMasses: options.estimateMissingMasses,
    useCatalogMasses: options.useCatalogMasses,
    useDefaultStudConnection: options.useDefaultStudConnection,
    fullCheck: options.fullCheck,
    quick: options.quick,
    maxPieces: getPhysicsLimits().maxPieces,
    report,
  });
}

/**
 * assessPhysicalFeasibility without the copy: the report is shared by everyone who asks for
 * the same assembly and options, so it must not be changed.
 */
export function sharedPhysicalAssessment(
  assembly: Assembly,
  options: PhysicalOptions = {},
): PhysicalAssessment {
  const cached = assessments.get(assembly.bricks);
  if (
    cached &&
    cached.buildArea === assembly.buildArea &&
    cached.data === options.data &&
    cached.estimateMissingMasses === options.estimateMissingMasses &&
    cached.useCatalogMasses === options.useCatalogMasses &&
    cached.useDefaultStudConnection === options.useDefaultStudConnection &&
    cached.fullCheck === options.fullCheck &&
    cached.quick === options.quick &&
    cached.maxPieces === getPhysicsLimits().maxPieces
  )
    return cached.report;
  const report = computePhysicalAssessment(assembly, options);
  // Registering a part can make invalid geometry valid, so only valid builds are kept.
  if (report.status !== 'invalid-geometry')
    assessments.set(assembly.bricks, {
      buildArea: assembly.buildArea,
      data: options.data,
      estimateMissingMasses: options.estimateMissingMasses,
      useCatalogMasses: options.useCatalogMasses,
      useDefaultStudConnection: options.useDefaultStudConnection,
      fullCheck: options.fullCheck,
      quick: options.quick,
      maxPieces: getPhysicsLimits().maxPieces,
      report,
    });
  return report;
}

function computePhysicalAssessment(
  assembly: Assembly,
  options: PhysicalOptions,
): PhysicalAssessment {
  const data = importPhysicalData(options.data ?? { version: 1, parts: {} });
  const hasRuntimeParts = assembly.bricks.some((brick) => isRuntimePart(brick.partId));
  const report: PhysicalAssessment = {
    status: assembly.bricks.length ? 'unknown' : 'empty',
    connectionModel: hasRuntimeParts ? 'unknown' : 'curated',
    gravity: 'not-assessed',
    connectionStrength: 'unknown',
    connectionBasis: 'none',
    studTensionLimitNewtons: null,
    clipTorqueLimitNewtonMillimeters: null,
    groundedGroups: [],
    margins: {
      tiltDegrees: null,
      peakStudTensionNewtons: null,
      studUtilization: null,
      marginal: false,
    },
    overloadedConnections: [],
    massBasis: 'missing',
    totalMassGrams: null,
    centerOfMassStuds: null,
    missingMassPartIds: [],
    masses: [],
    minimumStudTensionNewtons: null,
    connections: [],
    assemblyOrder: [],
    assumptions: [...ASSUMPTIONS],
    reasons: hasRuntimeParts
      ? ['Runtime part contacts use bounding envelopes; connector fit is unknown.']
      : [],
  };
  const geometry = validateAssembly(assembly);
  if (geometry.length) {
    report.status = 'invalid-geometry';
    report.reasons.push('Resolve geometry issues before physical assessment.');
    return report;
  }
  if (!assembly.bricks.length) return report;
  for (const brick of assembly.bricks) {
    const mass =
      data.parts[brick.partId] ??
      (options.useCatalogMasses !== false ? CATALOG_PART_MASSES[brick.partId] : undefined) ??
      (options.estimateMissingMasses ? estimatedMass(brick) : null);
    if (mass) report.masses.push({ brickId: brick.id, partId: brick.partId, mass });
    else report.missingMassPartIds.push(brick.partId);
  }
  report.missingMassPartIds = [...new Set(report.missingMassPartIds)];
  if (report.missingMassPartIds.length) {
    report.reasons.push('Part masses are missing; gravity and total weight are unknown.');
    return report;
  }
  const kinds = new Set(report.masses.map(({ mass }) => mass.kind));
  report.massBasis = kinds.size > 1 ? 'mixed' : report.masses[0].mass.kind;
  const bodies = assembly.bricks.map((brick, index) => {
    const mass = report.masses[index].mass;
    return {
      brick,
      mass,
      center: worldCenter(brick, mass),
      weight: (mass.massGrams * GRAVITY) / 1000,
    };
  });
  report.totalMassGrams = bodies.reduce((sum, body) => sum + body.mass.massGrams, 0);
  report.centerOfMassStuds = {
    x:
      bodies.reduce((sum, body) => sum + body.center.x * body.mass.massGrams, 0) /
      report.totalMassGrams,
    z:
      bodies.reduce((sum, body) => sum + body.center.z * body.mass.massGrams, 0) /
      report.totalMassGrams,
  };
  report.assemblyOrder = [...bodies]
    .sort((first, second) => first.brick.y - second.brick.y)
    .map(({ brick }) => brick.id);
  // Upright pieces standing on studs are the solver's rigid bodies. A piece mounted on side
  // studs is clamped to its hosts, and a pane or door hangs inside its frame, so their weight
  // and leverage are carried by those hosts, shared equally between several.
  const carriers = getMountHosts(assembly.bricks);
  const framesByPart = new Map<string, Brick[]>();
  for (const brick of assembly.bricks) {
    const frames = framesByPart.get(brick.partId);
    if (frames) frames.push(brick);
    else framesByPart.set(brick.partId, [brick]);
  }
  for (const brick of assembly.bricks) {
    const framePartId = INSERT_FRAME_PARTS[brick.partId];
    if (!framePartId || brick.facing) continue;
    const frames = (framesByPart.get(framePartId) ?? []).filter((frame) =>
      isMatchingInsertFrame(brick, frame),
    );
    if (frames.length)
      carriers.set(
        brick.id,
        frames.map((frame) => frame.id),
      );
  }
  const solids = bodies.filter(({ brick }) => !carriers.has(brick.id));
  const solidIndex = new Map(solids.map((body, index) => [body.brick.id, index]));
  const loads = solids.map((body) => ({
    weight: body.weight,
    momentX: body.weight * body.center.x,
    momentZ: body.weight * body.center.z,
  }));
  const carryingSolids = (id: string, seen = new Set<string>()): Map<number, number> => {
    const shares = new Map<number, number>();
    if (seen.has(id)) return shares;
    seen.add(id);
    const direct = carriers.get(id) ?? [];
    for (const host of direct) {
      const share = 1 / direct.length;
      const index = solidIndex.get(host);
      if (index !== undefined) shares.set(index, (shares.get(index) ?? 0) + share);
      else
        for (const [nested, part] of carryingSolids(host, seen))
          shares.set(nested, (shares.get(nested) ?? 0) + share * part);
    }
    return shares;
  };
  for (const body of bodies) {
    if (solidIndex.has(body.brick.id)) continue;
    const shares = carryingSolids(body.brick.id);
    if (!shares.size) {
      report.reasons.push(
        `Piece ${body.brick.id} has no upright host to carry it; gravity remains unknown.`,
      );
      return report;
    }
    for (const [index, share] of shares) {
      loads[index].weight += body.weight * share;
      loads[index].momentX += body.weight * share * body.center.x;
      loads[index].momentZ += body.weight * share * body.center.z;
    }
  }
  const hangs = hangingJoints(bodies, carriers);
  const contacts: {
    lower: number | null;
    upper: number;
    corners: { x: number; z: number }[];
    studs: { x: number; z: number }[];
    /** A rigid clamp between two hosts through a piece they both hold, not a stud joint. */
    weld?: true;
  }[] = [];
  const bearings = solids.map(({ brick }) => ({
    top: bearingRectangles(brick, 'top'),
    bottom: bearingRectangles(brick, 'bottom'),
  }));
  // Pieces by the height of their tops and the one-stud cells they cover, so each piece looks
  // for supports only among those just under it.
  const cells = (brick: Brick) => {
    const size = footprint(brick);
    const keys: string[] = [];
    for (let x = Math.floor(brick.x); x < brick.x + size.width; x++)
      for (let z = Math.floor(brick.z); z < brick.z + size.depth; z++) keys.push(`${x}:${z}`);
    return keys;
  };
  const byTop = new Map<string, number[]>();
  for (const [index, { brick }] of solids.entries()) {
    const top = brick.y + footprint(brick).height;
    for (const cell of cells(brick)) {
      const key = `${top}:${cell}`;
      const pieces = byTop.get(key);
      if (pieces) pieces.push(index);
      else byTop.set(key, [index]);
    }
  }
  for (const [upper, { brick }] of solids.entries()) {
    const receivers = new Set(
      getConnectionSites(brick, 'bottom').map((site) => `${site.x}:${site.z}`),
    );
    const supports =
      brick.y === 0
        ? [null]
        : [...new Set(cells(brick).flatMap((cell) => byTop.get(`${brick.y}:${cell}`) ?? []))].sort(
            (first, second) => first - second,
          );
    for (const lower of supports) {
      // Whatever a piece on the floor leans on, the floor catches, so it bears on its body.
      const below = lower === null ? [floorRectangle(brick)] : bearings[lower].top;
      const above = lower === null ? [floorRectangle(brick)] : bearings[upper].bottom;
      const corners = below.flatMap((first) =>
        above.flatMap((second) => {
          const left = Math.max(first.left, second.left);
          const right = Math.min(first.right, second.right);
          const near = Math.max(first.near, second.near);
          const far = Math.min(first.far, second.far);
          if (left >= right - EPSILON || near >= far - EPSILON) return [];
          return [
            { x: left, z: near },
            { x: right, z: near },
            { x: right, z: far },
            { x: left, z: far },
          ];
        }),
      );
      const studs =
        lower === null
          ? []
          : getConnectionSites(solids[lower].brick, 'top').filter((site) =>
              receivers.has(`${site.x}:${site.z}`),
            );
      if (!corners.length && !studs.length) continue;
      contacts.push({ lower, upper, corners, studs });
    }
  }
  // A piece held by several hosts, like a bar between two clips, clamps them together: it can
  // pass any push, pull or turn between them, without loading any stud.
  const welded = new Set<string>();
  for (const body of bodies) {
    if (solidIndex.has(body.brick.id)) continue;
    const [first, ...others] = [...carryingSolids(body.brick.id).keys()].sort((a, b) => a - b);
    for (const other of others) {
      const pair = `${first}:${other}`;
      if (welded.has(pair)) continue;
      welded.add(pair);
      const corners = [first, other].flatMap((index) => {
        const { left, right, near, far } = floorRectangle(solids[index].brick);
        return [
          { x: left, z: near },
          { x: right, z: near },
          { x: right, z: far },
          { x: left, z: far },
        ];
      });
      contacts.push({ lower: first, upper: other, corners, studs: [], weld: true });
    }
  }
  // Pieces joined through studs, or carried by a host, stand or fall together.
  const parent = solids.map((_, index) => index);
  const find = (index: number): number =>
    parent[index] === index ? index : (parent[index] = find(parent[index]));
  for (const contact of contacts)
    if (contact.lower !== null) parent[find(contact.upper)] = find(contact.lower);
  const groups = new Map<
    number,
    { pieces: number; weight: number; x: number; y: number; z: number; floor: Point[] }
  >();
  const group = (root: number) => {
    let entry = groups.get(root);
    if (!entry) groups.set(root, (entry = { pieces: 0, weight: 0, x: 0, y: 0, z: 0, floor: [] }));
    return entry;
  };
  for (const body of bodies) {
    const index = solidIndex.get(body.brick.id) ?? [...carryingSolids(body.brick.id).keys()][0];
    const entry = group(find(index));
    const height = body.brick.y + footprint(body.brick).height / 2;
    entry.pieces += 1;
    entry.weight += body.weight;
    entry.x += body.weight * body.center.x;
    entry.y += body.weight * height;
    entry.z += body.weight * body.center.z;
  }
  for (const contact of contacts)
    if (contact.lower === null) group(find(contact.upper)).floor.push(...contact.corners);
  report.groundedGroups = [...groups.values()]
    .filter((entry) => entry.floor.length)
    .map((entry) => {
      const center = {
        x: entry.x / entry.weight,
        y: entry.y / entry.weight,
        z: entry.z / entry.weight,
      };
      const support = convexHull(entry.floor);
      const margin = hullMargin(support, center);
      return {
        pieceCount: entry.pieces,
        centerOfMass: center,
        support,
        tips: !inside(support, center),
        marginStuds: margin,
        // Over the edge nearest the center of mass, raised by its height above the floor.
        tiltDegrees:
          (Math.atan2(margin, Math.max(center.y, EPSILON) / PLATES_PER_STUD) * 180) / Math.PI,
      };
    });
  if (report.groundedGroups.length) {
    report.margins.tiltDegrees = Math.min(
      ...report.groundedGroups.map((group) => group.tiltDegrees),
    );
    report.margins.marginal = report.margins.tiltDegrees < MARGINAL_TILT_DEGREES;
  }
  const studConnection =
    data.studConnection ??
    (options.useDefaultStudConnection !== false ? DEFAULT_STUD_CONNECTION : undefined);
  report.connectionBasis = data.studConnection ? 'supplied' : studConnection ? 'default' : 'none';
  report.studTensionLimitNewtons = studConnection
    ? studConnection.maxTensionPerStudNewtons / studConnection.safetyFactor
    : null;
  const clipConnection =
    data.clipConnection ??
    (options.useDefaultStudConnection !== false ? DEFAULT_CLIP_CONNECTION : undefined);
  report.clipTorqueLimitNewtonMillimeters = clipConnection
    ? clipConnection.maxTorqueNewtonMillimeters / clipConnection.safetyFactor
    : null;
  // The floor can only push, so a group whose center of mass falls outside everything it
  // stands on cannot balance, whatever holds it together; no solve is needed to say so.
  if (report.groundedGroups.some((group) => group.tips)) {
    report.gravity = 'unstable';
    report.status = 'infeasible';
    report.reasons.push(
      'No static gravity equilibrium, even with unlimited internal stud tension. The build or a disconnected component tips under this mass model.',
    );
    return report;
  }
  // A piece on the floor bears on its whole footprint, so whatever stands on it and on nothing
  // else hands it exactly that load's weight and moment, however the load is held together. Each
  // such load is solved on its own with the piece held still, and its weight is added to the
  // piece; a load standing on several floor pieces is solved together with them.
  const onFloor = solids.map(({ brick }) => brick.y === 0);
  const root = solids.map((_, index) => index);
  const findRoot = (index: number): number =>
    root[index] === index ? index : (root[index] = findRoot(root[index]));
  const join = (first: number, second: number) => {
    root[findRoot(first)] = findRoot(second);
  };
  for (const contact of contacts)
    if (contact.lower !== null && !onFloor[contact.lower] && !onFloor[contact.upper])
      join(contact.lower, contact.upper);
  const cluster = solids.map((_, index) => findRoot(index));
  const standsOn = new Map<number, Set<number>>();
  for (const contact of contacts) {
    if (contact.lower === null || onFloor[contact.lower] === onFloor[contact.upper]) continue;
    const [floor, above] = onFloor[contact.lower]
      ? [contact.lower, contact.upper]
      : [contact.upper, contact.lower];
    const floors = standsOn.get(cluster[above]) ?? new Set<number>();
    standsOn.set(cluster[above], floors.add(floor));
  }
  /** The floor piece holding each load that stands on just one, by the load's cluster. */
  const heldBy = new Map<number, number>();
  for (const [key, floors] of standsOn)
    if (floors.size === 1) heldBy.set(key, [...floors][0]);
    else for (const floor of floors) join(floor, key);
  for (const contact of contacts)
    if (contact.lower !== null && onFloor[contact.lower] && onFloor[contact.upper])
      join(contact.lower, contact.upper);
  const solveLoads = loads.map((load) => ({ ...load }));
  for (const [index, load] of loads.entries()) {
    const floor = onFloor[index] ? undefined : heldBy.get(cluster[index]);
    if (floor === undefined) continue;
    solveLoads[floor].weight += load.weight;
    solveLoads[floor].momentX += load.momentX;
    solveLoads[floor].momentZ += load.momentZ;
  }
  const blocks = new Map<number, { solids: number[]; contacts: number[]; pieces: number }>();
  const blockOf = (index: number) => {
    const key = findRoot(index);
    let entry = blocks.get(key);
    if (!entry) blocks.set(key, (entry = { solids: [], contacts: [], pieces: 0 }));
    return entry;
  };
  for (const index of solids.keys()) blockOf(index).solids.push(index);
  for (const body of bodies)
    blockOf(solidIndex.get(body.brick.id) ?? [...carryingSolids(body.brick.id).keys()][0]).pieces +=
      1;
  for (const [index, contact] of contacts.entries()) {
    const { lower, upper } = contact;
    // A load held by one floor piece takes its contacts with that piece into its own solve.
    const owner =
      lower === null || findRoot(lower) === findRoot(upper) || onFloor[lower] ? upper : lower;
    blockOf(owner).contacts.push(index);
  }
  // Tipping is settled for builds of any size; each solve past it grows quickly with its size.
  const limits = getPhysicsLimits();
  const largest = Math.max(...[...blocks.values()].map((block) => block.pieces));
  if (largest > limits.maxPieces && !options.fullCheck) {
    report.reasons.push(
      `No group tips. Beyond that, static analysis is limited to ${limits.maxPieces} pieces solved together unless a full check is asked for; stud tension and strength were not assessed.`,
    );
    return report;
  }
  // Unlimited forces anywhere in a contact add up to the same totals and moments as forces at
  // the corners of its convex hull, so only those corners need a variable. A per-stud limit
  // caps each stud separately, so that check gives every stud its own.
  const pushes = contacts.map((contact) => convexHull(contact.corners));
  // A weld pulls anywhere across it; a stud joint only at its studs.
  const hullPulls = contacts.map((contact) =>
    convexHull(contact.weld ? contact.corners : contact.studs),
  );
  const studPulls = contacts.map((contact) =>
    contact.weld ? convexHull(contact.corners) : contact.studs,
  );
  const pulls = studConnection ? studPulls : hullPulls;
  if (
    !options.fullCheck &&
    [...blocks.values()].some(
      (block) =>
        block.contacts.reduce((sum, index) => sum + pushes[index].length + pulls[index].length, 0) >
        limits.maxContactVariables,
    )
  ) {
    report.reasons.push(
      'Contact complexity exceeds the static analysis limit; no result is assumed.',
    );
    return report;
  }
  // Small loads are solved together: one call costs more than their solve, and a program that
  // combines them is still cheap to solve again when one of them changes.
  const small = { solids: [] as number[], contacts: [] as number[], pieces: 0 };
  for (const [key, block] of blocks)
    if (block.pieces <= SMALL_BLOCK_PIECES) {
      small.solids.push(...block.solids);
      small.contacts.push(...block.contacts);
      small.pieces += block.pieces;
      blocks.delete(key);
    }
  if (small.solids.length) {
    small.solids.sort((first, second) => first - second);
    small.contacts.sort((first, second) => first - second);
    blocks.set(-1, small);
  }
  /** Each contact by the bricks either side, for forces remembered from one build to the next. */
  const joints = contacts.map(
    (contact) =>
      `${contact.lower === null ? 'floor' : solids[contact.lower].brick.id}>${solids[contact.upper].brick.id}${contact.weld ? ':weld' : ''}`,
  );
  type Block = typeof blocks extends Map<number, infer Entry> ? Entry : never;
  type Model = ReturnType<typeof buildModel>;
  /** One block's linear program, its pieces and contacts numbered within it. */
  const buildModel = (block: Block, sitePulls: typeof studPulls, limit?: number) => {
    const model = {
      optimize: 'tension',
      opType: 'min' as const,
      constraints: {} as Record<string, { equal?: number; max?: number }>,
      variables: {} as Record<string, Record<string, number>>,
      forces: [] as { name: string; contact: number; tension: boolean; key: string }[],
    };
    const local = new Map(block.solids.map((index, position) => [index, position]));
    for (const [position, index] of block.solids.entries()) {
      const load = solveLoads[index];
      model.constraints[`force${position}`] = { equal: load.weight };
      model.constraints[`momentX${position}`] = { equal: load.momentX };
      model.constraints[`momentZ${position}`] = { equal: load.momentZ };
    }
    for (const [position, contactIndex] of block.contacts.entries()) {
      const contact = contacts[contactIndex];
      const upper = local.get(contact.upper);
      const lower = contact.lower === null ? undefined : local.get(contact.lower);
      for (const [tension, points] of [
        [false, pushes[contactIndex]],
        [true, sitePulls[contactIndex]],
      ] as const) {
        for (const [siteIndex, site] of points.entries()) {
          const name = `${tension ? 'pull' : 'push'}${position}_${siteIndex}`;
          const sign = tension ? -1 : 1;
          // A weld's pull is the clamp holding, not stud tension: free, and never capped.
          const studTension = tension && !contact.weld;
          const coefficients: Record<string, number> = { tension: studTension ? 1 : 0 };
          // A floor piece held still has no balance of its own here.
          for (const [side, direction] of [
            [upper, sign],
            [lower, -sign],
          ] as const) {
            if (side === undefined) continue;
            coefficients[`force${side}`] = direction;
            coefficients[`momentX${side}`] = direction * site.x;
            coefficients[`momentZ${side}`] = direction * site.z;
          }
          if (studTension && limit !== undefined) {
            model.constraints[name] = { max: limit };
            coefficients[name] = 1;
          }
          model.variables[name] = coefficients;
          model.forces.push({
            name,
            contact: contactIndex,
            tension: studTension,
            key: `${joints[contactIndex]}:${tension ? 'pull' : 'push'}:${site.x}:${site.z}`,
          });
        }
      }
    }
    return model;
  };
  /**
   * A block's program with every stud's pull held under one shared ceiling, made as low as a
   * balance allows: its result is the least tension the most-loaded stud can get away with.
   * Under a cap the ceiling may not pass it, so the program has no answer when the studs cannot
   * hold.
   */
  const leastPeakModel = (block: Block, cap?: number) => {
    const model = buildModel(block, studPulls, 0);
    model.optimize = 'peak';
    const ceiling: Record<string, number> = { peak: 1 };
    for (const force of model.forces)
      if (force.tension) {
        model.constraints[force.name] = { max: 0 };
        ceiling[force.name] = -1;
      }
    // The cap is a row of its own: the built-in simplex ignores bounds on the objective's row.
    if (cap !== undefined) {
      model.constraints.peakCap = { max: cap };
      ceiling.peakCap = 1;
    }
    model.variables.peak = ceiling;
    return model;
  };
  /** Whether values meet every constraint of a model, within the solver's tolerance. */
  const satisfies = (model: Model, value: (variable: string) => number) => {
    const totals = new Map<string, number>();
    for (const [variable, coefficients] of Object.entries(model.variables)) {
      const amount = value(variable);
      if (amount < -TOLERANCE || !Number.isFinite(amount)) return false;
      if (!amount) continue;
      for (const [name, coefficient] of Object.entries(coefficients))
        totals.set(name, (totals.get(name) ?? 0) + amount * coefficient);
    }
    for (const [name, bounds] of Object.entries(model.constraints)) {
      const total = totals.get(name) ?? 0;
      const expected = bounds.equal ?? bounds.max!;
      const tolerance = 1e-7 * Math.max(Math.abs(expected), 0.001);
      if (
        !Number.isFinite(total) ||
        (bounds.equal !== undefined
          ? Math.abs(total - expected) > tolerance
          : total > expected + tolerance)
      )
        return false;
    }
    return true;
  };
  const verifiedSolve = (model: Model) => {
    try {
      const result = linearSolver({
        optimize: model.optimize,
        opType: model.opType,
        constraints: model.constraints,
        variables: model.variables,
      });
      if (typeof result.feasible !== 'boolean') return null;
      if (!result.feasible) return result;
      if (!result.bounded || !Number.isFinite(result.result)) return null;
      return satisfies(model, (variable) => Number(result[variable] ?? 0)) ? result : null;
    } catch {
      return null;
    }
  };
  const solve = (model: Model) => solveOnce(linearSolver, model, () => verifiedSolve(model));
  const remembered = rememberedForces.get(linearSolver) ?? new Map<string, number>();
  rememberedForces.set(linearSolver, remembered);
  /**
   * A balance found by solving again only around what changed: the forces last solved for are
   * kept wherever they still balance, and the pieces they no longer balance, with a chain of
   * supports from each down to the ground (for weight added or taken away must reach it), are
   * solved again with everything around them held as it was, over a wider area each time. Null
   * when no balance turns up before the area grows to half the block.
   */
  const repair = (block: Block, model: Model): LinearSolution | null => {
    const values = new Map<string, number>();
    let known = 0;
    for (const force of model.forces) {
      const value = remembered.get(force.key);
      if (value === undefined) continue;
      known += 1;
      const cap = model.constraints[force.name]?.max ?? Infinity;
      if (value > 0) values.set(force.name, Math.min(value, cap));
    }
    if (!known) return null;
    const value = (variable: string) => values.get(variable) ?? 0;
    const local = new Map(block.solids.map((index, position) => [index, position]));
    // Each piece's contacts, the pieces under it, and whether it bears on something held still.
    const touching = block.solids.map((): number[] => []);
    const below = block.solids.map((): number[] => []);
    const grounded = block.solids.map(() => false);
    for (const [position, contactIndex] of block.contacts.entries()) {
      const contact = contacts[contactIndex];
      const upper = local.get(contact.upper);
      const lower = contact.lower === null ? undefined : local.get(contact.lower);
      for (const side of [upper, lower]) if (side !== undefined) touching[side].push(position);
      if (upper === undefined || lower === undefined) grounded[(upper ?? lower)!] = true;
      else below[upper].push(lower);
    }
    const ends = block.contacts.map((contactIndex) => {
      const contact = contacts[contactIndex];
      return [
        local.get(contact.upper),
        contact.lower === null ? undefined : local.get(contact.lower),
      ];
    });
    const variablesOf = block.contacts.map((): string[] => []);
    const position = new Map(block.contacts.map((contactIndex, index) => [contactIndex, index]));
    for (const force of model.forces) variablesOf[position.get(force.contact)!].push(force.name);
    // The pieces the remembered forces no longer balance.
    const totals = new Map<string, number>();
    for (const [variable, amount] of values)
      for (const [name, coefficient] of Object.entries(model.variables[variable]))
        totals.set(name, (totals.get(name) ?? 0) + amount * coefficient);
    const unbalanced = new Set<number>();
    for (const [index] of block.solids.entries())
      for (const row of [`force${index}`, `momentX${index}`, `momentZ${index}`]) {
        const expected = model.constraints[row].equal!;
        if (
          Math.abs((totals.get(row) ?? 0) - expected) >
          1e-7 * Math.max(Math.abs(expected), 0.001)
        )
          unbalanced.add(index);
      }
    const finish = (): LinearSolution => {
      const solution: LinearSolution = { feasible: true, bounded: true, result: 0 };
      for (const [variable, amount] of values) {
        solution[variable] = amount;
        solution.result += amount * (model.variables[variable].tension ?? 0);
      }
      return solution;
    };
    if (!unbalanced.size) return satisfies(model, value) ? finish() : null;
    const area = new Set(unbalanced);
    for (const start of unbalanced) {
      // The shortest chain of supports down to something held still.
      const from = new Map<number, number>([[start, start]]);
      const queue = [start];
      let reached: number | undefined;
      while (queue.length && reached === undefined) {
        const piece = queue.shift()!;
        if (grounded[piece]) reached = piece;
        else
          for (const next of below[piece])
            if (!from.has(next)) {
              from.set(next, piece);
              queue.push(next);
            }
      }
      for (let piece = reached; piece !== undefined && piece !== start; piece = from.get(piece))
        area.add(piece);
    }
    for (let hops = 1; area.size * 2 <= block.solids.length; hops *= 2) {
      for (let step = 0; step < hops; step++)
        for (const piece of [...area])
          for (const contact of touching[piece])
            for (const side of ends[contact]) if (side !== undefined) area.add(side);
      if (area.size * 2 > block.solids.length) return null;
      // Contacts wholly inside the area are solved again; those reaching out are held.
      const free = new Set<string>();
      for (const [index, [upper, lower]] of ends.entries())
        if ((upper === undefined || area.has(upper)) && (lower === undefined || area.has(lower)))
          for (const variable of variablesOf[index]) free.add(variable);
      const held = new Map<string, number>();
      for (const [variable, amount] of values)
        if (!free.has(variable))
          for (const [name, coefficient] of Object.entries(model.variables[variable]))
            held.set(name, (held.get(name) ?? 0) + amount * coefficient);
      const constraints: Record<string, { equal?: number; max?: number }> = {};
      for (const piece of area)
        for (const row of [`force${piece}`, `momentX${piece}`, `momentZ${piece}`])
          constraints[row] = { equal: model.constraints[row].equal! - (held.get(row) ?? 0) };
      const variables: Record<string, Record<string, number>> = {};
      for (const variable of free) {
        const coefficients: Record<string, number> = {};
        for (const [name, coefficient] of Object.entries(model.variables[variable]))
          if (name === 'tension' || constraints[name] || model.constraints[name]?.max !== undefined)
            coefficients[name] = coefficient;
        if (model.constraints[variable]) constraints[variable] = model.constraints[variable];
        variables[variable] = coefficients;
      }
      let result: LinearSolution;
      try {
        result = linearSolver({ optimize: 'tension', opType: 'min', constraints, variables });
      } catch {
        return null;
      }
      if (result.feasible !== true || result.bounded === false) continue;
      for (const variable of free) {
        const amount = Number(result[variable] ?? 0);
        if (amount > 0) values.set(variable, amount);
        else values.delete(variable);
      }
      if (satisfies(model, value)) return finish();
      return null;
    }
    return null;
  };
  let quickly = false;
  const results: {
    block: Block;
    unlimited: Model;
    solution: LinearSolution;
    selected: { model: Model; solution: LinearSolution };
    /** The least tension its most-loaded stud needs, when solved for. */
    peak?: number;
    quick?: true;
  }[] = [];
  for (const block of blocks.values()) {
    if (options.quick) {
      // With a stud limit the balance must keep every stud within it, so each stud is a variable.
      const model = studConnection
        ? buildModel(block, studPulls, report.studTensionLimitNewtons!)
        : buildModel(block, hullPulls);
      const solution = cachedSolution(linearSolver, model) ?? repair(block, model);
      if (solution?.feasible) {
        quickly = true;
        results.push({
          block,
          unlimited: model,
          solution,
          selected: { model, solution },
          quick: true,
        });
        continue;
      }
    }
    const unlimited = buildModel(block, hullPulls);
    const solution = solve(unlimited);
    if (!solution) {
      report.reasons.push(
        'The static solver did not return a numerically verified result. Physical feasibility remains unknown.',
      );
      return report;
    }
    if (!solution.feasible) {
      report.gravity = 'unstable';
      report.status = 'infeasible';
      report.reasons.push(
        'No static gravity equilibrium, even with unlimited internal stud tension. The build or a disconnected component tips under this mass model.',
      );
      return report;
    }
    results.push({ block, unlimited, solution, selected: { model: unlimited, solution } });
  }
  report.minimumStudTensionNewtons = results.reduce(
    (sum, { solution }) => sum + Math.max(0, Number(solution.result)),
    0,
  );
  report.gravity = report.minimumStudTensionNewtons > TOLERANCE ? 'requires-clutch' : 'balanced';
  if (studConnection) {
    const limit = report.studTensionLimitNewtons!;
    const tolerance = limit * 1e-9;
    /** Each overloaded block's joints and the tension its least-tension balance puts on them. */
    const strained: { contact: (typeof contacts)[number]; total: number; peak: number }[] = [];
    for (const result of results) {
      // Hull corners are real studs, so when the unlimited solution already keeps every one of
      // them within the limit it is a capped solution too; only otherwise is each stud solved.
      const withinLimit = result.unlimited.forces.every(
        (force) => !force.tension || Number(result.solution[force.name] ?? 0) <= limit * (1 + 1e-9),
      );
      if (withinLimit) continue;
      // Within the limit, the balance kept is the one easiest on its most-loaded stud.
      const capped = leastPeakModel(result.block, limit);
      const limited = solve(capped);
      if (!limited) {
        report.reasons.push('The connection limits could not be assessed reliably.');
        return report;
      }
      if (limited.feasible) {
        result.selected = { model: capped, solution: limited };
        result.peak = Number(limited.result);
        continue;
      }
      for (const contactIndex of result.block.contacts) {
        const values = result.unlimited.forces
          .filter((force) => force.contact === contactIndex && force.tension)
          .map((force) => Math.max(0, Number(result.solution[force.name] ?? 0)));
        strained.push({
          contact: contacts[contactIndex],
          total: values.reduce((sum, value) => sum + value, 0),
          peak: Math.max(0, ...values),
        });
      }
    }
    report.connectionStrength = strained.length
      ? 'exceeds-supplied-limit'
      : 'within-supplied-limit';
    if (strained.length) {
      // The joints whose share of the least-tension balance is more than their studs can hold,
      // or failing that, those pulling hardest on any one stud.
      const beyond = strained.filter(
        ({ contact, total }) => total > limit * contact.studs.length + tolerance,
      );
      report.overloadedConnections = (
        beyond.length ? beyond : strained.filter(({ peak }) => peak > limit + tolerance)
      )
        .filter(({ contact }) => contact.lower !== null)
        .sort((first, second) => second.total - first.total)
        .map(({ contact, total }) => ({
          kind: 'stud' as const,
          lowerId: solids[contact.lower!].brick.id,
          upperId: solids[contact.upper].brick.id,
          studCount: contact.studs.length,
          tensionNewtons: total,
        }));
      report.status = 'infeasible';
      report.reasons.push(
        report.connectionBasis === 'default'
          ? 'No equilibrium within the default per-stud tension limit: an overhang or hanging load would pull its studs apart.'
          : 'No equilibrium within the supplied per-stud tension limit and safety factor.',
      );
    }
  }
  // Pieces on side studs and clips, each joint checked on its own.
  let hangPeak = 0;
  const hanging: PhysicalAssessment['overloadedConnections'] = [];
  for (const joint of hangs) {
    if (joint.kind === 'side-stud') {
      const limit = report.studTensionLimitNewtons;
      if (limit === null) continue;
      const tension = Math.max(0, joint.turn) / joint.leverSum;
      hangPeak = Math.max(hangPeak, tension);
      if (tension > limit * (1 + 1e-9))
        hanging.push({
          kind: 'side-stud',
          lowerId: joint.host,
          upperId: joint.piece,
          studCount: joint.studs,
          tensionNewtons: tension * joint.studs,
        });
    } else {
      const limit = report.clipTorqueLimitNewtonMillimeters;
      const torque = Math.abs(joint.turn);
      if (limit !== null && torque > limit * joint.grips * (1 + 1e-9))
        hanging.push({
          kind: 'clip',
          lowerId: joint.host,
          upperId: joint.piece,
          studCount: 0,
          tensionNewtons: 0,
          torqueNewtonMillimeters: torque,
        });
    }
  }
  if (hanging.length) {
    report.overloadedConnections.push(...hanging);
    report.connectionStrength = 'exceeds-supplied-limit';
    report.status = 'infeasible';
    report.reasons.push(
      hanging.some((joint) => joint.kind === 'side-stud')
        ? 'A piece on side studs would pull them out of its host: what it carries reaches too far out for them.'
        : 'A clip would turn on its bar: what it holds sits too far off the bar.',
    );
  } else if (
    report.connectionStrength === 'unknown' &&
    report.clipTorqueLimitNewtonMillimeters !== null &&
    hangs.some((joint) => joint.kind === 'clip')
  )
    report.connectionStrength = 'within-supplied-limit';
  // The most-loaded stud. Pulls sit on real studs, so the largest pull in each balance found is
  // tension enough for that stud; only when that comes near the limit is the least that stud can
  // get away with solved for, with every pull held under one shared ceiling made as low as a
  // balance allows.
  let peak = hangPeak;
  for (const result of results) {
    const { model, solution } = result.selected;
    let found = result.peak ?? 0;
    if (result.peak === undefined)
      for (const force of model.forces)
        if (force.tension) found = Math.max(found, Number(solution[force.name] ?? 0));
    const limit = report.studTensionLimitNewtons;
    if (
      result.peak === undefined &&
      limit !== null &&
      found > limit * MARGINAL_STUD_UTILIZATION &&
      !result.quick &&
      report.status !== 'infeasible'
    ) {
      const lowest = solve(leastPeakModel(result.block));
      if (lowest?.feasible) found = Math.min(found, Number(lowest.result));
    }
    peak = Math.max(peak, found);
  }
  report.margins.peakStudTensionNewtons = peak;
  if (report.studTensionLimitNewtons !== null) {
    report.margins.studUtilization = peak / report.studTensionLimitNewtons;
    if (report.margins.studUtilization > MARGINAL_STUD_UTILIZATION) report.margins.marginal = true;
  }
  if (report.margins.marginal && report.status !== 'infeasible') {
    const { tiltDegrees, studUtilization } = report.margins;
    const close = [
      tiltDegrees !== null && tiltDegrees < MARGINAL_TILT_DEGREES
        ? `tilting the floor ${tiltDegrees.toFixed(1)} degrees would tip it`
        : '',
      studUtilization !== null && studUtilization > MARGINAL_STUD_UTILIZATION
        ? `the most-loaded stud needs ${Math.round(studUtilization * 100)}% of its limit`
        : '',
    ].filter(Boolean);
    report.reasons.push(`Balances only just: ${close.join(', and ')}.`);
  }
  if (remembered.size > REMEMBERED_FORCES) remembered.clear();
  for (const result of results)
    if (!result.quick)
      for (const force of result.selected.model.forces)
        remembered.set(force.key, Math.max(0, Number(result.selected.solution[force.name] ?? 0)));
  if (quickly)
    report.reasons.push(
      'Quick check: a balance was found by solving again around the change; the forces shown are one balance, not the least-tension one.',
    );
  const forces = contacts.map(() => ({ compression: 0, tension: 0 }));
  for (const { selected } of results)
    for (const force of selected.model.forces) {
      const value = Math.max(0, Number(selected.solution[force.name] ?? 0));
      if (force.tension) forces[force.contact].tension += value;
      else forces[force.contact].compression += value;
    }
  report.connections = contacts.flatMap((contact, index) =>
    contact.lower === null || contact.weld
      ? []
      : [
          {
            lowerId: solids[contact.lower].brick.id,
            upperId: solids[contact.upper].brick.id,
            studCount: contact.studs.length,
            compressionNewtons: forces[index].compression,
            tensionNewtons: forces[index].tension,
          },
        ],
  );
  if (report.massBasis !== 'measured')
    report.reasons.push(
      'Masses include estimates; stability conclusions depend on those estimates.',
    );
  if (report.connectionBasis === 'default')
    report.reasons.push(
      'Stud tensile strength uses an unmeasured default limit; supply measured connection data to replace it.',
    );
  if (report.connectionBasis === 'none')
    report.reasons.push(
      'Stud tensile strength is unknown; no measured connection limit was supplied.',
    );
  report.reasons.push(
    'Static equilibrium is not physical build certification; bending, compression strength and real assembly access remain unverified.',
  );
  return report;
}
