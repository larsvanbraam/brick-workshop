import { MEASURED_PARTS } from './measured-parts.ts';
import { describe, expect, it } from 'vite-plus/test';
import {
  PARTS,
  INSERT_FRAME_PARTS,
  isMatchingInsertFrame,
  applyPatch,
  importAssembly,
  assessPhysicalFeasibility,
  getBuildabilityReport,
  createDemoAssembly,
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
  placeBrick,
  registerPart,
  removeBrick,
  resizeBuildArea,
  validateAssembly,
  MAX_HEIGHT,
} from './index';
import type { Assembly, Brick } from './index';

import { empty, base, DEFAULT_BOARD_PARTS, boardFor } from './test-fixtures.ts';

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
