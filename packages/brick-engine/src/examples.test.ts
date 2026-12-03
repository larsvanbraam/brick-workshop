import { describe, expect, it } from 'vite-plus/test';
import {
  PARTS,
  CATALOG_PART_MASSES,
  assessPhysicalFeasibility,
  EXAMPLES,
  createDemoAssembly,
  createExampleAssembly,
  createExampleRegistry,
  exportLDraw,
  footprint,
  getBillOfMaterials,
  getPart,
  hasStudConnection,
  placeBrick,
  removeBrick,
  resizeBuildArea,
  validateAssembly,
  MAX_BUILD_AREA,
  MAX_HEIGHT,
} from './index';
import type { Assembly, Brick, ExampleDefinition } from './index';

import { base, SMALL_EXAMPLES } from './test-fixtures.ts';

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
      'retro-desk',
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
    expect(() => floating.createAssembly(definition.id)).toThrow(
      /piece 1 of 1, .* \(part 3005, colour 4\) at x 0, y 1, z 0, does not fit\. No stud connection/,
    );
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
