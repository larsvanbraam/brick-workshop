import { MEASURED_PARTS } from './measured-parts.ts';
import { describe, expect, it } from 'vite-plus/test';
import lpSolver from 'javascript-lp-solver';
import type { SolverAPI } from 'javascript-lp-solver';
import {
  PARTS,
  CATALOG_PART_MASSES,
  assessPhysicalFeasibility,
  getBuildabilityReport,
  importPhysicalData,
  createExampleAssembly,
  MAX_PHYSICS_PIECES,
  MARGINAL_STUD_UTILIZATION,
  MARGINAL_TILT_DEGREES,
  seatOnClips,
  seatOnSideStuds,
  setLinearSolver,
  validateAssembly,
} from './index';
import type { Assembly, Brick, LinearSolution } from './index';

import {
  empty,
  base,
  SMALL_EXAMPLES,
  withSolver,
  architecturalExpansionIds,
  finishingAndRoundIds,
} from './test-fixtures.ts';

describe('catalogue-reported weights', () => {
  it('covers reviewed catalogue entries with validated immutable source records', () => {
    expect(Object.keys(CATALOG_PART_MASSES)).toHaveLength(105);
    expect(
      new Set(PARTS.filter((part) => !CATALOG_PART_MASSES[part.id]).map((part) => part.id)),
    ).toEqual(
      new Set([
        ...MEASURED_PARTS.map((part) => part.id),
        '2529',
        '39266',
        '3937',
        '3938',
        'u66',
        '4600',
        '4624c01',
        '2878c01',
        '74746',
        '74747',
        '75541-f1',
        '75541-f2',
        '75542-f1',
        '75542-f2',
        '4493c01',
        '4491b',
        '3815c01',
        '76382p00',
        '3626bp01',
        '3901',
        '21268',
        '29633',
        '3624',
        '13565',
        '75924',
        '71149',
        ...architecturalExpansionIds,
        ...finishingAndRoundIds,
      ]),
    );
    expect(
      Object.keys(CATALOG_PART_MASSES).every((id) => PARTS.some((part) => part.id === id)),
    ).toBe(true);
    expect(importPhysicalData({ version: 1, parts: CATALOG_PART_MASSES }).parts).toEqual(
      CATALOG_PART_MASSES,
    );
    expect(Object.isFrozen(CATALOG_PART_MASSES)).toBe(true);
    for (const mass of Object.values(CATALOG_PART_MASSES)) {
      expect(mass.massGrams).toBeGreaterThan(0);
      expect(mass.kind).toBe('catalog');
      expect(mass.catalog?.retrievedAt).toBe('2026-10-31');
      expect(Object.isFrozen(mass)).toBe(true);
      expect(Object.isFrozen(mass.catalog)).toBe(true);
    }
    for (const [partId, catalogPartId] of [
      ['3023b', '3023'],
      ['3070b', '3070'],
      ['3069b', '3069'],
      ['3068b', '3068'],
    ])
      expect(CATALOG_PART_MASSES[partId].catalog?.partId).toBe(catalogPartId);
    const massSample: Assembly = {
      name: 'Catalog mass sample',
      bricks: [
        base,
        { ...base, id: 'plate', partId: '3023b', x: 3 },
        { ...base, id: 'tile', partId: '87079', x: 5 },
      ],
    };
    const report = assessPhysicalFeasibility(massSample);
    expect(report.massBasis).toBe('catalog');
    expect(report.missingMassPartIds).toEqual([]);
    expect(report.totalMassGrams).toBeCloseTo(
      massSample.bricks.reduce(
        (total, brick) => total + CATALOG_PART_MASSES[brick.partId].massGrams,
        0,
      ),
      8,
    );
  });
  it('uses published masses by default without treating them as independently measured', () => {
    const assessment = assessPhysicalFeasibility({ ...empty, bricks: [base] });
    expect(assessment).toMatchObject({
      massBasis: 'catalog',
      totalMassGrams: 2.32,
      gravity: 'balanced',
      status: 'unknown',
    });
    const report = getBuildabilityReport(assessment);
    expect(report.certified).toBe(false);
    expect(report.checks.find((check) => check.id === 'mass')?.status).toBe('reported');
    expect(CATALOG_PART_MASSES['3005'].massGrams).toBe(0.44);
    expect(CATALOG_PART_MASSES['87079'].massGrams).toBe(0.9);
  });
  it('lets host-supplied measurements override the catalogue and supports explicit opt-out', () => {
    const build = { ...empty, bricks: [base] };
    expect(
      assessPhysicalFeasibility(build, {
        data: {
          version: 1,
          parts: {
            '3001': { massGrams: 2.4, kind: 'measured', source: 'Synthetic measurement fixture.' },
          },
        },
      }),
    ).toMatchObject({ totalMassGrams: 2.4, massBasis: 'measured' });
    expect(assessPhysicalFeasibility(build, { useCatalogMasses: false })).toMatchObject({
      massBasis: 'missing',
      totalMassGrams: null,
    });
    expect(
      assessPhysicalFeasibility(build, { useCatalogMasses: false, estimateMissingMasses: true })
        .massBasis,
    ).toBe('estimated');
    const mixed = assessPhysicalFeasibility(
      { ...empty, bricks: [base, { ...base, id: 'upper', partId: '3005', y: 3 }] },
      {
        data: {
          version: 1,
          parts: {
            '3001': { massGrams: 2.4, kind: 'measured', source: 'Synthetic measurement fixture.' },
          },
        },
      },
    );
    expect(mixed).toMatchObject({ massBasis: 'mixed', totalMassGrams: 2.84 });
    expect(getBuildabilityReport(mixed).checks.find((check) => check.id === 'mass')?.status).toBe(
      'reported',
    );
  });
  it('validates catalogue provenance without allowing credentials or mismatched identifiers', () => {
    const mass = CATALOG_PART_MASSES['3001'];
    expect(importPhysicalData({ version: 1, parts: { '3001': mass } }).parts['3001']).toEqual(mass);
    for (const catalog of [
      undefined,
      { ...mass.catalog, retrievedAt: '2026-02-30' },
      { ...mass.catalog, partId: '3005' },
      { ...mass.catalog, partId: '3005', url: CATALOG_PART_MASSES['3005'].catalog!.url },
      { ...mass.catalog, url: `${mass.catalog!.url}&token=secret` },
      {
        ...mass.catalog,
        url: 'https://user:password@www.bricklink.com/v2/catalog/catalogitem.page?P=3001',
      },
    ]) {
      expect(() =>
        importPhysicalData({ version: 1, parts: { '3001': { ...mass, catalog } } }),
      ).toThrow();
    }
    expect(() =>
      importPhysicalData({
        version: 1,
        parts: {
          '3001': {
            ...mass,
            kind: 'measured',
            catalog: { ...mass.catalog, url: 'javascript:alert(1)' },
          },
        },
      }),
    ).toThrow();
  });
});

