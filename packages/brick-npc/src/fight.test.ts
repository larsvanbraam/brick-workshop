import { describe, expect, it } from 'vite-plus/test';
import { WalkWorld } from '@brick-workshop/walk/walk';
import { REELS, createWanderer, reel, stepWanderer } from './wander';

const floor = () => {
  const world = new WalkWorld([], 128, Infinity);
  world.setBoxes('floor', [{ minX: -80, maxX: 80, minY: 0, maxY: 1, minZ: -80, maxZ: 80 }]);
  return world;
};
const someone = () => createWanderer({ x: 0, y: 1, z: 0, velocityY: 0, grounded: true }, () => 0.5);
const rules = { leash: 10, canWalk: () => true };

/** Runs somebody for a while with the player standing at a spot, and counts the punches landed. */
function brawl(angry: number, player: { x: number; z: number }, seconds: number) {
  const [world, npc] = [floor(), someone()];
  npc.angry = angry;
  let punches = 0;
  for (let t = 0; t < seconds; t += 1 / 60) {
    stepWanderer(world, npc, rules, { ...player, y: 1 }, 1 / 60);
    if (npc.landed) punches++;
  }
  return { npc, punches };
}

describe('somebody hit', () => {
  it('comes up to the player and punches about once a second', () => {
    const { npc, punches } = brawl(16, { x: 12, z: 0 }, 8);
    expect(npc.walker.x).toBeGreaterThan(9);
    expect(punches).toBeGreaterThan(3);
    expect(punches).toBeLessThan(8);
  });

  it('calms down in the end, and nobody calm throws a punch', () => {
    const { npc } = brawl(2, { x: 3, z: 0 }, 4);
    expect(npc.mode).not.toBe('fight');
    expect(brawl(0, { x: 1.5, z: 0 }, 5).punches).toBe(0);
  });

  it('lets a player go who has got well away', () => {
    expect(brawl(16, { x: 60, z: 0 }, 1).npc.angry).toBe(0);
  });

  it('reels from a blow: back a step, and no punch until it is over', () => {
    const [world, npc] = [floor(), someone()];
    npc.angry = 16;
    const player = { x: 1.5, y: 1, z: 0 };
    reel(npc, { x: -30, z: 0 });
    let landed = false;
    for (let t = 0; t < REELS; t += 1 / 60) {
      stepWanderer(world, npc, rules, player, 1 / 60);
      landed ||= npc.landed;
    }
    expect(landed).toBe(false);
    expect(npc.walker.x).toBeLessThan(-0.4);
    expect(npc.walker.x).toBeGreaterThan(-3);
    for (let t = 0; t < 2; t += 1 / 60) {
      stepWanderer(world, npc, rules, player, 1 / 60);
      landed ||= npc.landed;
    }
    expect(landed).toBe(true);
  });
});

describe('somebody without a head', () => {
  it('stumbles about, finds it, and pays no heed to anybody', () => {
    const [world, npc] = [floor(), someone()];
    npc.angry = 16;
    npc.quest = { x: 6, z: -5, dazed: 2, blind: true };
    let punches = 0;
    const gap = () => Math.hypot(npc.walker.x - 6, npc.walker.z + 5);
    let left = Infinity;
    for (let t = 0; t < 9 && left > 1; t += 1 / 60) {
      stepWanderer(world, npc, rules, { x: 0.5, y: 1, z: 0.5 }, 1 / 60);
      if (npc.landed) punches++;
      expect(npc.mode).toBe('seek');
      left = gap();
    }
    expect(left).toBeLessThan(1);
    expect(punches).toBe(0);
    npc.quest = null;
    stepWanderer(world, npc, rules, null, 1 / 60);
    expect(npc.mode).toBe('idle');
  });

  it('has a fight first when it is only a hat', () => {
    const [world, npc] = [floor(), someone()];
    npc.angry = 16;
    npc.quest = { x: 6, z: -5, dazed: 0, blind: false };
    stepWanderer(world, npc, rules, { x: 3, y: 1, z: 0 }, 1 / 60);
    expect(npc.mode).toBe('fight');
  });
});
