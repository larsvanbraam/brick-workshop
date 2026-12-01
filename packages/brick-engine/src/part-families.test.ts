import { describe, expect, it } from 'vite-plus/test';
import {
  PARTS,
  importAssembly,
  assessPhysicalFeasibility,
  getBuildabilityReport,
  createExampleAssembly,
  exportLDraw,
  footprint,
  getConnectionSites,
  getLDrawTransform,
  getPart,
  hasStudConnection,
  placeBrick,
  removeBrick,
  validateAssembly,
} from './index';
import type { Brick } from './index';
import { getPartColorStatus } from './part-colors.ts';
import { planInstructionSteps } from './instructions.ts';

import { empty, base, boardFor, architecturalExpansionIds } from './test-fixtures.ts';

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