describe('physical feasibility', () => {
  const measured = (massGrams: number) => ({
    massGrams,
    kind: 'measured' as const,
    source: 'Synthetic test fixture, not real part data.',
  });
  const pedestal: Brick = { ...base, id: 'pedestal', partId: '3005', y: 3 };
  const arm: Brick = { ...base, id: 'arm', partId: '3010', y: 6 };
  const cantilever: Assembly = { name: 'Cantilever', bricks: [base, pedestal, arm] };
  const data = {
    version: 1 as const,
    parts: { '3001': measured(10), '3005': measured(1), '3010': measured(1) },
  };

  it('never promotes estimated balance to certified buildability', () => {
    const report = getBuildabilityReport(
      assessPhysicalFeasibility(
        { ...empty, bricks: [base] },
        { estimateMissingMasses: true, useCatalogMasses: false },
      ),
    );
    expect(report).toMatchObject({
      status: 'not-certified',
      certified: false,
      label: 'Buildability not certified',
    });
    expect(report.checks.find((check) => check.id === 'geometry')?.status).toBe('passed');
    expect(report.checks.find((check) => check.id === 'mass')?.status).toBe('estimated');
    expect(report.checks.find((check) => check.id === 'gravity')?.status).toBe('estimated');
    expect(report.blockers).toContain('Physical validation');
  });
  it('requires measured centers and independent evidence even when masses and tensile limits are supplied', () => {
    const options = {
      data: {
        version: 1 as const,
        parts: { '3001': { ...measured(10), centerOfMassStuds: { x: 1, z: 2 } } },
        studConnection: {
          maxTensionPerStudNewtons: 1,
          safetyFactor: 2,
          source: 'Synthetic fixture.',
        },
      },
    };
    const assessment = assessPhysicalFeasibility({ ...empty, bricks: [base] }, options);
    const report = getBuildabilityReport(assessment);
    expect(report.certified).toBe(false);
    expect(
      report.checks
        .filter((check) => ['mass', 'centers', 'gravity', 'connections'].includes(check.id))
        .every((check) => check.status === 'passed'),
    ).toBe(true);
    expect(report.blockers).toEqual(
      expect.arrayContaining([
        'Body strength',
        'Construction sequence',
        'Disturbance resistance',
        'Independent evidence',
        'Physical validation',
      ]),
    );
    delete (options.data.parts['3001'] as { centerOfMassStuds?: unknown }).centerOfMassStuds;
    expect(
      getBuildabilityReport(
        assessPhysicalFeasibility({ ...empty, bricks: [base] }, options),
      ).checks.find((check) => check.id === 'gravity')?.status,
    ).toBe('estimated');
  });
  it('distinguishes failed geometry, failed physics and missing masses without claiming certainty', () => {
    const invalid = getBuildabilityReport(
      assessPhysicalFeasibility({ ...empty, bricks: [{ ...base, y: 3 }] }),
    );
    expect(invalid).toMatchObject({ status: 'failed', certified: false });
    expect(invalid.checks.find((check) => check.id === 'geometry')?.status).toBe('failed');
    const unstable = getBuildabilityReport(
      assessPhysicalFeasibility(
        {
          ...empty,
          bricks: [
            { ...pedestal, y: 0 },
            { ...arm, y: 3 },
          ],
        },
        { data },
      ),
    );
    expect(unstable.status).toBe('failed');
    expect(unstable.checks.find((check) => check.id === 'gravity')?.status).toBe('failed');
    const missing = getBuildabilityReport(
      assessPhysicalFeasibility({ ...empty, bricks: [base] }, { useCatalogMasses: false }),
    );
    expect(missing.checks.find((check) => check.id === 'mass')?.status).toBe('unknown');
    expect(missing.checks.find((check) => check.id === 'gravity')?.status).toBe('unknown');
    expect(getBuildabilityReport(assessPhysicalFeasibility(empty))).toMatchObject({
      certified: false,
      label: 'No build to assess',
    });
  });

  it('does not silently invent real part masses or certify empty/invalid builds', () => {
    expect(assessPhysicalFeasibility(empty).status).toBe('empty');
    expect(
      assessPhysicalFeasibility({ ...empty, bricks: [base] }, { useCatalogMasses: false }),
    ).toMatchObject({
      status: 'unknown',
      gravity: 'not-assessed',
      totalMassGrams: null,
      missingMassPartIds: ['3001'],
    });
    expect(assessPhysicalFeasibility({ ...empty, bricks: [{ ...base, y: 3 }] }).status).toBe(
      'invalid-geometry',
    );
  });
  it('balances a centered stack, accumulates weight and returns bottom-up insertion order', () => {
    const report = assessPhysicalFeasibility(
      { ...empty, bricks: [{ ...base, id: 'top', y: 3 }, base] },
      { data },
    );
    expect(report).toMatchObject({
      status: 'unknown',
      gravity: 'balanced',
      massBasis: 'measured',
      totalMassGrams: 20,
      centerOfMassStuds: { x: 1, z: 2 },
      assemblyOrder: ['base', 'top'],
      connectionStrength: 'within-supplied-limit',
      connectionBasis: 'default',
      minimumStudTensionNewtons: 0,
    });
    expect(report.connections[0].compressionNewtons).toBeCloseTo(0.0980665, 6);
  });
  it('detects local overhangs needing clutch even when the entire base prevents tipping', () => {
    expect(validateAssembly(cantilever)).toEqual([]);
    const report = assessPhysicalFeasibility(cantilever, { data });
    expect(report).toMatchObject({
      status: 'unknown',
      gravity: 'requires-clutch',
      connectionStrength: 'within-supplied-limit',
      connectionBasis: 'default',
    });
    expect(report.minimumStudTensionNewtons).toBeCloseTo(0.02941995, 6);
    expect(
      assessPhysicalFeasibility(cantilever, { data, useDefaultStudConnection: false }),
    ).toMatchObject({ connectionStrength: 'unknown', connectionBasis: 'none' });
    expect(
      report.connections.find((contact) => contact.upperId === 'arm')!.tensionNewtons,
    ).toBeCloseTo(0.0196133, 6);
  });
  it('detects global tipping despite legal geometry and unlimited internal clutch', () => {
    const build = {
      ...empty,
      bricks: [
        { ...pedestal, y: 0 },
        { ...arm, y: 3 },
      ],
    };
    expect(validateAssembly(build)).toEqual([]);
    expect(assessPhysicalFeasibility(build, { data })).toMatchObject({
      status: 'infeasible',
      gravity: 'unstable',
      massBasis: 'measured',
    });
  });
  it('uses actual mass ratios rather than unweighted part centers', () => {
    const build = {
      ...empty,
      bricks: [
        { ...base, partId: '3003' },
        { ...arm, y: 3 },
      ],
    };
    const light = { ...data, parts: { ...data.parts, '3003': measured(10) } };
    const heavy = { ...light, parts: { ...light.parts, '3010': measured(30) } };
    expect(assessPhysicalFeasibility(build, { data: light }).gravity).toBe('balanced');
    expect(assessPhysicalFeasibility(build, { data: heavy }).gravity).toBe('balanced');
    const longer = { ...build, bricks: [build.bricks[0], { ...arm, partId: '3009', y: 3 }] };
    expect(
      assessPhysicalFeasibility(longer, {
        data: { ...light, parts: { ...light.parts, '3009': measured(1) } },
      }).gravity,
    ).toBe('requires-clutch');
    expect(
      assessPhysicalFeasibility(longer, {
        data: { ...light, parts: { ...light.parts, '3009': measured(30) } },
      }).gravity,
    ).toBe('unstable');
  });
  it('checks individual disconnected components instead of a misleading whole-build center', () => {
    const bad = [
      { ...pedestal, y: 0 },
      { ...arm, y: 3 },
    ];
    const build = { ...empty, bricks: [...bad, { ...base, id: 'distant', z: 10 }] };
    expect(assessPhysicalFeasibility(build, { data }).gravity).toBe('unstable');
  });
  it('checks supplied tension limits with safety factors without treating them as certification', () => {
    const connection = {
      maxTensionPerStudNewtons: 0.03,
      safetyFactor: 1,
      source: 'Synthetic test limit.',
    };
    expect(
      assessPhysicalFeasibility(cantilever, { data: { ...data, studConnection: connection } }),
    ).toMatchObject({ status: 'unknown', connectionStrength: 'within-supplied-limit' });
    expect(
      assessPhysicalFeasibility(cantilever, {
        data: { ...data, studConnection: { ...connection, safetyFactor: 2 } },
      }),
    ).toMatchObject({ status: 'infeasible', connectionStrength: 'exceeds-supplied-limit' });
  });
  it.each([0, 90, 180, 270] as const)(
    'handles rotated parts and preserves the input at %s degrees',
    (rotation) => {
      const build = {
        ...empty,
        bricks: [
          { ...base, rotation },
          { ...base, id: 'top', y: 3, rotation },
        ],
      };
      const before = structuredClone(build);
      expect(assessPhysicalFeasibility(build, { data }).gravity).toBe('balanced');
      expect(build).toEqual(before);
    },
  );
  it('labels optional solid-envelope estimates and never upgrades them to measured weights', () => {
    const report = assessPhysicalFeasibility(cantilever, {
      estimateMissingMasses: true,
      useCatalogMasses: false,
    });
    expect(report).toMatchObject({
      status: 'unknown',
      massBasis: 'estimated',
      gravity: 'requires-clutch',
    });
    expect(
      report.masses.every(({ mass }) => mass.source.includes('NOT an actual part weight')),
    ).toBe(true);
    expect(
      assessPhysicalFeasibility(cantilever, {
        estimateMissingMasses: true,
        useCatalogMasses: false,
        data: { version: 1, parts: { '3001': measured(10) } },
      }).massBasis,
    ).toBe('mixed');
  });
  it('validates physical inputs and retains independent copies', () => {
    const imported = importPhysicalData(data);
    imported.parts['3001'].massGrams = 1;
    expect(data.parts['3001'].massGrams).toBe(10);
    for (const massGrams of [0, -1, NaN, Infinity])
      expect(() =>
        importPhysicalData({ ...data, parts: { '3001': measured(massGrams) } }),
      ).toThrow();
    expect(() => importPhysicalData({ ...data, parts: { unknown: measured(1) } })).toThrow();
    expect(() =>
      importPhysicalData({ ...data, parts: { '3001': { ...measured(1), source: '' } } }),
    ).toThrow();
    expect(() =>
      importPhysicalData({
        ...data,
        parts: { '3001': { ...measured(1), centerOfMassStuds: { x: 3, z: 0 } } },
      }),
    ).toThrow();
    expect(() =>
      importPhysicalData({
        ...data,
        studConnection: { maxTensionPerStudNewtons: 1, safetyFactor: 0, source: 'Test' },
      }),
    ).toThrow();
    expect(() => importPhysicalData({ version: 1, parts: 1 })).toThrow();
    expect(() => importPhysicalData({ ...data, parts: { '3001': measured(1e300) } })).toThrow();
  });
  it('rotates a supplied asymmetric center of mass with the part', () => {
    const report = assessPhysicalFeasibility(
      { ...empty, bricks: [{ ...base, rotation: 90 }] },
      {
        data: {
          version: 1,
          parts: { '3001': { ...measured(10), centerOfMassStuds: { x: 0.25, z: 3 } } },
        },
      },
    );
    expect(report.centerOfMassStuds).toEqual({ x: 3, z: 1.75 });
  });
  it('keeps global tipping invariant under scale and reports conservative model limits', () => {
    const build = {
      ...empty,
      bricks: [
        { ...pedestal, y: 0 },
        { ...arm, y: 3 },
      ],
    };
    for (const scale of [0.01, 1, 100])
      expect(
        assessPhysicalFeasibility(build, {
          data: { version: 1, parts: { '3005': measured(scale), '3010': measured(scale) } },
        }).gravity,
      ).toBe('unstable');
    const large = {
      ...empty,
      buildArea: 32,
      bricks: Array.from({ length: MAX_PHYSICS_PIECES + 1 }, (_, index) => ({
        ...base,
        id: `ground-${index}`,
        partId: '3005',
        x: index % 32,
        z: Math.floor(index / 32),
      })),
    };
    // Loose pieces are each solved on their own, so their number sets no limit.
    expect(assessPhysicalFeasibility(large, { estimateMissingMasses: true }).gravity).toBe(
      'balanced',
    );
    // One part past the limit is not solved: layers of 2 x 2 bricks, each offset from the one
    // below so that they all join up.
    const tower = {
      ...empty,
      buildArea: 32,
      bricks: Array.from({ length: 5 }, (_, layer) => {
        const offset = layer % 2;
        const across = 16 - offset;
        return Array.from({ length: across * across }, (_, index) => ({
          ...base,
          id: `layer-${layer}-${index}`,
          partId: '3003',
          x: offset + 2 * (index % across),
          y: 3 * layer,
          z: offset + 2 * Math.floor(index / across),
        }));
      }).flat(),
    };
    expect(tower.bricks.length).toBeGreaterThan(MAX_PHYSICS_PIECES);
    expect(validateAssembly(tower)).toEqual([]);
    // The tests solve with HiGHS; the built-in simplex has the lower limit, which is cheaper to pass.
    const skipped = withSolver(null, () =>
      assessPhysicalFeasibility(tower, { estimateMissingMasses: true }),
    );
    expect(skipped).toMatchObject({ status: 'unknown', gravity: 'not-assessed' });
    expect(skipped.reasons[0]).toContain(`${MAX_PHYSICS_PIECES} pieces solved together`);
  });
});

