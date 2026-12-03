import { boxOf, gripOf } from '../core/body.ts';
import { NY, axisOf } from '../core/dirs.ts';
import type { Dir } from '../core/dirs.ts';
import type { Box } from '../core/world.ts';
import type { Game } from './game.ts';
import type { Line, Mood } from './studbot.ts';

/**
 * What S.T.U.D. says about what is happening right now: where you stand, what you carry, what
 * is near, and runs of the same thing (gravity turning over and over, jump after jump). The
 * robot (`studbot.ts`) watches for these; this holds the lines and how to see the moment.
 */

/** What is underfoot, by who owns it. */
export type Underfoot = 'chamber' | 'pocket' | 'cube' | 'plate' | 'rotor' | 'other';

/** The moment as S.T.U.D. sees it, each frame. */
export interface Moment {
  up: Dir;
  pos: readonly number[];
  time: number;
  grounded: boolean;
  /** Studs a second, along the ground or through the air. */
  speed: number;
  /** Standing on smooth tiles, which hardly grip. */
  smooth: boolean;
  carrying: boolean;
  underfoot: Underfoot | null;
  /** Within a couple of studs of a laser that is on. */
  laserNear: boolean;
  /** Within a few studs of the exit. */
  exitNear: boolean;
}

/** How far apart two boxes are: 0 when they touch or overlap. */
function gap(a: Box, b: Box) {
  let sum = 0;
  for (let axis = 0; axis < 3; axis++) {
    const apart = Math.max(a.min[axis] - b.max[axis], b.min[axis] - a.max[axis], 0);
    sum += apart * apart;
  }
  return Math.sqrt(sum);
}

function underfoot(owner: string): Underfoot {
  if (owner === 'chamber' || owner === 'pocket') return owner;
  if (owner.startsWith('cube:')) return 'cube';
  if (owner.startsWith('plate:')) return 'plate';
  if (owner.startsWith('rotor:')) return 'rotor';
  return 'other';
}

/** Reads the moment off a game in play. */
export function observe(game: Game): Moment {
  const { player, chamber } = game;
  const box = boxOf(player);
  return {
    up: player.up,
    pos: player.pos,
    time: game.time,
    grounded: player.grounded,
    speed: Math.hypot(...player.vel),
    smooth: player.grounded && gripOf(player) < 1,
    carrying: !!game.carried(),
    underfoot: player.grounded && player.ground ? underfoot(player.ground.owner) : null,
    laserNear: chamber.lasers.some(
      (laser, index) => game.isLaserOn(index) && gap(box, laser.box) < 2,
    ),
    exitNear: gap(box, chamber.exit) < 4,
  };
}

const l = (text: string, mood: Mood = 'happy'): Line => ({ text, mood });

/** A state that S.T.U.D. remarks on once it has lasted `after` seconds. */
export interface Situation {
  key: string;
  when: (moment: Moment) => boolean;
  after: number;
  /** Seconds before the same remark again (Infinity: once a chamber). */
  cooldown: number;
}

const onWall = (m: Moment) => m.grounded && axisOf(m.up) !== 1;

export const SITUATIONS: readonly Situation[] = [
  { key: 'exit', when: (m) => m.exitNear, after: 0.4, cooldown: Infinity },
  { key: 'laser', when: (m) => m.laserNear, after: 0.5, cooldown: 50 },
  { key: 'slide', when: (m) => m.smooth && m.speed > 3, after: 0.8, cooldown: 60 },
  { key: 'air', when: (m) => !m.grounded, after: 1.3, cooldown: 45 },
  { key: 'ownBrick', when: (m) => m.underfoot === 'pocket', after: 1.5, cooldown: 120 },
  { key: 'onCube', when: (m) => m.underfoot === 'cube', after: 1, cooldown: 120 },
  { key: 'turntable', when: (m) => m.underfoot === 'rotor', after: 2, cooldown: 120 },
  { key: 'ceiling', when: (m) => m.grounded && m.up === NY, after: 6, cooldown: 90 },
  { key: 'wall', when: onWall, after: 7, cooldown: 90 },
  { key: 'carry', when: (m) => m.carrying, after: 14, cooldown: 90 },
  {
    key: 'sprint',
    when: (m) => m.grounded && !m.smooth && m.speed > 8,
    after: 3,
    cooldown: 90,
  },
];

/** Seconds between the same event-driven remark. */
export const EVENT_COOLDOWN = 50;

