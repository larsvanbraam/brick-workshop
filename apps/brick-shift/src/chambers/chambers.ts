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
    'Smooth tiles hardly grip, and only studs will hold you on a wall. Cross the tiles, then jump at the studs above the far tiles.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, -8, -26], [6, 12, 4], { studded: [], skip: ['+Y', '+Z'] });
    c.slab([-6, -8.4, -6], [6, 0, 4], '+Y', { material: 'brick' });
    c.slab([-2, -0.4, -20], [2, 0, -6], '+Y', { finish: 'smooth' });
    c.slab([-6, -8.4, -26], [6, 0, -20], '+Y', { material: 'brick' });
    c.panel([-6, -8, -26.4], [6, 12, -26], '+Z', [box([-6, 3, -27], [6, 12, -26])]);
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
    c.slab([-6, -6.4, -8], [6, 0, 4], '+Y', { material: 'brick' });
    // The ceiling: smooth over the start, studded beyond.
    c.panel([-6, 10, -24], [6, 10.4, 4], '-Y', [box([-6, 9, -24], [6, 11, -2])]);
    // A smooth pillar with a stud strip too narrow to stand on.
    c.slab([-1, 0, -7], [1, 8, -5], '+Y', { material: 'brick' });
    c.panel([-1, 0, -5], [1, 8, -4.6], '+Z', [box([-1, 1, -6], [1, 2, -4])]);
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
    c.room([-8, -6, -28], [8, 12, 4], { studded: [], skip: ['+Y', '-Y'] });
    c.slab([-8, -6.4, -10], [8, 0, 4], '+Y', { material: 'brick' });
    c.panel([-8, 12, -28], [8, 12.4, 4], '-Y', [box([-8, 11, -28], [8, 13, -2])]);
    // A tall smooth block with two inlaid strips, the second higher and to the side.
    // Low enough to walk over upside down (7 + 4.8 ≤ 12), too high to jump on from the top strip.
    c.slab([-8, 0, -10], [8, 7, -8], '+Y', { material: 'brick' });
    c.panel([-8, 0, -8], [8, 7, -7.6], '+Z', [
      box([-6, 1, -8], [-4, 2, -7]),
      box([-2, 3, -8], [0, 4, -7]),
    ]);
    // Beams hanging from the ceiling across the room, open only on the east side.
    c.laser([-8, 7, -17], [3, 12, -16.6]);
    pitLasers(c, [-8, -6, -28], [8, -5.2, -10]);
    exitPad(c, [-2, 11, -27], [2, 12, -23]);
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
    'The beams catch anything as tall as you, but a cube slides under them. Pick it up, run at the tiles and drop it looking down, so it slides under the beams onto the plate.',
  spawn: { pos: [0, 0, 2], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, 0, -22], [6, 12, 4], { studded: [], skip: ['+Y'] });
    c.slab([-6, -0.4, -2], [6, 0, 4], '+Y');
    // A long smooth floor: a cube dropped on the run slides the length of it.
    c.slab([-6, -0.4, -22], [6, 0, -2], '+Y', { finish: 'smooth' });
    c.plate('far', [-2, 0, -22], [2, 0.4, -18], '+Y');
    // A curtain of beams from 2.4 up: through a minifigure, over a cube. Off while the plate
    // is held down.
    c.laser([-6, 2.4, -11], [6, 12, -10.6], ['far']);
    c.cube([-2, 0, 1]);
    exitPad(c, [3, 0, -22], [6, 3, -19]);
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
    // 13 high: too low to cross the standing bridge's top edge lying flat.
    c.room([-7, -6, -26], [7, 13, 4], { studded: [], skip: ['+Y'] });
    c.slab([-7, -6.4, -6], [7, 0, 4], '+Y', { material: 'brick' });
    c.slab([-7, -6.4, -26], [7, 0, -18], '+Y', { material: 'brick' });
    // The shelf along the west wall, 6 high, with two strips on its face.
    c.slab([-7, 0, -4], [-4, 6, 4], '+Y', { material: 'brick' });
    c.panel([-4, 0, -4], [-3.6, 6, 4], '+X', [
      box([-5, 1, 1], [-3, 2, 3]),
      box([-5, 3, -3], [-3, 4, -1]),
    ]);
    c.plate('shelf', [-7, 6, -1], [-4, 6.4, 2], '+Y');
    // The bridge stands up over the chasm until weighted.
    c.rotor(
      'bridge',
      { pivot: [0, 0, -6], axis: 0, quarters: -1, trigger: 'shelf', returns: true },
      () => {
        // Wall to wall, so nobody walks up it and falls round its side.
        c.slab([-7, 0, -6.4], [7, 12, -6], '+Z', { color: PALETTE.accent });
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
    c.room([-9, -6, -40], [9, 20, 6], { studded: [], skip: ['+Y', '-Y', '+Z'] });
    c.slab([-9, -6.4, -8], [9, 0, 6], '+Y', { material: 'brick' });
    // Tower one: a block 8 high with three strips stepping up and across.
    c.slab([-9, -6.4, -12], [9, 7.6, -8], '+Y', { material: 'brick' });
    c.slab([-9, 7.6, -12], [9, 8, -8], '+Y', {});
    c.panel([-9, 0, -8], [9, 8, -7.6], '+Z', [
      box([-7, 1, -9], [-5, 2, -7]),
      box([-4, 3, -9], [-2, 4, -7]),
      box([-1, 5, -9], [1, 6, -7]),
    ]);
    // Tower two stands on the shelf beyond, 6 higher again.
    c.slab([-9, 8, -20], [9, 14, -17], '+Y', { material: 'brick' });
    c.panel([-9, 8, -17], [9, 14, -16.6], '+Z', [
      box([2, 9, -17], [4, 10, -15]),
      box([5, 11, -17], [7, 12, -15]),
    ]);
    // The shelf between the towers, and its pit beyond.
    c.slab([-9, -6.4, -17], [9, 8, -12], '+Y', { material: 'brick' });
    // The ceiling: smooth over the towers, studded past them.
    c.panel([-9, 20, -40], [9, 20.4, 6], '-Y', [box([-9, 19, -40], [9, 21, -14])]);
    // The far wall, studded, and a pit of beams before it.
    c.slab([-9, -6, -40.4], [9, 20, -40], '+Z', {});
    c.slab([-9, -6.4, -20], [9, 8, -17], '+Y', { material: 'brick' });
    pitLasers(c, [-9, -6, -40], [9, -5.2, -20]);
    // Beams hanging from the ceiling, to walk round.
    c.laser([-9, 15, -30], [2, 20, -29.6]);
    exitPad(c, [-2, 4, -40], [2, 7, -39.2]);
  },
};