describe('shaped and carried pieces in the static solver', () => {
  const slope: Brick = { ...base, id: 'slope', partId: '3039', y: 3, z: 1 };
  const pillar: Brick = { ...base, id: 'pillar', partId: '3003', z: 1 };
  it('bears load on a slope only along its rear stud row', () => {
    // A 2 x 3 brick held by the slope's rear studs reaches out over the sloped face.
    const over = { ...base, id: 'over', partId: '3002', y: 6, z: 0 };
    const build = { ...empty, bricks: [pillar, slope, over] };
    expect(validateAssembly(build)).toEqual([]);
    const report = assessPhysicalFeasibility(build, { estimateMissingMasses: true });
    expect(report.gravity).toBe('requires-clutch');
    expect(
      report.connections.find((load) => load.upperId === 'over')!.tensionNewtons,
    ).toBeGreaterThan(0);
    // The same brick over a plain 2 x 2 is held by compression across its whole underside.
    const flat = { ...empty, bricks: [pillar, { ...slope, partId: '3003' }, over] };
    expect(assessPhysicalFeasibility(flat, { estimateMissingMasses: true }).gravity).toBe(
      'balanced',
    );
  });
  it("puts a slope's weight toward its high rear end", () => {
    const report = assessPhysicalFeasibility(
      { ...empty, bricks: [{ ...base, partId: '3039' }] },
      { estimateMissingMasses: true },
    );
    expect(report.centerOfMassStuds!.x).toBeCloseTo(1, 6);
    expect(report.centerOfMassStuds!.z).toBeGreaterThan(1);
  });
  it('carries pieces mounted on side studs by their hosts', () => {
    const bracket: Brick = { ...base, id: 'bracket', partId: '87087', x: 4, z: 4 };
    const plate: Brick = {
      ...base,
      id: 'plate',
      partId: '3710',
      x: 4.1,
      y: 0.5,
      z: 4,
      rotation: 90,
      facing: '-x',
    };
    const build = { ...empty, bricks: [bracket, plate] };
    expect(validateAssembly(build)).toEqual([]);
    const report = assessPhysicalFeasibility(build, { estimateMissingMasses: true });
    expect(report.gravity).not.toBe('not-assessed');
    expect(report.masses.map(({ brickId }) => brickId)).toEqual(['bracket', 'plate']);
  });
  // Larger examples take seconds each to solve; physics-solver.slow.test.ts covers them.
  it.each(
    SMALL_EXAMPLES.filter(({ expectedPieceCount }) => expectedPieceCount <= MAX_PHYSICS_PIECES),
  )(
    'assesses gravity for the $name example',
    ({ id }) => {
      const report = assessPhysicalFeasibility(createExampleAssembly(id), {
        estimateMissingMasses: true,
      });
      expect(['balanced', 'requires-clutch']).toContain(report.gravity);
      expect(report.overloadedConnections).toHaveLength(0);
    },
    60_000,
  );
});

