import { PALETTE } from './builder.ts';
import type { ChamberBuilder, ChamberSpec } from './builder.ts';
import type { Vec3 } from '../core/dirs.ts';

/**
 * The chambers, in scene units: a stud is 1 and a plate 0.4, y is up and the floor's top is at
 * 0 unless said otherwise. The minifigure is 4.8 tall and jumps 2.6; a gravity turn needs
 * about 5 studs of room beside the new ground.
 */

const box = (min: Vec3, max: Vec3) => ({ min, max });

/** A floor of red laser beams at the bottom of a pit: falling in sends you back. */
function pitLasers(c: ChamberBuilder, min: Vec3, max: Vec3) {
  c.laser(min, max);
}

/** A glowing exit pad. */
function exitPad(c: ChamberBuilder, min: Vec3, max: Vec3) {
  c.exit(min, max);
}

export const SANDBOX: ChamberSpec = {
  id: 'sandbox',
  title: 'Gravity Cube',
  intro: 'A room of studs on every side. Walk into a wall and keep going; jump; build.',
  spawn: { pos: [0, 0, 3], up: '+Y', facing: '-Z' },
  pocket: { bracket: 3, plate: 3, tile: 3 },
  build(c) {
    c.room([-8, 0, -8], [8, 16, 8]);
    // A pillar of side studs to walk round.
    c.slab([-1, 0, -1], [1, 3.6, 1], '+Y', {
      material: 'brick',
      color: PALETTE.accent,
      sideStuds: ['+X', '-X', '+Z', '-Z'],
    });
    c.cube([4, 0, 4]);
  },
};

const C01: ChamberSpec = {
  id: '01',
  title: 'Studs Up',
  intro: 'Studs are ground. Walk into the white stud wall ahead, and keep walking.',
  spawn: { pos: [0, 0, 0], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, 0, -18], [6, 12, 4], { studded: ['+Y', '+Z'] });
    exitPad(c, [-2, 8, -18], [2, 11, -17.2]);
  },
};

const C02: ChamberSpec = {
  id: '02',
  title: 'Frictionless',
  intro:
    'Smooth tiles keep the gravity you bring, and hardly grip. Cross the tiles, then jump at the studs above the far tiles.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, -8, -26], [6, 12, 4], { studded: [], skip: ['+Y', '+Z'] });
    c.slab([-6, -8.4, -6], [6, 0, 4], '+Y', { material: 'brick' });
    c.slab([-2, -0.4, -20], [2, 0, -6], '+Y', { finish: 'smooth' });
    c.slab([-6, -8.4, -26], [6, 0, -20], '+Y', { material: 'brick' });
    c.panel([-6.4, -8.4, -26.4], [6.4, 12.4, -26], '+Z', [box([-6, 3.2, -27], [6, 12, -26])]);
    pitLasers(c, [-6, -8, -20], [6, -7.2, -6]);
    exitPad(c, [-2, 8, -26], [2, 11, -25.2]);
  },
};

const C03: ChamberSpec = {
  id: '03',
  title: 'Pocket Bracket',
  intro:
    'Aim at the white stud strip and click to snap your bracket on. Climb it, then jump for the stud ceiling.',
  spawn: { pos: [0, 0, 2], up: '+Y', facing: '-Z' },
  pocket: { bracket: 1 },
  build(c) {
    c.room([-6, -6, -24], [6, 10, 4], { studded: [], skip: ['+Y', '-Y'] });
    c.slab([-6.4, -6.4, -8], [6.4, 0, 4.4], '+Y', { material: 'brick' });
    // The ceiling: smooth over the start, studded beyond.
    c.panel([-6.4, 10, -24.4], [6.4, 10.4, 4.4], '-Y', [box([-6, 9, -24], [6, 11, -2])]);
    // A smooth pillar with a stud strip too narrow to stand on.
    c.slab([-1, 0, -7], [1, 7.2, -5], '+Y', { material: 'brick' });
    c.panel([-1, 0, -5], [1, 7.2, -4.6], '+Z', [box([-1, 1.6, -6], [1, 2.4, -4])]);
    pitLasers(c, [-6, -6, -24], [6, -5.2, -8]);
    c.laser([-6, -6, -24], [6, 10, -23.6]);
    exitPad(c, [-2, 9, -21], [2, 10, -17]);
  },
};