const C11: ChamberSpec = {
  id: '11',
  title: 'Shadow Play',
  intro:
    'The black box fires beams that catch you, but they stop at the first brick in their way. Set the cube on the shelf, in the beams, and walk through in its shadow.',
  spawn: { pos: [-2, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, 0, -24], [6, 12, 4], { studded: ['+Y'] });
    // A shelf along the east wall, too high to jump onto, its top just under the beams.
    c.slab([1, 0, -15], [6, 2.8, -11], '+Y', { material: 'brick' });
    // Two rows of beams at head height, too high to walk under and too low to jump over.
    c.beam([5.2, 2.8, -14], [6, 4.8, -12], '-X');
    c.cube([-3, 0, -3]);
    exitPad(c, [-2, 0, -24], [2, 3, -23.2]);
  },
};

const C12: ChamberSpec = {
  id: '12',
  title: 'Blind Spot',
  intro:
    'The gate opens while the green plate is held down and the eye on the west wall sees no beam. One cube, one bracket: something has to stand in the beam.',
  spawn: { pos: [0, 0, 2], up: '+Y', facing: '-Z' },
  pocket: { bracket: 1 },
  build(c) {
    c.room([-6, 0, -28], [6, 12, 4], { studded: ['+Y'] });
    // A tripwire at ankle height, from the east wall to the eye on the west wall.
    c.beam([5.2, 0, -6], [6, 1, -5], '-X');
    c.receiver('eye', [-6, 0, -6], [-5.2, 1, -5], '+X');
    c.plate('weight', [-2, 0, -14], [2, 0.4, -10], '+Y');
    // Far enough from the plate that it shuts before you get there off it.
    c.door('gate', ['weight', '!eye'], () => {
      c.slab([-6, 0, -20.4], [6, 12, -20], '+Z', {
        color: PALETTE.accent,
        material: 'plate',
        finish: 'smooth',
      });
    });
    c.cube([3, 0, 0]);
    exitPad(c, [-2, 0, -28], [2, 3, -27.2]);
  },
};