describe('grounded groups', () => {
  const pedestal: Brick = { ...base, id: 'pedestal', partId: '3005' };
  const arm: Brick = { ...base, id: 'arm', partId: '3010', y: 3 };
  it('outlines the floor contact and centre of mass of each standing group', () => {
    const report = assessPhysicalFeasibility(
      {
        ...empty,
        bricks: [base, { ...base, id: 'top', y: 3 }, { ...base, id: 'apart', x: 6 }],
      },
      { estimateMissingMasses: true },
    );
    expect(report.groundedGroups).toHaveLength(2);
    const stack = report.groundedGroups.find((group) => group.pieceCount === 2)!;
    expect(stack.tips).toBe(false);
    expect(stack.centerOfMass.x).toBeCloseTo(1, 9);
    expect(stack.centerOfMass.y).toBeCloseTo(3, 9);
    expect(stack.centerOfMass.z).toBeCloseTo(2, 9);
    expect(stack.support).toHaveLength(4);
    expect(stack.support).toEqual(
      expect.arrayContaining([
        { x: 0, z: 0 },
        { x: 2, z: 0 },
        { x: 2, z: 4 },
        { x: 0, z: 4 },
      ]),
    );
  });
  it('flags the group whose centre of mass falls outside its floor contact', () => {
    const report = assessPhysicalFeasibility(
      { ...empty, bricks: [pedestal, arm] },
      { estimateMissingMasses: true },
    );
    expect(report.gravity).toBe('unstable');
    expect(report.groundedGroups).toEqual([expect.objectContaining({ pieceCount: 2, tips: true })]);
    expect(report.groundedGroups[0].centerOfMass.z).toBeGreaterThan(1);
  });
});