/** The lines for each situation and each run of events, by key. */
export const REMARKS: Record<string, Line[]> = {
  // Situations.
  exit: [
    l('The exit is right there! Walk into it. It does not bite. I checked.', 'happy'),
    l('Exit ahead. Please collect all your bricks. Just kidding, I will tidy up.', 'happy'),
  ],
  laser: [
    l('Careful. That red glow is not a nightlight.', 'worried'),
    l('Lasers, very close. I can hear them humming. They are humming your name.', 'worried'),
    l('That beam is close enough to toast your hair piece. Mind it.', 'shocked'),
  ],
  slide: [
    l('Wheee! That is the tiles. They are very proud of being slippery.', 'shocked'),
    l('Sliding on smooth tiles. Zero studs, zero grip, zero brakes.', 'worried'),
    l('You are not walking any more. You are curling. Like the sport.', 'smug'),
  ],
  air: [
    l('That is a lot of air. Air is not a floor. Yet.', 'worried'),
    l('Falling! Very gracefully, I must say. Seven out of ten for style.', 'shocked'),
    l('Still in the air. Have you considered finding a stud? Any stud?', 'worried'),
  ],
  ownBrick: [
    l(
      'Standing on your own bracket. Built it, stood on it. That is the whole hobby, really.',
      'smug',
    ),
    l(
      'Your bracket is holding you up beautifully. I would give its clutch power full marks.',
      'happy',
    ),
  ],
  onCube: [
    l('Standing on the cube. It is load-bearing now. Its job description just got longer.', 'smug'),
    l('A minifigure on a cube. Very statue. Very "lost in thought". Do strike a pose.', 'happy'),
  ],
  turntable: [
    l('You are standing on the turntable. Anything could happen. Mostly turning.', 'thinking'),
  ],
  ceiling: [
    l('Still on the ceiling. Your blood would rush to your head, if you had blood.', 'worried'),
    l('From up here the floor looks like a ceiling. Do not tell the floor.', 'thinking'),
    l('Hanging out on the ceiling. Literally. I am writing that one down.', 'smug'),
  ],
  wall: [
    l('Standing on a wall. My forms have no box for this. I have drawn one in.', 'thinking'),
    l('Technically you are lying down right now. Very relaxing, I imagine.', 'smug'),
    l('The wall says you are welcome to stay. The wall is lonely. Walls usually are.', 'happy'),
  ],
  carry: [
    l('Long walk with the cube. Reminder: it goes on the plate, not in your pocket.', 'thinking'),
    l('Still carrying the cube. Your arms are made of plastic; they will be fine.', 'happy'),
  ],
  sprint: [
    l('Look at you go! The studs can barely keep up.', 'shocked'),
    l(
      'Top speed! I would put a speed limit sign up, but it would only fall off the wall.',
      'happy',
    ),
  ],
  // Runs of events.
  dizzy: [
    l(
      'Floor, wall, ceiling, wall... I am getting dizzy and I do not even have an inner ear.',
      'shocked',
    ),
    l('Gravity has turned so often it is asking for a lie-down.', 'worried'),
  ],
  capture: [
    l('Caught by the studs in mid-air! Like a fly on a wall. A very square fly.', 'shocked'),
    l('Leap, catch, stick. That is clutch power in action. I may cry. I cannot cry.', 'happy'),
  ],
  edge: [
    l('Over the edge and round the corner. Gravity just did a cartwheel.', 'happy'),
    l('You walked off the edge and kept walking. Studs are wonderful.', 'smug'),
  ],
  release: [
    l(
      'Smooth tiles do not hold you up. Gravity has reminded you. Gravity is very strict.',
      'worried',
    ),
    l('And down you come. Tiles: lovely to look at, terrible to stand on sideways.', 'thinking'),
  ],
  bunny: [
    l('Lots of jumping. Is that a strategy, or are you just happy?', 'thinking'),
    l('Boing, boing, boing. I counted. For the report.', 'smug'),
  ],
  tinker: [
    l('Snap, unsnap, snap. You build like I do on a Sunday afternoon.', 'happy'),
    l('Rearranging the bricks again? A true builder never stops tinkering.', 'smug'),
  ],
  denied: [
    l('Still not a stud there. I have checked the paperwork twice. Studs only.', 'thinking'),
    l('The wall will not take that brick. The wall has standards. Smooth ones.', 'smug'),
  ],
  thud: [
    l('Oof. That landing registered on my clutch-o-meter.', 'shocked'),
    l('Big landing! Everything still attached? Head, hair, hands? Good.', 'worried'),
  ],
  timeUp: [
    l('Time is up. The button has popped back. Buttons are like that.', 'worried'),
    l('Beep. Out of time. I would lend you some, but I need all mine.', 'thinking'),
  ],
  tumble: [
    l('And down they go. Head, hips, hands. Hold still, they know the way back.', 'worried'),
    l('That is what we call an unplanned disassembly. Very popular this season.', 'smug'),
    l('Every piece bounced. I would score it a 10 for spread, a 2 for landing.', 'thinking'),
    l('Do not panic. The legs are coming. The legs always come back.', 'worried'),
    l('Next time, perhaps the stairs. Oh. There are no stairs. Carry on.', 'thinking'),
  ],
  rotor: [
    l('Here it goes! Mind your fingers. Well, your hands. Minifigures are mostly hand.', 'shocked'),
    l('Rotating! I love a good quarter turn. It is like a half turn, but committed.', 'happy'),
  ],
  plateOff: [
    l('Off the plate. Whatever it was holding open has stopped trying. Relatable.', 'thinking'),
    l(
      'Nothing on the plate. Plates only work while someone sits on them. Like chairs.',
      'thinking',
    ),
  ],
  drop: [l('Cube down. Gently, too. I would give that placement a 10.', 'happy')],
  again: [
    l('Same beams, same spot. The beams are starting to recognise you.', 'smug'),
    l('Again? I am getting quite good at reassembling you. I could do it blindfolded.', 'worried'),
    l('Try a different way round, maybe? I hear the long way is less laser-y.', 'thinking'),
  ],
};