const C04: ChamberSpec = {
  id: '04',
  title: 'Cornerstone',
  intro:
    'Two brackets, two strips. Step up from one to the other, jump for the ceiling, and keep clear of the red beams.',
  spawn: { pos: [0, 0, 2], up: '+Y', facing: '-Z' },
  pocket: { bracket: 2 },
  build(c) {
    c.room([-8, -6, -28], [8, 13, 4], { studded: [], skip: ['+Y', '-Y'] });
    c.slab([-8.4, -6.4, -10], [8.4, 0, 4.4], '+Y', { material: 'brick' });
    c.panel([-8.4, 13, -28.4], [8.4, 13.4, 4.4], '-Y', [box([-8, 12, -28], [8, 14, -2])]);
    // A tall smooth block with two inlaid strips, the second higher and to the side.
    c.slab([-8, 0, -10], [8, 9.6, -7.6], '+Y', { material: 'brick' });
    c.panel([-8, 0, -7.6], [8, 9.6, -7.2], '+Z', [
      box([-6, 1.6, -8], [-4, 2.4, -7]),
      box([-2, 4.0, -8], [0, 4.8, -7]),
    ]);
    // Beams hanging from the ceiling across the room, open only on the east side.
    c.laser([-8, 7.2, -17], [3, 13, -16.6]);
    pitLasers(c, [-8, -6, -28], [8, -5.2, -10]);
    exitPad(c, [-2, 12, -27], [2, 13, -23]);
  },
};

const C05: ChamberSpec = {
  id: '05',
  title: 'Heavy Studs',
  intro:
    'Right-click to pick up the cube. Walk up the stud wall with it and drop it (click) onto the orange plate. The door opens while the plate is held down.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-7, 0, -24], [7, 12, 4], { studded: ['+Y', '-X'] });
    c.plate('wall', [6.6, 3.6, -11], [7, 7.6, -7], '-X');
    c.door('gate', ['wall'], () => {
      c.slab([-7, 0, -16.4], [7, 12, -16], '+Z', { color: PALETTE.accent, material: 'plate' });
    });
    c.cube([-3, 0, -2]);
    exitPad(c, [-2, 0, -24], [2, 3, -21]);
  },
};

const C06: ChamberSpec = {
  id: '06',
  title: 'Slide & Drop',
  intro:
    'The beams catch anything as tall as you, but a cube slides under them. Carry it up the stud wall and drop it on the run so it slides across the tiles onto the plate.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, -6, -26], [6, 12, 4], { studded: [], skip: ['+Y', '-X'] });
    c.slab([-6.4, -6.4, -2], [6.4, 0, 4.4], '+Y', { material: 'brick' });
    c.slab([-6.4, -6.4, -26.4], [6.4, 0, -14], '+Y', { material: 'brick' });
    // The east wall: studs over the start, smooth over the chasm, studs again beyond.
    c.panel([6, -6, -26], [6.4, 12, 4], '-X', [
      box([5, 0, -2], [7, 12, 4]),
      box([5, 0, -26], [7, 12, -18]),
    ]);
    c.plate('far', [5.6, 0, -18], [6, 12, -14], '-X');
    // A curtain of beams along the wall, 4.2 to 5.8 out: over a cube, through a minifigure.
    c.laser([0.2, -6, -14], [1.8, 12, -2]);
    c.door(
      'bridge',
      ['far'],
      () => {
        c.slab([-2, -0.4, -14], [2, 0, -2], '+Y', { color: PALETTE.accent });
      },
      { invert: true },
    );
    pitLasers(c, [-6, -6, -14], [6, -5.2, -2]);
    c.cube([-2, 0, 1]);
    exitPad(c, [-2, 0, -26], [2, 3, -23]);
  },
};

const C07: ChamberSpec = {
  id: '07',
  title: 'Turntable',
  intro:
    'Step on the plate to turn the monolith a quarter turn. Its stud face leads up, and from its top the ceiling is in reach.',
  spawn: { pos: [-4, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-10, 0, -16], [4, 18, 4], { studded: ['+Y', '-Y'] });
    c.plate('turn', [-8, 0, -2], [-6, 0.4, 0], '+Y');
    c.rotor('monolith', { pivot: [0, 0, -10], axis: 1, quarters: -1, trigger: 'turn' }, () => {
      c.slab([-2, 0, -12], [2, 11.6, -8], '+Y', { material: 'brick' });
      c.slab([-2, 11.6, -12], [2, 12, -8], '+Y', {});
      c.slab([2, 0, -12], [2.4, 12, -8], '+X', {});
    });
    exitPad(c, [-8, 17, -14], [-4, 18, -10]);
  },
};

const C08: ChamberSpec = {
  id: '08',
  title: 'Momentum Shift',
  intro:
    'Walk up the west wall and jump off it, across the room. The stud face hanging in mid-air catches you on the way.',
  spawn: { pos: [-4, 0, 0], up: '+Y', facing: '-X' },
  build(c) {
    c.room([-10, 0, -8], [10, 22, 6], { studded: ['+Y', '+X'] });
    // A floating block, studded on its west face and on top, out of reach from the floor.
    c.slab([-2, 8, -3], [0, 15.6, 3], '+Y', { material: 'brick' });
    c.slab([-2, 15.6, -3], [0, 16, 3], '+Y', {});
    c.slab([-2.4, 8, -3], [-2, 16, 3], '-X', {});
    // A walkway from its top to the exit.
    c.slab([0, 15.6, -2], [10, 16, 2], '+Y', {});
    exitPad(c, [7, 16, -2], [10, 19, 2]);
  },
};