describe('margins', () => {
  const tower = (bricks: number): Assembly => ({
    ...empty,
    bricks: Array.from({ length: bricks }, (_, index) => ({
      ...base,
      id: `tower-${index}`,
      partId: '3003',
      y: 3 * index,
    })),
  });
  it('gives the floor tilt that tips a group and warns when it is small', () => {
    const short = assessPhysicalFeasibility(tower(10), { estimateMissingMasses: true });
    // A 2 x 2 column of ten bricks: its center of mass is 15 plates (6 studs) up, one stud in.
    expect(short.groundedGroups[0].marginStuds).toBeCloseTo(1, 9);
    expect(short.groundedGroups[0].tiltDegrees).toBeCloseTo((Math.atan(1 / 6) * 180) / Math.PI, 9);
    expect(short.margins).toMatchObject({ peakStudTensionNewtons: 0, marginal: false });
    expect(short.reasons.some((reason) => reason.startsWith('Balances only just'))).toBe(false);
    const tall = assessPhysicalFeasibility(tower(20), { estimateMissingMasses: true });
    expect(tall.gravity).toBe('balanced');
    expect(tall.margins.tiltDegrees!).toBeLessThan(MARGINAL_TILT_DEGREES);
    expect(tall.margins.marginal).toBe(true);
    expect(tall.reasons).toContainEqual(expect.stringContaining('tilting the floor 4.8 degrees'));
  });
  it('gives a negative margin to a group that tips', () => {
    const report = assessPhysicalFeasibility(
      {
        ...empty,
        bricks: [
          { ...base, id: 'pedestal', partId: '3005' },
          { ...base, id: 'arm', partId: '3010', y: 3 },
        ],
      },
      { estimateMissingMasses: true },
    );
    expect(report.groundedGroups[0].marginStuds).toBeLessThan(0);
    expect(report.margins.tiltDegrees!).toBeLessThan(0);
  });
  // The post holding a stack of 1 x 8 arms out over a baseplate, as in the stud strength tests.
  const reach = (arms: number): Assembly => ({
    ...empty,
    bricks: [
      { ...base, id: 'plate', partId: '3867' },
      { ...base, id: 'post', partId: '3003', x: 4, y: 0.5, z: 4 },
      ...Array.from({ length: arms }, (_, index) => ({
        ...base,
        id: `arm-${index}`,
        partId: '3008',
        x: 4,
        y: 3.5 + 3 * index,
        z: 4,
        rotation: 90 as const,
      })),
    ],
  });
  it('gives the least tension the most-loaded stud needs and warns near the limit', () => {
    const options = { estimateMissingMasses: true };
    const light = assessPhysicalFeasibility(reach(4), options);
    expect(light.margins.marginal).toBe(false);
    expect(light.margins.studUtilization!).toBeGreaterThan(0);
    expect(light.margins.studUtilization!).toBeLessThan(MARGINAL_STUD_UTILIZATION);
    const near = assessPhysicalFeasibility(reach(14), options);
    expect(near.connectionStrength).toBe('within-supplied-limit');
    expect(near.margins.studUtilization!).toBeGreaterThan(MARGINAL_STUD_UTILIZATION);
    expect(near.margins.studUtilization!).toBeLessThan(1);
    expect(near.margins.peakStudTensionNewtons).toBeCloseTo(
      near.margins.studUtilization! * near.studTensionLimitNewtons!,
      9,
    );
    // Each arm adds the same lever on the post's two studs, so the peak grows with them.
    const nearer = assessPhysicalFeasibility(reach(13), options);
    expect(
      near.margins.peakStudTensionNewtons! / nearer.margins.peakStudTensionNewtons!,
    ).toBeCloseTo(14 / 13, 6);
    expect(near.reasons).toContainEqual(
      expect.stringMatching(/the most-loaded stud needs 8\d% of its limit/),
    );
    // Past the limit the build is refused, not warned about.
    const heavy = assessPhysicalFeasibility(reach(16), options);
    expect(heavy.status).toBe('infeasible');
    expect(heavy.margins.studUtilization!).toBeGreaterThan(1);
    expect(heavy.reasons.some((reason) => reason.startsWith('Balances only just'))).toBe(false);
  });
});

