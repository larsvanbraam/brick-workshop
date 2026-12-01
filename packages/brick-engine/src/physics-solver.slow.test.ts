import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import highsLoader from 'highs';
import {
  EXAMPLES,
  MAX_HIGHS_PHYSICS_PIECES,
  MAX_PHYSICS_PIECES,
  assessPhysicalFeasibility,
  createExampleAssembly,
  createHighsSolver,
  evaluateAssemblyPolicy,
  getPhysicsLimits,
  primePhysicalAssessment,
  setLinearSolver,
} from './index.ts';
import type { Assembly, PhysicalOptions } from './index.ts';
import { SIMPLEX_SLOW_EXAMPLES } from './test-fixtures.ts';

const SMALL_EXAMPLES = EXAMPLES.filter((example) => example.expectedPieceCount < 2500);
/**
 * The built-in simplex fallback takes minutes on the Jail Tower (813 pieces of thin hollow wall
 * and a two-layer deck) where HiGHS takes under a second, so the cross-check skips it.
 */
const SIMPLEX_TOO_SLOW: ReadonlySet<string> = new Set(['jail-tower']);
const options: PhysicalOptions = { estimateMissingMasses: true };
// Assessments are cached by bricks array, so each solver gets its own copy.
const fresh = (assembly: Assembly): Assembly => structuredClone(assembly);
const overhang = (arms: number): Assembly => ({
  name: 'Overhang',
  bricks: [
    { id: 'plate', partId: '3867', color: 2, x: 0, y: 0, z: 0, rotation: 0 },
    { id: 'post', partId: '3003', color: 15, x: 4, y: 0.5, z: 4, rotation: 0 },
    ...Array.from({ length: arms }, (_, index) => ({
      id: `arm-${index}`,
      partId: '3008',
      color: 4,
      x: 4,
      y: 3.5 + 3 * index,
      z: 4,
      rotation: 90 as const,
    })),
  ],
});

describe('HiGHS static solver', () => {
  let highs: Awaited<ReturnType<typeof highsLoader>>;
  beforeAll(async () => {
    highs = await highsLoader();
  });
  afterAll(() => setLinearSolver(null));

  it.each([
    // Past its own limit the simplex only decides tipping, so larger builds are not compared.
    ...SMALL_EXAMPLES.filter(
      ({ id, expectedPieceCount }) =>
        !SIMPLEX_TOO_SLOW.has(id) && expectedPieceCount <= MAX_PHYSICS_PIECES,
    ).map(({ id, name }) => ({
      name,
      build: () => createExampleAssembly(id),
    })),
    { name: 'a holding overhang', build: () => overhang(8) },
    { name: 'an overloaded overhang', build: () => overhang(16) },
  ])(
    'matches the built-in simplex on $name',
    ({ build }) => {
      const assembly = build();
      setLinearSolver(null);
      const simplex = assessPhysicalFeasibility(fresh(assembly), options);
      setLinearSolver(createHighsSolver(highs));
      const fast = assessPhysicalFeasibility(fresh(assembly), options);
      expect(fast).toMatchObject({
        status: simplex.status,
        gravity: simplex.gravity,
        connectionStrength: simplex.connectionStrength,
      });
      if (simplex.minimumStudTensionNewtons === null)
        expect(fast.minimumStudTensionNewtons).toBe(null);
      else expect(fast.minimumStudTensionNewtons).toBeCloseTo(simplex.minimumStudTensionNewtons, 6);
      expect(fast.overloadedConnections.length > 0).toBe(simplex.overloadedConnections.length > 0);
    },
    60_000,
  );
});

describe('the static solve limits', () => {
  afterAll(() => setLinearSolver(null));
  it('lets HiGHS solve builds the built-in simplex leaves to tipping', async () => {
    expect(getPhysicsLimits().maxPieces).toBe(MAX_PHYSICS_PIECES);
    setLinearSolver(createHighsSolver(await highsLoader()));
    expect(getPhysicsLimits().maxPieces).toBe(MAX_HIGHS_PHYSICS_PIECES);
    const larger = EXAMPLES.filter(
      ({ expectedPieceCount }) =>
        expectedPieceCount > MAX_PHYSICS_PIECES && expectedPieceCount <= 2500,
    );
    expect(larger.length).toBeGreaterThan(0);
    for (const { id } of larger)
      expect(['balanced', 'requires-clutch']).toContain(
        assessPhysicalFeasibility(createExampleAssembly(id), options).gravity,
      );
    setLinearSolver(null);
    expect(getPhysicsLimits().maxPieces).toBe(MAX_PHYSICS_PIECES);
  }, 60_000);

  it('does not reuse an answer capped under another solver', async () => {
    const assembly = createExampleAssembly('bakery');
    setLinearSolver(null);
    expect(assessPhysicalFeasibility(assembly, options).gravity).toBe('not-assessed');
    setLinearSolver(createHighsSolver(await highsLoader()));
    expect(assessPhysicalFeasibility(assembly, options).gravity).not.toBe('not-assessed');
  }, 60_000);
});

describe('the examples the simplex solves slowly, under HiGHS', () => {
  afterAll(() => setLinearSolver(null));
  it.each([...SIMPLEX_SLOW_EXAMPLES])(
    'holds %s under gravity with every connection inside its limit',
    async (id) => {
      setLinearSolver(createHighsSolver(await highsLoader()));
      const report = assessPhysicalFeasibility(createExampleAssembly(id), options);
      expect(['balanced', 'requires-clutch']).toContain(report.gravity);
      expect(report.overloadedConnections).toHaveLength(0);
    },
    60_000,
  );
});

describe('physical checks run elsewhere', () => {
  const tipping: Assembly = {
    name: 'Tipping',
    bricks: [
      { id: 'pedestal', partId: '3005', color: 4, x: 0, y: 0, z: 0, rotation: 0 },
      { id: 'arm', partId: '3010', color: 4, x: 0, y: 3, z: 0, rotation: 0 },
    ],
  };
  it('leaves the physical check out when asked to', () => {
    expect(evaluateAssemblyPolicy(fresh(tipping), { assessPhysics: false })).toMatchObject({
      allowed: true,
      physical: null,
    });
    expect(
      evaluateAssemblyPolicy(fresh(tipping), { assessPhysics: 'no' as never }).issues,
    ).toContainEqual(expect.objectContaining({ code: 'invalid_policy' }));
  });
  it('uses a primed assessment for the same assembly and options', () => {
    const stable: Assembly = { ...fresh(tipping), bricks: fresh(tipping).bricks.slice(0, 1) };
    const physical = { estimateMissingMasses: true };
    // Prime the stable build with the tipping build's report, as a worker's answer would arrive.
    const report = assessPhysicalFeasibility(fresh(tipping), physical);
    primePhysicalAssessment(stable, physical, report);
    expect(evaluateAssemblyPolicy(stable, { physical })).toMatchObject({
      allowed: false,
      issues: [expect.objectContaining({ code: 'physical_rejected' })],
    });
    // Other options are assessed afresh.
    expect(
      evaluateAssemblyPolicy(stable, { physical: { ...physical, useCatalogMasses: false } }),
    ).toMatchObject({ allowed: true });
  });
});
