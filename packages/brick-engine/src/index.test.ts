import { MEASURED_PARTS } from './measured-parts.ts';
import { describe, expect, it } from 'vite-plus/test';
import {
  PARTS,
  INSERT_FRAME_PARTS,
  isMatchingInsertFrame,
  BUILDING_TECHNIQUE_IDS,
  createBuildingTechniqueExample,
  getBuildingTechniques,
  applyPatch,
  previewPatch,
  evaluateAssemblyPolicy,
  importAssembly,
  CATALOG_PART_MASSES,
  assessPhysicalFeasibility,
  getBuildabilityReport,
  getEngineCapabilities,
  getPartCapabilities,
  importPhysicalData,
  EXAMPLES,
  createDemoAssembly,
  createExampleAssembly,
  MAX_PHYSICS_PIECES,
  createExampleRegistry,
  exportLDraw,
  footprint,
  getBillOfMaterials,
  getConnectionSites,
  getLDrawTransform,
  getSideMountHosts,
  getPart,
  FACINGS,
  seatOnSideStuds,
  hasStudConnection,
  explainConnection,
  findPlacementCandidates,
  placeBrick,
  registerPart,
  removeBrick,
  resizeBuildArea,
  validateAssembly,
  MAX_BUILD_AREA,
  MAX_HEIGHT,
  MAX_PIECES,
} from './index';
import type { Assembly, Brick, ExampleDefinition } from './index';
import { parseLDrawColors } from './colors.ts';
import { getPartColorStatus, importPartColorEvidence } from './part-colors.ts';
import { COLORS, DEFAULT_PART_COLOR_EVIDENCE } from './index.ts';
import { planInstructionSteps } from './instructions.ts';

const empty: Assembly = { name: 'Test', bricks: [] };
const base: Brick = { id: 'base', partId: '3001', color: 4, x: 0, y: 0, z: 0, rotation: 0 };
/** Parts that fit the default 16-stud board, which the generic part tests are drawn on. */
const DEFAULT_BOARD_PARTS = PARTS.filter((part) => Math.max(part.width, part.depth) <= 16);
/** The smallest even board twice a part's length, so it fits side by side with a copy. */
const boardFor = (part: { width: number; depth: number }) =>
  Math.max(16, 2 * Math.max(part.width, part.depth));
/** The large museum takes too long to check piece by piece, so these tests use the smaller builds. */
const SMALL_EXAMPLES = EXAMPLES.filter((example) => example.expectedPieceCount < 2500);
const architecturalExpansionIds = [
  '3193a',
  '3192a',
  '60616a',
  '60623',
  '98283',
  '15533',
  '2877',
  '4216',
  '30136',
  '30137',
  '4070',
  '2357',
  '87087',
  '11211',
  '30414',
  '22885',
  '2412b',
  '3794b',
  '87580',
  '25269',
  '24246',
  '60581',
  '59349',
  '3185',
  '3633',
  '33303',
  '30055',
  '4286',
  '3298',
  '4161',
  '3297',
  '30363',
  '4460b',
  '3678b',
  '3660a',
  '3665a',
  '3747b',
  '54200',
  '85984',
  '35464',
  '11477',
  '15068',
  '50950',
  '6091',
  '60474',
  '4150',
  '18674',
  '3470',
  '3471',
  '6064',
  '30093',
  '2417',
  '32607',
  '24866',
  '4727',
  '30176',
  '6255',
  '3308',
  '92950',
  '4035',
  '60601',
  '60602',
  '86210',
  '2494',
  '60607',
  '2529',
  '60608',
  '57894',
  '15254',
  '20309',
  '30044',
  '57895',
];
/** Finishing tiles, rounded shapes, roof corners and facade details: no reviewed weight yet. */
const finishingAndRoundIds = [
  '10202',
  '14719',
  '5091',
  '5092',
  '35787',
  '22385',
  '1126',
  '5520',
  '66857',
  '27925',
  '79393',
  '27507',
  '67095',
  '7212',
  '35480',
  '77845',
  '18980',
  '7904',
  '30357',
  '30565',
  '6003',
  '22888',
  '11213',
  '74611',
  '85080',
  '48092',
  '2577',
  '47974',
  '87081',
  '37352',
  '6191',
  '24309',
  '61678',
  '93606',
  '42022',
  '44126',
  '3045',
  '3046',
  '3043',
  '3048b',
  '3675',
  '99301',
  '3676',
  '3685',
  '3688',
  '4740',
  '3957a',
  '38583',
  '38585',
  '3455',
  '6108',
  '6183',
  '6184',
  '12939',
  '30528',
  '5850',
  '3572',
  '13965',
  '80543',
  '2339',
  '14395',
  '16577',
  '14707',
  '18838',
  '4743',
  '2145',
  '19063',
  '30613',
  '18653',
  '78666',
  '30099',
  '6005',
  '88292',
  '43888',
  '4865b',
  '30413',
  '41769a',
  '41770a',
  '43722a',
  '43723a',
  '2039',
  '15332',
  '2423',
  '30374',
  '87994',
  '11090',
  '11216',
  '15303',
  '21699',
  '22484',
  '23443',
  '23444',
  '2486',
  '2583',
  '2714b',
  '2714a',
  '30095',
  '30359b',
  '30219',
  '30359a',
  '3484',
  '35365',
  '35654',
  '35366',
  '3803',
  '3628',
  '4095',
  '4042',
  '3813',
  '40942',
  '4083',
  '42445',
  '48729a',
  '55529',
  '6020',
  '48723',
  '48729b',
  '6190a',
  '62113',
  '49546',
  '48457',
  '4873',
  '66909',
  '68211',
  '7078',
  '6016',
  '6046',
  '7768',
  '84868',
  '88695',
  '89519',
  '92690',
  '95229',
  '6076',
  '6187',
  '6140',
  '99784',
  '99061',
  'u9531a',
  '63965a',
  '64727',
  '67131',
  '2432',
  '2540',
  '4081b',
  '60470a',
  '63868',
  '2335',
  '30367c',
  '43898',
  '3960',
  '59900',
  '4733',
  '47905',
  '99780',
  '87620',
  '44676a',
];

describe('connection-aware placement planning', () => {
  it('reports engine-owned insert rules and honest physics coverage', () => {
    expect(getPartCapabilities('60602')).toMatchObject({
      matchingInsertFrameId: '60593',
      contactPhysics: 'connection-cell-model',
    });
    const capabilities = getEngineCapabilities({
      ...empty,
      bricks: [{ ...base, partId: '3942c' }],
    });
    expect(capabilities.staticGravity).toEqual({
      maxPieces: 1000,
      maxContactVariables: 30000,
      withinPieceLimit: true,
      unsupportedPartIds: [],
      approximatedContactPartIds: ['3942c'],
      unknownConnectorPartIds: [],
      certification: 'not-certified',
    });
    expect(capabilities.placementSearch.inserts).toBe('not-enumerated');
    const part = getPartCapabilities('3001');
    part.connections.topStuds = [];
    expect(getPart('3001').connections.topStuds).toHaveLength(8);
  });

  it('returns only valid stud-aligned placements without changing the assembly', () => {
    const assembly = { ...empty, bricks: [base] };
    const before = structuredClone(assembly);
    const result = findPlacementCandidates(assembly, { partId: '3005', color: 4 });
    expect(result.candidates.length).toBeGreaterThan(0);
    for (const { brick, connection } of result.candidates) {
      expect(placeBrick(assembly, brick).ok).toBe(true);
      expect(brick.y).toBe(3);
      expect(connection.studSupports).toEqual([
        { brickId: 'base', sites: getConnectionSites(brick, 'bottom') },
      ]);
      expect(connection.strength).toBe('unknown');
    }
    expect(assembly).toEqual(before);
    expect(findPlacementCandidates(assembly, { partId: '3005', color: 4 })).toEqual(result);
  });

  it('does not invent support on tiles and preserves half-stud cone mounts', () => {
    const tile = { ...base, partId: '87079' };
    expect(
      findPlacementCandidates({ ...empty, bricks: [tile] }, { partId: '3005', color: 4 })
        .candidates,
    ).toEqual([]);
    const cone = { ...base, partId: '3942c' };
    const result = findPlacementCandidates(
      { ...empty, bricks: [cone] },
      {
        partId: '6141',
        color: 4,
        rotations: [0],
        supportId: base.id,
      },
    );
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].brick).toMatchObject({ x: 0.5, y: 6, z: 0.5 });
  });

  it('bounds searches and distinguishes truncation from an exhausted search', () => {
    expect(
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxCandidates: 1 }),
    ).toMatchObject({
      checked: 1,
      truncated: true,
      candidates: [expect.anything()],
    });
    expect(
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxChecks: 1 }),
    ).toMatchObject({ checked: 1, truncated: true });
    expect(() =>
      findPlacementCandidates(empty, { partId: '3005', color: 4, supportId: 'missing' }),
    ).toThrow('Support piece not found');
    expect(() =>
      findPlacementCandidates(empty, { partId: '3005', color: 4, maxChecks: 0 }),
    ).toThrow('Invalid placement search');
    expect(() =>
      findPlacementCandidates(
        { ...empty, bricks: [{ ...base, y: 3 }] },
        { partId: '3005', color: 4 },
      ),
    ).toThrow('Resolve assembly geometry');
  });

  it('finds collision-free candidates for rotated supports without reusing existing IDs', () => {
    for (const rotation of [0, 90, 180, 270] as const) {
      const support = { ...base, id: 'candidate', rotation, x: 2, z: 2 };
      const cap = { ...base, id: 'cap', partId: '3005', x: 2, z: 2, y: 3 };
      const assembly = { ...empty, bricks: [support, cap] };
      const result = findPlacementCandidates(assembly, {
        partId: '3023b',
        color: 4,
        supportId: support.id,
      });
      expect(result.candidates.length).toBeGreaterThan(0);
      const positions = result.candidates.map(
        ({ brick }) => `${brick.x}:${brick.y}:${brick.z}:${brick.rotation}`,
      );
      expect(new Set(positions).size).toBe(positions.length);
      for (const { brick } of result.candidates) {
        expect(brick.id).not.toBe(support.id);
        expect(placeBrick(assembly, brick).ok).toBe(true);
      }
    }
  });

  it('explains reviewed insert connections using the validator mapping', () => {
    const support = { ...base, partId: '3001' };
    const frame: Brick = { ...base, id: 'frame', partId: '3579', y: 3, z: 1, rotation: 90 };
    const door: Brick = { ...base, id: 'door', partId: '3193a', y: 3, z: 0.5, rotation: 90 };
    expect(explainConnection({ ...empty, bricks: [support, frame] }, door)).toMatchObject({
      insertFrames: ['frame'],
      issues: [],
    });
  });

  it('explains missing and existing support without treating fit as strength', () => {
    expect(explainConnection(empty, { ...base, y: 3 })).toMatchObject({
      grounded: false,
      studSupports: [],
      issues: [expect.objectContaining({ code: 'unsupported' })],
      strength: 'unknown',
    });
    expect(explainConnection({ ...empty, bricks: [base] }, base)).toMatchObject({
      grounded: true,
      issues: [],
    });
  });
});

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
    expect(assessPhysicalFeasibility(large, { estimateMissingMasses: true })).toMatchObject({
      status: 'unknown',
      gravity: 'not-assessed',
    });
  });
});

describe('part/color inventory evidence', () => {
  const input = {
    version: 1,
    source: {
      provider: 'rebrickable',
      url: 'https://cdn.rebrickable.com/media/downloads/inventory_parts.csv.gz',
      retrievedAt: '2026-07-31T00:00:00Z',
      mappingNote: 'Synthetic test mappings, not production catalog data.',
    },
    mappings: { parts: { '3023b': '3023' }, colors: { '4': 999 } },
    observations: [{ partId: '3023', colorId: 999, inventoryId: 123 }],
  };
  it('requires explicit part and color mappings rather than assuming matching IDs', () => {
    const evidence = importPartColorEvidence(input);
    expect(getPartColorStatus('3023b', 4, evidence)).toMatchObject({
      rendering: 'recognized',
      manufactured: 'observed',
      stock: 'unknown',
      rebrickablePartId: '3023',
      rebrickableColorId: 999,
      inventoryId: 123,
    });
    expect(getPartColorStatus('3023b', 36, evidence)).toMatchObject({
      manufactured: 'unknown',
      reason: 'unmapped-color',
    });
    expect(getPartColorStatus('3001', 4, evidence)).toMatchObject({
      manufactured: 'unknown',
      reason: 'unmapped-part',
    });
  });
  it('does not treat recognized colors or absence of observations as manufacturing or stock proof', () => {
    expect(getPartColorStatus('3001', 36)).toMatchObject({
      rendering: 'recognized',
      manufactured: 'unknown',
      stock: 'unknown',
      reason: 'no-data',
    });
    expect(
      getPartColorStatus('3023b', 4, importPartColorEvidence({ ...input, observations: [] })),
    ).toMatchObject({ manufactured: 'unknown', reason: 'not-observed' });
    expect(getPartColorStatus('3001', 999999)).toMatchObject({
      rendering: 'unknown',
      manufactured: 'unknown',
    });
  });
  it('validates provenance, reserved color IDs, observations, and ambiguous mappings', () => {
    expect(() => importPartColorEvidence({ ...input, version: 2 })).toThrow('version');
    expect(() =>
      importPartColorEvidence({
        ...input,
        source: { ...input.source, url: 'https://example.com/data' },
      }),
    ).toThrow('Rebrickable');
    expect(() =>
      importPartColorEvidence({
        ...input,
        source: { ...input.source, url: 'https://rebrickable.com/api/?key=secret' },
      }),
    ).toThrow('credentials');
    expect(() =>
      importPartColorEvidence({ ...input, mappings: { ...input.mappings, colors: { '16': 999 } } }),
    ).toThrow('color mapping');
    expect(() =>
      importPartColorEvidence({
        ...input,
        mappings: { ...input.mappings, colors: { '4': 999, '36': 999 } },
      }),
    ).toThrow('ambiguous');
    expect(() =>
      importPartColorEvidence({
        ...input,
        observations: [{ partId: '3023', colorId: 999, inventoryId: 0 }],
      }),
    ).toThrow('inventory ID');
  });
  it('deduplicates observations and freezes copied input data', () => {
    const evidence = importPartColorEvidence({
      ...input,
      observations: [...input.observations, ...input.observations],
    });
    expect(evidence.observations).toHaveLength(1);
    expect(Object.isFrozen(evidence.mappings.colors)).toBe(true);
    expect(Object.isFrozen(evidence.observations[0])).toBe(true);
    expect(evidence.mappings.colors).not.toBe(input.mappings.colors);
  });
});