describe('pieces hung on side studs and clips', () => {
  const piece = (
    id: string,
    partId: string,
    x: number,
    y: number,
    z: number,
    more = {},
  ): Brick => ({
    ...base,
    id,
    partId,
    color: 0,
    x,
    y,
    z,
    ...more,
  });
  const plate = piece('plate', '3867', 0, 0, 0);
  // 2 x 2 plates stacked outward from a headlight brick's side stud, on a baseplate so that
  // nothing can tip: only the side stud can give way.
  const reachingOut = (plates: number): Assembly => {
    const host = piece('host', '4070', 4, 0.5, 12);
    const bricks: Brick[] = [plate, host];
    let previous = host;
    for (let index = 0; index < plates; index++) {
      const seated = seatOnSideStuds(
        piece(`out-${index}`, '3022', 4, 1, 10, { facing: '-z' }),
        previous,
      );
      if (!seated) throw new Error('The plate did not seat.');
      bricks.push(seated);
      previous = seated;
    }
    return { ...empty, buildArea: 16, bricks };
  };
  const options = { estimateMissingMasses: true };

  it('pulls a side stud out once its load reaches too far', () => {
    const peaks = [1, 2, 4].map((plates) => {
      const build = reachingOut(plates);
      expect(validateAssembly(build)).toEqual([]);
      const report = assessPhysicalFeasibility(build, options);
      expect(report.connectionStrength).toBe('within-supplied-limit');
      return report.margins.peakStudTensionNewtons!;
    });
    // Twice the plates is twice the weight, twice as far out.
    expect(peaks[1] / peaks[0]).toBeCloseTo(4, 6);
    expect(peaks[2] / peaks[1]).toBeCloseTo(4, 6);
    const far = assessPhysicalFeasibility(reachingOut(16), options);
    expect(far).toMatchObject({
      status: 'infeasible',
      connectionStrength: 'exceeds-supplied-limit',
    });
    // The headlight brick's one stud on the baseplate gives way too.
    expect(far.overloadedConnections).toContainEqual(
      expect.objectContaining({
        kind: 'side-stud',
        lowerId: 'host',
        upperId: 'out-0',
        studCount: 1,
      }),
    );
    expect(far.reasons).toContainEqual(expect.stringContaining('pull them out of its host'));
  });

  // A loose bar laid level through two clips on posts, and a flag clipped onto it whose cloth
  // reaches out from the bar.
  const flown = (flagGrams: number) => {
    const bar = piece('bar', '30374', 6, 3, 0, { facing: '+x' });
    const flag = seatOnClips(piece('flag', '2335', 7, 2.5, 0, { facing: '+x', rotation: 90 }), bar);
    if (!flag) throw new Error('The flag did not seat.');
    const build: Assembly = {
      ...empty,
      buildArea: 16,
      bricks: [
        plate,
        piece('left-post', '3005', 6, 0.5, 1),
        piece('right-post', '3005', 9, 0.5, 1),
        piece('left-clip', '4081b', 6, 3.5, 0),
        piece('right-clip', '4081b', 9, 3.5, 0),
        bar,
        flag,
      ],
    };
    const data = {
      version: 1 as const,
      parts: {
        '2335': {
          massGrams: flagGrams,
          kind: 'measured' as const,
          source: 'Synthetic test fixture, not real part data.',
        },
      },
    };
    return { build, options: { ...options, data } };
  };

  it('turns a clip on a level bar when what it holds is too heavy', () => {
    const light = flown(1);
    expect(validateAssembly(light.build)).toEqual([]);
    expect(assessPhysicalFeasibility(light.build, light.options).connectionStrength).toBe(
      'within-supplied-limit',
    );
    const heavy = flown(100);
    const report = assessPhysicalFeasibility(heavy.build, heavy.options);
    expect(report).toMatchObject({
      status: 'infeasible',
      connectionStrength: 'exceeds-supplied-limit',
    });
    const clips = report.overloadedConnections.filter(({ kind }) => kind === 'clip');
    // The flag's own clips take all its turning; the bar's two clips half each.
    expect(clips.map(({ lowerId, upperId }) => `${lowerId}>${upperId}`).sort()).toEqual([
      'bar>flag',
      'left-clip>bar',
      'right-clip>bar',
    ]);
    const flag = clips.find(({ upperId }) => upperId === 'flag')!;
    const left = clips.find(({ lowerId }) => lowerId === 'left-clip')!;
    expect(left.torqueNewtonMillimeters! / flag.torqueNewtonMillimeters!).toBeCloseTo(0.5, 9);
    expect(report.reasons).toContainEqual(expect.stringContaining('turn on its bar'));
  });

  it('takes a measured clip limit and refuses a bad one', () => {
    const heavy = flown(100);
    const strong = {
      ...heavy.options.data,
      clipConnection: { maxTorqueNewtonMillimeters: 100, safetyFactor: 2, source: 'Synthetic.' },
    };
    const report = assessPhysicalFeasibility(heavy.build, { ...heavy.options, data: strong });
    expect(report.connectionStrength).toBe('within-supplied-limit');
    expect(report.clipTorqueLimitNewtonMillimeters).toBe(50);
    expect(() =>
      importPhysicalData({
        version: 1,
        parts: {},
        clipConnection: { maxTorqueNewtonMillimeters: -1, safetyFactor: 2, source: 'Bad.' },
      }),
    ).toThrow('Clip limits');
  });
});