const C09: ChamberSpec = {
  id: '09',
  title: 'The Hinge Bridge',
  intro:
    'Two brackets get you onto the shelf; the cube has to come too. Set it on the plate and the bridge swings down. Take it off and the bridge swings back.',
  spawn: { pos: [2, 0, 2], up: '+Y', facing: '-Z' },
  pocket: { bracket: 2 },
  build(c) {
    c.room([-7, -6, -26], [7, 14, 4], { studded: [], skip: ['+Y'] });
    c.slab([-7.4, -6.4, -6], [7.4, 0, 4.4], '+Y', { material: 'brick' });
    c.slab([-7.4, -6.4, -26.4], [7.4, 0, -18], '+Y', { material: 'brick' });
    // The shelf along the west wall, 5.2 high, with two strips on its face.
    c.slab([-7, 0, -4], [-4, 5.2, 4], '+Y', { material: 'brick' });
    c.panel([-4, 0, -4], [-3.6, 5.2, 4], '+X', [
      box([-5, 0.8, 1], [-3, 1.6, 3]),
      box([-5, 3.2, -3], [-3, 4.0, -1]),
    ]);
    c.plate('shelf', [-7, 5.2, -1], [-4, 5.6, 2], '+Y');
    // The bridge stands up over the chasm until weighted.
    c.rotor(
      'bridge',
      { pivot: [0, 0, -6], axis: 0, quarters: -1, trigger: 'shelf', returns: true },
      () => {
        c.slab([-2, 0, -6.4], [2, 12, -6], '+Z', { color: PALETTE.accent });
      },
    );
    pitLasers(c, [-7, -6, -18], [7, -5.2, -6]);
    c.cube([3, 0, -2]);
    exitPad(c, [-2, 0, -26], [2, 3, -23]);
  },
};

const C10: ChamberSpec = {
  id: '10',
  title: 'Master Builder',
  intro:
    'Three brackets up the first tower, then press R to recall them and build again on the shelf. Then the ceiling, and the far wall.',
  spawn: { pos: [0, 0, 3], up: '+Y', facing: '-Z' },
  pocket: { bracket: 3 },
  build(c) {
    c.room([-9, -6, -40], [9, 22, 6], { studded: [], skip: ['+Y', '-Y', '+Z'] });
    c.slab([-9.4, -6.4, -8], [9.4, 0, 6.4], '+Y', { material: 'brick' });
    // Tower one: a block 9.6 high with three strips stepping up and across.
    c.slab([-9, -6.4, -12], [9, 9.2, -8.4], '+Y', { material: 'brick' });
    c.slab([-9, 9.2, -12], [9, 9.6, -8.4], '+Y', {});
    c.panel([-9, -6.4, -8.4], [9, 9.6, -8], '+Z', [
      box([-7, 1.6, -9], [-5, 2.4, -7]),
      box([-4, 4.0, -9], [-2, 4.8, -7]),
      box([-1, 6.4, -9], [1, 7.2, -7]),
    ]);
    // Tower two stands on the shelf beyond, 7.2 higher again.
    c.slab([-9, 9.6, -20], [9, 16.4, -16.4], '+Y', { material: 'brick' });
    c.panel([-9, 9.6, -16.4], [9, 16.8, -16], '+Z', [
      box([2, 11.2, -17], [4, 12.0, -15]),
      box([5, 13.6, -17], [7, 14.4, -15]),
    ]);
    // The shelf between the towers, and its pit beyond.
    c.slab([-9, -6.4, -16], [9, 9.6, -12], '+Y', { material: 'brick' });
    // The ceiling: smooth over the towers, studded past them.
    c.panel([-9.4, 22, -40.4], [9.4, 22.4, 6.4], '-Y', [box([-9, 21, -40], [9, 23, -14])]);
    // The far wall, studded, and a pit of beams before it.
    c.slab([-9.4, -6.4, -40.4], [9.4, 22, -40], '+Z', {});
    c.slab([-9, -6.4, -20], [9, 9.6, -16], '+Y', { material: 'brick' });
    pitLasers(c, [-9, -6, -40], [9, -5.2, -20]);
    // Beams hanging from the ceiling, to walk round.
    c.laser([-9, 16, -30], [2, 22, -29.6]);
    exitPad(c, [-2, 4, -40], [2, 7, -39.2]);
  },
};

export const CHAMBERS: readonly ChamberSpec[] = [C01, C02, C03, C04, C05, C06, C07, C08, C09, C10];