describe('LDraw color definitions', () => {
  it('accepts all official colors in placement, BOM, and LDraw export but rejects contextual IDs', () => {
    for (const color of COLORS) {
      const brick = { ...base, color: color.id };
      const assembly = { name: 'Color check', bricks: [brick] };
      expect(placeBrick({ name: 'Color check', bricks: [] }, brick).ok).toBe(true);
      expect(validateAssembly(assembly)).toEqual([]);
      expect(getBillOfMaterials(assembly)[0].color).toBe(color.id);
      expect(exportLDraw(assembly)).toContain(`1 ${color.id} `);
    }
    for (const color of [16, 24, 999999])
      expect(placeBrick({ name: 'Contextual color', bricks: [] }, { ...base, color }).ok).toBe(
        false,
      );
    expect(DEFAULT_PART_COLOR_EVIDENCE.observations).toHaveLength(4136);
    expect(Object.keys(DEFAULT_PART_COLOR_EVIDENCE.mappings.parts)).toHaveLength(178);
    for (const part of PARTS)
      for (const color of [0, 1, 2, 4, 14, 15])
        expect(getPartColorStatus(part.id, color, DEFAULT_PART_COLOR_EVIDENCE).manufactured).toBe(
          DEFAULT_PART_COLOR_EVIDENCE.observations.some(
            (observation) =>
              observation.partId === DEFAULT_PART_COLOR_EVIDENCE.mappings.parts[part.id] &&
              observation.colorId === DEFAULT_PART_COLOR_EVIDENCE.mappings.colors[String(color)],
          )
            ? 'observed'
            : 'unknown',
        );
  });
  it('preserves color IDs, transparency, edges, finishes, and luminance', () => {
    const colors = parseLDrawColors(
      '0 !COLOUR Red CODE 4 VALUE #B40000 EDGE #333333\n0 !COLOUR Trans_Red CODE 36 VALUE #C91A09 EDGE #660D05 ALPHA 128\n0 !COLOUR Chrome_Blue CODE 61 VALUE #123456 EDGE 4 CHROME LUMINANCE 12',
    );
    expect(colors[0]).toEqual({
      id: 4,
      name: 'Red',
      hex: '#b40000',
      edge: '#333333',
      alpha: 255,
      luminance: 0,
      finish: 'solid',
    });
    expect(colors[1]).toMatchObject({ id: 36, name: 'Trans Red', alpha: 128 });
    expect(colors[2]).toMatchObject({ id: 61, edge: 4, finish: 'chrome', luminance: 12 });
  });
  it('excludes contextual codes and preserves detailed material definitions', () => {
    const colors = parseLDrawColors(
      '0 !COLOUR Main CODE 16 VALUE #FFFFFF EDGE #333333\n0 !COLOUR Edge CODE 24 VALUE #333333 EDGE #333333\n0 !COLOUR Glitter CODE 114 VALUE #123456 EDGE #333333 ALPHA 128 MATERIAL GLITTER VALUE #FFFFFF FRACTION 0.17 VFRACTION 0.2 SIZE 1',
    );
    expect(colors).toHaveLength(1);
    expect(colors[0]).toMatchObject({
      id: 114,
      finish: 'glitter',
      material: 'GLITTER VALUE #FFFFFF FRACTION 0.17 VFRACTION 0.2 SIZE 1',
    });
    expect(
      parseLDrawColors(
        '0 !COLOUR Cloth CODE 20000 VALUE #123456 EDGE #333333 MATERIAL FABRIC CANVAS',
      )[0],
    ).toMatchObject({ finish: 'fabric', material: 'FABRIC CANVAS' });
  });
  it('rejects malformed definitions and duplicate IDs', () => {
    expect(() =>
      parseLDrawColors('0 !COLOUR Broken CODE 4 VALUE #B40000 EDGE #333333 ALPHA 300'),
    ).toThrow('Invalid color');
    expect(() =>
      parseLDrawColors(
        '0 !COLOUR Red CODE 4 VALUE #B40000 EDGE #333333\n0 !COLOUR Other CODE 4 VALUE #000000 EDGE #333333',
      ),
    ).toThrow('Duplicate color');
  });
});

describe('architectural part families', () => {
  it('includes every architectural design in the complete catalogue sampler', () => {
    const assembly = createExampleAssembly('catalog-sampler');
    const architecturalParts = PARTS.filter(
      (part) =>
        part.clearance === 'reserved' ||
        ['arch', 'baseplate', 'cone', 'door', 'window', 'detail', 'foliage'].includes(
          part.family ?? '',
        ),
    );
    const included = assembly.bricks.filter((brick) =>
      architecturalParts.some((part) => part.id === brick.partId),
    );
    expect(included).toHaveLength(architecturalParts.length);
    expect(new Set(included.map((brick) => brick.partId))).toEqual(
      new Set(architecturalParts.map((part) => part.id)),
    );
    expect(validateAssembly(assembly)).toEqual([]);
    expect(assembly.bricks.every((brick) => brick.y === 0)).toBe(true);
    expect(getPartColorStatus('3193a', 4).manufactured).toBe('unknown');
    expect(getPartColorStatus('3192a', 4).manufactured).toBe('unknown');
    expect(assessPhysicalFeasibility(assembly)).toMatchObject({
      gravity: 'not-assessed',
      status: 'unknown',
    });
  });
  it('mounts foliage on real underside sites without inventing canopy connections', () => {
    for (const part of PARTS.filter((part) => part.family === 'foliage')) {
      expect(getPartColorStatus(part.id, 2).manufactured).toBe('unknown');
      for (const rotation of [0, 90, 180, 270] as const) {
        const plant = { ...base, partId: part.id, id: 'plant', y: 3, rotation };
        const receiver = getConnectionSites(plant, 'bottom')[0];
        const support = { ...base, partId: '3005', x: receiver.x - 0.5, z: receiver.z - 0.5 };
        expect(placeBrick({ ...empty, bricks: [support] }, plant).ok, part.id).toBe(true);
        expect(
          placeBrick({ ...empty, bricks: [{ ...support, x: support.x + 0.5 }] }, plant).ok,
          part.id,
        ).toBe(false);
        expect(getLDrawTransform(plant).y).toBe(-24 - (part.ldrawBaseY ?? part.height * 8));
        expect(assessPhysicalFeasibility({ ...empty, bricks: [support, plant] }).status).toBe(
          'unknown',
        );
      }
    }
    const tree = { ...base, partId: '3470' };
    expect(getConnectionSites(tree, 'top')).toEqual([]);
    expect(
      placeBrick(
        { ...empty, bricks: [tree] },
        { ...base, id: 'inside-canopy', partId: '3005', x: 4, y: 6, z: 4 },
      ).ok,
    ).toBe(false);
  });
  it('supports half-stud detail mounting while excluding non-building figure designs', () => {
    for (const id of architecturalExpansionIds) expect(getPart(id).id).toBe(id);
    for (const id of ['970', '973', '3626b']) expect(() => getPart(id)).toThrow('Unknown part');
    expect(getPart('3794b').connections.topStuds).toEqual([{ x: 0, z: 0.5 }]);
    expect(getPart('87580').connections.topStuds).toEqual([{ x: 0.5, z: 0.5 }]);
    const jumper = { ...base, partId: '87580' };
    expect(
      placeBrick(
        { ...empty, bricks: [jumper] },
        { ...base, id: 'cap', partId: '3005', x: 0.5, y: 1, z: 0.5 },
      ).ok,
    ).toBe(true);
    expect(getPart('60474').connections.topStuds).toHaveLength(12);
  });
  it('uses real half-plate baseplates with no underside stud receivers', () => {
    const foundation = { ...base, partId: '3867' };
    expect(getPart('3867')).toMatchObject({ height: 0.5, family: 'baseplate' });
    expect(getConnectionSites(foundation, 'bottom')).toEqual([]);
    expect(
      placeBrick({ ...empty, bricks: [foundation] }, { ...base, id: 'upper', y: 0.5 }).ok,
    ).toBe(true);
    expect(placeBrick({ ...empty, bricks: [foundation] }, { ...base, id: 'upper', y: 1 }).ok).toBe(
      false,
    );
    expect(placeBrick({ ...empty, bricks: [base] }, { ...foundation, id: 'upper', y: 3 }).ok).toBe(
      false,
    );
    expect(placeBrick(empty, { ...base, x: 0.25 }).ok).toBe(false);
  });
  it('connects centred cone studs with half-stud offsets without inventing corner studs', () => {
    const cone = { ...base, partId: '3942c' };
    expect(getConnectionSites(cone, 'top')).toEqual([{ x: 1, y: 6, z: 1 }]);
    expect(
      placeBrick(
        { ...empty, bricks: [cone] },
        { ...base, id: 'cap', partId: '6141', x: 0.5, y: 6, z: 0.5 },
      ).ok,
    ).toBe(true);
    expect(
      placeBrick({ ...empty, bricks: [cone] }, { ...base, id: 'cap', partId: '6141', y: 6 }).ok,
    ).toBe(false);
    expect(getConnectionSites({ ...base, partId: '3943b' }, 'top')).toHaveLength(4);
    expect(getConnectionSites({ ...base, partId: '6233' }, 'top')).toHaveLength(4);
  });
  it('supports arch legs but never treats the opening as an underside receiver', () => {
    const support = { ...base, partId: '3005' };
    expect(
      placeBrick({ ...empty, bricks: [support] }, { ...base, id: 'arch', partId: '3659', y: 3 }).ok,
    ).toBe(true);
    expect(
      placeBrick(
        { ...empty, bricks: [{ ...support, z: 1 }] },
        { ...base, id: 'arch', partId: '3659', y: 3 },
      ).ok,
    ).toBe(false);
  });
  it('retains integral hinge studs and the two centre studs of modern frames', () => {
    expect(getConnectionSites({ ...base, partId: '3193a' }, 'top')).toEqual([
      { x: 0.5, y: 12, z: 0.5 },
    ]);
    expect(getConnectionSites({ ...base, partId: '60596' }, 'top')).toHaveLength(2);
    expect(getConnectionSites({ ...base, partId: '60594' }, 'top')).toHaveLength(2);
  });
  it('supports a window insert only when a matching frame holds it in place', () => {
    const support = { ...base, partId: '3004', rotation: 90 as const };
    const frame = { ...base, id: 'frame', partId: '60593', y: 3, rotation: 90 as const };
    const pane = { ...base, id: 'pane', partId: '60602', y: 3, rotation: 90 as const };
    expect(placeBrick({ ...empty, bricks: [support, frame] }, pane).ok).toBe(true);
    expect(placeBrick(empty, pane).ok).toBe(false);
    expect(placeBrick({ ...empty, bricks: [support, frame] }, { ...pane, z: 0.5 }).ok).toBe(false);
    expect(placeBrick({ ...empty, bricks: [support, frame] }, { ...pane, rotation: 270 }).ok).toBe(
      false,
    );
    // An old build's whole window sitting inside the frame comes back as the frame's glass.
    const legacy = { ...pane, partId: '4035', z: 0.5 };
    expect(
      importAssembly({ name: 'Legacy pane', bricks: [support, frame, legacy] }).bricks[2],
    ).toMatchObject({ partId: '60602', x: 0, z: 0 });
  });
  it('stands a horse on its hooves, a saddle on the studs of its back and a rider on the saddle', () => {
    const ground = { ...base, id: 'ground', partId: '91405', color: 72, x: 0, y: 0, z: 0 };
    const horse = { ...base, id: 'horse', partId: '4493c01', x: 4, y: 1, z: 2 };
    const saddle = { ...base, id: 'saddle', partId: '4491b', x: 3, y: 8, z: 6 };
    const hips = { ...base, id: 'hips', partId: '3815c01', x: 4, y: 9, z: 5 };
    const torso = { ...base, id: 'torso', partId: '76382p00', x: 3, y: 14, z: 5 };
    const area = { name: 'Horse', buildArea: 16 };
    expect(validateAssembly({ ...area, bricks: [ground, horse] })).toEqual([]);
    expect(validateAssembly({ ...area, bricks: [ground, horse, saddle, hips, torso] })).toEqual([]);
    expect(hasStudConnection(horse, saddle)).toBe(true);
    expect(hasStudConnection(saddle, hips)).toBe(true);
    // Off the horse's back the saddle has no studs to sit on, and without the horse it hangs.
    expect(validateAssembly({ ...area, bricks: [ground, horse, { ...saddle, z: 9 }] })).not.toEqual(
      [],
    );
    expect(validateAssembly({ ...area, bricks: [ground, saddle] })).not.toEqual([]);
  });

  it('fits a door leaf into its matching door frame', () => {
    const support = { ...base, partId: '3001' };
    const frame = { ...base, id: 'door-frame', partId: '3579', y: 3, z: 1, rotation: 90 as const };
    const door = { ...base, id: 'door', partId: '3193a', y: 3, z: 0.5, rotation: 90 as const };
    expect(placeBrick({ ...empty, bricks: [support, frame] }, door).ok).toBe(true);
    expect(getLDrawTransform(door)).toMatchObject({ x: 10, y: -120, z: 30, rotation: 90 });
    const right = { ...door, partId: '3192a', z: 1 };
    expect(placeBrick({ ...empty, bricks: [support, frame] }, right).ok).toBe(true);
    expect(placeBrick({ ...empty, bricks: [support, frame] }, { ...right, z: 0.5 }).ok).toBe(false);
  });
  it('hangs 1 x 4 x 6 doors on the hinge pins at either end of their frame', () => {
    const support = { ...base, partId: '3001', rotation: 90 as const, x: 0, z: 0 };
    const frame = { ...base, id: 'door-frame', partId: '60596', y: 3, z: 1, rotation: 90 as const };
    const placed = { ...empty, bricks: [support, frame] };
    for (const partId of ['60616a', '60623']) {
      const door = { ...base, id: 'door', partId, y: 3, z: 0.5, rotation: 90 as const };
      expect(placeBrick(placed, door).ok, partId).toBe(true);
      expect(placeBrick(placed, { ...door, rotation: 270 }).ok, partId).toBe(true);
      expect(placeBrick(placed, { ...door, z: 1 }).ok, partId).toBe(false);
      expect(placeBrick({ ...empty, bricks: [support] }, door).ok, partId).toBe(false);
    }
  });
  it('hangs the older latticed pane in a 1 x 4 x 3 frame exactly as the newer one hangs', () => {
    const support = { ...base, partId: '3010', rotation: 90 as const };
    const frame = { ...base, id: 'frame', partId: '60594', y: 3, rotation: 90 as const };
    const placed = { ...empty, bricks: [support, frame] };
    for (const partId of ['2529', '60607']) {
      const left = { ...base, id: 'left', partId, x: 2, y: 3, rotation: 90 as const };
      const right: Brick = { ...left, id: 'right', x: 0, upsideDown: true };
      expect(placeBrick(placed, left).ok, partId).toBe(true);
      expect(placeBrick({ ...placed, bricks: [...placed.bricks, left] }, right).ok, partId).toBe(
        true,
      );
      // Not at the frame's own origin, where glass would go.
      expect(placeBrick(placed, { ...left, x: 0 }).ok, partId).toBe(false);
    }
  });
  it('hangs latticed casements in both ends of a 1 x 4 x 3 frame, one upside down', () => {
    const support = { ...base, partId: '3010', rotation: 90 as const };
    const frame = { ...base, id: 'frame', partId: '60594', y: 3, rotation: 90 as const };
    const placed = { ...empty, bricks: [support, frame] };
    // Turned like the frame the pane hangs from its pin at the frame's native -x end, which a
    // quarter-turned frame (native turn 180) puts at high world x.
    const left = { ...base, id: 'left', partId: '60607', x: 2, y: 3, rotation: 90 as const };
    const right: Brick = { ...left, id: 'right', x: 0, upsideDown: true };
    expect(placeBrick(placed, left).ok).toBe(true);
    expect(placeBrick({ ...placed, bricks: [...placed.bricks, left] }, right).ok).toBe(true);
    expect(placeBrick(placed, { ...left, x: 0 }).ok).toBe(false);
    expect(placeBrick(placed, { ...right, x: 2 }).ok).toBe(false);
    // Turned round, either pane would face into the building, away from the frame's pockets.
    expect(placeBrick(placed, { ...left, rotation: 270 }).ok).toBe(false);
    expect(placeBrick(placed, { ...right, rotation: 270 }).ok).toBe(false);
    expect(placeBrick({ ...empty, bricks: [support] }, left).ok).toBe(false);
    // Only parts that declare it can be fitted upside down.
    expect(placeBrick(placed, { ...frame, id: 'other', x: 4, upsideDown: true }).ok).toBe(false);
    // A whole build turned half round stays valid: the flag turns with it.
    const turned = [support, frame, left, right].map((brick) => ({
      ...brick,
      x: 8 - brick.x - footprint(brick).width,
      z: 8 - brick.z - footprint(brick).depth,
      rotation: ((brick.rotation + 180) % 360) as Brick['rotation'],
    }));
    expect(validateAssembly({ ...empty, buildArea: 16, bricks: turned })).toEqual([]);
    // The barred pane hangs the same way.
    const barred = [left, right].map((pane) => ({ ...pane, partId: '60608' }));
    expect(validateAssembly({ ...placed, bricks: [...placed.bricks, ...barred] })).toEqual([]);
    // The far pane is the same moulding upside down: its pin is at the bottom of the opening.
    const frameTransform = getLDrawTransform(frame);
    expect(getLDrawTransform(left)).toMatchObject({
      x: frameTransform.x + 33,
      y: frameTransform.y + 4,
      z: frameTransform.z - 3.5,
      matrix: [0, 0, 1, 0, 1, 0, -1, 0, 0],
    });
    expect(getLDrawTransform(right)).toMatchObject({
      x: frameTransform.x - 33,
      y: frameTransform.y + 68,
      z: frameTransform.z - 3.5,
      matrix: [0, 0, -1, 0, -1, 0, -1, 0, 0],
    });
    // A casement hangs where the frame's opening glass would, so the two do not share a frame.
    const glass = { ...frame, id: 'glass', partId: '86210' };
    expect(placeBrick({ ...placed, bricks: [...placed.bricks, glass] }, left).ok).toBe(false);
  });
  it('fills a thin-top 1 x 6 x 2 arch with a half-round window set in before it', () => {
    const jambs = [0, 5].map((x) => ({ ...base, id: `jamb-${x}`, partId: '3005', x }));
    const frames = [1, 3].map((x) => ({
      ...base,
      id: `frame-${x}`,
      partId: '60592',
      x,
      rotation: 90 as const,
    }));
    const posts = [0, 5].map((x) => ({ ...base, id: `post-${x}`, partId: '3005', x, y: 3 }));
    const fanlight = {
      ...base,
      id: 'fanlight',
      partId: '20309',
      x: 1,
      y: 6,
      rotation: 90 as const,
    };
    const arch = { ...base, id: 'arch', partId: '15254', y: 6, rotation: 90 as const };
    const bricks = [...jambs, ...frames, ...posts, fanlight, arch];
    expect(validateAssembly({ ...empty, bricks })).toEqual([]);
    // Turned the other way round it still fits; off centre it runs into the arch's legs.
    expect(
      validateAssembly({
        ...empty,
        bricks: [...bricks.slice(0, -2), { ...fanlight, rotation: 270 }, arch],
      }),
    ).toEqual([]);
    expect(
      validateAssembly({ ...empty, bricks: [...bricks.slice(0, -2), { ...fanlight, x: 2 }, arch] }),
    ).not.toEqual([]);
    // Other arches leave no room for it.
    expect(
      validateAssembly({ ...empty, bricks: [...bricks.slice(0, -1), { ...arch, partId: '3307' }] }),
    ).not.toEqual([]);
    // The arch comes down over the window, not the other way round.
    const steps = planInstructionSteps({ ...empty, bricks });
    const order = steps.flatMap((step) => step.brickIds);
    expect(order.indexOf('fanlight')).toBeLessThan(order.indexOf('arch'));
  });
  it('lets a rounded-top window and its lattice pane rise into a 1 x 4 arch', () => {
    const jambs = [0, 3].flatMap((x) =>
      [0, 3, 6].map((y) => ({ ...base, id: `jamb-${x}-${y}`, partId: '3005', x, y })),
    );
    const sill = { ...base, id: 'sill', partId: '3004', x: 1, rotation: 90 as const };
    const casement = {
      ...base,
      id: 'casement',
      partId: '30044',
      x: 1,
      y: 3,
      rotation: 90 as const,
    };
    const pane = { ...casement, id: 'pane', partId: '30046' };
    const arch = { ...base, id: 'arch', partId: '3659', y: 9, rotation: 90 as const };
    const bricks = [...jambs, sill, casement, pane, arch];
    expect(validateAssembly({ ...empty, bricks })).toEqual([]);
    // A window that does not reach the arch, or that rises past it, is not an infill.
    const lowered = [...jambs, sill, { ...casement, y: 1 }, { ...pane, y: 1 }, arch];
    expect(validateAssembly({ ...empty, bricks: lowered })).not.toEqual([]);
    const crossed = [...jambs, sill, casement, pane, { ...arch, y: 6 }];
    expect(validateAssembly({ ...empty, bricks: crossed })).not.toEqual([]);
    // The arch comes down over the window and its pane.
    const order = planInstructionSteps({ ...empty, bricks }).flatMap((step) => step.brickIds);
    expect(order.indexOf('casement')).toBeLessThan(order.indexOf('arch'));
    expect(order.indexOf('pane')).toBeLessThan(order.indexOf('arch'));
  });
  it('glazes the three-light 1 x 4 x 6 frame', () => {
    const support = { ...base, partId: '3010', rotation: 90 as const };
    const frame = { ...base, id: 'frame', partId: '57894', y: 3, rotation: 90 as const };
    const glass = { ...frame, id: 'glass', partId: '57895' };
    expect(placeBrick({ ...empty, bricks: [support, frame] }, glass).ok).toBe(true);
    expect(placeBrick({ ...empty, bricks: [support] }, glass).ok).toBe(false);
    // The glass hangs 4.5 LDU below the top of the frame and 3 LDU in front of its middle.
    const pins = getLDrawTransform(frame);
    expect(getLDrawTransform(glass)).toMatchObject({ x: pins.x, y: pins.y + 4.5, z: pins.z + 3 });
  });
  it('swaps legacy 1 x 3 x 3 doors for the doors that fit 1 x 3 x 4 frames on import', () => {
    const support = { ...base, partId: '3001' };
    const frame = { ...base, id: 'frame', partId: '3579', y: 3, z: 1, rotation: 90 as const };
    const legacy = (partId: string) => ({
      name: 'Legacy doors',
      bricks: [support, frame, { ...base, id: 'door', partId, y: 3, z: 0.5, rotation: 90 }],
    });
    expect(importAssembly(legacy('801a')).bricks[2]).toMatchObject({ partId: '3193a', z: 0.5 });
    expect(importAssembly(legacy('802a')).bricks[2]).toMatchObject({ partId: '3192a', z: 1 });
  });
});