describe('default stud strength', () => {
  // A long stack of 1 x 8 bricks cantilevered from a 2 x 2 post on a baseplate: the baseplate
  // keeps the whole build from tipping, so only the post's two studs can give way.
  const reach = (arms: number): Assembly => ({
    ...empty,
    bricks: [
      { ...base, id: 'plate', partId: '3867' },
      { ...base, id: 'post', partId: '3003', x: 4, y: 0.5, z: 4 },
      ...Array.from({ length: arms }, (_, index) => ({
        ...base,
        id: `arm-${index}`,
        partId: '3008',
        x: 4,
        y: 3.5 + 3 * index,
        z: 4,
        rotation: 90 as const,
      })),
    ],
  });
  it('holds a modest overhang and pulls apart a heavy one', () => {
    for (const arms of [1, 8]) expect(validateAssembly(reach(arms))).toEqual([]);
    expect(assessPhysicalFeasibility(reach(8), { estimateMissingMasses: true })).toMatchObject({
      status: 'unknown',
      gravity: 'requires-clutch',
      connectionStrength: 'within-supplied-limit',
      connectionBasis: 'default',
      studTensionLimitNewtons: 0.5,
    });
    const heavy = assessPhysicalFeasibility(reach(16), { estimateMissingMasses: true });
    expect(heavy).toMatchObject({
      status: 'infeasible',
      gravity: 'requires-clutch',
      connectionStrength: 'exceeds-supplied-limit',
    });
    expect(heavy.reasons[0]).toContain('default per-stud tension limit');
    expect(heavy.overloadedConnections[0]).toMatchObject({
      lowerId: 'post',
      upperId: 'arm-0',
      studCount: 2,
    });
    expect(heavy.overloadedConnections[0].tensionNewtons).toBeGreaterThan(0.5);
    expect(heavy.groundedGroups).toEqual([
      expect.objectContaining({ pieceCount: 18, tips: false }),
    ]);
    expect(
      getBuildabilityReport(heavy).checks.find((check) => check.id === 'connections')?.status,
    ).toBe('failed');
  });
  it('marks a default-limit pass as estimated and yields to supplied limits', () => {
    const report = assessPhysicalFeasibility(reach(1), { estimateMissingMasses: true });
    expect(
      getBuildabilityReport(report).checks.find((check) => check.id === 'connections')?.status,
    ).toBe('estimated');
    const strong = assessPhysicalFeasibility(reach(16), {
      estimateMissingMasses: true,
      data: {
        version: 1,
        parts: {},
        studConnection: { maxTensionPerStudNewtons: 10, safetyFactor: 1, source: 'Fixture.' },
      },
    });
    expect(strong).toMatchObject({
      connectionStrength: 'within-supplied-limit',
      connectionBasis: 'supplied',
      studTensionLimitNewtons: 10,
    });
    expect(
      assessPhysicalFeasibility(reach(16), {
        estimateMissingMasses: true,
        useDefaultStudConnection: false,
      }),
    ).toMatchObject({ status: 'unknown', connectionStrength: 'unknown', connectionBasis: 'none' });
  });
});