const C13: ChamberSpec = {
  id: '13',
  title: 'Lights Out',
  intro:
    'Dark studs give no grip. The plate on top of the wall swaps which studs are lit, but only while something stays on it. Bring the cube.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-7, -6, -36], [7, 14, 4], { studded: [], skip: ['+Y', '+X'] });
    c.slab([-7, -6.4, -16], [7, 0, 4], '+Y', { material: 'brick' });
    c.slab([-7, -6.4, -32], [7, -6, -16], '+Y', { finish: 'smooth' });
    c.slab([-7, -6.4, -36], [7, 0, -32], '+Y', { material: 'brick' });
    // The wall: 8 high, its top always studded, its front lit while the plate is up (set A).
    // Deep enough to stop on after coming over the edge.
    c.slab([-7, 0, -16], [7, 8, -11], '+Y', { material: 'brick' });
    c.phase('a', () => c.slab([-7, 0, -11], [7, 8, -10.6], '+Z', {}));
    c.plate('swap', [1, 8, -14.5], [5, 8.4, -12.5], '+Y');
    c.phaseWith('swap');
    // The west wall: studs out over the pit, lit only while the plate is down (set B).
    c.phase('b', () =>
      c.panel([-7.4, -6, -36], [-7, 14, 4], '+X', [box([-8, -6, -34], [-6, 14, -11])]),
    );
    pitLasers(c, [-7, -6, -32], [7, -5.2, -16]);
    c.cube([3, 0, -3]);
    exitPad(c, [-2, 0, -36], [2, 3, -35.2]);
  },
};

const C14: ChamberSpec = {
  id: '14',
  title: 'Against the Clock',
  intro:
    'Lime buttons stay on for a few seconds after you step off. The gate opens while both are on, and they are a long way apart.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-6, 0, -34], [6, 14, 4], { studded: ['+Y'], skip: ['-X'] });
    // The east wall: studs near the gate, up to the second button.
    c.panel([6, 0, -34], [6.4, 14, 4], '-X', [box([5, 0, -26], [7, 14, -14])]);
    c.button('near', [-5, 0, 0], [-3, 0.4, 2], '+Y', 3);
    c.button('high', [5.6, 7, -26], [6, 9, -24], '-X', 4);
    c.door('gate', ['near', 'high'], () => {
      c.slab([-6, 0, -28.4], [6, 14, -28], '+Z', {
        color: PALETTE.accent,
        material: 'plate',
        finish: 'smooth',
      });
    });
    c.cube([3, 0, -2]);
    exitPad(c, [-2, 0, -34], [2, 3, -33.2]);
  },
};

const C15: ChamberSpec = {
  id: '15',
  title: 'Follow Me',
  intro:
    'The magenta cube is too heavy to lift, but it falls whichever way you stand. Get it onto the plate on the ceiling, and keep it there while you cross under the gate.',
  spawn: { pos: [0, 0, 1], up: '+Y', facing: '-Z' },
  build(c) {
    c.room([-7, 0, -30], [7, 14, 4], { studded: ['+Y'], skip: ['+X', '-X', '-Y'] });
    // Both walls and the ceiling studded up to the gate, smooth beyond.
    c.panel([-7.4, 0, -30], [-7, 14, 4], '+X', [box([-8, 0, -14], [-6, 14, 4])]);
    c.panel([7, 0, -30], [7.4, 14, 4], '-X', [box([6, 0, -14], [8, 14, 4])]);
    c.panel([-7, 14, -30], [7, 14.4, 4], '-Y', [box([-7, 13, -17], [7, 15, 4])]);
    // A ridge down the middle of the ceiling: nothing crosses it up there.
    c.slab([-1, 11.6, -14], [1, 14, 4], '-Y', { material: 'brick', finish: 'smooth' });
    c.plate('lift', [-7, 13.6, -10], [-3, 14, -6], '-Y');
    // The gate: a smooth wall with an opening along the ceiling, shut until the plate is down.
    c.slab([-7, 0, -14.4], [7, 9, -14], '+Z', { material: 'plate', finish: 'smooth' });
    c.door('gate', ['lift'], () => {
      c.slab([-7, 9, -14.4], [7, 14, -14], '+Z', {
        color: PALETTE.accent,
        material: 'plate',
        finish: 'smooth',
      });
    });
    c.gravityCube([4, 0, -8]);
    exitPad(c, [-2, 0, -30], [2, 3, -29.2]);
  },
};

export const CHAMBERS: readonly ChamberSpec[] = [
  C01,
  C02,
  C03,
  C04,
  C05,
  C06,
  C07,
  C08,
  C09,
  C10,
  C11,
  C12,
  C13,
  C14,
  C15,
];