describe('basic part families', () => {
  it('connects tall bricks at their actual plate height, not at ordinary brick height', () => {
    const tall = { ...base, partId: '2453b' };
    expect(getPart(tall.partId)).toMatchObject({ height: 15, family: 'tall' });
    expect(
      placeBrick({ ...empty, bricks: [tall] }, { ...base, id: 'upper', partId: '3005', y: 15 }).ok,
    ).toBe(true);
    expect(
      placeBrick({ ...empty, bricks: [tall] }, { ...base, id: 'upper', partId: '3005', y: 3 }).ok,
    ).toBe(false);
  });
  it.each([0, 90, 180, 270] as const)(
    'limits slope studs to the high rear row at %s degrees',
    (rotation) => {
      const slope = { ...base, partId: '3039', rotation };
      const studs = getConnectionSites(slope, 'top');
      expect(studs).toHaveLength(2);
      for (const x of [0, 1])
        for (const z of [0, 1]) {
          const upper = { ...base, id: 'upper', partId: '3005', x, z, y: 3 };
          const rear =
            rotation === 0
              ? z === 1
              : rotation === 90
                ? x === 1
                : rotation === 180
                  ? z === 0
                  : x === 0;
          expect(placeBrick({ ...empty, bricks: [slope] }, upper).ok).toBe(rear);
        }
      const transform = getLDrawTransform(slope);
      const cosine = Math.round(Math.cos((rotation * Math.PI) / 180));
      const sine = Math.round(Math.sin((rotation * Math.PI) / 180));
      const corners = [-20, 20].flatMap((nativeX) =>
        [-30, 10].map((nativeZ) => ({
          x: transform.x + cosine * nativeX + sine * nativeZ,
          z: transform.z - sine * nativeX + cosine * nativeZ,
        })),
      );
      expect(Math.min(...corners.map((corner) => corner.x))).toBe(0);
      expect(Math.min(...corners.map((corner) => corner.z))).toBe(0);
      expect(Math.max(...corners.map((corner) => corner.x))).toBe(40);
      expect(Math.max(...corners.map((corner) => corner.z))).toBe(40);
    },
  );
  it.each(PARTS.filter((part) => part.shape))(
    'assesses $id standing on the floor with its approximated contacts',
    (part) => {
      const assessment = assessPhysicalFeasibility(
        { ...empty, buildArea: boardFor(part), bricks: [{ ...base, partId: part.id }] },
        { estimateMissingMasses: true },
      );
      expect(assessment).toMatchObject({
        status: 'unknown',
        gravity: 'balanced',
        connectionStrength: 'within-supplied-limit',
        minimumStudTensionNewtons: 0,
      });
      expect(assessment.totalMassGrams).toBeGreaterThan(0);
      expect(assessment.assumptions.join(' ')).toContain('Shaped parts bear only where');
      expect(
        getBuildabilityReport(assessment).checks.find((check) => check.id === 'gravity')?.status,
      ).toBe('estimated');
    },
  );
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
  // The Jail Tower's gravity is solved with HiGHS in physics-solver.test.ts: the built-in simplex
  // fallback takes minutes on its thin hollow walls.
  it.each(SMALL_EXAMPLES.filter(({ id }) => id !== 'jail-tower'))(
    'assesses gravity for the $name example',
    ({ id }) => {
      const assembly = createExampleAssembly(id);
      const report = assessPhysicalFeasibility(assembly, { estimateMissingMasses: true });
      // Past the solver's cap only tipping is decided; nothing may tip.
      if (assembly.bricks.length > MAX_PHYSICS_PIECES) {
        expect(report.gravity).toBe('not-assessed');
        expect(report.groundedGroups.some((group) => group.tips)).toBe(false);
      } else expect(['balanced', 'requires-clutch']).toContain(report.gravity);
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

describe('tile connections', () => {
  it.each(PARTS.filter((part) => part.kind === 'tile'))(
    'attaches $id underneath but provides no studs in any rotation',
    (part) => {
      for (const rotation of [0, 90, 180, 270] as const) {
        const tile = { ...base, id: 'tile', partId: part.id, y: 3, rotation };
        const size = footprint(tile);
        const support = {
          ...base,
          partId: '4204',
          rotation,
        };
        const assembly = { ...empty, bricks: [support, tile] };
        expect(validateAssembly(assembly)).toEqual([]);
        expect(getConnectionSites(tile, 'top')).toEqual([]);
        // Plain tiles hold on every cell; shaped ones only where their mesh covers a stud.
        expect(getConnectionSites(tile, 'bottom')).toHaveLength(
          part.shape ? part.connections.bottomReceivers.length : size.width * size.depth,
        );
        expect(hasStudConnection(support, tile)).toBe(true);
        const upper = { ...base, id: 'upper', partId: '3024', y: 4 };
        expect(hasStudConnection(tile, upper)).toBe(false);
        expect(placeBrick(assembly, upper)).toMatchObject({
          ok: false,
          issues: [expect.objectContaining({ code: 'unsupported' })],
        });
        expect(removeBrick(assembly, support.id).ok).toBe(false);
        expect(removeBrick(assembly, tile.id).ok).toBe(true);
        expect(exportLDraw(assembly)).toContain(`${part.id}.dat`);
      }
    },
  );
  it('does not count a smooth tile as an alternate stud support', () => {
    const tile = { ...base, id: 'tile', partId: '3070b' };
    const plate = { ...base, id: 'plate', partId: '3024', x: 1 };
    const upper = { ...base, id: 'upper', partId: '3069b', y: 1, rotation: 90 as const };
    const assembly = { ...empty, bricks: [tile, plate, upper] };
    expect(validateAssembly(assembly)).toEqual([]);
    expect(hasStudConnection(tile, upper)).toBe(false);
    expect(hasStudConnection(plate, upper)).toBe(true);
    expect(removeBrick(assembly, tile.id).ok).toBe(true);
    expect(removeBrick(assembly, plate.id).ok).toBe(false);
  });
});

describe('upright brick engine', () => {
  it('matches brute-force support and collision results across half-unit grid bucket boundaries', () => {
    // Resting parts stand without studs, which the brute force leaves out.
    const STUD_ONLY_PARTS = DEFAULT_BOARD_PARTS.filter((part) => !part.rests);
    let seed = 104729;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let sample = 0; sample < 150; sample++) {
      const bricks = Array.from({ length: 25 }, (_, index) => {
        const part = STUD_ONLY_PARTS[Math.floor(random() * STUD_ONLY_PARTS.length)];
        const rotation = ([0, 90, 180, 270] as const)[Math.floor(random() * 4)];
        const size = footprint({ ...base, partId: part.id, rotation });
        return {
          ...base,
          id: `sample-${index}`,
          partId: part.id,
          rotation,
          x: Math.floor(random() * (16 - size.width) * 2) / 2,
          z: Math.floor(random() * (16 - size.depth) * 2) / 2,
          y: [0, 0.5, 1, 3, 6, 9, 15, 18][Math.floor(random() * 8)],
        };
      });
      const expected: [string, string][] = [];
      const grounded = new Set<string>();
      for (const brick of bricks.toSorted((first, second) => first.y - second.y)) {
        if (
          brick.y === 0 ||
          bricks.some((support) => grounded.has(support.id) && hasStudConnection(support, brick))
        )
          grounded.add(brick.id);
        else expected.push(['unsupported', brick.id]);
      }
      for (const [index, brick] of bricks.entries())
        for (const other of bricks.slice(index + 1)) {
          const first = footprint(brick);
          const second = footprint(other);
          if (
            brick.x < other.x + second.width &&
            brick.x + first.width > other.x &&
            brick.z < other.z + second.depth &&
            brick.z + first.depth > other.z &&
            brick.y < other.y + second.height &&
            brick.y + first.height > other.y
          )
            expected.push(['collision', brick.id], ['collision', other.id]);
        }
      expect(
        validateAssembly({ ...empty, bricks }).map((issue) => [issue.code, issue.brickId]),
      ).toEqual(expected);
    }
  });
  it('contains 734 unique building and foliage parts with explicit connection sites', () => {
    expect(PARTS).toHaveLength(734);
    expect(new Set(PARTS.map((part) => part.id)).size).toBe(734);
    expect(PARTS.filter((part) => part.family === 'tall')).toHaveLength(10);
    expect(PARTS.filter((part) => part.family === 'slope')).toHaveLength(35);
    expect(PARTS.filter((part) => part.family === 'round')).toHaveLength(38);
    for (const [family, count] of [
      ['arch', 33],
      ['baseplate', 2],
      ['cone', 5],
      ['door', 7],
      ['window', 17 + MEASURED_PARTS.filter((part) => part.family === 'window').length],
      ['detail', 132 + MEASURED_PARTS.filter((part) => part.family === 'detail').length],
      ['foliage', 11],
    ] as const)
      expect(PARTS.filter((part) => part.family === family)).toHaveLength(count);
    for (const part of PARTS) {
      expect(part.height).toBeGreaterThan(0);
      expect(Number.isInteger(part.height * 2)).toBe(true);
      for (const [surface, sites] of Object.entries(part.connections)) {
        if (
          part.clearance !== 'reserved' &&
          (!part.family || ['tall', 'slope', 'round'].includes(part.family))
        )
          expect(sites).toHaveLength(
            surface === 'topStuds'
              ? part.kind === 'tile'
                ? 0
                : part.shape === 'slope'
                  ? part.width
                  : part.width * part.depth
              : part.width * part.depth,
          );
        expect(new Set(sites.map((site) => `${site.x}:${site.z}`)).size).toBe(sites.length);
        expect(
          sites.every(
            (site) =>
              Number.isInteger(site.x * 2) &&
              Number.isInteger(site.z * 2) &&
              site.x >= 0 &&
              site.x < part.width &&
              site.z >= 0 &&
              site.z < part.depth,
          ),
        ).toBe(true);
      }
    }
  });
  it.each(PARTS)(
    'validates $id placement, collisions, support, removal, and export in all rotations',
    (part) => {
      const area = boardFor(part);
      const empty: Assembly = { name: 'Test', buildArea: area, bricks: [] };
      for (const rotation of [0, 90, 180, 270] as const) {
        const brick = { ...base, partId: part.id, rotation };
        const size = footprint(brick);
        expect(placeBrick(empty, brick).ok).toBe(true);
        expect(
          validateAssembly({ ...empty, bricks: [{ ...brick, y: MAX_HEIGHT + 1 - part.height }] }),
        ).toContainEqual(expect.objectContaining({ code: 'invalid' }));
        expect(placeBrick(empty, { ...brick, x: area - size.width, z: area - size.depth }).ok).toBe(
          true,
        );
        // A part with bodies fills less than its box, so it must overhang by more to leave the board.
        const over = part.bodies ? 3 : 1;
        expect(placeBrick(empty, { ...brick, x: area + over - size.width }).ok).toBe(false);
        expect(placeBrick(empty, { ...brick, z: area + over - size.depth }).ok).toBe(false);
        expect(
          placeBrick(
            { ...empty, bricks: [brick] },
            { ...brick, id: 'collision', x: part.bodies ? 1 : size.width - 1 },
          ).ok,
        ).toBe(false);
        expect(
          placeBrick({ ...empty, bricks: [brick] }, { ...brick, id: 'adjacent', x: size.width }).ok,
        ).toBe(size.width * 2 <= area);
        let upper = { ...brick, id: 'upper', y: part.height };
        const connection = getConnectionSites(brick, 'top')
          .flatMap((stud) =>
            getConnectionSites(upper, 'bottom').map((receiver) => ({ stud, receiver })),
          )
          .find(
            ({ stud, receiver }) =>
              stud.x >= receiver.x &&
              stud.z >= receiver.z &&
              stud.x - receiver.x + size.width <= area &&
              stud.z - receiver.z + size.depth <= area,
          );
        if (!connection) {
          // A resting part stands on the one below without studs, as a wheel on the road.
          expect(placeBrick({ ...empty, bricks: [brick] }, upper)).toMatchObject(
            part.rests
              ? { ok: true }
              : { ok: false, issues: [expect.objectContaining({ code: 'unsupported' })] },
          );
          expect(removeBrick({ ...empty, bricks: [brick] }, brick.id).ok).toBe(true);
          expect(getBillOfMaterials({ ...empty, bricks: [brick] })).toEqual([
            { partId: part.id, color: 4, quantity: 1 },
          ]);
          expect(exportLDraw({ ...empty, bricks: [brick] })).toContain(`${part.id}.dat`);
          continue;
        }
        const { stud, receiver } = connection;
        upper = { ...upper, x: stud.x - receiver.x, z: stud.z - receiver.z };
        const stack = { ...empty, bricks: [upper, brick] };
        expect(validateAssembly(stack)).toEqual([]);
        expect(removeBrick(stack, brick.id).ok).toBe(false);
        expect(removeBrick(stack, upper.id).ok).toBe(true);
        expect(hasStudConnection(brick, upper)).toBe(true);
        expect(getBillOfMaterials(stack)).toEqual([{ partId: part.id, color: 4, quantity: 2 }]);
        expect(
          exportLDraw(stack)
            .split('\n')
            .filter((line) => line.startsWith('1 ')),
        ).toHaveLength(2);
        expect(exportLDraw(stack)).toContain(`${part.id}.dat`);
        expect(exportLDraw(stack)).toContain('0 STEP');
      }
    },
  );
  // Every part pair in every rotation is ~1M validations, so each lower rotation gets its own
  // test (and timeout) instead of one test that grows past its budget as parts are added.
  it.each([0, 90, 180, 270] as const)(
    'connects supported part pairs only when the lower part (rotated %i) provides an aligned stud',
    (lowerRotation) => {
      // Mismatches are gathered and checked once: an expect per pair costs more than the pair.
      const mismatches: string[] = [];
      for (const lowerPart of DEFAULT_BOARD_PARTS)
        for (const upperPart of DEFAULT_BOARD_PARTS) {
          for (const upperRotation of [0, 90, 180, 270] as const) {
            const lower = { ...base, partId: lowerPart.id, rotation: lowerRotation };
            const size = footprint(lower);
            const upperSize = footprint({ ...base, partId: upperPart.id, rotation: upperRotation });
            const upper = {
              ...base,
              id: 'upper',
              partId: upperPart.id,
              rotation: upperRotation,
              x: Math.min(size.width - 1, 16 - upperSize.width),
              z: Math.min(size.depth - 1, 16 - upperSize.depth),
              y: lowerPart.height,
            };
            const issues = validateAssembly({ ...empty, bricks: [lower, upper] });
            const receivers = getConnectionSites(upper, 'bottom');
            const connects = getConnectionSites(lower, 'top').some((stud) =>
              receivers.some((receiver) => stud.x === receiver.x && stud.z === receiver.z),
            );
            // A resting part also stands on the lower part's top, studs or not.
            const supported = connects || !!upperPart.rests;
            if (
              supported
                ? issues.length
                : issues.length !== 1 ||
                  issues[0].brickId !== 'upper' ||
                  issues[0].code !== 'unsupported'
            )
              mismatches.push(
                `${upperPart.id}@${upperRotation} on ${lowerPart.id}: ${JSON.stringify(issues)}`,
              );
          }
        }
      expect(mismatches).toEqual([]);
    },
    120_000,
  );
  it('accepts a grounded brick without mutating its input', () => {
    const result = placeBrick(empty, base);
    expect(result.ok).toBe(true);
    expect(empty.bricks).toHaveLength(0);
  });
  it('registers envelope-only runtime parts without inventing connections', () => {
    const part = {
      id: 'runtime-envelope-test',
      name: 'Runtime envelope test',
      width: 1,
      depth: 1,
      height: 3,
      kind: 'brick' as const,
      family: 'detail' as const,
      shape: 'detail' as const,
      ldrawRotation: 0 as const,
      connections: { topStuds: [], bottomReceivers: [] },
    };
    registerPart(part);
    expect(getPart(part.id)).toEqual(part);
    expect(getConnectionSites({ ...base, partId: part.id }, 'top')).toEqual([]);
    expect(placeBrick(empty, { ...base, partId: part.id }).ok).toBe(true);
    expect(
      placeBrick(
        { ...empty, bricks: [base] },
        { ...base, id: 'runtime-upper', partId: part.id, y: 3 },
      ).ok,
    ).toBe(true);
    expect(
      validateAssembly({
        ...empty,
        bricks: [
          base,
          { ...base, id: 'runtime-middle', partId: part.id, y: 3 },
          { ...base, id: 'curated-upper', partId: '3005', y: 6 },
        ],
      }),
    ).toEqual([]);
    const envelopeAssembly = {
      ...empty,
      bricks: [
        base,
        { ...base, id: 'runtime-middle', partId: part.id, y: 3 },
        { ...base, id: 'curated-upper', partId: '3005', y: 6 },
      ],
    };
    const assessment = assessPhysicalFeasibility(envelopeAssembly);
    expect(assessment.connectionModel).toBe('unknown');
    expect(
      getBuildabilityReport(assessment).checks.find((check) => check.id === 'geometry'),
    ).toMatchObject({
      status: 'unknown',
      detail: expect.stringContaining('connector geometry is unknown'),
    });
    expect(placeBrick(empty, { ...base, id: 'floating-runtime', partId: part.id, y: 3 }).ok).toBe(
      false,
    );
    expect(() => registerPart({ ...part, id: 'runtime-invalid-test', width: 0 })).toThrow(
      'Invalid runtime part definition',
    );
  });
  it('rejects overlapping bricks but allows edge contact', () => {
    const assembly = { ...empty, bricks: [base] };
    expect(placeBrick(assembly, { ...base, id: 'overlap', x: 1 }).ok).toBe(false);
    expect(placeBrick(assembly, { ...base, id: 'neighbor', x: 2 }).ok).toBe(true);
  });
  it('connects an upper brick at the exact top surface', () => {
    const assembly = { ...empty, bricks: [base] };
    expect(placeBrick(assembly, { ...base, id: 'top', y: 3 }).ok).toBe(true);
    expect(placeBrick(assembly, { ...base, id: 'floating', y: 4 }).ok).toBe(false);
  });
  it('rotates explicit connection sites around the minimum footprint corner', () => {
    const part = {
      ...getPart('3001'),
      connections: { topStuds: [{ x: 0, z: 1 }], bottomReceivers: [] },
    };
    const expected = [
      { x: 3.5, y: 6, z: 6.5 },
      { x: 4.5, y: 6, z: 6.5 },
      { x: 4.5, y: 6, z: 7.5 },
      { x: 5.5, y: 6, z: 5.5 },
    ];
    for (const [index, rotation] of ([0, 90, 180, 270] as const).entries()) {
      const brick = { ...base, x: 3, y: 3, z: 5, rotation };
      expect(getConnectionSites(brick, 'top', part)).toEqual([expected[index]]);
      expect(getConnectionSites(brick, 'bottom', part)).toEqual([]);
    }
  });
  it('requires stud and underside contact on the exact height plane', () => {
    expect(hasStudConnection(base, { ...base, id: 'upper', x: 1, z: 3, y: 3 })).toBe(true);
    expect(hasStudConnection(base, { ...base, id: 'upper', x: 2, y: 3 })).toBe(false);
    expect(hasStudConnection(base, { ...base, id: 'upper', y: 4 })).toBe(false);
    expect(
      hasStudConnection({ ...base, rotation: 90 }, { ...base, id: 'upper', x: 3, z: 1, y: 3 }),
    ).toBe(true);
  });
  it('rejects overlapping bodies with absent or misaligned connection sites', () => {
    const original = getPart('3001');
    const lowerPart = {
      ...original,
      connections: { ...original.connections, topStuds: [{ x: 0, z: 1 }] },
    };
    const upperPart = {
      ...original,
      connections: { ...original.connections, bottomReceivers: [{ x: 0, z: 0 }] },
    };
    const upper = { ...base, id: 'upper', y: 3 };
    expect(hasStudConnection(base, upper, lowerPart, upperPart)).toBe(false);
    expect(hasStudConnection(base, { ...upper, rotation: 90 }, lowerPart, upperPart)).toBe(true);
    expect(
      hasStudConnection(
        base,
        upper,
        { ...original, connections: { ...original.connections, topStuds: [] } },
        original,
      ),
    ).toBe(false);
    expect(
      hasStudConnection(base, upper, original, {
        ...original,
        connections: { ...original.connections, bottomReceivers: [] },
      }),
    ).toBe(false);
    expect(original.connections.topStuds).toHaveLength(8);
    expect(original.connections.bottomReceivers).toHaveLength(8);
  });
  it.each(['3008', '3460'])(
    'accepts $0 at the maximum supported height and rejects overflow',
    (partId) => {
      const part = getPart(partId);
      const tower = Array.from({ length: MAX_HEIGHT / part.height }, (_, index) => ({
        ...base,
        id: `level-${index}`,
        partId,
        y: index * part.height,
      }));
      expect(validateAssembly({ ...empty, bricks: tower })).toEqual([]);
      expect(
        placeBrick({ ...empty, bricks: tower }, { ...base, id: 'overflow', partId, y: MAX_HEIGHT })
          .ok,
      ).toBe(false);
    },
  );
  it('rejects floating support chains', () => {
    const issues = validateAssembly({
      ...empty,
      bricks: [
        { ...base, y: 3 },
        { ...base, id: 'upper', y: 6 },
      ],
    });
    expect(issues.filter((issue) => issue.code === 'unsupported')).toHaveLength(2);
  });
  it('swaps the footprint on a quarter turn', () => {
    expect(footprint({ ...base, rotation: 90 })).toEqual({ width: 4, depth: 2, height: 3 });
  });
  it('rejects unsupported parts, colors, coordinates, rotations, and duplicate IDs', () => {
    for (const change of [
      { partId: 'unknown' },
      { color: 999 },
      { x: -1 },
      { y: 0.5 },
      { x: NaN },
      { x: 15 },
      { y: MAX_HEIGHT },
      { rotation: 45 },
    ]) {
      expect(placeBrick(empty, { ...base, ...change } as Brick).ok).toBe(false);
    }
    expect(placeBrick({ ...empty, bricks: [base] }, base).ok).toBe(false);
  });
  it('prevents removing a support and allows removing the top brick', () => {
    const assembly = { ...empty, bricks: [base, { ...base, id: 'top', y: 3 }] };
    expect(removeBrick(assembly, 'base').ok).toBe(false);
    expect(removeBrick(assembly, 'top').ok).toBe(true);
    expect(removeBrick(assembly, 'missing').ok).toBe(false);
  });
  it('ships a valid demo with a complete bill of materials', () => {
    const demo = createDemoAssembly();
    expect(validateAssembly(demo)).toEqual([]);
    expect(getBillOfMaterials(demo).reduce((total, entry) => total + entry.quantity, 0)).toBe(
      demo.bricks.length,
    );
  });
  it('exports LDraw coordinates and layer steps', () => {
    const assembly = {
      ...empty,
      bricks: [base, { ...base, id: 'top', y: 3, rotation: 90 as const }],
    };
    expect(exportLDraw(assembly)).toContain('1 4 20 -24 40 0 0 1 0 1 0 -1 0 0 3001.dat');
    expect(exportLDraw(assembly)).toContain('0 STEP');
    expect(exportLDraw(assembly)).toContain('1 4 40 -48 20 -1 0 0 0 1 0 0 0 -1 3001.dat');
    expect(() => exportLDraw({ ...empty, bricks: [{ ...base, y: 4 }] })).toThrow();
  });
  it.each([
    { id: '3001', halfWidth: 40, halfDepth: 20, bodyHeight: 24 },
    { id: '3003', halfWidth: 20, halfDepth: 20, bodyHeight: 24 },
    { id: '3004', halfWidth: 20, halfDepth: 10, bodyHeight: 24 },
    { id: '3005', halfWidth: 10, halfDepth: 10, bodyHeight: 24 },
    { id: '3622', halfWidth: 30, halfDepth: 10, bodyHeight: 24 },
    { id: '3010', halfWidth: 40, halfDepth: 10, bodyHeight: 24 },
    { id: '3009', halfWidth: 60, halfDepth: 10, bodyHeight: 24 },
    { id: '3008', halfWidth: 80, halfDepth: 10, bodyHeight: 24 },
    { id: '3002', halfWidth: 30, halfDepth: 20, bodyHeight: 24 },
    { id: '2456', halfWidth: 60, halfDepth: 20, bodyHeight: 24 },
    { id: '6111', halfWidth: 100, halfDepth: 10, bodyHeight: 24 },
    { id: '3020', halfWidth: 40, halfDepth: 20, bodyHeight: 8 },
    { id: '3022', halfWidth: 20, halfDepth: 20, bodyHeight: 8 },
    { id: '3024', halfWidth: 10, halfDepth: 10, bodyHeight: 8 },
    { id: '3023b', halfWidth: 20, halfDepth: 10, bodyHeight: 8 },
    { id: '3623', halfWidth: 30, halfDepth: 10, bodyHeight: 8 },
    { id: '3710', halfWidth: 40, halfDepth: 10, bodyHeight: 8 },
    { id: '3666', halfWidth: 60, halfDepth: 10, bodyHeight: 8 },
    { id: '3460', halfWidth: 80, halfDepth: 10, bodyHeight: 8 },
    { id: '3021', halfWidth: 30, halfDepth: 20, bodyHeight: 8 },
    { id: '3795', halfWidth: 60, halfDepth: 20, bodyHeight: 8 },
    { id: '3070b', halfWidth: 10, halfDepth: 10, bodyHeight: 8 },
    { id: '3069b', halfWidth: 20, halfDepth: 10, bodyHeight: 8 },
    { id: '63864', halfWidth: 30, halfDepth: 10, bodyHeight: 8 },
    { id: '2431', halfWidth: 40, halfDepth: 10, bodyHeight: 8 },
    { id: '3068b', halfWidth: 20, halfDepth: 20, bodyHeight: 8 },
    { id: '87079', halfWidth: 40, halfDepth: 20, bodyHeight: 8 },
  ])(
    'maps measured native $id bounds and exports to the footprint in every orientation',
    ({ id, halfWidth, halfDepth, bodyHeight }) => {
      for (const rotation of [0, 90, 180, 270] as const) {
        const brick = { ...base, partId: id, x: 3, y: 3, z: 5, rotation };
        const transform = getLDrawTransform(brick);
        const cosine = Math.round(Math.cos((transform.rotation * Math.PI) / 180));
        const sine = Math.round(Math.sin((transform.rotation * Math.PI) / 180));
        const corners = [-halfWidth, halfWidth].flatMap((nativeX) =>
          [-halfDepth, halfDepth].map((nativeZ) => ({
            x: transform.x + cosine * nativeX + sine * nativeZ,
            z: transform.z - sine * nativeX + cosine * nativeZ,
          })),
        );
        const size = footprint(brick);
        expect(Math.min(...corners.map((corner) => corner.x))).toBe(brick.x * 20);
        expect(Math.max(...corners.map((corner) => corner.x))).toBe((brick.x + size.width) * 20);
        expect(Math.min(...corners.map((corner) => corner.z))).toBe(brick.z * 20);
        expect(Math.max(...corners.map((corner) => corner.z))).toBe((brick.z + size.depth) * 20);
        expect(transform.y + bodyHeight).toBe(-brick.y * 8);
        const support = { ...base, id: 'support', partId: '3005', x: 3, z: 5 };
        const record = exportLDraw({ ...empty, bricks: [support, brick] })
          .split('\n')
          .filter((line) => line.startsWith('1 '))[1]
          .split(' ');
        expect(record[14]).toBe(`${id}.dat`);
        expect(record.slice(2, 5).map(Number)).toEqual([transform.x, transform.y, transform.z]);
        expect(record.slice(5, 14).map(Number)).toEqual(
          [cosine, 0, sine, 0, 1, 0, -sine, 0, cosine].map((value) => value || 0),
        );
      }
    },
  );
});

describe('mixed-part engine builds', () => {
  it('lays complete catalogue and tile displays on one larger board without stacking', () => {
    for (const [id, count] of [['catalog-sampler', 734]] as const) {
      const assembly = createExampleAssembly(id);
      expect(assembly.buildArea).toBe(128);
      expect(assembly.bricks).toHaveLength(count);
      expect(new Set(assembly.bricks.map((brick) => brick.y))).toEqual(new Set([0]));
      expect(validateAssembly(assembly)).toEqual([]);
      expect(assembly.bricks.some((brick) => brick.x > 15 || brick.z > 15)).toBe(true);
      expect(
        validateAssembly({ ...assembly, buildArea: 16 }).some((issue) => issue.code === 'invalid'),
      ).toBe(true);
    }
    for (const buildArea of [0, 15, 16.5, MAX_BUILD_AREA + 1, Infinity, NaN])
      expect(validateAssembly({ name: 'invalid board', bricks: [], buildArea })).toContainEqual(
        expect.objectContaining({ code: 'invalid' }),
      );
    expect(createExampleAssembly('flower-stall').buildArea).toBeUndefined();
    expect(createExampleAssembly('courtyard-house').buildArea).toBe(40);
  });

  it('resizes the board around the build and refuses sizes the pieces do not fit', () => {
    const house = createExampleAssembly('courtyard-house');
    const grown = resizeBuildArea(house, 64);
    expect(grown?.buildArea).toBe(64);
    // Side-mounted pieces sit at tenths of a stud, so compare positions to the tenth.
    const at = (bricks: readonly Brick[], shift = 0) =>
      bricks.map((brick) => [
        brick.id,
        Math.round((brick.x - shift) * 10) / 10,
        brick.y,
        Math.round((brick.z - shift) * 10) / 10,
      ]);
    expect(at(grown!.bricks, 12)).toEqual(at(house.bricks));
    expect(validateAssembly(grown!)).toEqual([]);
    const back = resizeBuildArea(grown!, 40)!;
    expect(back.buildArea).toBe(40);
    expect(at(back.bricks)).toEqual(at(house.bricks));
    expect(resizeBuildArea(house, 16)).toBeNull();

    const sampler = catalogSampler();
    expect(resizeBuildArea(sampler, 16)).toBeNull();
    const cone = {
      id: 'cone',
      partId: '6141',
      color: 4,
      x: 40.5,
      y: 0,
      z: 2,
      rotation: 0,
    } as const;
    const shrunk = resizeBuildArea({ name: 'corner', buildArea: 64, bricks: [cone] }, 16);
    expect(shrunk).toEqual({ name: 'corner', bricks: [{ ...cone, x: 14.5, z: 0 }] });
    expect(validateAssembly(shrunk!)).toEqual([]);
    for (const size of [15, 16.5, MAX_BUILD_AREA + 1])
      expect(resizeBuildArea(house, size)).toBeNull();
  });
  const catalogSampler = () => createExampleAssembly('catalog-sampler');

  it('builds a half-timbered cottage with a dormer, outside stair, tree, well and pond', () => {
    const assembly = createExampleAssembly('courtyard-house');
    expect(assembly.bricks).toHaveLength(1912);
    expect(assembly.buildArea).toBe(40);
    expect(validateAssembly(assembly)).toEqual([]);
    const of = (partId: string) => assembly.bricks.filter((brick) => brick.partId === partId);
    // An island, not a board: the corners of the board stay bare.
    for (const [x, z] of [
      [0, 0],
      [39, 0],
      [0, 39],
      [39, 39],
    ])
      expect(
        assembly.bricks.some((brick) => {
          const size = footprint(brick);
          return (
            brick.x <= x && x < brick.x + size.width && brick.z <= z && z < brick.z + size.depth
          );
        }),
      ).toBe(false);
    // White lattice windows, a pair of casements in each, and a round stone porch arch.
    expect(of('60594')).toHaveLength(7);
    expect(of('60607')).toHaveLength(14);
    expect(of('3307')).toEqual([expect.objectContaining({ color: 151 })]);
    // Plank doors at the porch and at the top of the outside stair.
    expect(of('3193a')).toHaveLength(2);
    // The chimney rises past the ridge; a cart wheel and a shield hang on side studs.
    const ridge = Math.max(...of('3043').map((brick) => brick.y + footprint(brick).height));
    const stack = Math.max(...of('98283').map((brick) => brick.y + footprint(brick).height));
    expect(stack).toBeGreaterThan(ridge);
    expect(of('60474')).toEqual([expect.objectContaining({ color: 70, facing: '-z' })]);
    // A pond in three blues, and smoothing on the rocks, strata and lawn.
    for (const color of [1, 73, 272])
      expect(assembly.bricks.some((brick) => brick.y === 4 && brick.color === color)).toBe(true);
    for (const partId of [
      '3039',
      '3037',
      '54200',
      '25269',
      '3045',
      '3688',
      '2039',
      '3471',
      '30137',
      '24866',
    ])
      expect(of(partId).length).toBeGreaterThan(0);
  });

  it("builds a striped lighthouse, keeper's cottage, jetty and rowboat on a rocky island", () => {
    const assembly = createExampleAssembly('seaside-lighthouse');
    expect(assembly.name).toBe('Seaside Lighthouse');
    expect(assembly.buildArea).toBeUndefined();
    expect(validateAssembly(assembly)).toEqual([]);
    const tower = assembly.bricks.filter(
      (brick) =>
        brick.y >= 22 &&
        brick.y < 46 &&
        brick.x >= 9 &&
        brick.x <= 12 &&
        brick.z >= 9 &&
        brick.z <= 12,
    );
    for (let course = 0; course < 8; course++)
      expect(
        new Set(
          tower
            .filter(
              (brick) => brick.y === 22 + course * 3 && !['60592', '60601'].includes(brick.partId),
            )
            .map((brick) => brick.color),
        ),
      ).toEqual(new Set([course % 4 < 2 ? 15 : 4]));
    expect(assembly.bricks.filter((brick) => brick.partId === '60592')).toHaveLength(4);
    const doors = assembly.bricks.filter((brick) => ['60616a', '60623'].includes(brick.partId));
    expect(doors.map(({ partId, x, y, z }) => ({ partId, x, y, z }))).toEqual([
      { partId: '60623', x: 9, y: 3, z: 7.5 },
      { partId: '60616a', x: 3, y: 3, z: 8.5 },
    ]);
    expect(
      assembly.bricks.filter((brick) => brick.partId === '3941' && brick.color === 46),
    ).toHaveLength(2);
    expect(assembly.bricks.filter((brick) => brick.partId === '3633')).toHaveLength(4);
    const summit = assembly.bricks.reduce((top, brick) => (brick.y > top.y ? brick : top));
    expect(summit).toMatchObject({ partId: '4589', y: 67 });
    expect(
      assembly.bricks.filter((brick) => brick.partId === '3069b' && brick.y === 5),
    ).toHaveLength(3);
    expect(
      assembly.bricks.filter(
        (brick) => brick.y === 1 && brick.x >= 1 && brick.x <= 2 && brick.z <= 3,
      ),
    ).toEqual([expect.objectContaining({ partId: '3020', color: 15 })]);
  });

  it('builds a flower stall with a striped awning, flower buckets and street furniture', () => {
    const assembly = createExampleAssembly('flower-stall');
    expect(assembly.name).toBe('Flower Market Stall');
    expect(validateAssembly(assembly)).toEqual([]);
    const awning = assembly.bricks.filter((brick) => brick.partId === '4286');
    expect(awning).toHaveLength(28);
    for (const brick of awning) {
      expect(brick.rotation).toBe(0);
      expect(brick.color).toBe(brick.x % 2 ? 4 : 15);
    }
    // The shelf plate is bonded into the booth wall: courses sit both under and on top of it.
    const shelf = assembly.bricks.find((brick) => brick.partId === '2445' && brick.y === 10);
    expect(shelf).toMatchObject({ x: 2, z: 12, rotation: 270 });
    for (const y of [7, 11])
      expect(assembly.bricks.some((brick) => brick.z === 13 && brick.y === y)).toBe(true);
    const blooms = assembly.bricks.filter((brick) => brick.partId === '24866');
    expect(blooms).toHaveLength(6);
    for (const bloom of blooms)
      expect(
        assembly.bricks.some(
          (brick) =>
            brick.partId === '4727' &&
            brick.x === bloom.x &&
            brick.z === bloom.z &&
            brick.y === bloom.y - 3,
        ),
      ).toBe(true);
    for (const partId of ['3470', '3678b', '2412b', '60581', '2453b', '3456'])
      expect(assembly.bricks.some((brick) => brick.partId === partId)).toBe(true);
    expect(assembly.bricks.filter((brick) => brick.y === 1 && brick.z === 0)).toHaveLength(2);
  });

  it('gives the courtyard house a 45 degree roof of slopes rising to a ridge', () => {
    const assembly = createExampleAssembly('courtyard-house');
    const x = 12;
    const roofHeights = Array.from({ length: 18 }, (_, index) => {
      const z = index + 14;
      return Math.max(
        ...assembly.bricks
          .filter((brick) => {
            const size = footprint(brick);
            return (
              (brick.color === 320 || brick.color === 4) &&
              brick.y >= 35 &&
              brick.x <= x &&
              x < brick.x + size.width &&
              brick.z <= z &&
              z < brick.z + size.depth
            );
          })
          .map((brick) => brick.y + footprint(brick).height),
      );
    });
    // A 45 degree slope a course, three plates up and a stud in from each eave, with the
    // ridge caps straight on the top slopes, so both sides mirror each other.
    expect(roofHeights).toEqual([
      -Infinity,
      38,
      41,
      44,
      47,
      50,
      53,
      56,
      59,
      59,
      56,
      53,
      50,
      47,
      44,
      41,
      38,
      -Infinity,
    ]);
  });

  it('builds a western main street: three false-fronted buildings on boardwalks, a street and a mesa', () => {
    const assembly = createExampleAssembly('western-town');
    expect(assembly.name).toBe('Western Main Street');
    expect(assembly.bricks).toHaveLength(3417);
    expect(assembly.buildArea).toBe(48);
    expect(validateAssembly(assembly)).toEqual([]);
    const of = (partId: string) => assembly.bricks.filter((brick) => brick.partId === partId);
    // A ragged desert base, not a board: the back corners of the board stay bare (the railway
    // crosses the front, edge to edge).
    for (const [x, z] of [
      [0, 47],
      [47, 47],
    ])
      expect(
        assembly.bricks.some((brick) => {
          const size = footprint(brick);
          return (
            brick.x <= x && x < brick.x + size.width && brick.z <= z && z < brick.z + size.depth
          );
        }),
      ).toBe(false);
    // Four-pane doors in tall frames: one at the sheriff's and the store's, the saloon's front
    // door, its balcony door and a back door.
    expect(of('60596')).toHaveLength(5);
    expect(of('60623')).toHaveLength(5);
    expect(of('60593')).toHaveLength(18);
    // Posts under the verandas, a white balcony railing and striped awnings.
    expect(of('30055')).toHaveLength(6);
    expect(of('3298')).toHaveLength(6);
    expect(of('3298').filter((brick) => brick.color === 4)).toHaveLength(2);
    // A flag on the saloon's pediment, past every other roofline.
    const [flag] = of('44676a');
    // The grey mountain behind the town (the far z end of the board) towers over the flag, and
    // a ladder track runs from its mine down the alley.
    const peak = Math.max(
      ...assembly.bricks
        .filter((brick) => brick.z >= 36 && [71, 72, 151].includes(brick.color))
        .map((brick) => brick.y),
    );
    expect(peak).toBeGreaterThan(flag.y);
    expect(of('3069b').filter((brick) => brick.x === 31 && brick.y === 5).length).toBeGreaterThan(
      8,
    );
    expect(of('4493c01')).toHaveLength(3);
    // The rider's hips sit over the middle of the dark horse's back, not beside it.
    const rider = of('3815c01').find((brick) => brick.y === 13);
    const mount = of('4493c01').find((brick) => brick.color === 308);
    expect(rider?.x).toBe(mount?.x);
    expect(of('4491b')).toHaveLength(3);
    // Five figures, four of them in felt hats and one with a bob of hair.
    expect(of('3815c01')).toHaveLength(5);
    expect(of('13565')).toHaveLength(4);
    expect(of('29633')).toHaveLength(1);
    // Furnished inside: a jail cell's lattice bars in the sheriff's office, round tables and
    // a row of bottles at the bar in the saloon.
    expect(of('3633')).toHaveLength(2);
    expect(of('4032a')).toHaveLength(2);
    expect(of('3062b').filter((brick) => brick.x === 18 && brick.y === 12)).toHaveLength(6);
    // A wagon stands on its four wheels in the street; a water tank rises on a trestle.
    expect(of('4624c01')).toHaveLength(4);
    expect(of('4600')).toHaveLength(2);
    expect(of('87081')).toHaveLength(3);
    expect(of('3943b')).toHaveLength(1);
    // Cacti in green and olive round bricks.
    expect(of('3062b').filter((brick) => brick.color === 330).length).toBeGreaterThan(10);
    expect(of('3062b').filter((brick) => brick.color === 2).length).toBeGreaterThan(10);
  });

  it('builds a corner bakery: a Tudor shop with a jettied half-timbered storey, an oriel and a slate roof', () => {
    const assembly = createExampleAssembly('bakery');
    expect(assembly.name).toBe('Corner Bakery');
    expect(assembly.bricks).toHaveLength(1085);
    expect(assembly.buildArea).toBe(32);
    expect(validateAssembly(assembly)).toEqual([]);
    const of = (partId: string) => assembly.bricks.filter((brick) => brick.partId === partId);
    // A shop door and a back door in their frames, glazed shop windows, the serving hatch, the
    // oriel's front and a gable window, and casements on every face.
    expect(of('60596')).toHaveLength(2);
    expect(of('60623')).toHaveLength(1);
    expect(of('60616a')).toHaveLength(1);
    expect(of('60594')).toHaveLength(5);
    expect(of('60593').length).toBeGreaterThanOrEqual(12);
    expect(of('60592')).toHaveLength(2);
    // The oriel stands on two round columns; stone piers, corner posts and timber posts are
    // 1 x 1 x 5 bricks, and a jetty of two plate layers carries the upper storey.
    expect(of('43888')).toHaveLength(2);
    expect(of('2453b').length).toBeGreaterThanOrEqual(25);
    expect(of('3665a').length).toBeGreaterThanOrEqual(4);
    // Rubble stone below in masonry, grille and log bricks; diagonal timber braces above.
    expect(of('15533').length + of('98283').length).toBeGreaterThan(10);
    expect(of('2877')).toHaveLength(2);
    expect(of('3004').filter((brick) => brick.color === 308).length).toBeGreaterThanOrEqual(9);
    // A slate roof of 45 degree slopes in two shades, barge boards in dark brown, a strip of
    // plates on the ridge with two chimneys and cones on the gable ends.
    const slopes = ['3037', '3038', '3039', '3040b'].flatMap(of);
    expect(slopes.length).toBeGreaterThan(100);
    expect(new Set(slopes.filter((brick) => brick.y >= 38).map((brick) => brick.color))).toEqual(
      new Set([72, 0, 308]),
    );
    expect(of('3003').length).toBeGreaterThanOrEqual(14);
    expect(of('3688')).toHaveLength(1);
    expect(of('4589').length).toBeGreaterThanOrEqual(6);
    // A red and white awning over the hatch, a lamppost, a clay oven and a tree.
    const awning = of('3039').filter((brick) => brick.y === 17 && brick.x === 19);
    expect(new Set(awning.map((brick) => brick.color))).toEqual(new Set([4, 15]));
    expect(of('2039')).toHaveLength(1);
    expect(of('3941').length).toBeGreaterThanOrEqual(5);
    expect(of('2423').length).toBeGreaterThan(5);
    // Sills, lanterns, a loaf sign and ivy hang on side studs.
    expect(assembly.bricks.filter((brick) => brick.facing).length).toBeGreaterThanOrEqual(40);
    expect(of('87087').length).toBeGreaterThanOrEqual(40);
    // The bakery is the build: the pieces on and above its ground storey, within its footprint
    // and its overhangs, make up at least two thirds, leaving ground cover and plants out.
    const plants = new Set([
      '6064',
      '6255',
      '30093',
      '24866',
      '4727',
      '32607',
      '2039',
      '2417',
      '2423',
    ]);
    const subject = assembly.bricks.filter(
      (brick) =>
        brick.y >= 2 &&
        brick.x >= 2 &&
        brick.x <= 21 &&
        brick.z >= 5 &&
        brick.z <= 24 &&
        !plants.has(brick.partId) &&
        !(brick.y < 3 && getPart(brick.partId).height <= 1),
    );
    expect(subject.length / assembly.bricks.length).toBeGreaterThanOrEqual(2 / 3);
  });

  it('builds a wishing well: a rubble rim with ivy on side studs, a thatch gable on posts', () => {
    const assembly = createExampleAssembly('wishing-well');
    expect(assembly.name).toBe('Wishing Well');
    expect(assembly.bricks).toHaveLength(571);
    expect(assembly.buildArea).toBe(24);
    expect(validateAssembly(assembly)).toEqual([]);
    const of = (partId: string) => assembly.bricks.filter((brick) => brick.partId === partId);
    // Ivy, a lantern, a sign and a bucket hang or stand on side-stud hosts and the cap.
    expect(assembly.bricks.filter((brick) => brick.facing).length).toBeGreaterThanOrEqual(12);
    expect(of('87087').length).toBeGreaterThanOrEqual(12);
    expect(of('3941').length).toBeGreaterThanOrEqual(3);
    // Masonry rim in two or more greys, round corner quoins, and straw coloured roof slopes.
    expect(of('15533').length + of('98283').length).toBeGreaterThan(10);
    expect(new Set(of('3062b').map((brick) => brick.color)).size).toBeGreaterThanOrEqual(2);
    expect(of('3037').length).toBeGreaterThanOrEqual(2);
    // Planted in several kinds: flowers, a bush, a fern, tall grass.
    for (const plant of ['24866', '6064', '6255', '30093'])
      expect(of(plant).length, plant).toBeGreaterThan(0);
  });

  it('builds a jail tower: four different faces, string courses, a corbel table and a deck', () => {
    const assembly = createExampleAssembly('jail-tower');
    expect(assembly.name).toBe('Jail Tower');
    expect(assembly.bricks).toHaveLength(955);
    expect(assembly.buildArea).toBe(32);
    expect(validateAssembly(assembly)).toEqual([]);
    const of = (partId: string) => assembly.bricks.filter((brick) => brick.partId === partId);
    // The board puts the 20-stud plan 6 studs in; the tower's ring runs from plan 5 to 14.
    const plan = (brick: { x: number; z: number }) => [brick.x - 6, brick.z - 6];
    // A door in its frame under a portal arch, and one barred window on each face, two on the
    // left at stepped heights.
    expect(of('60596')).toHaveLength(1);
    expect(of('60616a')).toHaveLength(1);
    expect(of('3455')).toHaveLength(1);
    const windows = of('60594').map(plan);
    expect(windows).toHaveLength(5);
    expect(windows.filter(([, z]) => z === 5)).toHaveLength(1);
    expect(windows.filter(([, z]) => z === 14)).toHaveLength(1);
    expect(windows.filter(([x]) => x === 14)).toHaveLength(1);
    const left = of('60594')
      .filter((brick) => plan(brick)[0] === 5)
      .map((brick) => brick.y);
    expect(left).toHaveLength(2);
    expect(Math.abs(left[0]! - left[1]!)).toBeGreaterThan(15);
    expect(of('60608')).toHaveLength(10);
    expect(of('2877').length).toBeGreaterThanOrEqual(12);
    // Masonry and logs in the walls, light quoins, a tan back storey.
    expect(of('15533').length + of('98283').length).toBeGreaterThan(40);
    expect(new Set(of('3005').map((brick) => brick.color)).size).toBeGreaterThanOrEqual(2);
    const tan = assembly.bricks.filter(
      (brick) => (brick.color === 19 || brick.color === 28) && plan(brick)[1] === 14,
    );
    expect(tan.length).toBeGreaterThanOrEqual(10);
    // Buttresses, a chimney breast, a corbel table under the deck, merlons with slope caps, a
    // turret with a cone and a flag.
    expect(of('3004').length).toBeGreaterThanOrEqual(30);
    expect(of('3003').length).toBeGreaterThanOrEqual(14);
    expect(of('3665a').length).toBeGreaterThanOrEqual(20);
    expect(of('54200').length).toBeGreaterThanOrEqual(30);
    expect(of('2335')).toHaveLength(1);
    // The upper stages: an open arcade (four-stud arches front and back, three-stud arches on the
    // sides, round piers, a bell and two braziers), a balcony, a round watch turret, a lantern with
    // a light in it, a cone cap and a gold finial. Cones: bell, stair turret, cap.
    expect(of('3659')).toHaveLength(4);
    expect(of('4490')).toHaveLength(4);
    expect(of('87081')).toHaveLength(3);
    expect(of('3943b')).toHaveLength(1);
    expect(of('3942c')).toHaveLength(3);
    expect(of('59900')).toHaveLength(1);
    expect(of('3957a')).toHaveLength(1);
    expect(assembly.bricks.filter((brick) => brick.color === 46).length).toBeGreaterThanOrEqual(3);
    // Five or more distinct levels: the stage floors rise in order.
    const stageTops = [of('3659'), of('87081'), of('3943b')].map((bricks) =>
      Math.min(...bricks.map((brick) => brick.y)),
    );
    expect(stageTops).toEqual([...stageTops].sort((a, b) => a - b));
    // Ivy, sills and lanterns hang on side studs.
    expect(assembly.bricks.filter((brick) => brick.facing).length).toBeGreaterThanOrEqual(30);
    // The tower is the build: at least two thirds of the pieces stand on the tower itself.
    const scenery = new Set(['3471', '6064', '6255', '30093', '24866', '4727', '32607', '2039']);
    const tower = assembly.bricks.filter((brick) => {
      const [x, z] = plan(brick);
      return brick.y >= 3 && x >= 3 && x <= 17 && z >= 3 && z <= 17 && !scenery.has(brick.partId);
    });
    expect(tower.length / assembly.bricks.length).toBeGreaterThanOrEqual(2 / 3);
  });

  it('provides named, valid examples with independent assembly instances', () => {
    expect(EXAMPLES.map((example) => example.id)).toEqual([
      'courtyard-house',
      'catalog-sampler',
      'seaside-lighthouse',
      'flower-stall',
      'nordiska-museet',
      'castle',
      'hill-valley',
      'western-town',
      'bakery',
      'wishing-well',
      'jail-tower',
      'train-track-yard',
      'steam-train',
      'dom-tower',
      'academiegebouw',
    ]);
    expect(new Set(EXAMPLES.map((example) => example.id)).size).toBe(EXAMPLES.length);
    for (const example of SMALL_EXAMPLES) {
      const first = createExampleAssembly(example.id);
      const second = createExampleAssembly(example.id);
      expect(first.name).toBe(example.name);
      expect(first.bricks).toHaveLength(example.expectedPieceCount);
      expect(validateAssembly(first)).toEqual([]);
      expect(first).toEqual(second);
      expect(first.bricks).not.toBe(second.bricks);
      for (const [index, brick] of first.bricks.entries())
        expect(brick).not.toBe(second.bricks[index]);
    }
    expect(createExampleAssembly('courtyard-house')).toEqual(createDemoAssembly());
    expect(() => createExampleAssembly('unknown')).toThrow('Unknown example');
  }, 15_000);

  it.each(SMALL_EXAMPLES)(
    'validates, exports, rejects invalid moves, and disassembles the $name',
    ({ id, expectedPieceCount: count }) => {
      const assembly = createExampleAssembly(id);
      expect(assembly.bricks).toHaveLength(count);
      expect(validateAssembly(assembly)).toEqual([]);
      expect(validateAssembly({ ...assembly, bricks: assembly.bricks.toReversed() })).toEqual([]);
      expect(getBillOfMaterials(assembly).reduce((total, entry) => total + entry.quantity, 0)).toBe(
        count,
      );
      const lines = exportLDraw(assembly).split('\n');
      expect(lines.filter((line) => line.startsWith('1 '))).toHaveLength(count);
      expect(lines.filter((line) => line === '0 STEP')).toHaveLength(
        Math.max(0, new Set(assembly.bricks.map((brick) => brick.y)).size - 1),
      );
      const snapshot = structuredClone(assembly);
      const top = assembly.bricks.at(-1);
      if (top) {
        const collision = placeBrick(assembly, { ...top, id: 'collision' });
        expect(collision.ok).toBe(false);
        if (!collision.ok)
          expect(collision.issues.some((issue) => issue.code === 'collision')).toBe(true);
        const height = Math.max(
          ...assembly.bricks.map((brick) => brick.y + footprint(brick).height),
        );
        const floating = placeBrick(assembly, { ...top, id: 'floating', y: height + 1 });
        expect(floating.ok).toBe(false);
        if (!floating.ok)
          expect(
            floating.issues.some(
              (issue) =>
                issue.code ===
                (height + 1 + footprint(top).height > MAX_HEIGHT ? 'invalid' : 'unsupported'),
            ),
          ).toBe(true);
      }
      expect(assembly).toEqual(snapshot);
      // Taking pieces off the top, one at a time, leaves every shorter prefix of the list: the
      // same builds as putting them on in order, which is checked a piece at a time.
      let built: Assembly = { ...assembly, bricks: [] };
      for (const brick of assembly.bricks) {
        const result = placeBrick(built, brick);
        if (!result.ok) throw new Error(`Disassembly: ${JSON.stringify(result.issues)}`);
        built = result.assembly;
      }
      expect(built).toEqual(assembly);
      let remaining = assembly;
      for (const brick of remaining.bricks.toReversed().slice(0, 20)) {
        const result = removeBrick(remaining, brick.id);
        if (!result.ok) throw new Error(`Disassembly: ${JSON.stringify(result.issues)}`);
        remaining = result.assembly;
      }
      expect(remaining.bricks).toHaveLength(Math.max(0, count - 20));
    },
    60_000,
  );

  it('samples every supported design exactly once and demonstrates every supported tile size', () => {
    const sampler = catalogSampler();
    expect(sampler.bricks).toHaveLength(PARTS.length);
    expect(new Set(sampler.bricks.map((brick) => brick.partId))).toEqual(
      new Set(PARTS.map((part) => part.id)),
    );
    expect(
      sampler.bricks.filter((brick) => getPart(brick.partId).family === 'foliage'),
    ).toHaveLength(11);
    for (const [index, first] of sampler.bricks.entries()) {
      const firstSize = footprint(first);
      for (const second of sampler.bricks.slice(index + 1)) {
        const secondSize = footprint(second);
        expect(
          Math.max(
            second.x - first.x - firstSize.width,
            first.x - second.x - secondSize.width,
            second.z - first.z - firstSize.depth,
            first.z - second.z - secondSize.depth,
          ),
        ).toBeGreaterThanOrEqual(0.5);
      }
    }
    expect(
      new Set(
        catalogSampler()
          .bricks.filter((brick) => getPart(brick.partId).kind === 'tile')
          .map((brick) => brick.partId),
      ),
    ).toEqual(new Set(PARTS.filter((part) => part.kind === 'tile').map((part) => part.id)));
    expect(new Set(assessPhysicalFeasibility(catalogSampler()).missingMassPartIds)).toEqual(
      new Set(PARTS.filter((part) => !CATALOG_PART_MASSES[part.id]).map((part) => part.id)),
    );
  });

  it('preserves a tower with alternate supports but protects its last grounded connection', () => {
    const center: Brick = { ...base, id: 'center', partId: '3031', y: 3 };
    let tower: Assembly = {
      name: 'Four-way support test',
      bricks: [
        ...[0, 2].flatMap((x) =>
          [0, 2].map((z) => ({
            ...base,
            id: `support-${x}-${z}`,
            partId: '3003',
            x,
            z,
          })),
        ),
        center,
      ],
    };
    expect(validateAssembly(tower)).toEqual([]);
    const supports = tower.bricks.filter((brick) => hasStudConnection(brick, center));
    expect(supports).toHaveLength(4);
    for (const support of supports.slice(0, 3)) {
      const result = removeBrick(tower, support.id);
      if (!result.ok) throw new Error(JSON.stringify(result.issues));
      tower = result.assembly;
    }
    expect(validateAssembly(tower)).toEqual([]);
    const result = removeBrick(tower, supports[3].id);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.issues).toContainEqual(
        expect.objectContaining({ brickId: center.id, code: 'unsupported' }),
      );
  });
});

describe('building technique guidance', () => {
  it('returns bounded versioned advisory guides without sharing mutable records', () => {
    const result = getBuildingTechniques({ topic: 'walls', limit: 1 });
    expect(result).toMatchObject({
      version: 1,
      totalMatches: 2,
      truncated: true,
      certified: false,
      constructionSequence: 'not-validated',
    });
    expect(result.techniques).toHaveLength(1);
    Reflect.set(result.techniques[0], 'title', 'Changed');
    expect(getBuildingTechniques({ id: 'staggered-walls' }).techniques[0].title).toBe(
      'Staggered wall joints',
    );
    expect(() => getBuildingTechniques({ limit: 4 })).toThrow('1-3');
    expect(() => getBuildingTechniques({ id: 'invented' } as never)).toThrow('Unknown');
    expect(getBuildingTechniques({ id: 'reinforcement', topic: 'foundations' }).techniques).toEqual(
      [],
    );
  });

  it.each(BUILDING_TECHNIQUE_IDS)(
    'constructs valid parameterized %s references without certifying physics',
    (id) => {
      for (const sections of [2, 3, 4]) {
        const assembly = createBuildingTechniqueExample(id, { sections });
        expect(validateAssembly(assembly)).toEqual([]);
        expect(new Set(assembly.bricks.map((brick) => brick.partId))).toEqual(
          new Set(getBuildingTechniques({ id }).techniques[0].requiredPartIds),
        );
        expect(
          evaluateAssemblyPolicy(assembly, {
            requireObservedColors: true,
            evidence: DEFAULT_PART_COLOR_EVIDENCE,
          }),
        ).toMatchObject({
          allowed: true,
          physical: { gravity: 'balanced' },
          buildability: { certified: false },
        });
        for (const brick of assembly.bricks.filter(
          (piece) =>
            piece.partId === '3020' ||
            (id === 'staggered-walls' && piece.y === 3 && piece.partId === '3001'),
        ))
          expect(explainConnection(assembly, brick).studSupports).toHaveLength(2);
      }
    },
  );

  it('alternates multiple wall courses and rejects invalid example parameters or occupied bounds', () => {
    const assembly = createBuildingTechniqueExample('staggered-walls', {
      sections: 2,
      courses: 4,
      x: 0.5,
      z: 0.5,
      color: 14,
    });
    expect(validateAssembly(assembly)).toEqual([]);
    expect(assembly.bricks.filter((brick) => brick.y === 9).map((brick) => brick.partId)).toEqual([
      '3003',
      '3001',
      '3003',
    ]);
    expect(() => createBuildingTechniqueExample('foundations', { sections: 1 })).toThrow('Invalid');
    expect(() => createBuildingTechniqueExample('reinforcement', { courses: 2 })).toThrow(
      'Invalid',
    );
    expect(() => createBuildingTechniqueExample('foundations', { color: 16 })).toThrow('Invalid');
    expect(() => createBuildingTechniqueExample('foundations', { z: 14 })).toThrow('rejected');
  });
});

describe('atomic assembly edits', () => {
  it('imports raw or exported assemblies without trusting exported host policies', () => {
    const source = {
      version: 1,
      assembly: { ...empty, bricks: [base] },
      physicalPolicy: { rejectInfeasible: false },
      buildability: { certified: true },
    };
    const assembly = importAssembly(source);
    expect(assembly).toEqual({ ...empty, bricks: [base] });
    assembly.bricks[0].x = 4;
    expect(source.assembly.bricks[0].x).toBe(0);
    expect(importAssembly(empty)).toEqual(empty);
    for (const value of [
      null,
      { ...empty, bricks: [base, base] },
      { ...empty, bricks: [{ ...base, x: 0.25 }] },
      { ...empty, bricks: [{ ...base, partId: 'unknown' }] },
      { ...empty, buildArea: MAX_BUILD_AREA + 1 },
      { version: 2, assembly: empty },
      { ...empty, physicalPolicy: {} },
      { ...empty, bricks: Array(MAX_PIECES + 1).fill(base) },
    ])
      expect(() => importAssembly(value)).toThrow();
  });

  it('moves and recolors multiple pieces against final geometry, not temporary overlaps', () => {
    const second = { ...base, id: 'second', x: 4 };
    const assembly = { ...empty, bricks: [base, second] };
    const result = applyPatch(assembly, {
      operations: [
        { type: 'update', id: base.id, changes: { x: 4, color: 14 } },
        { type: 'update', id: second.id, changes: { x: 0 } },
      ],
    });
    expect(result).toMatchObject({ ok: true, revision: 1 });
    if (!result.ok) throw new Error('Patch rejected');
    expect(result.assembly.bricks).toMatchObject([
      { id: base.id, x: 4, color: 14 },
      { id: second.id, x: 0 },
    ]);
    expect(assembly.bricks).toMatchObject([{ x: 0, color: 4 }, { x: 4 }]);
    expect(result.assessment.constructionSequence).toBe('not-validated');
  });

  it('counts final inventory usage and does not infer zero stock from missing entries', () => {
    const assembly = { ...empty, bricks: [base] };
    const policy = {
      requireInventory: true,
      inventory: [{ partId: base.partId, color: 4, quantity: 1 }],
    };
    const result = applyPatch(
      assembly,
      {
        operations: [
          { type: 'remove', id: base.id },
          { type: 'add', brick: { ...base, id: 'replacement', x: 4 } },
        ],
      },
      { policy },
    );
    expect(result).toMatchObject({
      ok: true,
      assessment: {
        inventory: [{ required: 1, available: 1, status: 'within-declared-inventory' }],
      },
    });
    expect(evaluateAssemblyPolicy(assembly, { inventory: [] })).toMatchObject({
      allowed: true,
      inventory: [{ available: null, status: 'unknown' }],
    });
  });

  it('bounds patch operations and rejects nonfinite or unsupported coordinates', () => {
    expect(
      previewPatch(empty, {
        operations: Array.from({ length: 101 }, (_, index) => ({
          type: 'add' as const,
          brick: { ...base, id: `piece-${index}` },
        })),
      }),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(
      previewPatch(empty, { operations: [{ type: 'add', brick: { ...base, x: NaN } }] }),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(
      previewPatch(empty, { operations: [{ type: 'add', brick: { ...base, x: 0.25 } }] }),
    ).toMatchObject({ ok: false, error: { code: 'geometry_rejected' } });
    expect(
      previewPatch(
        empty,
        { operations: [{ type: 'add', brick: base }] },
        { revision: Number.MAX_SAFE_INTEGER },
      ),
    ).toMatchObject({ ok: false, error: { code: 'invalid_revision' } });
    expect(evaluateAssemblyPolicy(empty, null as never).allowed).toBe(false);
  });

  it('replaces a support atomically without claiming a valid construction sequence', () => {
    const upper = { ...base, id: 'upper', partId: '3005', y: 3 };
    const assembly = { ...empty, bricks: [base, upper] };
    expect(removeBrick(assembly, base.id).ok).toBe(false);
    const patch = {
      expectedRevision: 4,
      operations: [
        { type: 'remove' as const, id: base.id },
        { type: 'add' as const, brick: { ...base, id: 'replacement' } },
      ],
    };
    const before = structuredClone(assembly);
    const preview = previewPatch(assembly, patch, { revision: 4 });
    expect(preview).toMatchObject({
      ok: true,
      revision: 4,
      assessment: { constructionSequence: 'not-validated', buildability: { certified: false } },
    });
    const applied = applyPatch(assembly, patch, { revision: 4 });
    expect(applied).toMatchObject({ ok: true, revision: 5 });
    expect(assembly).toEqual(before);
    if (!applied.ok) throw new Error('Patch rejected');
    applied.assembly.bricks[0].color = 14;
    expect(upper.color).toBe(4);
    expect(patch.operations[1]).toMatchObject({ brick: { color: 4 } });
    expect(previewPatch(assembly, patch, { revision: 5 })).toMatchObject({
      ok: false,
      revision: 5,
      error: { code: 'revision_conflict' },
    });
  });

  it('rejects collisions, duplicate targets, malformed updates and partial edits without mutation', () => {
    const assembly = { ...empty, bricks: [base] };
    const before = structuredClone(assembly);
    expect(
      applyPatch(assembly, {
        operations: [
          { type: 'update', id: base.id, changes: { color: 14 } },
          { type: 'add', brick: { ...base, id: 'overlap' } },
        ],
      }),
    ).toMatchObject({ ok: false, revision: 0, error: { code: 'geometry_rejected' } });
    expect(
      applyPatch(assembly, {
        operations: [
          { type: 'remove', id: base.id },
          { type: 'update', id: base.id, changes: { color: 14 } },
        ],
      }),
    ).toMatchObject({ ok: false, error: { code: 'duplicate_target' } });
    expect(
      previewPatch(assembly, {
        operations: [{ type: 'update', id: base.id, changes: { id: 'changed' } }],
      } as never),
    ).toMatchObject({ ok: false, error: { code: 'invalid_patch' } });
    expect(previewPatch(assembly, { operations: [] })).toMatchObject({
      ok: false,
      error: { code: 'invalid_patch' },
    });
    expect(
      previewPatch(assembly, { operations: [{ type: 'remove', id: 'missing' }] }),
    ).toMatchObject({ ok: false, error: { code: 'piece_not_found' } });
    expect(assembly).toEqual(before);
  });

  it('shares manufacturing, declared inventory and physical rejection policies', () => {
    const assembly = { ...empty, bricks: [base] };
    expect(evaluateAssemblyPolicy(assembly, { requireObservedColors: true })).toMatchObject({
      allowed: false,
      issues: [expect.objectContaining({ code: 'unverified_color' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        requireObservedColors: true,
        evidence: DEFAULT_PART_COLOR_EVIDENCE,
      }),
    ).toMatchObject({ allowed: true });
    expect(evaluateAssemblyPolicy(assembly, { requireInventory: true })).toMatchObject({
      allowed: false,
      issues: [expect.objectContaining({ code: 'inventory_unknown' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        inventory: [{ partId: base.partId, color: base.color, quantity: 0 }],
      }),
    ).toMatchObject({
      allowed: false,
      inventory: [expect.objectContaining({ status: 'exceeds-declared-inventory' })],
    });
    expect(
      evaluateAssemblyPolicy(assembly, {
        requireInventory: true,
        inventory: [{ partId: base.partId, color: base.color, quantity: 1 }],
      }),
    ).toMatchObject({ allowed: true });
    const tipping = {
      ...empty,
      bricks: [
        { ...base, partId: '3003' },
        { ...base, id: 'arm', partId: '3009', y: 3 },
      ],
    };
    expect(evaluateAssemblyPolicy(tipping)).toMatchObject({
      allowed: false,
      physical: { status: 'infeasible' },
    });
    expect(evaluateAssemblyPolicy(tipping, { rejectInfeasible: false })).toMatchObject({
      allowed: true,
      physical: { status: 'infeasible' },
      buildability: { certified: false },
    });
  });

  it('rechecks current policy on apply and fails closed on invalid host data', () => {
    const patch = { operations: [{ type: 'add' as const, brick: base }] };
    expect(previewPatch(empty, patch).ok).toBe(true);
    expect(applyPatch(empty, patch, { policy: { requireInventory: true } })).toMatchObject({
      ok: false,
      error: { code: 'inventory_unknown' },
    });
    expect(
      evaluateAssemblyPolicy(empty, { physical: { data: { version: 2 } } } as never),
    ).toMatchObject({
      allowed: false,
      physical: null,
      issues: [expect.objectContaining({ code: 'invalid_policy' })],
    });
    expect(
      evaluateAssemblyPolicy(empty, { physical: { estimateMissingMasses: 'yes' } } as never),
    ).toMatchObject({ allowed: false });
    expect(evaluateAssemblyPolicy(empty, { evidence: {} } as never)).toMatchObject({
      allowed: false,
    });
    expect(
      evaluateAssemblyPolicy(empty, {
        inventory: [
          { partId: '3001', color: 4, quantity: 1 },
          { partId: '3001', color: 4, quantity: 2 },
        ],
      }),
    ).toMatchObject({ allowed: false });
    expect(
      previewPatch(
        { ...empty, bricks: [base, base] },
        { operations: [{ type: 'remove', id: base.id }] },
      ),
    ).toMatchObject({ ok: false, error: { code: 'geometry_rejected' } });
  });
});

describe('example registry', () => {
  const definition: ExampleDefinition = {
    id: 'registry-fixture',
    name: 'Registry fixture',
    tags: ['registry'],
    expectedPieceCount: 1,
    build: (add) => add('3005', 4, 0, 0, 0),
  };

  it('reuses validated templates while isolating every returned assembly', () => {
    let builds = 0;
    const registry = createExampleRegistry([
      {
        ...definition,
        build(add) {
          builds += 1;
          add('3005', 4, 0, 0, 0);
        },
      },
    ]);
    const first = registry.createAssembly(definition.id);
    first.name = 'Changed';
    first.bricks[0].x = 10;
    const second = registry.createAssembly(definition.id);
    expect(builds).toBe(1);
    expect(second.name).toBe(definition.name);
    expect(second.bricks[0].x).toBe(0);
    expect(validateAssembly(second)).toEqual([]);
  });

  it('rejects duplicate IDs and malformed metadata', () => {
    expect(() => createExampleRegistry([definition, definition])).toThrow('Duplicate example ID');
    for (const change of [
      { id: 'Bad ID' },
      { name: '  ' },
      { expectedPieceCount: -1 },
      { expectedPieceCount: 0.5 },
    ]) {
      expect(() => createExampleRegistry([{ ...definition, ...change }])).toThrow(
        'Invalid example metadata',
      );
    }
  });

  it('rejects invalid placements and incorrect expected counts', () => {
    const floating = createExampleRegistry([
      { ...definition, build: (add) => add('3005', 4, 0, 1, 0) },
    ]);
    expect(() => floating.createAssembly(definition.id)).toThrow('unsupported');
    const miscounted = createExampleRegistry([{ ...definition, expectedPieceCount: 2 }]);
    expect(() => miscounted.createAssembly(definition.id)).toThrow('expected 2 pieces, got 1');
  });

  it('exposes immutable metadata without builders and creates fresh assemblies', () => {
    const tags = ['registry'];
    const registry = createExampleRegistry([{ ...definition, tags }]);
    tags.push('changed');
    expect(registry.examples[0].tags).toEqual(['registry']);
    expect(registry.examples[0]).not.toHaveProperty('build');
    expect(Object.isFrozen(registry.examples)).toBe(true);
    expect(Object.isFrozen(registry.examples[0])).toBe(true);
    const first = registry.createAssembly(definition.id);
    const second = registry.createAssembly(definition.id);
    expect(first).toEqual(second);
    expect(first.bricks[0]).not.toBe(second.bricks[0]);
    expect(() => registry.createAssembly('unknown')).toThrow('Unknown example');
    expect(createDemoAssembly().bricks.map((brick) => brick.id)).toEqual(
      Array.from({ length: 1912 }, (_, index) => `demo-${index + 1}`),
    );
  });
});

describe('strung strings', () => {
  const brick = (id: string, partId: string, x: number, y: number, z: number): Brick => ({
    id,
    partId,
    color: 0,
    x,
    y,
    z,
    rotation: 0,
  });
  const low = brick('low', '3001', 0, 0, 0);
  const tower = Array.from({ length: 6 }, (_, level) =>
    brick(`t${level}`, '3003', 14, level * 3, 10),
  );
  const cord: Brick = { ...brick('cord', '75924', 0, 3, 0), strung: { x: 14, y: 18, z: 10 } };
  const scene: Assembly = { name: 'strung', buildArea: 32, bricks: [low, ...tower, cord] };
  const codes = (bricks: Brick[]) =>
    validateAssembly({ ...scene, bricks }).map((issue) => `${issue.code}:${issue.brickId}`);

  it('strings a cord from a stud to a stud at another height and either end holds it', () => {
    expect(validateAssembly(scene)).toEqual([]);
    expect(validateAssembly({ ...scene, bricks: scene.bricks.toReversed() })).toEqual([]);
    expect(removeBrick(scene, 'low').ok).toBe(true);
    expect(removeBrick({ ...scene, bricks: [...tower, cord] }, 't5').ok).toBe(false);
    expect(codes([...tower.slice(0, 5), cord])).toContain('unsupported:cord');
  });

  it('carries pieces on both end studs and lets the cord drape over them', () => {
    const bulb = brick('bulb', '3062b', 14, 19, 10);
    const cap = brick('cap', '98138', 0, 4, 0);
    expect(codes([low, ...tower, cord, bulb, cap])).toEqual([]);
    expect(codes([low, ...tower, cord, { ...bulb, y: 20 }])).toEqual(['unsupported:bulb']);
  });

  it('keeps the cord no longer than the string, level-ish and unturned', () => {
    const invalid = (changes: Partial<Brick>) => codes([low, ...tower, { ...cord, ...changes }]);
    expect(invalid({ strung: { x: 24, y: 18, z: 20 } })).toContain('invalid:cord');
    expect(invalid({ strung: { x: 0.5, y: 18, z: 0 } })).toContain('invalid:cord');
    expect(invalid({ strung: { x: 14, y: 18, z: 10.25 } })).toContain('invalid:cord');
    expect(invalid({ rotation: 90 })).toContain('invalid:cord');
    expect(invalid({ partId: '3005' })).toContain('invalid:cord');
  });

  it('collides where something stands in the cord’s way', () => {
    const wall = [0, 3, 6, 9].map((y) => ({
      ...brick(`w${y}`, '3001', 7, y, 4),
      rotation: 90 as const,
    }));
    expect(codes([low, ...tower, cord, ...wall])).toEqual(
      expect.arrayContaining(['collision:cord', 'collision:w9']),
    );
    expect(codes([low, ...tower, cord, ...wall.slice(0, 2)])).toEqual([]);
  });

  it('runs the part straight between its end studs, which stay upright', () => {
    const { x, y, z, matrix } = getLDrawTransform(cord);
    const end = (along: number) => [
      (x + matrix[0] * along) / 20,
      -(y + matrix[3] * along) / 8,
      (z + matrix[6] * along) / 20,
    ];
    expect(end(-200)).toEqual([0.5, 4, 0.5]);
    expect(end(200).map((value) => Math.round(value * 1000) / 1000)).toEqual([14.5, 19, 10.5]);
    expect([matrix[1], matrix[4], matrix[7]]).toEqual([0, 1, 0]);
    expect(exportLDraw(scene)).toContain('75924.dat');
  });

  it('moves the far end with the board and clears it to lay the string straight', () => {
    const resized = resizeBuildArea(scene, 48)!;
    expect(resized.bricks.at(-1)).toMatchObject({ x: 8, z: 8, strung: { x: 22, y: 18, z: 18 } });
    expect(validateAssembly(resized)).toEqual([]);
    const straight = applyPatch(scene, {
      operations: [{ type: 'update', id: 'cord', changes: { strung: null } }],
    });
    expect(straight.ok).toBe(true);
    if (straight.ok) expect(straight.assembly.bricks.at(-1)?.strung).toBeUndefined();
  });
});

describe('pieces mounted on side studs', () => {
  const piece = (
    id: string,
    partId: string,
    x: number,
    y: number,
    z: number,
    rotation: Brick['rotation'] = 0,
    facing?: Brick['facing'],
  ): Brick => ({ id, partId, color: 15, x, y, z, rotation, ...(facing ? { facing } : {}) });
  const check = (...bricks: Brick[]) => validateAssembly({ name: 'snot', bricks });
  // A headlight brick turned to face +z: its recessed stud stands 0.2 inside the front face.
  const headlight = piece('host', '4070', 4, 0, 4, 180);

  it('seats a tile on a headlight stud, half a plate proud of the wall', () => {
    const tile = piece('tile', '3070b', 4, 0.5, 4.8, 0, '+z');
    expect(footprint(tile)).toEqual({ width: 1, depth: 0.4, height: 2.5 });
    expect(check(headlight, tile)).toEqual([]);
    expect(getSideMountHosts([headlight, tile]).get('tile')).toEqual(['host']);
  });

  it('rejects mounted pieces off the stud, facing away or without a host', () => {
    for (const tile of [
      piece('tile', '3070b', 4, 0.5, 5, 0, '+z'),
      piece('tile', '3070b', 4, 1, 4.8, 0, '+z'),
      piece('tile', '3070b', 4, 0.5, 3.6, 0, '-z'),
    ])
      expect(check(headlight, tile).map((issue) => issue.code)).toContain('unsupported');
    expect(check(piece('tile', '3070b', 4, 0.5, 4.75, 0, '+z'))[0].code).toBe('invalid');
  });

  it('chains mounted pieces on side-stud bricks and keeps neighbours solid', () => {
    const bracket = piece('bracket', '87087', 4, 0, 4);
    const plate = piece('plate', '3710', 4.1, 0.5, 4, 90, '-x');
    expect(check(bracket, plate)).toEqual([]);
    // Tiles on the plate's studs reach into the bracket's stud space, which the chain fills.
    expect(check(bracket, plate, piece('tile', '3069b', 3.7, 0.5, 4, 90, '-x'))).toEqual([]);
    // A level 1 x 2 tile on one headlight presses into the plain brick beside it.
    expect(
      check(headlight, piece('n', '3005', 5, 0, 4), piece('t', '3069b', 4, 0.5, 4.8, 90, '+z')).map(
        (issue) => issue.code,
      ),
    ).toEqual(['collision', 'collision']);
  });

  it('seats tiles on every side of multi-sided stud bricks and on a bracket front', () => {
    for (const [partId, facings] of [
      ['4733', ['-z', '-x', '+z', '+x']],
      ['47905', ['-z', '+z']],
      ['99780', ['-z']],
    ] as const)
      for (const rotation of [0, 90, 180, 270] as const) {
        const host = piece('host', partId, 4, 0, 4, rotation);
        const seated = FACINGS.filter((facing) =>
          [0, 1].some((index) => {
            const tile = seatOnSideStuds(piece(`tile-${index}`, '3070b', 6, 0, 6, 0, facing), host);
            return tile !== null && check(host, tile).length === 0;
          }),
        );
        const turned = facings.map(
          (facing) => FACINGS[(FACINGS.indexOf(facing) + rotation / 90) % 4],
        );
        expect(new Set(seated), `${partId} at ${rotation}`).toEqual(new Set(turned));
      }
    // The bracket's standing plate covers its own top studs, and its studs face out front.
    expect(getPart('99780').connections.topStuds).toEqual([]);
    const bracket = piece('host', '99780', 4, 3, 4);
    const tiles = [4, 5].map((x, index) =>
      seatOnSideStuds(piece(`t${index}`, '3070b', x, 3, 3, 0, '-z'), bracket)!,
    );
    expect(tiles.map(({ x, y, z }) => [x, y, z])).toEqual([
      [4, 3, 3.9],
      [5, 3, 3.9],
    ]);
    expect(
      check(piece('wall', '3004', 4, 0, 4.5, 90), bracket, ...tiles).map((issue) => issue.code),
    ).toEqual([]);
  });

  it('exports, imports and orders mounted pieces', () => {
    const tile = piece('tile', '3070b', 4, 0.5, 4.8, 0, '+z');
    const assembly = { name: 'snot', bricks: [tile, headlight] };
    expect(getLDrawTransform(tile)).toMatchObject({ x: 90, y: -14, z: 104 });
    expect(exportLDraw(assembly)).toContain('1 15 90 -14 104 -1 0 0 0 0 -1 0 -1 0 3070b.dat');
    expect(importAssembly(JSON.parse(JSON.stringify(assembly)))).toEqual(assembly);
    expect(() => importAssembly({ ...assembly, bricks: [{ ...tile, facing: 'up' }] })).toThrow();
    expect(getConnectionSites(tile, 'top')).toEqual([]);
  });

  it("hangs measured glass in the window it fits, at the frame's own origin", () => {
    for (const [glass, frame] of [
      ['3082', '3081b'],
      ['848', '31b'],
      ['845', '29b'],
      ['4862', '2377'],
      ['38320', '60592'],
      ['30045', '30044'],
      ['30046', '30044'],
      ['60603', '60594'],
    ] as const) {
      expect(INSERT_FRAME_PARTS[glass]).toBe(frame);
      expect(getPart(glass)).toMatchObject({
        width: getPart(frame).width,
        depth: getPart(frame).depth,
        height: getPart(frame).height,
        connections: { topStuds: [], bottomReceivers: [] },
      });
      const base = {
        id: 'plate',
        partId: '3024',
        color: 4,
        x: 4,
        y: 0,
        z: 4,
        rotation: 0,
      } as const;
      let assembly: Assembly = { name: 'Glazing', bricks: [] };
      for (const brick of [
        { ...base, partId: '3031', id: 'floor' },
        { ...base, partId: frame, id: 'frame', y: 1, x: 4, z: 4 },
        { ...base, partId: glass, id: 'glass', y: 1, x: 4, z: 4 },
      ] as Brick[]) {
        const placed = placeBrick(assembly, brick);
        expect(placed.ok, `${glass} in ${frame}`).toBe(true);
        if (placed.ok) assembly = placed.assembly;
      }
      expect(
        isMatchingInsertFrame(
          assembly.bricks.find((brick) => brick.id === 'glass')!,
          assembly.bricks.find((brick) => brick.id === 'frame')!,
        ),
      ).toBe(true);
    }
  });
});