describe('solving a build part by part', () => {
  const options = { estimateMissingMasses: true };
  // A 1 x 8 arm reaching off a 2 x 2 post, as many arms high as asked, at (x, z).
  const arm = (name: string, x: number, z: number, arms: number): Brick[] => [
    { ...base, id: `${name}-post`, partId: '3003', x, y: 0.5, z },
    ...Array.from({ length: arms }, (_, index) => ({
      ...base,
      id: `${name}-arm-${index}`,
      partId: '3008',
      x,
      y: 3.5 + 3 * index,
      z,
      rotation: 90 as const,
    })),
  ];
  const plate: Brick = { ...base, id: 'plate', partId: '3867' };
  const on = (...bricks: Brick[][]): Assembly => ({ ...empty, bricks: [plate, ...bricks.flat()] });

  it('gives each load on a baseplate the answer it would get alone', () => {
    const first = arm('first', 2, 2, 6);
    const second = arm('second', 2, 10, 4);
    expect(validateAssembly(on(first, second))).toEqual([]);
    const tension = (assembly: Assembly) =>
      assessPhysicalFeasibility(assembly, options).minimumStudTensionNewtons!;
    expect(tension(on(first))).toBeGreaterThan(0);
    expect(tension(on(first, second))).toBeCloseTo(tension(on(first)) + tension(on(second)), 9);
    // One load pulling its studs apart fails the build, and names only its own joints.
    const heavy = assessPhysicalFeasibility(on(arm('first', 2, 2, 16), second), options);
    expect(heavy.connectionStrength).toBe('exceeds-supplied-limit');
    expect(heavy.overloadedConnections[0]).toMatchObject({ lowerId: 'first-post' });
    expect(heavy.overloadedConnections.every((joint) => joint.upperId.startsWith('first'))).toBe(
      true,
    );
  });

  it('solves again only the parts an edit changed', () => {
    let calls = 0;
    const previous = setLinearSolver((program) => {
      calls += 1;
      return (lpSolver as unknown as SolverAPI).Solve(program, 1e-10) as unknown as LinearSolution;
    });
    try {
      const tower = Array.from({ length: 80 }, (_, index) => ({
        ...base,
        id: `tower-${index}`,
        partId: '3003',
        y: 3 * index,
      }));
      const lone = { ...base, id: 'lone', partId: '3005', x: 10 };
      const build: Assembly = { ...empty, bricks: [...tower, lone] };
      expect(assessPhysicalFeasibility(build, options).gravity).toBe('balanced');
      expect(calls).toBeGreaterThan(0);
      // The same build in a new array, as a worker receives it, needs no solve at all.
      calls = 0;
      expect(assessPhysicalFeasibility(structuredClone(build), options).gravity).toBe('balanced');
      expect(calls).toBe(0);
      // Moving the lone brick leaves the tower's solve as it was.
      calls = 0;
      const moved = { ...build, bricks: [...tower, { ...lone, x: 12 }] };
      expect(assessPhysicalFeasibility(moved, options).gravity).toBe('balanced');
      expect(calls).toBe(1);
    } finally {
      setLinearSolver(previous);
    }
  });
});

describe('quick checks after an edit', () => {
  const options = { estimateMissingMasses: true };
  const reach = (arms: number, id = 'arm'): Brick[] => [
    { ...base, id: 'plate', partId: '3867' },
    { ...base, id: 'post', partId: '3003', x: 4, y: 0.5, z: 4 },
    ...Array.from({ length: arms }, (_, index) => ({
      ...base,
      id: `${id}-${index}`,
      partId: '3008',
      x: 4,
      y: 3.5 + 3 * index,
      z: 4,
      rotation: 90 as const,
    })),
  ];
  const quickly = (bricks: Brick[]) =>
    assessPhysicalFeasibility({ ...empty, bricks }, { ...options, quick: true });

  it('finds a balance around the change, and decides as the full check does', () => {
    // Two offset layers of 2 x 2 bricks on a baseplate, all joined, and a 1 x 1 brick added on top.
    const slab: Brick[] = [
      { ...base, id: 'plate', partId: '3867' },
      ...[0, 1].flatMap((layer) => {
        const across = 8 - layer;
        return Array.from({ length: across * across }, (_, index) => ({
          ...base,
          id: `slab-${layer}-${index}`,
          partId: '3003',
          x: layer + 2 * (index % across),
          y: 0.5 + 3 * layer,
          z: layer + 2 * Math.floor(index / across),
        }));
      }),
    ];
    const topped = [...slab, { ...base, id: 'topper', partId: '3005', x: 5, y: 6.5, z: 5 }];
    expect(validateAssembly({ ...empty, bricks: topped })).toEqual([]);
    // Solved in full once, as the workshop's display does, then edited.
    assessPhysicalFeasibility({ ...empty, bricks: slab }, options);
    const quick = quickly(topped);
    const full = assessPhysicalFeasibility({ ...empty, bricks: topped }, options);
    expect(quick.reasons.some((reason) => reason.startsWith('Quick check'))).toBe(true);
    expect(quick).toMatchObject({ status: full.status, gravity: 'balanced' });
    expect(quick.connectionStrength).toBe(full.connectionStrength);
  });

  it('refuses exactly what the full check refuses, naming the same joints', () => {
    assessPhysicalFeasibility({ ...empty, bricks: reach(8, 'heavy') }, options);
    const quick = quickly(reach(16, 'heavy'));
    const full = assessPhysicalFeasibility({ ...empty, bricks: reach(16, 'heavy') }, options);
    expect(quick).toMatchObject({
      status: 'infeasible',
      connectionStrength: 'exceeds-supplied-limit',
    });
    expect(quick.overloadedConnections).toEqual(full.overloadedConnections);
    expect(quick.reasons.some((reason) => reason.startsWith('Quick check'))).toBe(false);
  });

  it('solves in full when nothing has been solved to start from', () => {
    const fresh = reach(5, 'fresh');
    const quick = quickly(fresh);
    expect(quick.gravity).not.toBe('not-assessed');
    expect(quick.reasons.some((reason) => reason.startsWith('Quick check'))).toBe(false);
  });
});
